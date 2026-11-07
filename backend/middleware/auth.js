import jwt from 'jsonwebtoken';
import db from '../db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'smartstock_secret_key_production_2026';

export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, full_name, email, phone, role FROM users WHERE id = ?').get(decoded.userId);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Middleware to verify that the user has access to req.shopId,
 * and optionally check for a specific granular permission.
 */
export function requireShopAccess(permission = null) {
  return (req, res, next) => {
    const shopId = req.headers['x-shop-id'] || req.query.shop_id || req.body.shop_id || req.params.shopId;
    if (!shopId) {
      return res.status(400).json({ error: 'Shop ID is required' });
    }

    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    // If user is the shop owner, full access granted
    if (shop.owner_id === req.user.id) {
      req.shop = shop;
      req.userShopRole = 'OWNER';
      return next();
    }

    // Check staff permissions
    const staffRecord = db.prepare(`
      SELECT role, permissions_json, is_active 
      FROM shop_users 
      WHERE shop_id = ? AND user_id = ?
    `).get(shopId, req.user.id);

    if (!staffRecord || !staffRecord.is_active) {
      return res.status(403).json({ error: 'Access denied: You are not authorized for this shop' });
    }

    req.shop = shop;
    req.userShopRole = staffRecord.role;

    if (permission) {
      try {
        const perms = JSON.parse(staffRecord.permissions_json || '{}');
        if (!perms[permission]) {
          return res.status(403).json({ 
            error: `Permission denied: '${permission}' is required for this action` 
          });
        }
      } catch (e) {
        return res.status(403).json({ error: 'Invalid staff permission configuration' });
      }
    }

    next();
  };
}
