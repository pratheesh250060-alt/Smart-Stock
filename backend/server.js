import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import db, { initDatabase } from './db.js';
import { seedSampleInventory } from './sampleData.js';

import authRoutes from './routes/auth.js';
import shopsRoutes from './routes/shops.js';
import categoriesRoutes from './routes/categories.js';
import locationsRoutes from './routes/locations.js';
import productsRoutes from './routes/products.js';
import inventoryRoutes from './routes/inventory.js';
import batchesRoutes from './routes/batches.js';
import pricingRoutes from './routes/pricing.js';
import alertsRoutes from './routes/alerts.js';
import reportsRoutes from './routes/reports.js';
import staffRoutes from './routes/staff.js';
import importExportRoutes from './routes/import-export.js';
import visionRoutes from './routes/vision.js';
import aiRoutes from './routes/ai.js';
import branchesRoutes from './routes/branches.js';
import customersRoutes from './routes/customers.js';
import billingRoutes from './routes/billing.js';
import suppliersRoutes from './routes/suppliers.js';
import purchasesRoutes from './routes/purchases.js';
import gstReportsRoutes from './routes/gst-reports.js';
import selfScanRoutes from './routes/selfScan.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Initialize SQLite Schema
initDatabase();

// Seed Default Demo Account if DB is fresh
function seedInitialAdmin() {
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@smartstock.ai');
  if (!user) {
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync('password123', salt);

    const result = db.prepare(`
      INSERT INTO users (full_name, email, phone, password_hash, role)
      VALUES (?, ?, ?, ?, 'OWNER')
    `).run('Harish V (Store Owner)', 'demo@smartstock.ai', '+91 98765 43210', passwordHash);

    const userId = result.lastInsertRowid;

    // Create Sri Murugan Stores (matching prompt Step 3 example)
    const shopResult = db.prepare(`
      INSERT INTO shops (
        owner_id, name, type, owner_name, address, branches_count, currency, setup_completed, setup_method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'SAMPLE')
    `).run(
      userId,
      'Sri Murugan Stores',
      'Grocery Store',
      'Harish V',
      '124 Bazaar Main Road, T. Nagar, Chennai',
      1,
      'INR (₹)'
    );

    const shopId = shopResult.lastInsertRowid;

    // Seed sample inventory for Grocery Store
    seedSampleInventory(shopId, 'Grocery Store', userId);

    console.log('✅ Demo account seeded: demo@smartstock.ai / password123 with Sri Murugan Stores');
  }
}
seedInitialAdmin();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/shops', shopsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/locations', locationsRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/batches', batchesRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/import-export', importExportRoutes);
app.use('/api/vision', visionRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/branches', branchesRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/suppliers', suppliersRoutes);
app.use('/api/purchases', purchasesRoutes);
app.use('/api/reports/gst', gstReportsRoutes);
app.use('/api/self-scan', selfScanRoutes);

// Serve static frontend in production
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDist = path.join(__dirname, '../frontend/dist');

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    appName: 'SmartStock AI',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: `API endpoint ${req.method} ${req.path} not found` });
    }
    next();
  });
}

app.listen(PORT, () => {
  console.log(`🚀 SmartStock AI Application running at http://localhost:${PORT}`);
});
