import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// Get all categories for a shop (with product counts)
router.get('/', authenticateToken, requireShopAccess('products:view'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const categories = db.prepare(`
      SELECT c.*, 
        (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) as product_count,
        parent.name as parent_name
      FROM categories c
      LEFT JOIN categories parent ON c.parent_id = parent.id
      WHERE c.shop_id = ? AND c.is_active = 1
      ORDER BY c.parent_id ASC, c.name ASC
    `).all(shopId);

    res.json({ categories });
  } catch (err) {
    console.error('Get categories error:', err);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// Create category or subcategory
router.post('/', authenticateToken, requireShopAccess('products:add'), (req, res) => {
  try {
    const { name, description, parentId } = req.body;
    const shopId = req.shop.id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    const result = db.prepare(`
      INSERT INTO categories (shop_id, parent_id, name, description)
      VALUES (?, ?, ?, ?)
    `).run(shopId, parentId || null, name.trim(), description || '');

    const newCategory = db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json({
      message: 'Category created successfully',
      category: newCategory
    });
  } catch (err) {
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Failed to create category' });
  }
});

// Rename / Update category
router.put('/:id', authenticateToken, requireShopAccess('products:edit'), (req, res) => {
  try {
    const { name, description, parentId } = req.body;
    const categoryId = req.params.id;
    const shopId = req.shop.id;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    const result = db.prepare(`
      UPDATE categories 
      SET name = ?, description = ?, parent_id = ?
      WHERE id = ? AND shop_id = ?
    `).run(name.trim(), description || '', parentId || null, categoryId, shopId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }

    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
    res.json({ message: 'Category updated successfully', category: updated });
  } catch (err) {
    console.error('Update category error:', err);
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// Safe Delete / Deactivate category: Prompt requirement: "Deleting a category must not automatically delete the products associated with it."
router.delete('/:id', authenticateToken, requireShopAccess('products:full'), (req, res) => {
  try {
    const categoryId = req.params.id;
    const shopId = req.shop.id;

    // First unlink products (set category_id = NULL)
    db.prepare(`UPDATE products SET category_id = NULL WHERE category_id = ? AND shop_id = ?`).run(categoryId, shopId);

    // Unlink any subcategories
    db.prepare(`UPDATE categories SET parent_id = NULL WHERE parent_id = ? AND shop_id = ?`).run(categoryId, shopId);

    // Soft delete or delete the category record
    const result = db.prepare(`DELETE FROM categories WHERE id = ? AND shop_id = ?`).run(categoryId, shopId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json({ message: 'Category deleted safely. Associated products have been preserved.' });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

export default router;
