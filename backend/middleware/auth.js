import jwt from 'jsonwebtoken';
import db from '../db.js';
import {
  parsePermissions,
  ownerPermissions,
  hasModulePermission,
  hasLegacyPermission
} from '../services/permissions.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'smartstock_secret_key_production_2026';

export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare(`
      SELECT id, full_name, email, phone, role, staff_id, is_active, token_version, language
      FROM users WHERE id = ?
    `).get(decoded.userId);

    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    // Deactivated accounts are rejected immediately, even with a previously valid token.
    if (user.is_active === 0) {
      return res.status(401).json({ error: 'Account has been deactivated. Please contact your administrator.' });
    }

    // Token versioning invalidates every previously issued token after access revocation.
    const tokenVersion = decoded.tv ?? 0;
    if (Number(user.token_version || 0) !== Number(tokenVersion)) {
      return res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
    }

    delete user.token_version;
    req.user = user;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Resolve the shop from the request and verify that the authenticated user may access it.
 * Optionally require a granular permission.
 */
export function requireShopAccess(permission = null) {
  return (req, res, next) => {
    const shopId = req.headers['x-shop-id'] || req.query.shop_id || (req.body && req.body.shop_id) || req.params.shopId;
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
      req.userBranchId = null;
      req.effectivePermissions = ownerPermissions();
      return next();
    }

    // Check staff permissions
    const staffRecord = db.prepare(`
      SELECT role, permissions_json, is_active, branch_id
      FROM shop_users
      WHERE shop_id = ? AND user_id = ?
    `).get(shopId, req.user.id);

    if (!staffRecord || !staffRecord.is_active) {
      return res.status(403).json({ error: 'Access denied: You are not authorized for this shop' });
    }

    req.shop = shop;
    req.userShopRole = staffRecord.role;
    req.userBranchId = staffRecord.branch_id || null;
    const perms = parsePermissions(staffRecord.permissions_json);
    req.effectivePermissions = perms;

    if (permission) {
      // New module checks use the form "module:level", e.g. "products:edit".
      if (String(permission).includes(':')) {
        const [moduleKey, minimumLevel] = String(permission).split(':');
        if (!hasModulePermission(perms, moduleKey, minimumLevel)) {
          return res.status(403).json({
            error: `Permission denied: '${moduleKey}' access level '${minimumLevel}' is required for this action`
          });
        }
      } else if (!hasLegacyPermission(perms, permission)) {
        return res.status(403).json({
          error: `Permission denied: '${permission}' is required for this action`
        });
      }
    }

    next();
  };
}

/**
 * Require the authenticated account itself to be an owner. Used for actions
 * that are not scoped to a single existing shop (e.g. creating a new shop).
 */
export function requireOwner(req, res, next) {
  if (req.user?.role !== 'OWNER') {
    return res.status(403).json({ error: 'Only a shop owner can perform this action' });
  }
  next();
}

/**
 * Resolve a branch for the current request and verify it belongs to the
 * already-authorized shop (req.shop must be set by requireShopAccess first).
 * Accepts x-branch-id header, query branch_id, or body.branchId / body.branch_id.
 * Staff assigned to a branch can only use that branch.
 */
export function resolveBranch(req) {
  const shopId = req.shop.id;
  let requested =
    req.headers['x-branch-id'] ||
    req.query.branch_id ||
    req.query.branchId ||
    (req.body && (req.body.branchId || req.body.branch_id)) ||
    req.params.branchId ||
    req.params.branch_id ||
    null;

  if (req.userBranchId) {
    if (requested && Number(requested) !== Number(req.userBranchId)) {
      const err = new Error('You do not have access to this branch');
      err.status = 403;
      throw err;
    }
    requested = req.userBranchId;
  }

  if (!requested) {
    const err = new Error('Branch is required for this operation');
    err.status = 400;
    throw err;
  }

  const branch = db.prepare(
    'SELECT * FROM branches WHERE id = ? AND shop_id = ?'
  ).get(requested, shopId);

  if (!branch) {
    const err = new Error('Branch not found in this shop');
    err.status = 404;
    throw err;
  }
  if (!branch.is_active) {
    const err = new Error('This branch is inactive');
    err.status = 400;
    throw err;
  }
  return branch;
}

/**
 * Resolve an optional branch filter for list/report queries. Owners may filter
 * by any branch (or omit it for all branches). Branch-assigned staff are always
 * restricted to their own branch and cannot request another branch's data.
 */
export function resolveBranchFilter(req, explicitBranchId = null) {
  const requested = explicitBranchId || null;
  if (req.userBranchId) {
    if (requested && Number(requested) !== Number(req.userBranchId)) {
      const err = new Error('You do not have access to this branch');
      err.status = 403;
      throw err;
    }
    return Number(req.userBranchId);
  }
  return requested ? Number(requested) : null;
}

export function getAccessibleShops(user, options = {}) {
  const owned = db.prepare('SELECT * FROM shops WHERE owner_id = ? ORDER BY created_at ASC').all(user.id)
    .map((shop) => ({ ...shop, accessRole: 'OWNER', permissions: null }));

  const assigned = db.prepare(`
    SELECT s.*, su.role AS access_role, su.permissions_json, su.location_id, su.branch_id,
      b.name AS assigned_branch_name, b.code AS assigned_branch_code
    FROM shops s
    JOIN shop_users su ON su.shop_id = s.id
    LEFT JOIN branches b ON su.branch_id = b.id
    WHERE su.user_id = ? AND su.is_active = 1
    ORDER BY s.created_at ASC
  `).all(user.id).map((shop) => {
    const permissions = parsePermissions(shop.permissions_json);
    return {
      ...shop,
      accessRole: shop.access_role || 'STAFF',
      permissions,
      permissionModules: permissions.modules
    };
  });

  let shops = [...owned, ...assigned];

  if (options.shopId) {
    shops = shops.filter((s) => Number(s.id) === Number(options.shopId));
  }

  if (options.permission) {
    shops = shops.filter((s) => s.accessRole === 'OWNER' || !!s.permissions?.[options.permission]);
  }

  return shops;
}
