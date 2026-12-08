import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranch, resolveBranchFilter } from '../middleware/auth.js';
import { createSale, parseSettings, allowedPaymentMethods, round2 } from '../services/sales.js';

const router = express.Router();

// POS product search: active products with stock, prices and GST
router.get('/pos/products', authenticateToken, requireShopAccess('billing:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { search, barcode, limit } = req.query;

    let query = `
      SELECT p.id, p.product_code, p.name, p.brand, p.variant, p.sku, p.barcode,
        p.selling_price, p.purchase_price, p.gst_rate, p.hsn_code,
        c.name AS category_name,
        COALESCE((SELECT SUM(i.quantity) FROM inventory_levels i WHERE i.product_id = p.id), 0) AS current_stock
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.shop_id = ? AND p.is_active = 1
    `;
    const params = [shopId];

    if (barcode) {
      query += ' AND (p.barcode = ? OR p.sku = ? OR p.product_code = ?)';
      params.push(String(barcode).trim(), String(barcode).trim(), String(barcode).trim());
    } else if (search) {
      query += ' AND (p.name LIKE ? OR p.brand LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.product_code LIKE ?)';
      const term = `%${String(search).trim()}%`;
      params.push(term, term, term, term, term);
    }

    query += ' ORDER BY p.name ASC LIMIT ?';
    params.push(Number(limit) > 0 ? Math.min(Number(limit), 200) : 60);

    const products = db.prepare(query).all(...params).map((p) => ({
      ...p,
      current_stock: Number(p.current_stock || 0)
    }));
    res.json({ products });
  } catch (err) {
    console.error('POS product search error:', err);
    res.status(500).json({ error: 'Failed to search products for billing' });
  }
});

// List invoices with filters (invoice number, date range, branch, payment)
router.get('/invoices', authenticateToken, requireShopAccess('billing:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { invoiceNo, startDate, endDate, branchId, paymentMethod, includeVoided } = req.query;
    const scopedBranchId = resolveBranchFilter(req, branchId);

    let query = `
      SELECT i.*, b.name AS branch_name, u.full_name AS created_by_name,
        (SELECT COUNT(*) FROM invoice_items it WHERE it.invoice_id = i.id) AS item_count,
        (SELECT COALESCE(SUM(it.quantity), 0) FROM invoice_items it WHERE it.invoice_id = i.id) AS total_units
      FROM invoices i
      LEFT JOIN branches b ON i.branch_id = b.id
      LEFT JOIN users u ON i.created_by = u.id
      WHERE i.shop_id = ?
    `;
    const params = [shopId];

    if (includeVoided !== 'true') query += ' AND i.is_voided = 0';
    if (scopedBranchId) { query += ' AND i.branch_id = ?'; params.push(scopedBranchId); }
    if (invoiceNo) { query += ' AND i.invoice_no LIKE ?'; params.push(`%${String(invoiceNo).trim()}%`); }
    if (paymentMethod) { query += ' AND i.payment_method = ?'; params.push(String(paymentMethod).toUpperCase()); }
    if (startDate) { query += ' AND date(i.created_at) >= date(?)'; params.push(startDate); }
    if (endDate) { query += ' AND date(i.created_at) <= date(?)'; params.push(endDate); }

    query += ' ORDER BY i.created_at DESC LIMIT 200';

    const invoices = db.prepare(query).all(...params);
    const summary = db.prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(grand_total), 0) AS total
      FROM invoices WHERE shop_id = ? AND is_voided = 0
      ${startDate ? 'AND date(created_at) >= date(?)' : ''}
      ${endDate ? 'AND date(created_at) <= date(?)' : ''}
      ${scopedBranchId ? 'AND branch_id = ?' : ''}
    `).get(...[shopId, ...(startDate ? [startDate] : []), ...(endDate ? [endDate] : []), ...(scopedBranchId ? [scopedBranchId] : [])]);

    res.json({
      invoices,
      summary: { count: Number(summary.count || 0), total: round2(summary.total || 0) },
      paymentMethods: allowedPaymentMethods(req.shop)
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('List invoices error:', err);
    res.status(500).json({ error: 'Failed to fetch billing history' });
  }
});

// Invoice detail with items
router.get('/invoices/:id', authenticateToken, requireShopAccess('billing:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const invoice = db.prepare(`
      SELECT i.*, b.name AS branch_name, b.code AS branch_code, b.address AS branch_address, b.phone AS branch_phone,
        s.name AS shop_name, s.type AS shop_type, s.address AS shop_address, s.currency,
        u.full_name AS created_by_name
      FROM invoices i
      LEFT JOIN branches b ON i.branch_id = b.id
      LEFT JOIN shops s ON i.shop_id = s.id
      LEFT JOIN users u ON i.created_by = u.id
      WHERE i.id = ? AND i.shop_id = ?
    `).get(req.params.id, shopId);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    if (req.userBranchId && Number(invoice.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this branch' });
    }

    const items = db.prepare(`
      SELECT it.*
      FROM invoice_items it
      WHERE it.invoice_id = ?
      ORDER BY it.id ASC
    `).all(invoice.id);

    const customer = invoice.customer_id
      ? db.prepare('SELECT id, name, mobile, email, address, branch_id FROM customers WHERE id = ?').get(invoice.customer_id)
      : null;

    res.json({ invoice, items, customer, settings: parseSettings(req.shop) });
  } catch (err) {
    console.error('Invoice detail error:', err);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

// Void an invoice: marks it voided, restocks items and records the reversal,
// all inside a single transaction. The invoice record itself is never deleted.
router.post('/invoices/:id/void', authenticateToken, requireShopAccess('billing:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ error: 'A reason is required to void an invoice' });
    }

    const invoice = db.prepare(
      'SELECT * FROM invoices WHERE id = ? AND shop_id = ?'
    ).get(req.params.id, shopId);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    if (req.userBranchId && Number(invoice.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this branch' });
    }
    if (invoice.is_voided) {
      return res.status(400).json({ error: 'This invoice is already voided' });
    }

    const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoice.id);

    const tx = db.transaction(() => {
      for (const item of items) {
        if (!item.product_id) continue;

        // Restock to the recorded location (fall back to the product's default)
        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id);
        if (!product) continue;
        const locId = item.location_id || product.default_location_id;
        if (!locId) continue;

        db.prepare(`
          INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET
            quantity = quantity + excluded.quantity,
            updated_at = CURRENT_TIMESTAMP
        `).run(shopId, item.product_id, locId, item.quantity);

        // Restore batch quantities from the recorded FEFO allocations
        let allocations = [];
        try { allocations = JSON.parse(item.batch_allocations || '[]'); } catch (e) { allocations = []; }
        for (const alloc of allocations) {
          if (alloc && alloc.batchId) {
            db.prepare('UPDATE batches SET current_quantity = current_quantity + ? WHERE id = ?')
              .run(alloc.quantity, alloc.batchId);
          }
        }

        db.prepare(`
          INSERT INTO stock_transactions (
            shop_id, transaction_type, product_id, batch_id, to_location_id,
            quantity, unit_price, total_value, reference_no, reason, user_id
          ) VALUES (?, 'RETURN', ?, NULL, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          shopId,
          item.product_id,
          locId,
          item.quantity,
          item.unit_price,
          round2(item.unit_price * item.quantity),
          `VOID-${invoice.invoice_no}`,
          `Invoice ${invoice.invoice_no} voided: ${reason}`,
          req.user.id
        );
      }

      db.prepare(`
        UPDATE invoices
        SET is_voided = 1, void_reason = ?, voided_at = CURRENT_TIMESTAMP, payment_status = 'VOIDED'
        WHERE id = ?
      `).run(reason, invoice.id);
    });
    tx();

    res.json({ message: `Invoice ${invoice.invoice_no} was voided and stock has been restored` });
  } catch (err) {
    console.error('Void invoice error:', err);
    res.status(500).json({ error: 'Failed to void invoice' });
  }
});

// Complete a sale. Invoice + items + stock deduction + ledger entries happen
// atomically inside the shared sale engine: any failure rolls back everything.
router.post('/invoices', authenticateToken, requireShopAccess('billing:add'), (req, res) => {
  try {
    const branch = resolveBranch(req);
    const {
      items,
      customer,
      customerId,
      orderDiscount = 0,
      paymentMethod = 'CASH',
      notes,
      supplyType
    } = req.body;

    const result = createSale({
      shop: req.shop,
      branch,
      user: req.user,
      items,
      customer,
      customerId,
      orderDiscount,
      paymentMethod,
      notes,
      supplyType
    });

    res.status(201).json({
      message: `Sale completed. Invoice ${result.invoice.invoice_no} created`,
      invoice: result.invoice,
      items: result.items,
      customer: result.customer || null
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('Create invoice error:', err);
    res.status(500).json({ error: 'Failed to complete the sale. The transaction was rolled back.' });
  }
});

export default router;
