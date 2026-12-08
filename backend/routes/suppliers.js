import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranchFilter } from '../middleware/auth.js';

const router = express.Router();

const GST_TYPES = ['REGULAR', 'COMPOSITION', 'UNREGISTERED'];

function nextSupplierCode(shopId) {
  const row = db.prepare(`
    SELECT COALESCE(MAX(CAST(SUBSTR(supplier_code, 5) AS INTEGER)), 1000) AS n
    FROM suppliers WHERE shop_id = ? AND supplier_code LIKE 'SUP-%'
  `).get(shopId);
  return `SUP-${Number(row.n) + 1}`;
}

function cleanText(value) {
  return value !== undefined && value !== null && String(value).trim() !== '' ? String(value).trim() : null;
}

function cleanGstin(value) {
  const v = cleanText(value);
  if (!v) return null;
  const normalized = v.toUpperCase().replace(/\s/g, '');
  if (!/^[0-9]{2}[A-Z0-9]{13}$/.test(normalized)) {
    const err = new Error('GSTIN must be a 15-character code (2-digit state code + 13 alphanumeric characters)');
    err.status = 400;
    throw err;
  }
  return normalized;
}

function parseSupplierBody(body, { forCreate }) {
  const data = {};
  if (forCreate || body.name !== undefined) {
    const name = cleanText(body.name);
    if (!name) {
      const err = new Error('Supplier name is required');
      err.status = 400;
      throw err;
    }
    data.name = name;
  }
  if (body.companyName !== undefined) data.company_name = cleanText(body.companyName);
  if (body.mobile !== undefined) {
    data.mobile = cleanText(body.mobile);
    if (data.mobile && !/^[0-9+\-\s]{7,15}$/.test(data.mobile)) {
      const err = new Error('A valid supplier mobile number is required');
      err.status = 400;
      throw err;
    }
  }
  if (body.altMobile !== undefined) {
    data.alt_mobile = cleanText(body.altMobile);
    if (data.alt_mobile && !/^[0-9+\-\s]{7,15}$/.test(data.alt_mobile)) {
      const err = new Error('A valid alternative mobile number is required');
      err.status = 400;
      throw err;
    }
  }
  if (body.email !== undefined) {
    data.email = cleanText(body.email);
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      const err = new Error('A valid email address is required');
      err.status = 400;
      throw err;
    }
  }
  if (body.address !== undefined) data.address = cleanText(body.address);
  if (body.city !== undefined) data.city = cleanText(body.city);
  if (body.state !== undefined) data.state = cleanText(body.state);
  if (body.stateCode !== undefined) {
    data.state_code = cleanText(body.stateCode);
    if (data.state_code && !/^[0-9]{1,2}$/.test(data.state_code)) {
      const err = new Error('State code must be 1-2 digits (e.g. 33 for Tamil Nadu)');
      err.status = 400;
      throw err;
    }
  }
  if (body.pinCode !== undefined) {
    data.pin_code = cleanText(body.pinCode);
    if (data.pin_code && !/^[0-9]{4,10}$/.test(data.pin_code)) {
      const err = new Error('PIN code is invalid');
      err.status = 400;
      throw err;
    }
  }
  if (body.gstRegistrationType !== undefined || forCreate) {
    const t = String(body.gstRegistrationType || (forCreate ? 'UNREGISTERED' : '')).toUpperCase();
    if (!GST_TYPES.includes(t)) {
      const err = new Error('GST registration type must be Regular, Composition or Unregistered');
      err.status = 400;
      throw err;
    }
    data.gst_registration_type = t;
  }
  if (body.gstin !== undefined) data.gstin = cleanGstin(body.gstin);
  if (body.branchId !== undefined) data.branch_id = body.branchId || null;
  if (body.notes !== undefined) data.notes = cleanText(body.notes);
  return data;
}

// List suppliers (search, filter, include archived)
router.get('/', authenticateToken, requireShopAccess('products:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { search, stateCode, gstType, branchId, includeArchived } = req.query;
    const scopedBranchId = resolveBranchFilter(req, branchId);

    let query = `
      SELECT s.*, b.name AS branch_name,
        (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id AND p.is_voided = 0) AS purchase_count,
        (SELECT COALESCE(SUM(p.grand_total), 0) FROM purchases p WHERE p.supplier_id = s.id AND p.is_voided = 0) AS total_purchased,
        (SELECT COALESCE(SUM(p.grand_total), 0) FROM purchases p WHERE p.supplier_id = s.id AND p.is_voided = 0 AND p.payment_status = 'UNPAID') AS pending_amount,
        (SELECT MAX(p.created_at) FROM purchases p WHERE p.supplier_id = s.id AND p.is_voided = 0) AS last_purchase_date
      FROM suppliers s
      LEFT JOIN branches b ON s.branch_id = b.id
      WHERE s.shop_id = ?
    `;
    const params = [shopId];

    if (includeArchived !== 'true') query += ' AND s.status = \'ACTIVE\'';
    if (scopedBranchId) { query += ' AND (s.branch_id = ? OR s.branch_id IS NULL)'; params.push(scopedBranchId); }
    if (stateCode) { query += ' AND s.state_code = ?'; params.push(String(stateCode)); }
    if (gstType) { query += ' AND s.gst_registration_type = ?'; params.push(String(gstType).toUpperCase()); }
    if (search) {
      query += ' AND (s.name LIKE ? OR s.company_name LIKE ? OR s.mobile LIKE ? OR s.gstin LIKE ? OR s.supplier_code LIKE ?)';
      const term = `%${String(search).trim()}%`;
      params.push(term, term, term, term, term);
    }

    query += ' ORDER BY s.name ASC LIMIT 500';
    res.json({ suppliers: db.prepare(query).all(...params) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('List suppliers error:', err);
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
});

// Supplier details: profile, GST info, aggregates, supplied products, purchases
router.get('/:id', authenticateToken, requireShopAccess('products:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const supplier = db.prepare(`
      SELECT s.*, b.name AS branch_name FROM suppliers s
      LEFT JOIN branches b ON s.branch_id = b.id
      WHERE s.id = ? AND s.shop_id = ?
    `).get(req.params.id, shopId);
    if (!supplier) {
      return res.status(404).json({ error: 'Supplier not found' });
    }

    const summary = db.prepare(`
      SELECT COUNT(*) AS purchase_count,
        COALESCE(SUM(grand_total), 0) AS total_purchased,
        COALESCE(SUM(CASE WHEN payment_status = 'UNPAID' AND is_voided = 0 THEN grand_total ELSE 0 END), 0) AS pending_amount,
        MAX(CASE WHEN is_voided = 0 THEN created_at END) AS last_purchase_date
      FROM purchases WHERE supplier_id = ?
    `).get(supplier.id);

    const products = db.prepare(`
      SELECT pi.product_id, pi.product_name, MAX(pi.hsn_code) AS hsn_code,
        COUNT(*) AS times_purchased, SUM(pi.quantity) AS total_quantity,
        AVG(pi.unit_cost) AS last_unit_cost
      FROM purchase_items pi
      JOIN purchases p ON pi.purchase_id = p.id
      WHERE p.supplier_id = ? AND p.shop_id = ? AND p.is_voided = 0 AND pi.product_id IS NOT NULL
      GROUP BY pi.product_id
      ORDER BY times_purchased DESC
      LIMIT 100
    `).all(supplier.id, shopId);

    const purchases = db.prepare(`
      SELECT id, purchase_no, supplier_invoice_no, supplier_invoice_date, supply_type,
        subtotal, tax_total, cgst_total, sgst_total, igst_total, grand_total,
        payment_status, is_voided, created_at
      FROM purchases
      WHERE supplier_id = ? AND shop_id = ?
      ORDER BY created_at DESC
      LIMIT 100
    `).all(supplier.id, shopId);

    res.json({
      supplier,
      summary: {
        purchaseCount: Number(summary.purchase_count || 0),
        totalPurchased: Number(summary.total_purchased || 0),
        pendingAmount: Number(summary.pending_amount || 0),
        lastPurchaseDate: summary.last_purchase_date || null
      },
      products,
      purchases
    });
  } catch (err) {
    console.error('Supplier details error:', err);
    res.status(500).json({ error: 'Failed to fetch supplier details' });
  }
});

// Create supplier
router.post('/', authenticateToken, requireShopAccess('products:add'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const data = parseSupplierBody(req.body, { forCreate: true });

    if (data.gst_registration_type !== 'UNREGISTERED' && data.gstin && !data.state_code) {
      const stateCodeFromGstin = data.gstin.substring(0, 2);
      data.state_code = data.state_code || stateCodeFromGstin;
    }

    if (data.branch_id && !db.prepare('SELECT id FROM branches WHERE id = ? AND shop_id = ?').get(data.branch_id, shopId)) {
      return res.status(400).json({ error: 'Selected branch does not belong to this shop' });
    }

    if (data.gstin) {
      const existing = db.prepare(
        'SELECT id, name FROM suppliers WHERE shop_id = ? AND gstin = ? AND status <> \'ARCHIVED\''
      ).get(shopId, data.gstin);
      if (existing) {
        return res.status(409).json({ error: `GSTIN ${data.gstin} is already registered for supplier "${existing.name}"` });
      }
    }

    if (data.name && data.mobile) {
      const existing = db.prepare(
        'SELECT id, supplier_code, name FROM suppliers WHERE shop_id = ? AND name = ? COLLATE NOCASE AND mobile = ? AND status <> \'ARCHIVED\''
      ).get(shopId, data.name, data.mobile);
      if (existing) {
        return res.status(409).json({ error: `Supplier "${existing.name}" with mobile ${data.mobile} already exists (code ${existing.supplier_code})` });
      }
    }

    const supplierCode = nextSupplierCode(shopId);
    const result = db.prepare(`
      INSERT INTO suppliers (
        supplier_code, shop_id, branch_id, name, company_name, gstin, mobile, alt_mobile,
        email, address, city, state, state_code, pin_code, gst_registration_type, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      supplierCode, shopId, data.branch_id || null, data.name,
      data.company_name || null, data.gstin || null, data.mobile || null, data.alt_mobile || null,
      data.email || null, data.address || null, data.city || null, data.state || null,
      data.state_code || null, data.pin_code || null, data.gst_registration_type, data.notes || null
    );

    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Supplier added successfully', supplier });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Create supplier error:', err);
    res.status(500).json({ error: 'Failed to create supplier' });
  }
});

// Update supplier
router.put('/:id', authenticateToken, requireShopAccess('products:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const supplier = db.prepare(
      'SELECT * FROM suppliers WHERE id = ? AND shop_id = ? AND status = \'ACTIVE\''
    ).get(req.params.id, shopId);
    if (!supplier) {
      return res.status(404).json({ error: 'Supplier not found' });
    }

    const data = parseSupplierBody(req.body, { forCreate: false });

    if (data.branch_id && !db.prepare('SELECT id FROM branches WHERE id = ? AND shop_id = ?').get(data.branch_id, shopId)) {
      return res.status(400).json({ error: 'Selected branch does not belong to this shop' });
    }

    const nextGstin = data.gstin !== undefined ? data.gstin : supplier.gstin;
    if (nextGstin && nextGstin !== supplier.gstin) {
      const existing = db.prepare(
        'SELECT id, name FROM suppliers WHERE shop_id = ? AND gstin = ? AND id <> ? AND status <> \'ARCHIVED\''
      ).get(shopId, nextGstin, supplier.id);
      if (existing) {
        return res.status(409).json({ error: `GSTIN ${nextGstin} is already registered for supplier "${existing.name}"` });
      }
    }

    const nextName = data.name !== undefined ? data.name : supplier.name;
    const nextMobile = data.mobile !== undefined ? data.mobile : supplier.mobile;
    if (nextName && nextMobile && (nextName !== supplier.name || nextMobile !== supplier.mobile)) {
      const existing = db.prepare(
        'SELECT id FROM suppliers WHERE shop_id = ? AND name = ? COLLATE NOCASE AND mobile = ? AND id <> ? AND status <> \'ARCHIVED\''
      ).get(shopId, nextName, nextMobile, supplier.id);
      if (existing) {
        return res.status(409).json({ error: `Supplier "${nextName}" with mobile ${nextMobile} already exists` });
      }
    }

    db.prepare(`
      UPDATE suppliers SET
        name = ?, company_name = ?, gstin = ?, mobile = ?, alt_mobile = ?, email = ?,
        address = ?, city = ?, state = ?, state_code = ?, pin_code = ?,
        gst_registration_type = ?, branch_id = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND shop_id = ?
    `).run(
      nextName,
      data.company_name !== undefined ? data.company_name : supplier.company_name,
      nextGstin,
      nextMobile,
      data.alt_mobile !== undefined ? data.alt_mobile : supplier.alt_mobile,
      data.email !== undefined ? data.email : supplier.email,
      data.address !== undefined ? data.address : supplier.address,
      data.city !== undefined ? data.city : supplier.city,
      data.state !== undefined ? data.state : supplier.state,
      data.state_code !== undefined ? data.state_code : supplier.state_code,
      data.pin_code !== undefined ? data.pin_code : supplier.pin_code,
      data.gst_registration_type !== undefined ? data.gst_registration_type : supplier.gst_registration_type,
      data.branch_id !== undefined ? data.branch_id : supplier.branch_id,
      data.notes !== undefined ? data.notes : supplier.notes,
      supplier.id,
      shopId
    );

    const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplier.id);
    res.json({ message: 'Supplier updated successfully', supplier: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Update supplier error:', err);
    res.status(500).json({ error: 'Failed to update supplier' });
  }
});

// Archive/delete supplier. Suppliers with purchase history are archived so
// purchase and accounting records stay intact; invoices are never touched.
router.delete('/:id', authenticateToken, requireShopAccess('products:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const supplier = db.prepare(
      'SELECT * FROM suppliers WHERE id = ? AND shop_id = ? AND status = \'ACTIVE\''
    ).get(req.params.id, shopId);
    if (!supplier) {
      return res.status(404).json({ error: 'Supplier not found' });
    }

    const purchaseCount = db.prepare(
      'SELECT COUNT(*) AS c FROM purchases WHERE supplier_id = ?'
    ).get(supplier.id).c;

    const tx = db.transaction(() => {
      if (purchaseCount > 0) {
        db.prepare('UPDATE suppliers SET status = \'ARCHIVED\', updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(supplier.id);
      } else {
        db.prepare('DELETE FROM suppliers WHERE id = ? AND shop_id = ?').run(supplier.id, shopId);
      }
    });
    tx();

    res.json({
      message: purchaseCount > 0
        ? `"${supplier.name}" was archived. Purchase history and accounting records are preserved.`
        : `"${supplier.name}" was permanently deleted`,
      mode: purchaseCount > 0 ? 'ARCHIVED' : 'DELETED'
    });
  } catch (err) {
    console.error('Delete supplier error:', err);
    res.status(500).json({ error: 'Failed to delete supplier' });
  }
});

export default router;
