import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';
import { generateSystemAlerts } from '../sampleData.js';

const router = express.Router();

// Get active alerts
router.get('/', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    // First refresh alerts based on current state
    generateSystemAlerts(shopId);

    const alerts = db.prepare(`
      SELECT a.*,
        p.name as product_name, p.product_code, p.sku,
        b.batch_number, b.expiry_date,
        l.name as location_name
      FROM alerts a
      LEFT JOIN products p ON a.product_id = p.id
      LEFT JOIN batches b ON a.batch_id = b.id
      LEFT JOIN locations l ON a.location_id = l.id
      WHERE a.shop_id = ? AND a.is_resolved = 0
      ORDER BY 
        CASE a.severity WHEN 'CRITICAL' THEN 1 WHEN 'WARNING' THEN 2 ELSE 3 END,
        a.created_at DESC
    `).all(shopId);

    const counts = {
      total: alerts.length,
      lowStock: alerts.filter(a => a.type === 'LOW_STOCK').length,
      nearExpiry: alerts.filter(a => a.type === 'NEAR_EXPIRY').length,
      expired: alerts.filter(a => a.type === 'EXPIRED').length
    };

    res.json({ alerts, counts });
  } catch (err) {
    console.error('Get alerts error:', err);
    res.status(500).json({ error: 'Failed to fetch inventory alerts' });
  }
});

// Resolve / Dismiss Alert
router.put('/:id/resolve', authenticateToken, requireShopAccess('stock_in'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const alertId = req.params.id;

    db.prepare('UPDATE alerts SET is_resolved = 1 WHERE id = ? AND shop_id = ?').run(alertId, shopId);
    res.json({ message: 'Alert resolved' });
  } catch (err) {
    console.error('Resolve alert error:', err);
    res.status(500).json({ error: 'Failed to resolve alert' });
  }
});

export default router;
