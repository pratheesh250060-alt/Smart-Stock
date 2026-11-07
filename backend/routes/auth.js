import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { JWT_SECRET, authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Step 2: Create an Account
router.post('/register', (req, res) => {
  try {
    const { fullName, email, phone, password, confirmPassword } = req.body;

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

    const result = db.prepare(`
      INSERT INTO users (full_name, email, phone, password_hash, role)
      VALUES (?, ?, ?, ?, 'OWNER')
    `).run(fullName.trim(), email.toLowerCase().trim(), phone || null, passwordHash);

    const userId = result.lastInsertRowid;
    const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: {
        id: userId,
        fullName: fullName.trim(),
        email: email.toLowerCase().trim(),
        phone: phone || null,
        role: 'OWNER'
      }
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Server error during account registration' });
  }
});

// Step 1 & 2: Sign In
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = bcrypt.compareSync(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: 'Signed in successfully',
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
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

    // Staff shops
    const staffShops = db.prepare(`
      SELECT s.*, su.role as staff_role, su.permissions_json
      FROM shops s
      JOIN shop_users su ON s.id = su.shop_id
      WHERE su.user_id = ? AND su.is_active = 1
    `).all(req.user.id);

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

export default router;
