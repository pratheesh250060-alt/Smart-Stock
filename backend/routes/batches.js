import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// List all batches for the shop with days-to-expiry calculation
router.get('/', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { status, expiringWithinDays } = req.query;

    let query = `
      SELECT b.*,
        p.name as product_name, p.product_code, p.sku, p.selling_price,
        l.name as location_name, l.code as location_code,
        ROUND(julianday(b.expiry_date) - julianday('now')) as days_until_expiry
      FROM batches b
      JOIN products p ON b.product_id = p.id
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.shop_id = ?
    `;
    const params = [shopId];

    if (status) {
      query += ` AND b.status = ?`;
      params.push(status);
    }

    if (expiringWithinDays) {
      query += ` AND b.expiry_date IS NOT NULL AND julianday(b.expiry_date) - julianday('now') <= ?`;
      params.push(Number(expiringWithinDays));
    }

    query += ` ORDER BY b.expiry_date ASC, b.created_at DESC`;

    const batches = db.prepare(query).all(...params);

    res.json({ batches });
  } catch (err) {
    console.error('List batches error:', err);
    res.status(500).json({ error: 'Failed to fetch batches' });
  }
});

// Step 8C: Batch QR Code lookup details
router.get('/:id/qr-details', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const batchId = req.params.id;
    const shopId = req.shop.id;

    const batch = db.prepare(`
      SELECT b.*,
        p.name as product_name, p.product_code, p.sku, p.selling_price,
        l.name as location_name, l.code as location_code,
        ROUND(julianday(b.expiry_date) - julianday('now')) as days_until_expiry
      FROM batches b
      JOIN products p ON b.product_id = p.id
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.id = ? AND b.shop_id = ?
    `).get(batchId, shopId);

    if (!batch) {
      return res.status(404).json({ error: 'Batch not found' });
    }

    // Recent stock movements for this batch
    const movements = db.prepare(`
      SELECT t.*, u.full_name as user_name
      FROM stock_transactions t
      LEFT JOIN users u ON t.user_id = u.id
      WHERE t.batch_id = ?
      ORDER BY t.created_at DESC LIMIT 10
    `).all(batchId);

    res.json({ batch, movements });
  } catch (err) {
    console.error('Batch QR details error:', err);
    res.status(500).json({ error: 'Failed to fetch batch QR details' });
  }
});

export default router;
