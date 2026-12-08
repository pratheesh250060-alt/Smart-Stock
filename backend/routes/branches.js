import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranch } from '../middleware/auth.js';

const router = express.Router();

const GST_TYPES = ['REGULAR', 'COMPOSITION', 'UNREGISTERED'];

function cleanBranchGst(body) {
  const out = {};
  if (body.legalName !== undefined) out.legal_name = body.legalName ? String(body.legalName).trim() : null;
  if (body.gstin !== undefined) {
    if (body.gstin) {
      const normalized = String(body.gstin).toUpperCase().replace(/\s/g, '');
      if (!/^[0-9]{2}[A-Z0-9]{13}$/.test(normalized)) {
        const err = new Error('GSTIN must be a 15-character code (2-digit state code + 13 alphanumeric characters)');
        err.status = 400;
        throw err;
      }
      out.gstin = normalized;
    } else {
      out.gstin = null;
    }
  }
  if (body.state !== undefined) out.state = body.state ? String(body.state).trim() : null;
  if (body.stateCode !== undefined) {
    if (body.stateCode) {
      const sc = String(body.stateCode).trim();
      if (!/^[0-9]{1,2}$/.test(sc)) {
        const err = new Error('State code must be 1-2 digits (e.g. 33 for Tamil Nadu)');
        err.status = 400;
        throw err;
      }
      out.state_code = sc;
    } else {
      out.state_code = null;
    }
  }
  if (body.registeredAddress !== undefined) out.registered_address = body.registeredAddress ? String(body.registeredAddress).trim() : null;
  if (body.gstRegistrationType !== undefined) {
    const t = String(body.gstRegistrationType || '').toUpperCase();
    if (t && !GST_TYPES.includes(t)) {
      const err = new Error('GST registration type must be Regular, Composition or Unregistered');
      err.status = 400;
      throw err;
    }
    out.gst_registration_type = t || null;
  }
  return out;
}

// List branches for the current shop
router.get('/', authenticateToken, requireShopAccess(), (req, res) => {
  try {
    const shopId = req.shop.id;
    const includeInactive = req.query.includeInactive === 'true';
    const params = [shopId];
    let branchFilter = '';
    if (req.userBranchId) {
      branchFilter = 'AND b.id = ?';
      params.push(req.userBranchId);
    }
    const branches = db.prepare(`
      SELECT b.*,
        (SELECT COUNT(*) FROM customers c WHERE c.branch_id = b.id AND c.is_active = 1) AS customer_count,
        (SELECT COUNT(*) FROM invoices i WHERE i.branch_id = b.id AND i.is_voided = 0) AS invoice_count,
        (SELECT COALESCE(SUM(i.grand_total), 0) FROM invoices i
          WHERE i.branch_id = b.id AND i.is_voided = 0) AS total_sales
      FROM branches b
      WHERE b.shop_id = ? ${includeInactive ? '' : 'AND b.is_active = 1'} ${branchFilter}
      ORDER BY b.created_at ASC
    `).all(...params);
    res.json({ branches });
  } catch (err) {
    console.error('List branches error:', err);
    res.status(500).json({ error: 'Failed to fetch branches' });
  }
});

// Create a branch
router.post('/', authenticateToken, requireShopAccess('settings:add'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { name, code, address, phone } = req.body;
    const gst = cleanBranchGst(req.body);

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Branch name is required' });
    }
    const cleanName = String(name).trim();

    const existing = db.prepare(
      'SELECT id FROM branches WHERE shop_id = ? AND name = ? COLLATE NOCASE'
    ).get(shopId, cleanName);
    if (existing) {
      return res.status(409).json({ error: `A branch named "${cleanName}" already exists in this shop` });
    }

    const result = db.prepare(`
      INSERT INTO branches (shop_id, name, code, address, phone,
        legal_name, gstin, state, state_code, registered_address, gst_registration_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      shopId,
      cleanName,
      code ? String(code).trim().toUpperCase() : null,
      address ? String(address).trim() : null,
      phone ? String(phone).trim() : null,
      gst.legal_name || null,
      gst.gstin || null,
      gst.state || null,
      gst.state_code || null,
      gst.registered_address || null,
      gst.gst_registration_type || null
    );

    const branch = db.prepare('SELECT * FROM branches WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Branch created successfully', branch });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Create branch error:', err);
    res.status(500).json({ error: 'Failed to create branch' });
  }
});

// Update a branch
router.put('/:id', authenticateToken, requireShopAccess('settings:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const branch = db.prepare('SELECT * FROM branches WHERE id = ? AND shop_id = ?').get(req.params.id, shopId);
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    const { name, code, address, phone, isActive } = req.body;
    const gst = cleanBranchGst(req.body);
    if (name !== undefined && !String(name || '').trim()) {
      return res.status(400).json({ error: 'Branch name cannot be empty' });
    }
    const cleanName = name !== undefined ? String(name).trim() : branch.name;
    if (cleanName.toLowerCase() !== branch.name.toLowerCase()) {
      const existing = db.prepare(
        'SELECT id FROM branches WHERE shop_id = ? AND name = ? COLLATE NOCASE AND id <> ?'
      ).get(shopId, cleanName, branch.id);
      if (existing) {
        return res.status(409).json({ error: `A branch named "${cleanName}" already exists in this shop` });
      }
    }

    // Deactivating a branch requires it to have no open sales dependency;
    // customers and invoices are preserved either way (soft state only).
    db.prepare(`
      UPDATE branches
      SET name = ?, code = ?, address = ?, phone = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP,
        legal_name = ?, gstin = ?, state = ?, state_code = ?, registered_address = ?, gst_registration_type = ?
      WHERE id = ? AND shop_id = ?
    `).run(
      cleanName,
      code !== undefined ? (code ? String(code).trim().toUpperCase() : null) : branch.code,
      address !== undefined ? (address ? String(address).trim() : null) : branch.address,
      phone !== undefined ? (phone ? String(phone).trim() : null) : branch.phone,
      isActive !== undefined ? (isActive ? 1 : 0) : branch.is_active,
      gst.legal_name !== undefined ? gst.legal_name : branch.legal_name,
      gst.gstin !== undefined ? gst.gstin : branch.gstin,
      gst.state !== undefined ? gst.state : branch.state,
      gst.state_code !== undefined ? gst.state_code : branch.state_code,
      gst.registered_address !== undefined ? gst.registered_address : branch.registered_address,
      gst.gst_registration_type !== undefined ? gst.gst_registration_type : branch.gst_registration_type,
      branch.id,
      shopId
    );

    const updated = db.prepare('SELECT * FROM branches WHERE id = ?').get(branch.id);
    res.json({ message: 'Branch updated successfully', branch: updated });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Update branch error:', err);
    res.status(500).json({ error: 'Failed to update branch' });
  }
});

// Delete a branch (only when it has no customers or invoices; otherwise archive)
router.delete('/:id', authenticateToken, requireShopAccess('settings:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const branch = db.prepare('SELECT * FROM branches WHERE id = ? AND shop_id = ?').get(req.params.id, shopId);
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    const customerCount = db.prepare('SELECT COUNT(*) AS c FROM customers WHERE branch_id = ?').get(branch.id).c;
    const invoiceCount = db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE branch_id = ?').get(branch.id).c;

    if (customerCount > 0 || invoiceCount > 0) {
      db.prepare('UPDATE branches SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(branch.id);
      return res.json({
        message: `"${branch.name}" has customers or billing history, so it was deactivated instead of deleted. Historical records are preserved.`,
        mode: 'DEACTIVATED'
      });
    }

    db.prepare('DELETE FROM branches WHERE id = ? AND shop_id = ?').run(branch.id, shopId);
    res.json({ message: `"${branch.name}" was permanently deleted`, mode: 'DELETED' });
  } catch (err) {
    console.error('Delete branch error:', err);
    res.status(500).json({ error: 'Failed to delete branch' });
  }
});

// Resolve a single branch (used by POS preselect)
router.get('/resolve', authenticateToken, requireShopAccess(), (req, res) => {
  try {
    const branch = resolveBranch(req);
    res.json({ branch });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || 'Failed to resolve branch' });
  }
});

export default router;
