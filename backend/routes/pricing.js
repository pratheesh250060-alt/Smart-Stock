import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// List all products with their current purchase and selling prices, plus last changed date
router.get('/', authenticateToken, requireShopAccess('change_prices'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const products = db.prepare(`
      SELECT p.id, p.product_code, p.name, p.brand, p.variant, p.sku,
        p.purchase_price, p.selling_price,
        c.name as category_name,
        (SELECT MAX(effective_date) FROM price_history WHERE product_id = p.id AND price_type = 'SELLING') as last_selling_price_change,
        (SELECT MAX(effective_date) FROM price_history WHERE product_id = p.id AND price_type = 'PURCHASE') as last_purchase_price_change
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.shop_id = ? AND p.is_active = 1
      ORDER BY p.name ASC
    `).all(shopId);

    res.json({ products });
  } catch (err) {
    console.error('Pricing list error:', err);
    res.status(500).json({ error: 'Failed to fetch pricing information' });
  }
});

// Update Product Price (Purchase or Selling) with Audit Log
router.post('/update', authenticateToken, requireShopAccess('change_prices'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { productId, priceType, newPrice, reason = 'Price revision' } = req.body;

    const price = Number(newPrice);
    if (!productId || !priceType || price < 0 || !['PURCHASE', 'SELLING'].includes(priceType)) {
      return res.status(400).json({ error: 'Product, valid price type (PURCHASE or SELLING), and valid non-negative price required' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const oldPrice = priceType === 'PURCHASE' ? product.purchase_price : product.selling_price;

    const transaction = db.transaction(() => {
      // 1. Create audit log entry in price_history
      db.prepare(`
        INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(shopId, productId, priceType, oldPrice, price, reason, req.user.id);

      // 2. Update current active price in products table
      const field = priceType === 'PURCHASE' ? 'purchase_price' : 'selling_price';
      db.prepare(`UPDATE products SET ${field} = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(price, productId);
    });

    transaction();

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);

    res.json({
      message: `${priceType} price for ${product.name} updated from ${oldPrice} to ${price}. Previous transactions preserved.`,
      product: updated
    });
  } catch (err) {
    console.error('Price update error:', err);
    res.status(500).json({ error: 'Failed to update price' });
  }
});

// Get Price History for a Product
router.get('/history/:productId', authenticateToken, requireShopAccess('change_prices'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const productId = req.params.productId;

    const history = db.prepare(`
      SELECT ph.*, u.full_name as changed_by_name
      FROM price_history ph
      LEFT JOIN users u ON ph.changed_by = u.id
      WHERE ph.shop_id = ? AND ph.product_id = ?
      ORDER BY ph.effective_date DESC
    `).all(shopId, productId);

    res.json({ history });
  } catch (err) {
    console.error('Price history error:', err);
    res.status(500).json({ error: 'Failed to fetch price history' });
  }
});

export default router;
