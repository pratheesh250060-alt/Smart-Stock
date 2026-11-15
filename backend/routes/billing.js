import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranch } from '../middleware/auth.js';
import { normalizeMobile, nextInvoiceNumber } from '../utils/numbering.js';

const router = express.Router();

const DEFAULT_PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'OTHER'];

function parseSettings(shop) {
  try {
    return JSON.parse(shop.settings_json || '{}');
  } catch (e) {
    return {};
  }
}

function allowedPaymentMethods(shop) {
  const settings = parseSettings(shop);
  const extra = Array.isArray(settings.payment_methods) ? settings.payment_methods : [];
  return [...new Set([...DEFAULT_PAYMENT_METHODS, ...extra.map((m) => String(m).toUpperCase())])];
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// POS product search: active products with stock, prices and GST
router.get('/pos/products', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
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
router.get('/invoices', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { invoiceNo, startDate, endDate, branchId, paymentMethod, includeVoided } = req.query;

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
    if (branchId) { query += ' AND i.branch_id = ?'; params.push(branchId); }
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
      ${branchId ? 'AND branch_id = ?' : ''}
    `).get(...[shopId, ...(startDate ? [startDate] : []), ...(endDate ? [endDate] : []), ...(branchId ? [branchId] : [])]);

    res.json({
      invoices,
      summary: { count: Number(summary.count || 0), total: round2(summary.total || 0) },
      paymentMethods: allowedPaymentMethods(req.shop)
    });
  } catch (err) {
    console.error('List invoices error:', err);
    res.status(500).json({ error: 'Failed to fetch billing history' });
  }
});

// Invoice detail with items
router.get('/invoices/:id', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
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
router.post('/invoices/:id/void', authenticateToken, requireShopAccess('stock_out'), (req, res) => {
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
// atomically: any failure rolls back everything.
router.post('/invoices', authenticateToken, requireShopAccess('stock_out'), (req, res) => {
  try {
    const shop = req.shop;
    const shopId = shop.id;
    const settings = parseSettings(shop);
    const branch = resolveBranch(req);

    const {
      items,
      customer,
      customerId,
      orderDiscount = 0,
      paymentMethod = 'CASH',
      notes,
      supplyType: requestedSupplyType
    } = req.body;

    // ---- Supply type: intra-state (CGST+SGST) vs inter-state (IGST) ----
    const supplyType = String(requestedSupplyType || 'INTRA').toUpperCase();
    if (!['INTRA', 'INTER'].includes(supplyType)) {
      return res.status(400).json({ error: 'Supply type must be INTRA or INTER' });
    }

    // ---- Validate payment method ----
    const method = String(paymentMethod).toUpperCase();
    if (!allowedPaymentMethods(shop).includes(method)) {
      return res.status(400).json({ error: `Unsupported payment method: ${paymentMethod}` });
    }

    // ---- Validate items ----
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'The cart is empty' });
    }

    const taxInclusive = settings.tax_inclusive === true || settings.tax_inclusive === 'true';
    const defaultTaxRate = Number(settings.default_gst_rate) || 0;
    const orderDiscountNum = round2(Number(orderDiscount) || 0);
    if (orderDiscountNum < 0) {
      return res.status(400).json({ error: 'Order discount cannot be negative' });
    }

    // Resolve customer (branch-scoped) — inline registration is deferred into
    // the checkout transaction so a failed sale never registers a customer.
    let customerRecord = null;
    let newCustomerData = null;
    if (customerId) {
      customerRecord = db.prepare(
        'SELECT * FROM customers WHERE id = ? AND branch_id = ? AND shop_id = ? AND is_active = 1'
      ).get(customerId, branch.id, shopId);
      if (!customerRecord) {
        return res.status(404).json({ error: 'Customer not found in this branch' });
      }
    } else if (customer && customer.mobile) {
      const normalized = normalizeMobile(customer.mobile);
      if (!customer.name || !String(customer.name).trim()) {
        return res.status(400).json({ error: 'Customer name is required to register a new customer' });
      }
      if (!normalized) {
        return res.status(400).json({ error: 'A valid customer mobile number is required (7-15 digits)' });
      }
      customerRecord = db.prepare(
        'SELECT * FROM customers WHERE branch_id = ? AND mobile = ? AND is_active = 1'
      ).get(branch.id, normalized);
      if (!customerRecord) {
        newCustomerData = { name: String(customer.name).trim(), mobile: normalized };
      }
    }

    // ---- Pre-validate stock for every line before touching anything ----
    const preparedItems = [];
    for (const item of items) {
      const productId = item.productId || item.product_id;
      const qty = Number(item.quantity);
      if (!productId || !Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Every cart item needs a product and a positive quantity' });
      }

      const product = db.prepare(
        'SELECT * FROM products WHERE id = ? AND shop_id = ? AND is_active = 1'
      ).get(productId, shopId);
      if (!product) {
        return res.status(404).json({ error: `Product ${productId} not found` });
      }

      // Expired stock can never be sold — excluded from sellable stock below
      const expiredQty = Number(db.prepare(`
        SELECT COALESCE(SUM(current_quantity), 0) AS s FROM batches
        WHERE product_id = ? AND shop_id = ? AND current_quantity > 0
          AND expiry_date IS NOT NULL AND date(expiry_date) < date('now')
      `).get(productId, shopId).s || 0);

      const totalStock = Number(db.prepare(
        'SELECT COALESCE(SUM(quantity), 0) AS s FROM inventory_levels WHERE product_id = ? AND shop_id = ?'
      ).get(productId, shopId).s || 0);
      const sellableStock = Math.max(0, totalStock - expiredQty);

      // Sale location: item override > product default > location holding the most stock
      const locId = item.locationId || item.location_id || product.default_location_id
        || db.prepare(`
          SELECT location_id FROM inventory_levels
          WHERE shop_id = ? AND product_id = ? AND quantity > 0
          ORDER BY quantity DESC LIMIT 1
        `).get(shopId, productId)?.location_id;

      if (!locId) {
        return res.status(400).json({ error: `"${product.name}" has no storage location with stock to sell from` });
      }

      const inv = db.prepare(
        'SELECT quantity FROM inventory_levels WHERE shop_id = ? AND product_id = ? AND location_id = ?'
      ).get(shopId, productId, locId);

      // Multiple lines for the same product share the pool
      const alreadyReserved = preparedItems
        .filter((p) => p.product_id === product.id)
        .reduce((sum, p) => sum + p.quantity, 0);
      const requested = qty + alreadyReserved;

      if (sellableStock < requested) {
        if (totalStock >= requested) {
          return res.status(400).json({
            error: `"${product.name}" cannot be sold: ${expiredQty} unit(s) are from expired batches and cannot be sold. Sellable stock: ${sellableStock}, requested: ${requested}.`
          });
        }
        return res.status(400).json({
          error: `Insufficient stock for "${product.name}". Available: ${sellableStock}, requested: ${requested}`
        });
      }

      const available = inv ? Number(inv.quantity) : 0;
      if (available < requested) {
        return res.status(400).json({
          error: `Insufficient stock for "${product.name}" at the selected location. Available: ${available}, requested: ${requested}`
        });
      }

      // ---- Compute line money server-side (never trust client math) ----
      const unitPrice = round2(product.selling_price);
      const lineDiscount = round2(Math.max(0, Number(item.discount) || 0));
      const gross = round2(unitPrice * qty);
      const netAfterDiscount = round2(Math.max(0, gross - lineDiscount));
      if (lineDiscount > gross) {
        return res.status(400).json({ error: `Line discount for "${product.name}" cannot exceed the line amount` });
      }

      const taxRate = product.gst_rate !== undefined && product.gst_rate !== null
        ? Number(product.gst_rate)
        : defaultTaxRate;

      // Per-product pricing mode: product override falls back to shop default
      const lineTaxInclusive = product.tax_inclusive === null || product.tax_inclusive === undefined
        ? taxInclusive
        : Number(product.tax_inclusive) === 1;

      let taxableValue, taxAmount, lineTotal;
      if (lineTaxInclusive) {
        lineTotal = netAfterDiscount;
        taxableValue = round2(lineTotal / (1 + taxRate / 100));
        taxAmount = round2(lineTotal - taxableValue);
      } else {
        taxableValue = netAfterDiscount;
        taxAmount = round2(taxableValue * taxRate / 100);
        lineTotal = round2(taxableValue + taxAmount);
      }

      // Component split: intra-state = CGST+SGST halves, inter-state = IGST
      const cgstAmount = supplyType === 'INTER' ? 0 : round2(taxAmount / 2);
      const sgstAmount = supplyType === 'INTER' ? 0 : round2(taxAmount - cgstAmount);
      const igstAmount = supplyType === 'INTER' ? taxAmount : 0;

      preparedItems.push({
        product,
        product_id: product.id,
        location_id: locId,
        quantity: qty,
        unit_price: unitPrice,
        discount: lineDiscount,
        tax_rate: taxRate,
        taxable_value: taxableValue,
        tax_amount: taxAmount,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        igst_amount: igstAmount,
        line_total: lineTotal,
        hsn_code: product.hsn_code || null
      });
    }

    const subtotal = round2(preparedItems.reduce((s, p) => s + p.unit_price * p.quantity, 0));
    const lineDiscountTotal = round2(preparedItems.reduce((s, p) => s + p.discount, 0));
    const discountTotal = round2(lineDiscountTotal + Math.min(orderDiscountNum, subtotal - lineDiscountTotal));
    const taxTotal = round2(preparedItems.reduce((s, p) => s + p.tax_amount, 0));
    const cgstTotal = round2(preparedItems.reduce((s, p) => s + p.cgst_amount, 0));
    const sgstTotal = round2(preparedItems.reduce((s, p) => s + p.sgst_amount, 0));
    const igstTotal = round2(preparedItems.reduce((s, p) => s + p.igst_amount, 0));
    const grandTotal = round2(Math.max(0, preparedItems.reduce((s, p) => s + p.line_total, 0) - Math.min(orderDiscountNum, subtotal - lineDiscountTotal)));

    // ---- Execute atomically ----
    const invoiceNo = nextInvoiceNumber(db, shopId);
    let invoiceId = null;

    const tx = db.transaction(() => {
      // Register a new walk-in customer inside the same atomic checkout
      if (newCustomerData) {
        const reg = db.prepare(`
          INSERT INTO customers (shop_id, branch_id, name, mobile)
          VALUES (?, ?, ?, ?)
        `).run(shopId, branch.id, newCustomerData.name, newCustomerData.mobile);
        customerRecord = db.prepare('SELECT * FROM customers WHERE id = ?').get(reg.lastInsertRowid);
      }

      const result = db.prepare(`
        INSERT INTO invoices (
          shop_id, branch_id, invoice_no, customer_id, customer_name, customer_mobile,
          subtotal, discount_total, tax_total, grand_total, tax_inclusive,
          payment_method, payment_status, notes, created_by,
          supply_type, cgst_total, sgst_total, igst_total, branch_gstin, place_of_supply
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId,
        branch.id,
        invoiceNo,
        customerRecord ? customerRecord.id : null,
        customerRecord ? customerRecord.name : null,
        customerRecord ? customerRecord.mobile : null,
        subtotal,
        discountTotal,
        taxTotal,
        grandTotal,
        taxInclusive ? 1 : 0,
        method,
        notes ? String(notes).trim() : null,
        req.user.id,
        supplyType,
        cgstTotal,
        sgstTotal,
        igstTotal,
        branch.gstin || null,
        branch.state || (branch.state_code ? `State code ${branch.state_code}` : null)
      );
      invoiceId = result.lastInsertRowid;

      for (const line of preparedItems) {
        // FEFO deduction at the sale location with recorded allocations so
        // voids can restock exactly
        const batches = db.prepare(`
          SELECT id, current_quantity FROM batches
          WHERE product_id = ? AND shop_id = ? AND current_quantity > 0
            AND (location_id = ? OR location_id IS NULL)
            AND (expiry_date IS NULL OR date(expiry_date) >= date('now'))
          ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC, created_at ASC
        `).all(line.product_id, shopId, line.location_id);

        let remaining = line.quantity;
        const allocations = [];
        for (const batch of batches) {
          if (remaining <= 0) break;
          const take = Math.min(Number(batch.current_quantity), remaining);
          db.prepare('UPDATE batches SET current_quantity = current_quantity - ? WHERE id = ?')
            .run(take, batch.id);
          allocations.push({ batchId: batch.id, quantity: take });
          remaining -= take;
        }
        if (remaining > 0) {
          // Batch rows may be missing for legacy stock; deduct without batch mapping
          allocations.push({ batchId: null, quantity: remaining });
        }

        db.prepare(`
          INSERT INTO invoice_items (
            invoice_id, shop_id, product_id, product_name, product_code, brand, variant,
            unit_price, quantity, discount, tax_rate, taxable_value, tax_amount,
            line_total, location_id, batch_allocations, hsn_code,
            cgst_amount, sgst_amount, igst_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          invoiceId,
          shopId,
          line.product_id,
          line.product.name,
          line.product.product_code,
          line.product.brand,
          line.product.variant,
          line.unit_price,
          line.quantity,
          line.discount,
          line.tax_rate,
          line.taxable_value,
          line.tax_amount,
          line.line_total,
          line.location_id,
          JSON.stringify(allocations),
          line.hsn_code,
          line.cgst_amount,
          line.sgst_amount,
          line.igst_amount
        );

        // Deduct from the branch/location inventory
        db.prepare(`
          UPDATE inventory_levels
          SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
          WHERE shop_id = ? AND product_id = ? AND location_id = ?
        `).run(line.quantity, shopId, line.product_id, line.location_id);

        // Ledger entry: reference the invoice so existing reports/analytics see it
        db.prepare(`
          INSERT INTO stock_transactions (
            shop_id, transaction_type, product_id, batch_id, from_location_id,
            quantity, unit_price, total_value, reference_no, reason, user_id
          ) VALUES (?, 'STOCK_OUT', ?, NULL, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          shopId,
          line.product_id,
          line.location_id,
          line.quantity,
          line.unit_price,
          round2(line.unit_price * line.quantity),
          invoiceNo,
          `POS sale (${method}) - ${line.product.name}`,
          req.user.id
        );
      }
    });
    tx();

    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
    const savedItems = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoiceId);

    res.status(201).json({
      message: `Sale completed. Invoice ${invoiceNo} created`,
      invoice,
      items: savedItems,
      customer: customerRecord || null
    });
  } catch (err) {
    console.error('Create invoice error:', err);
    res.status(500).json({ error: 'Failed to complete the sale. The transaction was rolled back.' });
  }
});

export default router;
