import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// Step 12: Dashboard Summary KPIs
router.get('/dashboard', authenticateToken, requireShopAccess('dashboard:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const today = new Date().toISOString().split('T')[0];

    // Total active products
    const activeProducts = db.prepare('SELECT COUNT(*) as count FROM products WHERE shop_id = ? AND is_active = 1').get(shopId).count;

    // Total available stock across all products
    const totalStock = db.prepare('SELECT COALESCE(SUM(quantity), 0) as total FROM inventory_levels WHERE shop_id = ?').get(shopId).total;

    // Low stock products count
    const lowStockCount = db.prepare(`
      SELECT COUNT(*) as count FROM (
        SELECT p.id
        FROM products p
        LEFT JOIN inventory_levels i ON p.id = i.product_id
        WHERE p.shop_id = ? AND p.is_active = 1
        GROUP BY p.id
        HAVING COALESCE(SUM(i.quantity), 0) <= p.min_stock_level
      )
    `).get(shopId).count;

    // Near expiry batches count (within 30 days)
    const nearExpiryCount = db.prepare(`
      SELECT COUNT(*) as count
      FROM batches
      WHERE shop_id = ? AND current_quantity > 0 AND expiry_date IS NOT NULL
        AND julianday(expiry_date) - julianday('now') >= 0
        AND julianday(expiry_date) - julianday('now') <= 30
    `).get(shopId).count;

    // Expired batches count
    const expiredCount = db.prepare(`
      SELECT COUNT(*) as count
      FROM batches
      WHERE shop_id = ? AND current_quantity > 0 AND expiry_date IS NOT NULL
        AND julianday(expiry_date) < julianday('now')
    `).get(shopId).count;

    // Today's recorded sales / stock-out
    const todaySales = db.prepare(`
      SELECT COALESCE(SUM(total_value), 0) as total_val, COALESCE(SUM(quantity), 0) as total_qty
      FROM stock_transactions
      WHERE shop_id = ? AND transaction_type = 'STOCK_OUT'
        AND date(created_at) = ?
    `).get(shopId, today);

    // Total inventory purchase value (asset valuation)
    const inventoryValuation = db.prepare(`
      SELECT COALESCE(SUM(i.quantity * p.purchase_price), 0) as total_value
      FROM inventory_levels i
      JOIN products p ON i.product_id = p.id
      WHERE i.shop_id = ? AND i.quantity > 0
    `).get(shopId).total_value;

    // Storage locations approaching capacity (>= 80%)
    const highOccupancyLocations = db.prepare(`
      SELECT l.id, l.name, l.code, l.capacity, l.capacity_unit,
        COALESCE(SUM(i.quantity), 0) as current_occupancy,
        ROUND((COALESCE(SUM(i.quantity), 0) / l.capacity) * 100, 1) as occupancy_percentage
      FROM locations l
      LEFT JOIN inventory_levels i ON l.id = i.location_id
      WHERE l.shop_id = ? AND l.is_active = 1 AND l.capacity > 0
      GROUP BY l.id
      HAVING occupancy_percentage >= 70
      ORDER BY occupancy_percentage DESC LIMIT 5
    `).all(shopId);

    // Recent stock movements (last 7)
    const recentMovements = db.prepare(`
      SELECT t.*, p.name as product_name, p.product_code, u.full_name as user_name
      FROM stock_transactions t
      JOIN products p ON t.product_id = p.id
      LEFT JOIN users u ON t.user_id = u.id
      WHERE t.shop_id = ?
      ORDER BY t.created_at DESC LIMIT 7
    `).all(shopId);

    // Stock by Category breakdown
    const categoryBreakdown = db.prepare(`
      SELECT COALESCE(c.name, 'Uncategorized') as category_name,
        COUNT(DISTINCT p.id) as product_count,
        COALESCE(SUM(i.quantity), 0) as total_quantity,
        COALESCE(SUM(i.quantity * p.selling_price), 0) as retail_value
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN inventory_levels i ON p.id = i.product_id
      WHERE p.shop_id = ? AND p.is_active = 1
      GROUP BY c.id
      ORDER BY total_quantity DESC
    `).all(shopId);

    res.json({
      metrics: {
        activeProducts,
        totalStock,
        lowStockCount,
        nearExpiryCount,
        expiredCount,
        todaySalesValue: todaySales.total_val,
        todaySalesQuantity: todaySales.total_qty,
        inventoryPurchaseValue: inventoryValuation
      },
      highOccupancyLocations,
      recentMovements,
      categoryBreakdown
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to fetch dashboard metrics' });
  }
});

// Product-wise Stock Report
router.get('/product-stock', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const report = db.prepare(`
      SELECT p.id, p.product_code, p.name, p.brand, p.variant, p.sku, p.barcode,
        p.purchase_price, p.selling_price, p.min_stock_level,
        c.name as category_name,
        l.name as default_location,
        COALESCE(SUM(i.quantity), 0) as total_stock,
        (COALESCE(SUM(i.quantity), 0) * p.purchase_price) as total_cost_value,
        (COALESCE(SUM(i.quantity), 0) * p.selling_price) as total_retail_value,
        CASE WHEN COALESCE(SUM(i.quantity), 0) <= p.min_stock_level THEN 'LOW_STOCK' ELSE 'HEALTHY' END as stock_status
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN locations l ON p.default_location_id = l.id
      LEFT JOIN inventory_levels i ON p.id = i.product_id
      WHERE p.shop_id = ? AND p.is_active = 1
      GROUP BY p.id
      ORDER BY p.name ASC
    `).all(shopId);

    res.json({ report });
  } catch (err) {
    console.error('Product stock report error:', err);
    res.status(500).json({ error: 'Failed to generate product stock report' });
  }
});

// Location-wise Stock Report
router.get('/location-stock', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const report = db.prepare(`
      SELECT l.id, l.name, l.code, l.type, l.capacity, l.capacity_unit,
        s.name as section_name,
        COALESCE(SUM(i.quantity), 0) as current_occupancy,
        ROUND((COALESCE(SUM(i.quantity), 0) / l.capacity) * 100, 1) as occupancy_percentage,
        COUNT(DISTINCT i.product_id) as unique_product_count
      FROM locations l
      LEFT JOIN sections s ON l.section_id = s.id
      LEFT JOIN inventory_levels i ON l.id = i.location_id AND i.quantity > 0
      WHERE l.shop_id = ? AND l.is_active = 1
      GROUP BY l.id
      ORDER BY l.code ASC
    `).all(shopId);

    res.json({ report });
  } catch (err) {
    console.error('Location stock report error:', err);
    res.status(500).json({ error: 'Failed to generate location stock report' });
  }
});

// Batch-wise Stock & Expiry Report
router.get('/batch-stock', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const report = db.prepare(`
      SELECT b.*,
        p.name as product_name, p.product_code, p.sku,
        l.name as location_name, l.code as location_code,
        (b.current_quantity * b.purchase_price) as batch_valuation,
        ROUND(julianday(b.expiry_date) - julianday('now')) as days_until_expiry,
        CASE 
          WHEN b.expiry_date IS NOT NULL AND julianday(b.expiry_date) < julianday('now') THEN 'EXPIRED'
          WHEN b.expiry_date IS NOT NULL AND julianday(b.expiry_date) - julianday('now') <= 30 THEN 'NEAR_EXPIRY'
          ELSE 'VALID'
        END as expiry_status
      FROM batches b
      JOIN products p ON b.product_id = p.id
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.shop_id = ? AND b.current_quantity > 0
      ORDER BY b.expiry_date ASC, b.created_at DESC
    `).all(shopId);

    res.json({ report });
  } catch (err) {
    console.error('Batch stock report error:', err);
    res.status(500).json({ error: 'Failed to generate batch stock report' });
  }
});

// Fast vs Slow Moving Product Analytics (strictly based on actual stock-out transactions)
router.get('/velocity', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;

    // Check if any transaction exists
    const totalTransactions = db.prepare('SELECT COUNT(*) as count FROM stock_transactions WHERE shop_id = ?').get(shopId).count;

    if (totalTransactions === 0) {
      return res.json({
        hasData: false,
        message: 'No transaction history available yet. Analytics are computed strictly from real recorded movements.',
        fastMoving: [],
        slowMoving: []
      });
    }

    // Fast moving (most quantity dispatched / sold)
    const fastMoving = db.prepare(`
      SELECT p.id, p.name, p.product_code, p.sku,
        COALESCE(SUM(t.quantity), 0) as total_dispatched_units,
        COALESCE(SUM(t.total_value), 0) as total_dispatched_value,
        COUNT(t.id) as transaction_count
      FROM products p
      JOIN stock_transactions t ON p.id = t.product_id AND t.transaction_type = 'STOCK_OUT'
      WHERE p.shop_id = ?
      GROUP BY p.id
      ORDER BY total_dispatched_units DESC LIMIT 5
    `).all(shopId);

    // Slow moving (active products with least or 0 dispatches)
    const slowMoving = db.prepare(`
      SELECT p.id, p.name, p.product_code, p.sku,
        COALESCE(SUM(t.quantity), 0) as total_dispatched_units,
        (SELECT COALESCE(SUM(quantity), 0) FROM inventory_levels WHERE product_id = p.id) as current_stock
      FROM products p
      LEFT JOIN stock_transactions t ON p.id = t.product_id AND t.transaction_type = 'STOCK_OUT'
      WHERE p.shop_id = ? AND p.is_active = 1
      GROUP BY p.id
      ORDER BY total_dispatched_units ASC, current_stock DESC LIMIT 5
    `).all(shopId);

    res.json({
      hasData: true,
      fastMoving,
      slowMoving
    });
  } catch (err) {
    console.error('Velocity report error:', err);
    res.status(500).json({ error: 'Failed to generate velocity analytics' });
  }
});

export default router;
