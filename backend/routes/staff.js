import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';
import { sendStaffInvite } from '../services/mailer.js';
import {
  DEFAULT_MODULES,
  MODULE_KEYS,
  normalizePermissions,
  parsePermissions,
  hasModulePermission,
  levelValue
} from '../services/permissions.js';

const router = express.Router();

const DEFAULT_PERMISSIONS = normalizePermissions({ modules: DEFAULT_MODULES });

function buildPermissions(input = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const hasModules = raw.modules && typeof raw.modules === 'object';
  const { modules: _ignored, ...legacyInput } = raw;
  const base = { ...DEFAULT_PERMISSIONS, ...legacyInput };
  delete base.modules;
  return hasModules
    ? normalizePermissions({ ...base, modules: raw.modules })
    : normalizePermissions(base);
}

function grantsProtectedAccess(permissions) {
  return hasModulePermission(permissions, 'staff', 'VIEW') ||
    hasModulePermission(permissions, 'settings', 'VIEW');
}

function generateStaffId() {
  const row = db.prepare(`
    SELECT COALESCE(MAX(CAST(SUBSTR(staff_id, 5) AS INTEGER)), 1000) AS n
    FROM users WHERE staff_id LIKE 'STF-%'
  `).get();
  let next = Number(row.n) + 1;
  let candidate = `STF-${next}`;
  while (db.prepare('SELECT id FROM users WHERE staff_id = ?').get(candidate)) {
    next += 1;
    candidate = `STF-${next}`;
  }
  return candidate;
}

function revokeSessions(userId) {
  db.prepare('UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?').run(userId);
}

function syncAccountStatus(userId) {
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
  if (!user) return;
  if (user.role === 'OWNER') {
    db.prepare('UPDATE users SET is_active = 1 WHERE id = ?').run(userId);
    return;
  }
  const active = db.prepare(
    'SELECT COUNT(*) AS count FROM shop_users WHERE user_id = ? AND is_active = 1'
  ).get(userId).count;
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(active > 0 ? 1 : 0, userId);
}

function staffRow(shopId, staffRowId) {
  return db.prepare(`
    SELECT su.id AS staff_id, su.role, su.permissions_json, su.is_active, su.location_id, su.branch_id,
      su.created_at AS joined_at, su.updated_at,
      u.id AS user_id, u.full_name, u.email, u.phone, u.staff_id AS employee_id,
      u.is_active AS account_active,
      l.name AS location_name, l.code AS location_code,
      b.name AS branch_name, b.code AS branch_code
    FROM shop_users su
    JOIN users u ON su.user_id = u.id
    LEFT JOIN locations l ON su.location_id = l.id
    LEFT JOIN branches b ON su.branch_id = b.id
    WHERE su.id = ? AND su.shop_id = ?
  `).get(staffRowId, shopId);
}

function serializeStaff(row) {
  if (!row) return null;
  const permissions = parsePermissions(row.permissions_json);
  return {
    ...row,
    permissions,
    modules: permissions.modules,
    is_active: !!row.is_active,
    account_active: row.account_active !== 0
  };
}

function canGrantProtectedPermission(req) {
  return req.userShopRole === 'OWNER';
}

function managementBlockReason(req, staff) {
  if (req.userShopRole === 'OWNER') return null;
  if (Number(staff.user_id) === Number(req.user.id)) {
    return 'You cannot manage your own staff account';
  }
  if (staff.role === 'ADMIN') {
    return 'Only the owner can manage an administrator account';
  }
  if (grantsProtectedAccess(parsePermissions(staff.permissions_json))) {
    return 'Only the shop owner can manage a staff member with staff-management or settings access';
  }
  if (permissionsExceed(staff.permissions_json, req.effectivePermissions)) {
    return 'You cannot manage a staff member with higher permissions than your own';
  }
  return null;
}

function permissionsExceed(granted, requester) {
  const target = parsePermissions(granted);
  const own = parsePermissions(requester);
  return MODULE_KEYS.some(
    (key) => levelValue(target.modules?.[key]) > levelValue(own.modules?.[key])
  );
}

function validateBranchId(shopId, branchId) {
  if (branchId === undefined || branchId === null || branchId === '') return null;
  const branch = db.prepare(
    'SELECT id FROM branches WHERE id = ? AND shop_id = ? AND is_active = 1'
  ).get(branchId, shopId);
  if (!branch) {
    const err = new Error('Selected branch does not belong to this shop');
    err.status = 400;
    throw err;
  }
  return Number(branch.id);
}

function branchAssignmentFor(req, shopId, requestedBranchId, fallbackBranchId = null) {
  const provided = requestedBranchId !== undefined;
  let branchId = provided ? requestedBranchId : fallbackBranchId;
  if (provided) {
    branchId = validateBranchId(shopId, branchId);
  } else if (branchId) {
    const exists = db.prepare('SELECT id FROM branches WHERE id = ? AND shop_id = ?').get(branchId, shopId);
    branchId = exists ? Number(branchId) : null;
  }
  if (req.userBranchId) {
    if (branchId && Number(branchId) !== Number(req.userBranchId)) {
      const err = new Error('You do not have access to this branch');
      err.status = 403;
      throw err;
    }
    branchId = Number(req.userBranchId);
  }
  return branchId;
}

// List staff members for this shop
router.get('/', authenticateToken, requireShopAccess('staff:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const activeOnly = req.query.activeOnly === '1' || req.query.activeOnly === 'true';

    let query = `
      SELECT su.id AS staff_id, su.role, su.permissions_json, su.is_active, su.location_id, su.branch_id,
        su.created_at AS joined_at, su.updated_at,
        u.id AS user_id, u.full_name, u.email, u.phone, u.staff_id AS employee_id,
        u.is_active AS account_active,
        l.name AS location_name, l.code AS location_code,
        b.name AS branch_name, b.code AS branch_code
      FROM shop_users su
      JOIN users u ON su.user_id = u.id
      LEFT JOIN locations l ON su.location_id = l.id
      LEFT JOIN branches b ON su.branch_id = b.id
      WHERE su.shop_id = ?
    `;
    if (activeOnly) query += ' AND su.is_active = 1';
    query += ' ORDER BY su.is_active DESC, su.created_at DESC';

    const staff = db.prepare(query).all(shopId).map(serializeStaff);
    res.json({ staff });
  } catch (err) {
    console.error('List staff error:', err);
    res.status(500).json({ error: 'Failed to fetch staff members' });
  }
});

// Add or invite a staff member to this shop
router.post('/invite', authenticateToken, requireShopAccess('staff:add'), async (req, res) => {
  try {
    const shopId = req.shop.id;
    const {
      fullName,
      email,
      phone,
      tempPassword,
      password,
      permissions,
      role = 'STAFF',
      locationId,
      branchId,
      staffId
    } = req.body;

    if (!email || !fullName) {
      return res.status(400).json({ error: 'Full name and email are required' });
    }

    const desiredPassword = tempPassword || password || null;
    if (desiredPassword && String(desiredPassword).length < 6) {
      return res.status(400).json({ error: 'Password / PIN must be at least 6 characters long' });
    }

    const normalizedRole = String(role).toUpperCase();
    if (!['ADMIN', 'STAFF'].includes(normalizedRole)) {
      return res.status(400).json({ error: 'Role must be ADMIN or STAFF' });
    }

    if (normalizedRole === 'ADMIN' && !canGrantProtectedPermission(req)) {
      return res.status(403).json({ error: 'Only the shop owner can assign the Administrator role' });
    }

    const cleanEmail = email.toLowerCase().trim();

    if (locationId) {
      const loc = db.prepare('SELECT id FROM locations WHERE id = ? AND shop_id = ?').get(locationId, shopId);
      if (!loc) {
        return res.status(400).json({ error: 'Selected location does not belong to this shop' });
      }
    }

    const cleanPermissions = buildPermissions(permissions);
    if (!canGrantProtectedPermission(req) && grantsProtectedAccess(cleanPermissions)) {
      return res.status(403).json({ error: 'Only the shop owner can grant staff-management or settings permissions' });
    }
    if (!canGrantProtectedPermission(req) && permissionsExceed(cleanPermissions, req.effectivePermissions)) {
      return res.status(403).json({ error: 'You cannot grant permissions higher than your own access level' });
    }

    let assignedBranchId = null;
    if (branchId !== undefined) {
      assignedBranchId = branchAssignmentFor(req, shopId, branchId);
    } else if (req.userBranchId) {
      assignedBranchId = branchAssignmentFor(req, shopId, req.userBranchId);
    }

    const requestedStaffId = staffId ? String(staffId).trim().toUpperCase() : null;
    if (requestedStaffId) {
      const ownerOfId = db.prepare('SELECT id, email FROM users WHERE upper(staff_id) = ?').get(requestedStaffId);
      if (ownerOfId && ownerOfId.email.toLowerCase() !== cleanEmail) {
        return res.status(409).json({ error: `Staff ID ${requestedStaffId} is already in use` });
      }
    }

    let user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(cleanEmail);
    let userId;
    let createdNow = false;
    let generatedPassword = null;

    if (!user) {
      const pwd = desiredPassword || 'Staff@123';
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(pwd, salt);
      const newStaffId = requestedStaffId || generateStaffId();

      const userResult = db.prepare(`
        INSERT INTO users (full_name, email, phone, password_hash, role, staff_id, is_active, token_version)
        VALUES (?, ?, ?, ?, 'STAFF', ?, 1, 0)
      `).run(fullName.trim(), cleanEmail, phone || null, passwordHash, newStaffId);

      userId = userResult.lastInsertRowid;
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      createdNow = true;
      generatedPassword = desiredPassword ? null : 'Staff@123';
    } else {
      if (user.role === 'OWNER') {
        return res.status(409).json({ error: 'This email belongs to a shop owner account and cannot be added as staff' });
      }
      userId = user.id;
      if (requestedStaffId && user.staff_id && requestedStaffId !== String(user.staff_id).toUpperCase()) {
        return res.status(409).json({ error: 'This user already has a different staff ID' });
      }
      if (!user.staff_id) {
        db.prepare('UPDATE users SET staff_id = ? WHERE id = ?')
          .run(requestedStaffId || generateStaffId(), userId);
      }
      if (fullName && fullName.trim() !== user.full_name) {
        db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName.trim(), userId);
      }
      if (phone !== undefined && phone !== null) {
        db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(phone || null, userId);
      }
      if (desiredPassword) {
        const salt = bcrypt.genSaltSync(10);
        const passwordHash = bcrypt.hashSync(String(desiredPassword), salt);
        db.prepare('UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?')
          .run(passwordHash, userId);
      }
    }

    const existingStaff = db.prepare('SELECT * FROM shop_users WHERE shop_id = ? AND user_id = ?').get(shopId, userId);
    if (existingStaff && existingStaff.is_active) {
      return res.status(409).json({ error: 'This person is already an active staff member of this shop' });
    }
    if (req.userBranchId && existingStaff?.branch_id &&
        Number(existingStaff.branch_id) !== Number(req.userBranchId)) {
      return res.status(403).json({ error: 'You do not have access to this staff member\'s branch' });
    }

    const finalBranchId = branchId !== undefined
      ? assignedBranchId
      : (req.userBranchId ? Number(req.userBranchId) : (existingStaff?.branch_id || null));

    if (existingStaff) {
      db.prepare(`
        UPDATE shop_users
        SET role = ?, permissions_json = ?, is_active = 1, location_id = ?, branch_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(normalizedRole, JSON.stringify(cleanPermissions), locationId || null, finalBranchId, existingStaff.id);
    } else {
      db.prepare(`
        INSERT INTO shop_users (shop_id, user_id, role, permissions_json, is_active, location_id, branch_id, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?, CURRENT_TIMESTAMP)
      `).run(shopId, userId, normalizedRole, JSON.stringify(cleanPermissions), locationId || null, finalBranchId);
    }

    db.prepare('UPDATE users SET is_active = 1 WHERE id = ?').run(userId);
    const saved = staffRow(shopId, existingStaff ? existingStaff.id : db.prepare(
      'SELECT id FROM shop_users WHERE shop_id = ? AND user_id = ?'
    ).get(shopId, userId).id);

    let inviteEmail = null;
    if (createdNow) {
      const invitePassword = tempPassword || generatedPassword || 'Staff@123';
      inviteEmail = await sendStaffInvite({
        to: cleanEmail,
        fullName: fullName.trim(),
        shopName: req.shop.name,
        staffId: saved.employee_id,
        tempPassword: invitePassword,
        loginUrl: process.env.APP_URL || 'http://localhost:5000'
      });
    }

    res.status(201).json({
      message: `${fullName.trim()} was added to the shop successfully`,
      staff: serializeStaff(saved),
      tempPassword: generatedPassword || undefined,
      inviteEmail
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Invite staff error:', err);
    res.status(500).json({ error: 'Failed to add staff member' });
  }
});

// Update staff information, role, location, permissions and status
router.put('/:staffId', authenticateToken, requireShopAccess('staff:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;
    const {
      fullName,
      email,
      phone,
      permissions,
      role,
      locationId,
      branchId,
      isActive,
      tempPassword,
      password,
      staffId: employeeId
    } = req.body;

    const desiredPassword = tempPassword || password || null;
    if (desiredPassword && String(desiredPassword).length < 6) {
      return res.status(400).json({ error: 'Password / PIN must be at least 6 characters long' });
    }

    const staff = db.prepare(`
      SELECT su.*, u.email AS current_email, u.role AS account_role
      FROM shop_users su JOIN users u ON su.user_id = u.id
      WHERE su.id = ? AND su.shop_id = ?
    `).get(staffId, shopId);

    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found in this shop' });
    }

    if (req.userShopRole !== 'OWNER' && Number(staff.user_id) === Number(req.user.id)) {
      return res.status(403).json({ error: 'You cannot modify your own staff record. Ask the shop owner to make changes.' });
    }

    if (req.userShopRole !== 'OWNER' && staff.role === 'ADMIN') {
      return res.status(403).json({ error: 'Only the owner can modify an administrator account' });
    }

    if (req.userShopRole !== 'OWNER' && grantsProtectedAccess(parsePermissions(staff.permissions_json))) {
      return res.status(403).json({ error: 'Only the shop owner can modify a staff member with staff-management or settings access' });
    }

    if (req.userShopRole !== 'OWNER' && permissionsExceed(staff.permissions_json, req.effectivePermissions)) {
      return res.status(403).json({ error: 'You cannot modify a staff member with higher permissions than your own' });
    }

    const normalizedRole = role ? String(role).toUpperCase() : null;
    if (normalizedRole && !['ADMIN', 'STAFF'].includes(normalizedRole)) {
      return res.status(400).json({ error: 'Role must be ADMIN or STAFF' });
    }
    if (normalizedRole === 'ADMIN' && !canGrantProtectedPermission(req)) {
      return res.status(403).json({ error: 'Only the shop owner can assign the Administrator role' });
    }

    if (locationId !== undefined && locationId !== null && locationId !== '') {
      const loc = db.prepare('SELECT id FROM locations WHERE id = ? AND shop_id = ?').get(locationId, shopId);
      if (!loc) {
        return res.status(400).json({ error: 'Selected location does not belong to this shop' });
      }
    }

    let cleanPermissions = null;
    if (permissions !== undefined) {
      cleanPermissions = buildPermissions(permissions);
      if (!canGrantProtectedPermission(req) && grantsProtectedAccess(cleanPermissions)) {
        return res.status(403).json({ error: 'Only the shop owner can grant staff-management or settings permissions' });
      }
      if (!canGrantProtectedPermission(req) && permissionsExceed(cleanPermissions, req.effectivePermissions)) {
        return res.status(403).json({ error: 'You cannot grant permissions higher than your own access level' });
      }
    }

    const nextBranchId = branchAssignmentFor(req, shopId, branchId, staff.branch_id);

    if (email) {
      const cleanEmail = email.toLowerCase().trim();
      const other = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id <> ?').get(cleanEmail, staff.user_id);
      if (other) {
        return res.status(409).json({ error: 'Another account already uses this email address' });
      }
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(cleanEmail, staff.user_id);
    }

    if (employeeId) {
      const cleanEmployeeId = String(employeeId).trim().toUpperCase();
      const other = db.prepare('SELECT id FROM users WHERE upper(staff_id) = ? AND id <> ?').get(cleanEmployeeId, staff.user_id);
      if (other) {
        return res.status(409).json({ error: `Staff ID ${cleanEmployeeId} is already in use` });
      }
      db.prepare('UPDATE users SET staff_id = ? WHERE id = ?').run(cleanEmployeeId, staff.user_id);
    }

    if (fullName !== undefined || phone !== undefined) {
      const current = db.prepare('SELECT full_name, phone FROM users WHERE id = ?').get(staff.user_id);
      db.prepare('UPDATE users SET full_name = ?, phone = ? WHERE id = ?').run(
        fullName ? String(fullName).trim() : current.full_name,
        phone !== undefined ? (phone || null) : current.phone,
        staff.user_id
      );
    }

    if (desiredPassword) {
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(String(desiredPassword), salt);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, staff.user_id);
      revokeSessions(staff.user_id);
    }

    const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : staff.is_active;

    db.prepare(`
      UPDATE shop_users
      SET role = COALESCE(?, role),
          permissions_json = COALESCE(?, permissions_json),
          location_id = ?,
          branch_id = ?,
          is_active = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND shop_id = ?
    `).run(
      normalizedRole,
      cleanPermissions ? JSON.stringify(cleanPermissions) : null,
      locationId !== undefined ? (locationId || null) : staff.location_id,
      nextBranchId,
      nextActive,
      staffId,
      shopId
    );

    if (isActive !== undefined && !isActive) {
      revokeSessions(staff.user_id);
    }
    syncAccountStatus(staff.user_id);

    res.json({
      message: 'Staff member updated successfully',
      staff: serializeStaff(staffRow(shopId, staffId))
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Update staff error:', err);
    res.status(500).json({ error: 'Failed to update staff member' });
  }
});

// Revoke access (keeps the record for audit, disables login and invalidates sessions)
router.post('/:staffId/revoke', authenticateToken, requireShopAccess('staff:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;

    const staff = db.prepare('SELECT * FROM shop_users WHERE id = ? AND shop_id = ?').get(staffId, shopId);
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found in this shop' });
    }

    const blocked = managementBlockReason(req, staff);
    if (blocked) {
      return res.status(403).json({ error: blocked });
    }

    db.prepare('UPDATE shop_users SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(staffId);
    revokeSessions(staff.user_id);
    syncAccountStatus(staff.user_id);

    res.json({ message: 'Staff access revoked and active sessions invalidated' });
  } catch (err) {
    console.error('Revoke staff error:', err);
    res.status(500).json({ error: 'Failed to revoke staff access' });
  }
});

// Restore access for a previously revoked staff member
router.post('/:staffId/activate', authenticateToken, requireShopAccess('staff:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;

    const staff = db.prepare('SELECT * FROM shop_users WHERE id = ? AND shop_id = ?').get(staffId, shopId);
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found in this shop' });
    }

    const blocked = managementBlockReason(req, staff);
    if (blocked) {
      return res.status(403).json({ error: blocked });
    }

    db.prepare('UPDATE shop_users SET is_active = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(staffId);
    db.prepare('UPDATE users SET is_active = 1 WHERE id = ?').run(staff.user_id);

    res.json({ message: 'Staff access restored' });
  } catch (err) {
    console.error('Activate staff error:', err);
    res.status(500).json({ error: 'Failed to restore staff access' });
  }
});

// Remove staff member from this shop (history is preserved in stock_transactions)
router.delete('/:staffId', authenticateToken, requireShopAccess('staff:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;

    const staff = db.prepare('SELECT * FROM shop_users WHERE id = ? AND shop_id = ?').get(staffId, shopId);
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found in this shop' });
    }

    const blocked = managementBlockReason(req, staff);
    if (blocked) {
      return res.status(403).json({ error: blocked });
    }

    const transaction = db.transaction(() => {
      db.prepare('DELETE FROM shop_users WHERE id = ? AND shop_id = ?').run(staffId, shopId);
      revokeSessions(staff.user_id);
      syncAccountStatus(staff.user_id);
    });
    transaction();

    res.json({ message: 'Staff member removed. Historical transactions remain available for auditing.' });
  } catch (err) {
    console.error('Remove staff error:', err);
    res.status(500).json({ error: 'Failed to remove staff member' });
  }
});

// Activity audit trail for a staff member (authorized administrators only)
router.get('/:staffId/activity', authenticateToken, requireShopAccess('staff:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const staffId = req.params.staffId;
    const staff = db.prepare(`
      SELECT su.user_id, u.full_name, u.staff_id
      FROM shop_users su JOIN users u ON su.user_id = u.id
      WHERE su.id = ? AND su.shop_id = ?
    `).get(staffId, shopId);

    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found in this shop' });
    }

    const activity = db.prepare(`
      SELECT t.id, t.transaction_type, t.quantity, t.total_value, t.reason,
        t.reference_no, t.created_at, p.name AS product_name, p.product_code
      FROM stock_transactions t
      LEFT JOIN products p ON t.product_id = p.id
      WHERE t.shop_id = ? AND t.user_id = ?
      ORDER BY t.created_at DESC
      LIMIT 100
    `).all(shopId, staff.user_id);

    const summary = db.prepare(`
      SELECT COUNT(*) AS transaction_count,
        COALESCE(SUM(CASE WHEN transaction_type = 'STOCK_OUT' THEN total_value ELSE 0 END), 0) AS sales_value
      FROM stock_transactions WHERE shop_id = ? AND user_id = ?
    `).get(shopId, staff.user_id);

    res.json({ staff, activity, summary });
  } catch (err) {
    console.error('Staff activity error:', err);
    res.status(500).json({ error: 'Failed to fetch staff activity' });
  }
});

export default router;
