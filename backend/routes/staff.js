import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// List staff members for this shop
router.get('/', authenticateToken, requireShopAccess('manage_staff'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const staffList = db.prepare(`
      SELECT su.id as staff_id, su.role, su.permissions_json, su.is_active, su.created_at as joined_at,
        u.id as user_id, u.full_name, u.email, u.phone
      FROM shop_users su
      JOIN users u ON su.user_id = u.id
      WHERE su.shop_id = ?
      ORDER BY su.created_at DESC
    `).all(shopId);

    const parsedList = staffList.map(s => ({
      ...s,
      permissions: JSON.parse(s.permissions_json || '{}')
    }));

    res.json({ staff: parsedList });
  } catch (err) {
    console.error('List staff error:', err);
    res.status(500).json({ error: 'Failed to fetch staff members' });
  }
});

// Add or Invite staff member to shop
router.post('/invite', authenticateToken, requireShopAccess('manage_staff'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { fullName, email, phone, tempPassword, permissions, role = 'STAFF' } = req.body;

    if (!email || !fullName) {
      return res.status(400).json({ error: 'Full name and email are required' });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Check if user account already exists
    let user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    let userId;

    if (!user) {
      // Create user account with provided or generated password
      const pwd = tempPassword || 'Staff@123';
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(pwd, salt);

      const userResult = db.prepare(`
        INSERT INTO users (full_name, email, phone, password_hash, role)
        VALUES (?, ?, ?, ?, 'STAFF')
      `).run(fullName.trim(), cleanEmail, phone || null, passwordHash);

      userId = userResult.lastInsertRowid;
    } else {
      userId = user.id;
    }

    // Default permissions if not provided
    const defaultPerms = {
      view_inventory: true,
      add_products: false,
      add_locations: false,
      stock_in: true,
      stock_out: true,
      change_prices: false,
      view_reports: false,
      manage_staff: false,
      change_settings: false,
      ...permissions
    };

    // Link user to shop in shop_users
    const existingStaff = db.prepare('SELECT id FROM shop_users WHERE shop_id = ? AND user_id = ?').get(shopId, userId);
    if (existingStaff) {
      db.prepare(`
        UPDATE shop_users 
        SET role = ?, permissions_json = ?, is_active = 1 
        WHERE id = ?
      `).run(role, JSON.stringify(defaultPerms), existingStaff.id);
    } else {
      db.prepare(`
        INSERT INTO shop_users (shop_id, user_id, role, permissions_json, is_active)
        VALUES (?, ?, ?, ?, 1)
      `).run(shopId, userId, role, JSON.stringify(defaultPerms));
    }

    res.status(201).json({
      message: `Staff member ${fullName} (${cleanEmail}) added successfully with assigned permissions`,
      tempPassword: tempPassword ? undefined : 'Staff@123'
    });
  } catch (err) {
    console.error('Invite staff error:', err);
    res.status(500).json({ error: 'Failed to add staff member' });
  }
});

// Update Staff Permissions
router.put('/:staffId/permissions', authenticateToken, requireShopAccess('manage_staff'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;
    const { permissions, role, isActive } = req.body;

    const staff = db.prepare('SELECT * FROM shop_users WHERE id = ? AND shop_id = ?').get(staffId, shopId);
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found in this shop' });
    }

    db.prepare(`
      UPDATE shop_users 
      SET permissions_json = COALESCE(?, permissions_json),
          role = COALESCE(?, role),
          is_active = COALESCE(?, is_active)
      WHERE id = ? AND shop_id = ?
    `).run(
      permissions ? JSON.stringify(permissions) : null,
      role || null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      staffId,
      shopId
    );

    res.json({ message: 'Staff permissions updated successfully' });
  } catch (err) {
    console.error('Update permissions error:', err);
    res.status(500).json({ error: 'Failed to update staff permissions' });
  }
});

// Deactivate Staff Member
router.delete('/:staffId', authenticateToken, requireShopAccess('manage_staff'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;

    db.prepare('UPDATE shop_users SET is_active = 0 WHERE id = ? AND shop_id = ?').run(staffId, shopId);
    res.json({ message: 'Staff access deactivated' });
  } catch (err) {
    console.error('Deactivate staff error:', err);
    res.status(500).json({ error: 'Failed to deactivate staff member' });
  }
});

export default router;
