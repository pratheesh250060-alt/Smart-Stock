import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranch, resolveBranchFilter } from '../middleware/auth.js';
import { nextPurchaseNumber } from '../utils/numbering.js';

const router = express.Router();

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function resolveSupplyType(branch, supplier) {
  const branchState = String(branch.state_code || (branch.gstin ? branch.gstin.substring(0, 2) : '') || '').trim();
  const supplierState = String(supplier?.state_code || (supplier?.gstin ? supplier.gstin.substring(0, 2) : '') || '').trim();
  if (branchState && supplierState && branchState !== supplierState) return 'INTER';
  return 'INTRA';
}

// Split tax into components. Purchase tax is always exclusive (input tax credit).
function splitTax(taxableValue, rate, supplyType) {
  const tax = round2(taxableValue * rate / 100);
  if (supplyType === 'INTER') {
    return { cgst: 0, sgst: 0, igst: tax, total: tax };
  }
  const cgst = round2(tax / 2);
  return { cgst, sgst: round2(tax - cgst), igst: 0, total: tax };
}

// List purchases (filters: supplier, branch, date range, search)
router.get('/', authenticateToken, requireShopAccess('inventory:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { supplierId, branchId, startDate, endDate, search, includeVoided } = req.query;
    const scopedBranchId = resolveBranchFilter(req, branchId);

    let query = `
      SELECT p.*, b.name AS branch_name, b.state_code AS branch_state_code,
        (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS item_count,
        (SELECT COALESCE(SUM(pi.quantity), 0) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS total_units
      FROM purchases p
      LEFT JOIN branches b ON p.branch_id = b.id
      WHERE p.shop_id = ?
    `;
    const params = [shopId];

    if (includeVoided !== 'true') query += ' AND p.is_voided = 0';
    if (supplierId) { query += ' AND p.supplier_id = ?'; params.push(supplierId); }
    if (scopedBranchId) { query += ' AND p.branch_id = ?'; params.push(scopedBranchId); }
    if (startDate) { query += ' AND date(p.created_at) >= date(?)'; params.push(startDate); }
    if (endDate) { query += ' AND date(p.created_at) <= date(?)'; params.push(endDate); }
    if (search) {
      query += ' AND (p.purchase_no LIKE ? OR p.supplier_invoice_no LIKE ? OR p.supplier_name LIKE ?)';
      const term = `%${String(search).trim()}%`;
      params.push(term, term, term);
    }

    query += ' ORDER BY p.created_at DESC LIMIT 200';

    const purchases = db.prepare(query).all(...params);
    const summary = db.prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(grand_total), 0) AS total,
        COALESCE(SUM(cgst_total), 0) AS cgst, COALESCE(SUM(sgst_total), 0) AS sgst,
        COALESCE(SUM(igst_total), 0) AS igst
      FROM purchases WHERE shop_id = ? AND is_voided = 0
      ${startDate ? 'AND date(created_at) >= date(?)' : ''}
      ${endDate ? 'AND date(created_at) <= date(?)' : ''}
      ${scopedBranchId ? 'AND branch_id = ?' : ''}
    `).get(...[shopId, ...(startDate ? [startDate] : []), ...(endDate ? [endDate] : []), ...(scopedBranchId ? [scopedBranchId] : [])]);

    res.json({
      purchases,
      summary: {
        count: Number(summary.count || 0),
        total: round2(summary.total || 0),
        cgst: round2(summary.cgst || 0),
        sgst: round2(summary.sgst || 0),
        igst: round2(summary.igst || 0)
      }
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('List purchases error:', err);
    res.status(500).json({ error: 'Failed to fetch purchases' });
  }
});

// Purchase detail with items
router.get('/:id', authenticateToken, requireShopAccess('inventory:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const purchase = db.prepare(`
      SELECT p.*, b.name AS branch_name, b.gstin AS branch_gstin, b.state_code AS branch_state_code,
        u.full_name AS created_by_name
      FROM purchases p
      LEFT JOIN branches b ON p.branch_id = b.id
      LEFT JOIN users u ON p.created_by = u.id
      WHERE p.id = ? AND p.shop_id = ?
    `).get(req.params.id, shopId);
    if (!purchase) {
      return res.status(404).json({ error: 'Purchase not found' });
    }
    if (req.userBranchId && Number(purchase.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this branch' });
    }

    const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ? ORDER BY id ASC').all(purchase.id);
    const supplier = purchase.supplier_id
      ? db.prepare('SELECT id, supplier_code, name, company_name, gstin, mobile, state, state_code, gst_registration_type FROM suppliers WHERE id = ?').get(purchase.supplier_id)
      : null;

    res.json({ purchase, items, supplier });
  } catch (err) {
    console.error('Purchase detail error:', err);
    res.status(500).json({ error: 'Failed to fetch purchase' });
  }
});

// Create a purchase. Supplier invoice, GST breakdown and (optionally) stock
// receipt happen inside one atomic transaction; any failure rolls back all.
router.post('/', authenticateToken, requireShopAccess('inventory:add'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const branch = resolveBranch(req);
    const {
      supplierId,
      supplierInvoiceNo,
      supplierInvoiceDate,
      items,
      notes,
      receiveStock = true
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one purchased product is required' });
    }

    let supplier = null;
    if (supplierId) {
      supplier = db.prepare(
        'SELECT * FROM suppliers WHERE id = ? AND shop_id = ? AND status = \'ACTIVE\''
      ).get(supplierId, shopId);
      if (!supplier) {
        return res.status(404).json({ error: 'Supplier not found in this shop' });
      }
      if (supplier.gst_registration_type === 'UNREGISTERED' && !supplier.gstin && !supplier.name) {
        return res.status(400).json({ error: 'Supplier profile is incomplete' });
      }
    }

    // ---- Pre-validate items and compute GST breakdown server-side ----
    const preparedItems = [];
    for (const item of items) {
      const productId = item.productId || item.product_id;
      const qty = Number(item.quantity);
      const unitCost = round2(Number(item.unitCost ?? item.unit_cost ?? 0));
      if (!productId || !Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Every purchase line needs a product and a positive quantity' });
      }
      if (unitCost < 0) {
        return res.status(400).json({ error: 'Unit cost cannot be negative' });
      }

      const product = db.prepare(
        'SELECT * FROM products WHERE id = ? AND shop_id = ? AND is_active = 1'
      ).get(productId, shopId);
      if (!product) {
        return res.status(404).json({ error: `Product ${productId} not found` });
      }

      const locId = item.locationId || item.location_id || product.default_location_id
        || db.prepare('SELECT id FROM locations WHERE shop_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1').get(shopId)?.id;
      if (!locId) {
        return res.status(400).json({ error: `No storage location available for "${product.name}"` });
      }

      const lineDiscount = round2(Math.max(0, Number(item.discount) || 0));
      const gross = round2(unitCost * qty);
      const taxable = round2(Math.max(0, gross - lineDiscount));
      if (lineDiscount > gross) {
        return res.status(400).json({ error: `Line discount for "${product.name}" cannot exceed the line amount` });
      }

      // HSN + GST rate: item override > product master. Rates are configurable
      // per product (0 / 0.25 / 1.5 / 3 / 5 / 12 / 18 / 28 / 40 ... custom).
      const hsn = item.hsnCode !== undefined ? (item.hsnCode ? String(item.hsnCode).trim() : null) : product.hsn_code;
      const rateInput = item.gstRate !== undefined && item.gstRate !== null && item.gstRate !== ''
        ? Number(item.gstRate)
        : Number(product.gst_rate ?? 0);
      if (!Number.isFinite(rateInput) || rateInput < 0 || rateInput > 100) {
        return res.status(400).json({ error: `GST rate for "${product.name}" must be between 0 and 100` });
      }

      const supplyType = resolveSupplyType(branch, supplier);
      const tax = splitTax(taxable, rateInput, supplyType);

      preparedItems.push({
        product_id: product.id,
        product_name: product.name,
        hsn_code: hsn,
        quantity: qty,
        unit_cost: unitCost,
        discount: lineDiscount,
        gst_rate: rateInput,
        taxable_value: taxable,
        cgst_amount: tax.cgst,
        sgst_amount: tax.sgst,
        igst_amount: tax.igst,
        line_total: round2(taxable + tax.total),
        location_id: locId,
        batch_number: item.batchNumber ? String(item.batchNumber).trim() : null,
        expiry_date: item.expiryDate || null,
        supply_type: supplyType
      });
    }

    const supplyType = preparedItems[0].supply_type;
    const subtotal = round2(preparedItems.reduce((s, p) => s + p.unit_cost * p.quantity, 0));
    const discountTotal = round2(preparedItems.reduce((s, p) => s + p.discount, 0));
    const cgstTotal = round2(preparedItems.reduce((s, p) => s + p.cgst_amount, 0));
    const sgstTotal = round2(preparedItems.reduce((s, p) => s + p.sgst_amount, 0));
    const igstTotal = round2(preparedItems.reduce((s, p) => s + p.igst_amount, 0));
    const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
    const grandTotal = round2(subtotal - discountTotal + taxTotal);

    const purchaseNo = nextPurchaseNumber(db, shopId);
    let purchaseId = null;

    const tx = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO purchases (
          shop_id, branch_id, purchase_no, supplier_id, supplier_name, supplier_gstin,
          supplier_invoice_no, supplier_invoice_date, supply_type,
          subtotal, discount_total, tax_total, cgst_total, sgst_total, igst_total,
          grand_total, payment_status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, branch.id, purchaseNo,
        supplier ? supplier.id : null,
        supplier ? supplier.name : null,
        supplier ? supplier.gstin : null,
        supplierInvoiceNo ? String(supplierInvoiceNo).trim() : null,
        supplierInvoiceDate || null,
        supplyType,
        subtotal, discountTotal, taxTotal, cgstTotal, sgstTotal, igstTotal,
        grandTotal, 'UNPAID',
        notes ? String(notes).trim() : null,
        req.user.id
      );
      purchaseId = result.lastInsertRowid;

      for (const line of preparedItems) {
        let batchAllocations = [];
        if (receiveStock) {
          // Stock receipt: create batch, raise inventory, record ledger entry
          const batchNo = (line.batch_number || `BAT-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`).toUpperCase();
          const isExpired = line.expiry_date && new Date(line.expiry_date) < new Date();
          const batchResult = db.prepare(`
            INSERT INTO batches (
              shop_id, product_id, batch_number, initial_quantity, current_quantity,
              purchase_price, mfg_date, expiry_date, location_id, status
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
          `).run(
            shopId, line.product_id, batchNo, line.quantity, line.quantity,
            line.unit_cost, line.expiry_date, line.location_id,
            isExpired ? 'EXPIRED' : 'ACTIVE'
          );
          batchAllocations = [{ batchId: batchResult.lastInsertRowid, quantity: line.quantity }];

          db.prepare(`
            INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET
              quantity = quantity + excluded.quantity,
              updated_at = CURRENT_TIMESTAMP
          `).run(shopId, line.product_id, line.location_id, line.quantity);

          db.prepare(`
            INSERT INTO stock_transactions (
              shop_id, transaction_type, product_id, batch_id, to_location_id,
              quantity, unit_price, total_value, reference_no, reason, user_id
            ) VALUES (?, 'STOCK_IN', ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            shopId, line.product_id, batchAllocations[0].batchId, line.location_id,
            line.quantity, line.unit_cost, round2(line.unit_cost * line.quantity),
            purchaseNo, `Purchase from ${supplier ? supplier.name : 'direct supplier'} (${supplierInvoiceNo || 'no invoice ref'})`,
            req.user.id
          );
        }

        db.prepare(`
          INSERT INTO purchase_items (
            purchase_id, shop_id, product_id, product_name, hsn_code,
            quantity, unit_cost, discount, gst_rate, taxable_value,
            cgst_amount, sgst_amount, igst_amount, line_total, location_id, batch_allocations
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          purchaseId, shopId, line.product_id, line.product_name, line.hsn_code,
          line.quantity, line.unit_cost, line.discount, line.gst_rate, line.taxable_value,
          line.cgst_amount, line.sgst_amount, line.igst_amount, line.line_total,
          line.location_id, JSON.stringify(batchAllocations)
        );
      }
    });
    tx();

    const purchase = db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchaseId);
    const savedItems = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(purchaseId);

    res.status(201).json({
      message: `Purchase ${purchaseNo} recorded${receiveStock ? ' and stock received' : ''}`,
      purchase,
      items: savedItems
    });
  } catch (err) {
    console.error('Create purchase error:', err);
    res.status(500).json({ error: 'Failed to record the purchase. The transaction was rolled back.' });
  }
});

// Void a purchase: reverses received stock and records RETURN ledger entries
// inside one transaction. The purchase record itself is never deleted.
router.post('/:id/void', authenticateToken, requireShopAccess('inventory:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ error: 'A reason is required to void a purchase' });
    }

    const purchase = db.prepare(
      'SELECT * FROM purchases WHERE id = ? AND shop_id = ?'
    ).get(req.params.id, shopId);
    if (!purchase) {
      return res.status(404).json({ error: 'Purchase not found' });
    }
    if (req.userBranchId && Number(purchase.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this branch' });
    }
    if (purchase.is_voided) {
      return res.status(400).json({ error: 'This purchase is already voided' });
    }

    const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(purchase.id);

    const tx = db.transaction(() => {
      for (const item of items) {
        if (!item.product_id) continue;

        let allocations = [];
        try { allocations = JSON.parse(item.batch_allocations || '[]'); } catch (e) { allocations = []; }

        const locId = item.location_id;
        if (locId) {
          db.prepare(`
            UPDATE inventory_levels
            SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
            WHERE shop_id = ? AND product_id = ? AND location_id = ?
          `).run(item.quantity, shopId, item.product_id, locId);
        }

        for (const alloc of allocations) {
          if (alloc && alloc.batchId) {
            db.prepare('UPDATE batches SET current_quantity = MAX(0, current_quantity - ?) WHERE id = ?')
              .run(alloc.quantity, alloc.batchId);
          }
        }

        db.prepare(`
          INSERT INTO stock_transactions (
            shop_id, transaction_type, product_id, batch_id, from_location_id,
            quantity, unit_price, total_value, reference_no, reason, user_id
          ) VALUES (?, 'STOCK_OUT', ?, NULL, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          shopId, item.product_id, locId,
          item.quantity, item.unit_cost, round2(item.unit_cost * item.quantity),
          `VOID-${purchase.purchase_no}`,
          `Purchase ${purchase.purchase_no} voided: ${reason}`,
          req.user.id
        );
      }

      db.prepare(`
        UPDATE purchases
        SET is_voided = 1, void_reason = ?, voided_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(reason, purchase.id);
    });
    tx();

    res.json({ message: `Purchase ${purchase.purchase_no} was voided and received stock has been reversed` });
  } catch (err) {
    console.error('Void purchase error:', err);
    res.status(500).json({ error: 'Failed to void purchase' });
  }
});

export default router;
