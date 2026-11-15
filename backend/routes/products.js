import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

function parseProduct(product) {
  return {
    ...product,
    shop_specific_fields: JSON.parse(product.shop_specific_fields || '{}')
  };
}

function nextProductCode(shopId) {
  const row = db.prepare(`
    SELECT COALESCE(MAX(CAST(SUBSTR(product_code, 5) AS INTEGER)), 1000) AS n
    FROM products WHERE shop_id = ? AND product_code LIKE 'PRD-%'
  `).get(shopId);
  return `PRD-${Number(row.n) + 1}`;
}

function duplicateProductField(shopId, field, value, excludeId = null) {
  if (value === undefined || value === null || value === '') return null;
  const query = `SELECT id, name FROM products WHERE shop_id = ? AND ${field} = ?` +
    (excludeId ? ' AND id <> ?' : '');
  const params = excludeId ? [shopId, value, excludeId] : [shopId, value];
  return db.prepare(query).get(...params) || null;
}

function validateCategory(shopId, categoryId) {
  if (!categoryId) return true;
  return !!db.prepare('SELECT id FROM categories WHERE id = ? AND shop_id = ?').get(categoryId, shopId);
}

function validateLocation(shopId, locationId) {
  if (!locationId) return true;
  return !!db.prepare('SELECT id FROM locations WHERE id = ? AND shop_id = ?').get(locationId, shopId);
}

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

    const products = db.prepare(query).all(...params).map(parseProduct);
    res.json({ products });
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

    const batches = db.prepare(`
      SELECT b.*, l.name as location_name
      FROM batches b
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.product_id = ? AND b.current_quantity > 0
      ORDER BY b.expiry_date ASC
    `).all(product.id);

    res.json({
      product: parseProduct(product),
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

    const batches = db.prepare(`
      SELECT b.*, l.name as location_name, l.code as location_code
      FROM batches b
      LEFT JOIN locations l ON b.location_id = l.id
      WHERE b.product_id = ?
      ORDER BY b.expiry_date ASC, b.created_at DESC
    `).all(productId);

    const locationStock = db.prepare(`
      SELECT i.quantity, l.id as location_id, l.name as location_name, l.code as location_code, s.name as section_name
      FROM inventory_levels i
      JOIN locations l ON i.location_id = l.id
      LEFT JOIN sections s ON l.section_id = s.id
      WHERE i.product_id = ? AND i.quantity > 0
    `).all(productId);

    const priceHistory = db.prepare(`
      SELECT ph.*, u.full_name as changed_by_name
      FROM price_history ph
      LEFT JOIN users u ON ph.changed_by = u.id
      WHERE ph.product_id = ?
      ORDER BY ph.effective_date DESC
    `).all(productId);

    res.json({
      product: parseProduct(product),
      batches,
      locationStock,
      priceHistory
    });
  } catch (err) {
    console.error('Get product error:', err);
    res.status(500).json({ error: 'Failed to fetch product details' });
  }
});

// Step 7: Add Product (Sets initial stock to 0 as required)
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
      gstRate = 0,
      hsnCode,
      taxCategory,
      taxInclusive,
      gstEffectiveFrom,
      shopSpecificFields = {}
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    if (Number(purchasePrice) < 0 || Number(sellingPrice) < 0 || Number(minStockLevel) < 0) {
      return res.status(400).json({ error: 'Prices and minimum stock level cannot be negative' });
    }

    if (Number(gstRate) < 0 || Number(gstRate) > 100) {
      return res.status(400).json({ error: 'GST rate must be between 0 and 100' });
    }

    if (!validateCategory(shopId, categoryId)) {
      return res.status(400).json({ error: 'Selected category does not belong to this shop' });
    }

    if (!validateLocation(shopId, defaultLocationId)) {
      return res.status(400).json({ error: 'Selected storage location does not belong to this shop' });
    }

    const cleanBarcode = barcode ? String(barcode).trim() : null;
    const cleanSku = sku ? String(sku).trim().toUpperCase() : null;

    if (cleanBarcode) {
      const existing = duplicateProductField(shopId, 'barcode', cleanBarcode);
      if (existing) {
        return res.status(409).json({ error: `Barcode ${cleanBarcode} is already used by "${existing.name}"` });
      }
    }
    if (cleanSku) {
      const existing = duplicateProductField(shopId, 'sku', cleanSku);
      if (existing) {
        return res.status(409).json({ error: `SKU ${cleanSku} is already used by "${existing.name}"` });
      }
    }

    const productCode = nextProductCode(shopId);
    const autoSku = cleanSku || `${productCode}-${name.substring(0, 3).toUpperCase()}`;

    const cleanHsn = hsnCode ? String(hsnCode).trim() : null;
    if (cleanHsn && !/^[0-9]{2,8}$/.test(cleanHsn)) {
      return res.status(400).json({ error: 'HSN code must be 2 to 8 digits' });
    }
    const cleanTaxCategory = taxCategory ? String(taxCategory).trim() : null;
    const cleanGstEffectiveFrom = gstEffectiveFrom ? String(gstEffectiveFrom).trim() : null;

    const result = db.prepare(`
      INSERT INTO products (
        product_code, shop_id, category_id, name, brand, variant, sku, barcode,
        purchase_price, selling_price, min_stock_level, default_location_id,
        gst_rate, hsn_code, tax_category, tax_inclusive, gst_effective_from, shop_specific_fields
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      productCode,
      shopId,
      categoryId || null,
      name.trim(),
      brand || null,
      variant || null,
      autoSku,
      cleanBarcode,
      Number(purchasePrice) || 0,
      Number(sellingPrice) || 0,
      Number(minStockLevel) || 0,
      defaultLocationId || null,
      Number(gstRate) || 0,
      cleanHsn,
      cleanTaxCategory,
      taxInclusive === undefined || taxInclusive === null || taxInclusive === '' ? null : (taxInclusive === true || taxInclusive === 'true' || taxInclusive === 1 || taxInclusive === 'INCLUSIVE' ? 1 : 0),
      cleanGstEffectiveFrom,
      JSON.stringify(shopSpecificFields || {})
    );

    const productId = result.lastInsertRowid;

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

    // Per Step 7: initial stock is 0. Stock is received through Stock In.
    const newProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);

    res.status(201).json({
      message: 'Product created successfully with 0 stock. Initial stock must be received via Stock In.',
      product: parseProduct(newProduct)
    });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// Update Product (master fields, prices, stock quantity and batch expiry)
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
      purchasePrice,
      sellingPrice,
      minStockLevel,
      defaultLocationId,
      gstRate,
      hsnCode,
      taxCategory,
      taxInclusive,
      gstEffectiveFrom,
      shopSpecificFields,
      quantity,
      expiryDate
    } = req.body;

    const current = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ? AND is_active = 1').get(productId, shopId);
    if (!current) {
      return res.status(404).json({ error: 'Product not found' });
    }

    if (name !== undefined && (!name || !String(name).trim())) {
      return res.status(400).json({ error: 'Product name cannot be empty' });
    }

    if ((purchasePrice !== undefined && Number(purchasePrice) < 0) ||
        (sellingPrice !== undefined && Number(sellingPrice) < 0) ||
        (minStockLevel !== undefined && Number(minStockLevel) < 0)) {
      return res.status(400).json({ error: 'Prices and minimum stock level cannot be negative' });
    }

    if (gstRate !== undefined && (Number(gstRate) < 0 || Number(gstRate) > 100)) {
      return res.status(400).json({ error: 'GST rate must be between 0 and 100' });
    }

    if (hsnCode !== undefined && hsnCode !== null && hsnCode !== '' && !/^[0-9]{2,8}$/.test(String(hsnCode).trim())) {
      return res.status(400).json({ error: 'HSN code must be 2 to 8 digits' });
    }

    if (categoryId !== undefined && categoryId !== null && categoryId !== '' && !validateCategory(shopId, categoryId)) {
      return res.status(400).json({ error: 'Selected category does not belong to this shop' });
    }

    if (defaultLocationId !== undefined && defaultLocationId !== null && defaultLocationId !== '' &&
        !validateLocation(shopId, defaultLocationId)) {
      return res.status(400).json({ error: 'Selected storage location does not belong to this shop' });
    }

    const cleanBarcode = barcode !== undefined
      ? (barcode ? String(barcode).trim() : null)
      : current.barcode;
    const cleanSku = sku !== undefined
      ? (sku ? String(sku).trim().toUpperCase() : null)
      : current.sku;

    if (cleanBarcode) {
      const existing = duplicateProductField(shopId, 'barcode', cleanBarcode, productId);
      if (existing) {
        return res.status(409).json({ error: `Barcode ${cleanBarcode} is already used by "${existing.name}"` });
      }
    }
    if (cleanSku) {
      const existing = duplicateProductField(shopId, 'sku', cleanSku, productId);
      if (existing) {
        return res.status(409).json({ error: `SKU ${cleanSku} is already used by "${existing.name}"` });
      }
    }

    const nextPurchasePrice = purchasePrice !== undefined ? Number(purchasePrice) : current.purchase_price;
    const nextSellingPrice = sellingPrice !== undefined ? Number(sellingPrice) : current.selling_price;
    const nextLocationId = defaultLocationId !== undefined
      ? (defaultLocationId || null)
      : current.default_location_id;

      const transaction = db.transaction(() => {
        db.prepare(`
          UPDATE products
          SET name = ?,
              brand = ?,
              category_id = ?,
              variant = ?,
              sku = ?,
              barcode = ?,
              purchase_price = ?,
              selling_price = ?,
              min_stock_level = ?,
              default_location_id = ?,
              gst_rate = ?,
              hsn_code = ?,
              tax_category = ?,
              tax_inclusive = ?,
              gst_effective_from = ?,
              shop_specific_fields = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND shop_id = ?
        `).run(
          name !== undefined ? String(name).trim() : current.name,
          brand !== undefined ? (brand || null) : current.brand,
          categoryId !== undefined ? (categoryId || null) : current.category_id,
          variant !== undefined ? (variant || null) : current.variant,
          cleanSku,
          cleanBarcode,
          nextPurchasePrice,
          nextSellingPrice,
          minStockLevel !== undefined ? Number(minStockLevel) : current.min_stock_level,
          nextLocationId,
          gstRate !== undefined ? Number(gstRate) || 0 : current.gst_rate,
          hsnCode !== undefined ? (hsnCode ? String(hsnCode).trim() : null) : current.hsn_code,
          taxCategory !== undefined ? (taxCategory ? String(taxCategory).trim() : null) : current.tax_category,
          taxInclusive !== undefined
            ? (taxInclusive === null || taxInclusive === '' ? null : (taxInclusive === true || taxInclusive === 'true' || taxInclusive === 1 || taxInclusive === 'INCLUSIVE' ? 1 : 0))
            : current.tax_inclusive,
          gstEffectiveFrom !== undefined ? (gstEffectiveFrom ? String(gstEffectiveFrom).trim() : null) : current.gst_effective_from,
          shopSpecificFields !== undefined ? JSON.stringify(shopSpecificFields || {}) : current.shop_specific_fields,
          productId,
          shopId
        );

      if (nextPurchasePrice !== current.purchase_price) {
        db.prepare(`
          INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
          VALUES (?, ?, 'PURCHASE', ?, ?, 'Purchase price updated from product edit', ?)
        `).run(shopId, productId, current.purchase_price, nextPurchasePrice, req.user.id);
      }

      if (nextSellingPrice !== current.selling_price) {
        db.prepare(`
          INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
          VALUES (?, ?, 'SELLING', ?, ?, 'Selling price updated from product edit', ?)
        `).run(shopId, productId, current.selling_price, nextSellingPrice, req.user.id);
      }

      // Optional quantity reconciliation for the product's default location.
      if (quantity !== undefined && quantity !== null && quantity !== '') {
        const newQty = Number(quantity);
        if (!Number.isFinite(newQty) || newQty < 0) {
          throw Object.assign(new Error('Quantity must be a non-negative number'), { status: 400 });
        }
        if (!nextLocationId) {
          throw Object.assign(new Error('Select a default storage location before editing stock quantity'), { status: 400 });
        }
        const inv = db.prepare(`
          SELECT quantity FROM inventory_levels
          WHERE shop_id = ? AND product_id = ? AND location_id = ?
        `).get(shopId, productId, nextLocationId);
        const oldQty = inv ? inv.quantity : 0;
        const delta = newQty - oldQty;

        if (delta !== 0) {
          db.prepare(`
            INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET
              quantity = excluded.quantity,
              updated_at = CURRENT_TIMESTAMP
          `).run(shopId, productId, nextLocationId, newQty);

          db.prepare(`
            INSERT INTO stock_transactions (
              shop_id, transaction_type, product_id, from_location_id, to_location_id,
              quantity, unit_price, total_value, reference_no, reason, user_id
            ) VALUES (?, 'ADJUSTMENT', ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            shopId,
            productId,
            delta < 0 ? nextLocationId : null,
            delta > 0 ? nextLocationId : null,
            Math.abs(delta),
            current.purchase_price,
            Math.abs(delta) * current.purchase_price,
            `ADJ-${Date.now().toString().slice(-6)}`,
            `Quantity reconciled from product edit (${oldQty} -> ${newQty})`,
            req.user.id
          );
        }
      }

      // Optional batch expiry correction. Applies to active batches with remaining stock.
      if (expiryDate !== undefined) {
        db.prepare(`
          UPDATE batches SET expiry_date = ?
          WHERE shop_id = ? AND product_id = ? AND current_quantity > 0 AND status <> 'ARCHIVED'
        `).run(expiryDate ? String(expiryDate) : null, shopId, productId);
      }
    });

    transaction();

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    res.json({
      message: 'Product updated successfully',
      product: parseProduct(updated)
    });
  } catch (err) {
    console.error('Update product error:', err);
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// Delete Product
// STRICT STOCK ZERO RULE: a product may only be deleted when its available
// stock is zero across every location and batch. If transaction history
// exists, the product is archived (never hard-deleted) so invoices, reports
// and audits keep their historical product information intact.
router.delete('/:id', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const productId = req.params.id;
    const shopId = req.shop.id;

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ? AND is_active = 1').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const invSum = db.prepare(
      'SELECT COALESCE(SUM(quantity), 0) AS s FROM inventory_levels WHERE product_id = ? AND shop_id = ?'
    ).get(productId, shopId).s;
    const batchSum = db.prepare(
      'SELECT COALESCE(SUM(current_quantity), 0) AS s FROM batches WHERE product_id = ? AND shop_id = ?'
    ).get(productId, shopId).s;
    const totalStock = Number(invSum || 0) + Number(batchSum || 0);

    if (totalStock > 0) {
      return res.status(409).json({
        error: 'This product cannot be deleted because stock is still available. Sell or transfer the remaining stock first.',
        available_stock: totalStock
      });
    }

    const txCount = db.prepare(
      'SELECT COUNT(*) AS count FROM stock_transactions WHERE product_id = ? AND shop_id = ?'
    ).get(productId, shopId).count;

    if (txCount === 0) {
      db.prepare('DELETE FROM products WHERE id = ? AND shop_id = ?').run(productId, shopId);
      return res.json({
        message: `"${product.name}" was permanently deleted`,
        mode: 'DELETED'
      });
    }

    const transaction = db.transaction(() => {
      db.prepare(`
        UPDATE products SET is_active = 0, archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND shop_id = ?
      `).run(productId, shopId);

      // Remove remaining stock from active inventory surfaces but keep history rows.
      db.prepare(`
        UPDATE batches SET current_quantity = 0, status = 'ARCHIVED'
        WHERE product_id = ? AND shop_id = ?
      `).run(productId, shopId);

      db.prepare('DELETE FROM inventory_levels WHERE product_id = ? AND shop_id = ?').run(productId, shopId);
      db.prepare('DELETE FROM alerts WHERE product_id = ? AND shop_id = ?').run(productId, shopId);
    });
    transaction();

    res.json({
      message: `"${product.name}" was archived. Existing transaction history has been preserved for auditing.`,
      mode: 'ARCHIVED'
    });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

export default router;
