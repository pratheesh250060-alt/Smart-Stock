import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranch } from '../middleware/auth.js';

const router = express.Router();

// List branches for the current shop
router.get('/', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const includeInactive = req.query.includeInactive === 'true';
    const branches = db.prepare(`
      SELECT b.*,
        (SELECT COUNT(*) FROM customers c WHERE c.branch_id = b.id AND c.is_active = 1) AS customer_count,
        (SELECT COUNT(*) FROM invoices i WHERE i.branch_id = b.id AND i.is_voided = 0) AS invoice_count,
        (SELECT COALESCE(SUM(i.grand_total), 0) FROM invoices i
          WHERE i.branch_id = b.id AND i.is_voided = 0) AS total_sales
      FROM branches b
      WHERE b.shop_id = ? ${includeInactive ? '' : 'AND b.is_active = 1'}
      ORDER BY b.created_at ASC
    `).all(shopId);
    res.json({ branches });
  } catch (err) {
    console.error('List branches error:', err);
    res.status(500).json({ error: 'Failed to fetch branches' });
  }
});

// Create a branch
router.post('/', authenticateToken, requireShopAccess('change_settings'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { name, code, address, phone } = req.body;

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
      INSERT INTO branches (shop_id, name, code, address, phone)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      shopId,
      cleanName,
      code ? String(code).trim().toUpperCase() : null,
      address ? String(address).trim() : null,
      phone ? String(phone).trim() : null
    );

    const branch = db.prepare('SELECT * FROM branches WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Branch created successfully', branch });
  } catch (err) {
    console.error('Create branch error:', err);
    res.status(500).json({ error: 'Failed to create branch' });
  }
});

// Update a branch
router.put('/:id', authenticateToken, requireShopAccess('change_settings'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const branch = db.prepare('SELECT * FROM branches WHERE id = ? AND shop_id = ?').get(req.params.id, shopId);
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found' });
    }

    const { name, code, address, phone, isActive } = req.body;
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
      SET name = ?, code = ?, address = ?, phone = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND shop_id = ?
    `).run(
      cleanName,
      code !== undefined ? (code ? String(code).trim().toUpperCase() : null) : branch.code,
      address !== undefined ? (address ? String(address).trim() : null) : branch.address,
      phone !== undefined ? (phone ? String(phone).trim() : null) : branch.phone,
      isActive !== undefined ? (isActive ? 1 : 0) : branch.is_active,
      branch.id,
      shopId
    );

    const updated = db.prepare('SELECT * FROM branches WHERE id = ?').get(branch.id);
    res.json({ message: 'Branch updated successfully', branch: updated });
  } catch (err) {
    console.error('Update branch error:', err);
    res.status(500).json({ error: 'Failed to update branch' });
  }
});

// Delete a branch (only when it has no customers or invoices; otherwise archive)
router.delete('/:id', authenticateToken, requireShopAccess('change_settings'), (req, res) => {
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
router.get('/resolve', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const branch = resolveBranch(req);
    res.json({ branch });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || 'Failed to resolve branch' });
  }
});

export default router;
