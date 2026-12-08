import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranch, resolveBranchFilter } from '../middleware/auth.js';
import { normalizeMobile } from '../utils/numbering.js';

const router = express.Router();

function parseCustomer(row) {
  return {
    ...row,
    purchase_count: row.purchase_count !== undefined ? Number(row.purchase_count) : undefined,
    total_spent: row.total_spent !== undefined ? Number(row.total_spent) : undefined
  };
}

// List customers for the current shop (branch filter optional)
router.get('/', authenticateToken, requireShopAccess('customers:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { branchId, search, includeArchived } = req.query;
    const scopedBranchId = resolveBranchFilter(req, branchId);

    let query = `
      SELECT c.*, b.name AS branch_name, b.code AS branch_code,
        (SELECT COUNT(*) FROM invoices i WHERE i.customer_id = c.id AND i.is_voided = 0) AS purchase_count,
        (SELECT COALESCE(SUM(i.grand_total), 0) FROM invoices i WHERE i.customer_id = c.id AND i.is_voided = 0) AS total_spent
      FROM customers c
      LEFT JOIN branches b ON c.branch_id = b.id
      WHERE c.shop_id = ?
    `;
    const params = [shopId];

    if (scopedBranchId) {
      query += ' AND c.branch_id = ?';
      params.push(scopedBranchId);
    }
    if (includeArchived !== 'true') {
      query += ' AND c.is_active = 1';
    }
    if (search) {
      query += ' AND (c.mobile LIKE ? OR c.name LIKE ?)';
      const term = `%${String(search).trim()}%`;
      params.push(term, term);
    }

    query += ' ORDER BY c.created_at DESC LIMIT 500';
    const customers = db.prepare(query).all(...params).map(parseCustomer);
    res.json({ customers });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('List customers error:', err);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Look up a customer by mobile number. Strict branch isolation: only the
// customer record of the requested branch can ever be returned.
router.get('/lookup', authenticateToken, requireShopAccess('customers:view'), (req, res) => {
  try {
    const branch = resolveBranch(req);
    const normalized = normalizeMobile(req.query.mobile);
    if (!normalized) {
      return res.status(400).json({ error: 'A valid mobile number is required (7-15 digits)' });
    }

    const customer = db.prepare(`
      SELECT c.*, b.name AS branch_name,
        (SELECT COUNT(*) FROM invoices i WHERE i.customer_id = c.id AND i.is_voided = 0) AS purchase_count,
        (SELECT COALESCE(SUM(i.grand_total), 0) FROM invoices i WHERE i.customer_id = c.id AND i.is_voided = 0) AS total_spent
      FROM customers c
      LEFT JOIN branches b ON c.branch_id = b.id
      WHERE c.branch_id = ? AND c.mobile = ? AND c.is_active = 1
    `).get(branch.id, normalized);

    res.json({
      found: !!customer,
      branch: { id: branch.id, name: branch.name, shop_id: branch.shop_id },
      customer: customer || null
    });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || 'Failed to look up customer' });
  }
});

// Customer purchase history (branch-specific; all queries are scoped to the
// customer's own branch so cross-branch history can never leak)
router.get('/:id/history', authenticateToken, requireShopAccess('customers:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const customer = db.prepare(
      'SELECT * FROM customers WHERE id = ? AND shop_id = ?'
    ).get(req.params.id, shopId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    if (req.userBranchId && Number(customer.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this customer\'s branch' });
    }

    const branch = db.prepare('SELECT * FROM branches WHERE id = ?').get(customer.branch_id);

    const invoices = db.prepare(`
      SELECT id, invoice_no, subtotal, discount_total, tax_total, grand_total,
        payment_method, payment_status, is_voided, created_at
      FROM invoices
      WHERE customer_id = ? AND branch_id = ? AND shop_id = ?
      ORDER BY created_at DESC
      LIMIT 200
    `).all(customer.id, customer.branch_id, shopId);

    const summary = db.prepare(`
      SELECT COUNT(*) AS purchase_count,
        COALESCE(SUM(CASE WHEN is_voided = 0 THEN grand_total ELSE 0 END), 0) AS total_spent
      FROM invoices
      WHERE customer_id = ? AND branch_id = ? AND shop_id = ? AND is_voided = 0
    `).get(customer.id, customer.branch_id, shopId);

    res.json({
      customer,
      branch: { id: branch.id, name: branch.name, code: branch.code },
      summary: {
        purchaseCount: Number(summary.purchase_count || 0),
        totalSpent: Number(summary.total_spent || 0)
      },
      invoices
    });
  } catch (err) {
    console.error('Customer history error:', err);
    res.status(500).json({ error: 'Failed to fetch purchase history' });
  }
});

// Create a customer (mobile uniqueness is per branch)
router.post('/', authenticateToken, requireShopAccess('customers:add'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const branch = resolveBranch(req);
    const { name, mobile, email, address, notes } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Customer name is required' });
    }
    const normalized = normalizeMobile(mobile);
    if (!normalized) {
      return res.status(400).json({ error: 'A valid mobile number is required (7-15 digits)' });
    }

    const existing = db.prepare(
      'SELECT id FROM customers WHERE branch_id = ? AND mobile = ? AND is_active = 1'
    ).get(branch.id, normalized);
    if (existing) {
      return res.status(409).json({ error: `Mobile ${normalized} is already registered at ${branch.name}` });
    }

    const result = db.prepare(`
      INSERT INTO customers (shop_id, branch_id, name, mobile, email, address, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      shopId,
      branch.id,
      String(name).trim(),
      normalized,
      email ? String(email).trim() : null,
      address ? String(address).trim() : null,
      notes ? String(notes).trim() : null
    );

    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ message: 'Customer added successfully', customer });
  } catch (err) {
    console.error('Create customer error:', err);
    res.status(500).json({ error: 'Failed to create customer' });
  }
});

// Update a customer
router.put('/:id', authenticateToken, requireShopAccess('customers:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const customer = db.prepare(
      'SELECT * FROM customers WHERE id = ? AND shop_id = ? AND is_active = 1'
    ).get(req.params.id, shopId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    if (req.userBranchId && Number(customer.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this customer\'s branch' });
    }

    const { name, mobile, email, address, notes } = req.body;
    if (name !== undefined && !String(name || '').trim()) {
      return res.status(400).json({ error: 'Customer name cannot be empty' });
    }

    let normalized = customer.mobile;
    if (mobile !== undefined) {
      normalized = normalizeMobile(mobile);
      if (!normalized) {
        return res.status(400).json({ error: 'A valid mobile number is required (7-15 digits)' });
      }
      if (normalized !== customer.mobile) {
        const existing = db.prepare(
          'SELECT id FROM customers WHERE branch_id = ? AND mobile = ? AND is_active = 1 AND id <> ?'
        ).get(customer.branch_id, normalized, customer.id);
        if (existing) {
          const branch = db.prepare('SELECT name FROM branches WHERE id = ?').get(customer.branch_id);
          return res.status(409).json({ error: `Mobile ${normalized} is already registered at ${branch.name}` });
        }
      }
    }

    db.prepare(`
      UPDATE customers
      SET name = ?, mobile = ?, email = ?, address = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND shop_id = ?
    `).run(
      name !== undefined ? String(name).trim() : customer.name,
      normalized,
      email !== undefined ? (email ? String(email).trim() : null) : customer.email,
      address !== undefined ? (address ? String(address).trim() : null) : customer.address,
      notes !== undefined ? (notes ? String(notes).trim() : null) : customer.notes,
      customer.id,
      shopId
    );

    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id);
    res.json({ message: 'Customer updated successfully', customer: updated });
  } catch (err) {
    console.error('Update customer error:', err);
    res.status(500).json({ error: 'Failed to update customer' });
  }
});

// Delete/archive a customer. Billing history is always preserved; the customer
// record is archived when invoices exist so invoice references stay intact.
router.delete('/:id', authenticateToken, requireShopAccess('customers:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const customer = db.prepare(
      'SELECT * FROM customers WHERE id = ? AND shop_id = ? AND is_active = 1'
    ).get(req.params.id, shopId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    if (req.userBranchId && Number(customer.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this customer\'s branch' });
    }

    const invoiceCount = db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE customer_id = ?').get(customer.id).c;

    const tx = db.transaction(() => {
      if (invoiceCount > 0) {
        db.prepare('UPDATE customers SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(customer.id);
      } else {
        db.prepare('DELETE FROM customers WHERE id = ? AND shop_id = ?').run(customer.id, shopId);
      }
    });
    tx();

    res.json({
      message: invoiceCount > 0
        ? `"${customer.name}" was archived. Purchase history is preserved and the mobile number is free for re-registration.`
        : `"${customer.name}" was permanently deleted`,
      mode: invoiceCount > 0 ? 'ARCHIVED' : 'DELETED'
    });
  } catch (err) {
    console.error('Delete customer error:', err);
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

export default router;
