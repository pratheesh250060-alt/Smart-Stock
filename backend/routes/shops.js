import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, requireOwner } from '../middleware/auth.js';
import { seedSampleInventory } from '../sampleData.js';

const router = express.Router();

// Step 3: Create Your Shop (owner accounts only)
router.post('/', authenticateToken, requireOwner, (req, res) => {
  try {
    const {
      name,
      type,
      customType,
      ownerName,
      address,
      branchesCount = 1,
      currency = 'INR (₹)'
    } = req.body;

    if (!name || !type) {
      return res.status(400).json({ error: 'Shop name and shop type are required' });
    }

    const defaultOwnerName = ownerName || req.user.full_name;

    const result = db.prepare(`
      INSERT INTO shops (
        owner_id, name, type, custom_type, owner_name, address, branches_count, currency
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.user.id,
      name.trim(),
      type,
      type === 'Other' ? (customType || 'Custom Store') : null,
      defaultOwnerName.trim(),
      address || '',
      branchesCount || 1,
      currency
    );

    const shopId = result.lastInsertRowid;
    const newShop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);

    res.status(201).json({
      message: 'Shop created successfully',
      shop: newShop
    });
  } catch (err) {
    console.error('Create shop error:', err);
    res.status(500).json({ error: 'Failed to create shop' });
  }
});

// Step 4: Choose an Inventory Setup Method
router.post('/:shopId/setup-method', authenticateToken, requireShopAccess('settings:edit'), (req, res) => {
  try {
    const { method } = req.body; // 'SCRATCH', 'IMPORT', 'SAMPLE'

    if (!['SCRATCH', 'IMPORT', 'SAMPLE'].includes(method)) {
      return res.status(400).json({ error: 'Valid setup method (SCRATCH, IMPORT, SAMPLE) required' });
    }

    const shop = req.shop;

    if (method === 'SAMPLE') {
      // Check if sample data already exists, if so prevent duplicate seeding
      const prodCount = db.prepare('SELECT COUNT(*) as count FROM products WHERE shop_id = ?').get(shop.id).count;
      if (prodCount === 0) {
        seedSampleInventory(shop.id, shop.type, req.user.id);
      } else {
        db.prepare(`UPDATE shops SET setup_completed = 1, setup_method = 'SAMPLE' WHERE id = ?`).run(shop.id);
      }
    } else {
      db.prepare(`UPDATE shops SET setup_completed = 1, setup_method = ? WHERE id = ?`).run(method, shop.id);
    }

    const updatedShop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shop.id);

    res.json({
      message: `Setup method ${method} initialized`,
      shop: updatedShop
    });
  } catch (err) {
    console.error('Setup method error:', err);
    res.status(500).json({ error: 'Failed to apply setup method' });
  }
});

// Get Shop Details
router.get('/:shopId', authenticateToken, requireShopAccess(), (req, res) => {
  try {
    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(req.params.shopId);
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    res.json({
      shop,
      userRole: req.userShopRole
    });
  } catch (err) {
    console.error('Get shop error:', err);
    res.status(500).json({ error: 'Failed to fetch shop details' });
  }
});

// Update Shop Details & Settings
router.put('/:shopId', authenticateToken, requireShopAccess('settings:edit'), (req, res) => {
  try {
    const { name, ownerName, address, branchesCount, currency, settings } = req.body;
    const shopId = req.params.shopId;

    const currentShop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
    if (!currentShop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const updatedSettings = settings ? JSON.stringify(settings) : currentShop.settings_json;

    db.prepare(`
      UPDATE shops 
      SET name = COALESCE(?, name),
          owner_name = COALESCE(?, owner_name),
          address = COALESCE(?, address),
          branches_count = COALESCE(?, branches_count),
          currency = COALESCE(?, currency),
          settings_json = ?
      WHERE id = ?
    `).run(
      name || null,
      ownerName || null,
      address !== undefined ? address : null,
      branchesCount || null,
      currency || null,
      updatedSettings,
      shopId
    );

    const updatedShop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);

    res.json({
      message: 'Shop updated successfully',
      shop: updatedShop
    });
  } catch (err) {
    console.error('Update shop error:', err);
    res.status(500).json({ error: 'Failed to update shop' });
  }
});

export default router;
