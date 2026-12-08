import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { JWT_SECRET, authenticateToken } from '../middleware/auth.js';
import { parsePermissions } from '../services/permissions.js';

const router = express.Router();

const SUPPORTED_LANGUAGES = ['en', 'ta', 'hi', 'te'];

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    staffId: user.staff_id || null,
    language: user.language || 'en'
  };
}

function signToken(user) {
  return jwt.sign(
    { userId: user.id, tv: Number(user.token_version || 0) },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// Step 2: Create an Account
router.post('/register', (req, res) => {
  try {
    const { fullName, email, phone, password, confirmPassword, language } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required' });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (existingUser) {
      return res.status(400).json({ error: 'An account with this email already exists' });
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);
    const safeLanguage = SUPPORTED_LANGUAGES.includes(language) ? language : 'en';

    const result = db.prepare(`
      INSERT INTO users (full_name, email, phone, password_hash, role, is_active, token_version, language)
      VALUES (?, ?, ?, ?, 'OWNER', 1, 0, ?)
    `).run(fullName.trim(), email.toLowerCase().trim(), phone || null, passwordHash, safeLanguage);

    const userId = result.lastInsertRowid;
    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const token = signToken(created);

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: publicUser(created)
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Server error during account registration' });
  }
});

// Step 1 & 2: Sign In (owners by email, staff by email or Staff ID)
router.post('/login', (req, res) => {
  try {
    const { email, identifier, staffId, password } = req.body;
    const loginId = String(identifier || email || staffId || '').trim();

    if (!loginId || !password) {
      return res.status(400).json({ error: 'Email / Staff ID and password are required' });
    }

    // Email logins keep working exactly as before. Anything that is not an
    // email is treated as a Staff ID (for example STF-1001). Staff IDs are
    // normalized so accidental spaces/case differences do not block sign-in.
    let user = null;
    if (loginId.includes('@')) {
      user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(loginId);
    } else {
      const normalizedStaffId = loginId.replace(/\s+/g, '').toUpperCase();
      user = db.prepare('SELECT * FROM users WHERE upper(trim(staff_id)) = ?').get(normalizedStaffId);
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid email, Staff ID, or password' });
    }

    if (user.is_active === 0) {
      return res.status(403).json({ error: 'This account has been deactivated. Please contact your administrator.' });
    }

    const isMatch = bcrypt.compareSync(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email, Staff ID, or password' });
    }

    // Staff without any active shop assignment and without owned shops cannot sign in.
    if (user.role !== 'OWNER') {
      const activeMemberships = db.prepare(
        'SELECT COUNT(*) AS count FROM shop_users WHERE user_id = ? AND is_active = 1'
      ).get(user.id).count;
      const ownedShops = db.prepare('SELECT COUNT(*) AS count FROM shops WHERE owner_id = ?').get(user.id).count;
      if (activeMemberships === 0 && ownedShops === 0) {
        return res.status(403).json({ error: 'Your access has been revoked. Please contact the shop owner.' });
      }
    }

    const token = signToken(user);

    res.json({
      message: 'Signed in successfully',
      token,
      user: publicUser(user)
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error during sign in' });
  }
});

// Get Current User Profile & Shops List
router.get('/me', authenticateToken, (req, res) => {
  try {
    // Owned shops
    const ownedShops = db.prepare('SELECT * FROM shops WHERE owner_id = ? ORDER BY created_at DESC').all(req.user.id);

    // Staff shops (active assignments only), including assigned location/branch details
    const staffShops = db.prepare(`
      SELECT s.*, su.role AS staff_role, su.permissions_json, su.location_id, su.branch_id,
        l.name AS assigned_location_name, l.code AS assigned_location_code,
        b.name AS assigned_branch_name, b.code AS assigned_branch_code
      FROM shops s
      JOIN shop_users su ON s.id = su.shop_id
      LEFT JOIN locations l ON su.location_id = l.id
      LEFT JOIN branches b ON su.branch_id = b.id
      WHERE su.user_id = ? AND su.is_active = 1
    `).all(req.user.id).map((shop) => ({
      ...shop,
      permissions: parsePermissions(shop.permissions_json)
    }));

    res.json({
      user: req.user,
      ownedShops,
      staffShops
    });
  } catch (err) {
    console.error('Me profile error:', err);
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
});

// Persist the signed-in user's preferred language
router.put('/language', authenticateToken, (req, res) => {
  try {
    const { language } = req.body;
    if (!SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({ error: 'Unsupported language. Supported: en, ta, hi, te' });
    }

    db.prepare('UPDATE users SET language = ? WHERE id = ?').run(language, req.user.id);
    res.json({ message: 'Language preference saved', language });
  } catch (err) {
    console.error('Save language error:', err);
    res.status(500).json({ error: 'Failed to save language preference' });
  }
});

// Let a signed-in user (owner or staff) change their own password / PIN
router.put('/password', authenticateToken, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(String(newPassword), salt);
    db.prepare('UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?')
      .run(passwordHash, user.id);

    const refreshed = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    res.json({
      message: 'Password updated successfully',
      token: signToken(refreshed),
      user: publicUser(refreshed)
    });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to update password' });
  }
});

// Invalidate the current session (all previously issued tokens for this account)
router.post('/logout', authenticateToken, (req, res) => {
  try {
    db.prepare('UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?').run(req.user.id);
    res.json({ message: 'Signed out securely' });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Failed to sign out' });
  }
});

export default router;
