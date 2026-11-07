import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// List Products with search, category filter, low-stock filter
router.get('/', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { categoryId, lowStockOnly, search } = req.query;

    let query = `
      SELECT p.*, 
        c.name as category_name,
        l.name as default_location_name,
        l.code as default_location_code,
        COALESCE(SUM(i.quantity), 0) as current_stock,
        (SELECT COUNT(*) FROM batches b WHERE b.product_id = p.id AND b.current_quantity > 0) as active_batches_count
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN locations l ON p.default_location_id = l.id
      LEFT JOIN inventory_levels i ON p.id = i.product_id
      WHERE p.shop_id = ? AND p.is_active = 1
    `;
    const params = [shopId];

    if (categoryId) {
      query += ` AND p.category_id = ?`;
      params.push(categoryId);
    }

    if (search) {
      query += ` AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.product_code LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    query += ` GROUP BY p.id`;

    if (lowStockOnly === 'true') {
      query += ` HAVING current_stock <= p.min_stock_level`;
    }

    query += ` ORDER BY p.name ASC`;

    const products = db.prepare(query).all(...params);

    // Parse shop_specific_fields JSON
    const parsedProducts = products.map(p => ({
      ...p,
      shop_specific_fields: JSON.parse(p.shop_specific_fields || '{}')
    }));

    res.json({ products: parsedProducts });
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// Lookup product by Barcode or SKU or Product Code (for scanner)
router.get('/lookup/:code', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const code = req.params.code.trim();

    const product = db.prepare(`
      SELECT p.*, 
        c.name as category_name,
        l.name as default_location_name,
        l.code as default_location_code,
        COALESCE(SUM(i.quantity), 0) as current_stock
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN locations l ON p.default_location_id = l.id
      LEFT JOIN inventory_levels i ON p.id = i.product_id
      WHERE p.shop_id = ? AND p.is_active = 1
        AND (p.barcode = ? OR p.sku = ? OR p.product_code = ?)
      GROUP BY p.id
    `).get(shopId, code, code, code);

    if (!product) {
      return res.status(404).json({ error: 'Product not found for scanned code' });
    }

    // Fetch batches for this product
    const batches = db.prepare(`
      SELECT b.*, l.name as location_name
      FROM batches b
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.product_id = ? AND b.current_quantity > 0
      ORDER BY b.expiry_date ASC
    `).all(product.id);

    res.json({
      product: {
        ...product,
        shop_specific_fields: JSON.parse(product.shop_specific_fields || '{}')
      },
      batches
    });
  } catch (err) {
    console.error('Barcode lookup error:', err);
    res.status(500).json({ error: 'Failed to look up barcode' });
  }
});

// Get Single Product Details with Batches, Price History, and Location breakdown
router.get('/:id', authenticateToken, requireShopAccess('view_inventory'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const productId = req.params.id;

    const product = db.prepare(`
      SELECT p.*, 
        c.name as category_name,
        l.name as default_location_name,
        l.code as default_location_code,
        COALESCE(SUM(i.quantity), 0) as current_stock
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN locations l ON p.default_location_id = l.id
      LEFT JOIN inventory_levels i ON p.id = i.product_id
      WHERE p.id = ? AND p.shop_id = ? AND p.is_active = 1
      GROUP BY p.id
    `).get(productId, shopId);

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Batches
    const batches = db.prepare(`
      SELECT b.*, l.name as location_name, l.code as location_code
      FROM batches b
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.product_id = ?
      ORDER BY b.expiry_date ASC, b.created_at DESC
    `).all(productId);

    // Location inventory breakdown
    const locationStock = db.prepare(`
      SELECT i.quantity, l.id as location_id, l.name as location_name, l.code as location_code, s.name as section_name
      FROM inventory_levels i
      JOIN locations l ON i.location_id = l.id
      LEFT JOIN sections s ON l.section_id = s.id
      WHERE i.product_id = ? AND i.quantity > 0
    `).all(productId);

    // Price History
    const priceHistory = db.prepare(`
      SELECT ph.*, u.full_name as changed_by_name
      FROM price_history ph
      LEFT JOIN users u ON ph.changed_by = u.id
      WHERE ph.product_id = ?
      ORDER BY ph.effective_date DESC
    `).all(productId);

    res.json({
      product: {
        ...product,
        shop_specific_fields: JSON.parse(product.shop_specific_fields || '{}')
      },
      batches,
      locationStock,
      priceHistory
    });
  } catch (err) {
    console.error('Get product error:', err);
    res.status(500).json({ error: 'Failed to fetch product details' });
  }
});

// Step 7: Add Product (Sets initial stock to 0 as required!)
router.post('/', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const {
      name,
      brand,
      categoryId,
      variant,
      sku,
      barcode,
      purchasePrice = 0,
      sellingPrice = 0,
      minStockLevel = 5,
      defaultLocationId,
      imageUrl,
      shopSpecificFields = {}
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    // Generate unique product code e.g. PRD-1025
    const countRow = db.prepare('SELECT COUNT(*) as count FROM products WHERE shop_id = ?').get(shopId);
    const productCode = `PRD-${1000 + countRow.count + 1}`;

    const autoSku = sku ? sku.trim().toUpperCase() : `${productCode}-${(name.substring(0, 3)).toUpperCase()}`;

    const result = db.prepare(`
      INSERT INTO products (
        product_code, shop_id, category_id, name, brand, variant, sku, barcode,
        purchase_price, selling_price, min_stock_level, default_location_id,
        image_url, shop_specific_fields
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      productCode,
      shopId,
      categoryId || null,
      name.trim(),
      brand || null,
      variant || null,
      autoSku,
      barcode || null,
      Number(purchasePrice) || 0,
      Number(sellingPrice) || 0,
      Number(minStockLevel) || 5,
      defaultLocationId || null,
      imageUrl || null,
      JSON.stringify(shopSpecificFields)
    );

    const productId = result.lastInsertRowid;

    // Record initial price history
    if (Number(purchasePrice) > 0) {
      db.prepare(`
        INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
        VALUES (?, ?, 'PURCHASE', 0, ?, 'Initial purchase price registration', ?)
      `).run(shopId, productId, Number(purchasePrice), req.user.id);
    }

    if (Number(sellingPrice) > 0) {
      db.prepare(`
        INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
        VALUES (?, ?, 'SELLING', 0, ?, 'Initial selling price registration', ?)
      `).run(shopId, productId, Number(sellingPrice), req.user.id);
    }

    // NOTE: Strictly per Step 7: Initial stock is 0! No inventory_levels or stock transaction created here.

    const newProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);

    res.status(201).json({
      message: 'Product created successfully with 0 stock. Initial stock must be received via Stock In.',
      product: {
        ...newProduct,
        shop_specific_fields: JSON.parse(newProduct.shop_specific_fields || '{}')
      }
    });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// Update Product
router.put('/:id', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const productId = req.params.id;
    const shopId = req.shop.id;
    const {
      name,
      brand,
      categoryId,
      variant,
      sku,
      barcode,
      minStockLevel,
      defaultLocationId,
      imageUrl,
      shopSpecificFields
    } = req.body;

    const current = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!current) {
      return res.status(404).json({ error: 'Product not found' });
    }

    db.prepare(`
      UPDATE products
      SET name = COALESCE(?, name),
          brand = COALESCE(?, brand),
          category_id = ?,
          variant = COALESCE(?, variant),
          sku = COALESCE(?, sku),
          barcode = COALESCE(?, barcode),
          min_stock_level = COALESCE(?, min_stock_level),
          default_location_id = ?,
          image_url = COALESCE(?, image_url),
          shop_specific_fields = COALESCE(?, shop_specific_fields),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND shop_id = ?
    `).run(
      name ? name.trim() : null,
      brand !== undefined ? brand : null,
      categoryId !== undefined ? categoryId : current.category_id,
      variant !== undefined ? variant : null,
      sku !== undefined ? sku.trim().toUpperCase() : null,
      barcode !== undefined ? barcode.trim() : null,
      minStockLevel !== undefined ? Number(minStockLevel) : null,
      defaultLocationId !== undefined ? defaultLocationId : current.default_location_id,
      imageUrl !== undefined ? imageUrl : null,
      shopSpecificFields ? JSON.stringify(shopSpecificFields) : null,
      productId,
      shopId
    );

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);

    res.json({
      message: 'Product updated successfully',
      product: {
        ...updated,
        shop_specific_fields: JSON.parse(updated.shop_specific_fields || '{}')
      }
    });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// Deactivate Product
router.delete('/:id', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const productId = req.params.id;
    const shopId = req.shop.id;

    db.prepare('UPDATE products SET is_active = 0 WHERE id = ? AND shop_id = ?').run(productId, shopId);
    res.json({ message: 'Product deactivated successfully' });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Failed to deactivate product' });
  }
});

export default router;
