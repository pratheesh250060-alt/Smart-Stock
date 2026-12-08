import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// The database path can be overridden for isolated integration tests.
// Production/local development still defaults to backend/smartstock.db.
const dbPath = process.env.SMARTSTOCK_DB_PATH
  ? path.resolve(process.env.SMARTSTOCK_DB_PATH)
  : path.join(__dirname, 'smartstock.db');
const db = new Database(dbPath);

// Enable WAL mode for high performance concurrent reads and writes
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'OWNER',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      custom_type TEXT,
      owner_name TEXT,
      address TEXT,
      branches_count INTEGER DEFAULT 1,
      currency TEXT DEFAULT 'INR (₹)',
      setup_completed INTEGER DEFAULT 0,
      setup_method TEXT,
      settings_json TEXT DEFAULT '{"expiry_warning_days":30,"low_stock_default":5,"picking_strategy":"FEFO"}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shop_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT DEFAULT 'STAFF',
      permissions_json TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(shop_id, user_id),
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      section_id INTEGER,
      parent_location_id INTEGER,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      type TEXT NOT NULL,
      capacity REAL DEFAULT 100,
      capacity_unit TEXT DEFAULT 'Units',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL,
      FOREIGN KEY (parent_location_id) REFERENCES locations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      parent_id INTEGER DEFAULT NULL,
      name TEXT NOT NULL,
      description TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_code TEXT NOT NULL,
      shop_id INTEGER NOT NULL,
      category_id INTEGER,
      name TEXT NOT NULL,
      brand TEXT,
      variant TEXT,
      sku TEXT,
      barcode TEXT,
      purchase_price REAL NOT NULL DEFAULT 0.0,
      selling_price REAL NOT NULL DEFAULT 0.0,
      min_stock_level REAL NOT NULL DEFAULT 5.0,
      default_location_id INTEGER,
      shop_specific_fields TEXT DEFAULT '{}',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
      FOREIGN KEY (default_location_id) REFERENCES locations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      batch_number TEXT NOT NULL,
      initial_quantity REAL NOT NULL,
      current_quantity REAL NOT NULL,
      purchase_price REAL NOT NULL,
      mfg_date DATE,
      expiry_date DATE,
      location_id INTEGER,
      status TEXT DEFAULT 'ACTIVE',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_levels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      location_id INTEGER NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(shop_id, product_id, location_id),
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS stock_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      transaction_type TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      batch_id INTEGER,
      from_location_id INTEGER,
      to_location_id INTEGER,
      quantity REAL NOT NULL,
      unit_price REAL DEFAULT 0,
      total_value REAL DEFAULT 0,
      reference_no TEXT,
      reason TEXT,
      user_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
      FOREIGN KEY (from_location_id) REFERENCES locations(id) ON DELETE SET NULL,
      FOREIGN KEY (to_location_id) REFERENCES locations(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      price_type TEXT NOT NULL,
      old_price REAL NOT NULL,
      new_price REAL NOT NULL,
      effective_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      reason TEXT,
      changed_by INTEGER,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      product_id INTEGER,
      batch_id INTEGER,
      location_id INTEGER,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT DEFAULT 'WARNING',
      is_read INTEGER DEFAULT 0,
      is_resolved INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE,
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_products_shop ON products(shop_id);
    CREATE INDEX IF NOT EXISTS idx_batches_product ON batches(product_id);
    CREATE INDEX IF NOT EXISTS idx_batches_expiry ON batches(expiry_date);
    CREATE INDEX IF NOT EXISTS idx_inventory_shop_prod ON inventory_levels(shop_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_shop ON stock_transactions(shop_id);
    CREATE INDEX IF NOT EXISTS idx_alerts_shop ON alerts(shop_id);
  `);

  runMigrations(db);
}

/**
 * Adds columns/indexes introduced by newer releases without destroying data.
 * SQLite does not support "ADD COLUMN IF NOT EXISTS", so columns are inspected first.
 */
function runMigrations(database) {
  const addColumn = (table, column, definition) => {
    const columns = database.prepare(`PRAGMA table_info(${table})`).all();
    if (!columns.some((c) => c.name === column)) {
      database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  database.exec(`
    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      code TEXT,
      address TEXT,
      phone TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT,
      address TEXT,
      notes TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      invoice_no TEXT NOT NULL,
      customer_id INTEGER,
      customer_name TEXT,
      customer_mobile TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      discount_total REAL NOT NULL DEFAULT 0,
      tax_total REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      tax_inclusive INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'CASH',
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      notes TEXT,
      created_by INTEGER,
      is_voided INTEGER DEFAULT 0,
      void_reason TEXT,
      voided_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      shop_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      product_code TEXT,
      brand TEXT,
      variant TEXT,
      unit_price REAL NOT NULL DEFAULT 0,
      quantity REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0,
      taxable_value REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      location_id INTEGER,
      batch_allocations TEXT,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_branches_shop ON branches(shop_id, is_active);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_branch_mobile
      ON customers(branch_id, mobile) WHERE is_active = 1;
    CREATE INDEX IF NOT EXISTS idx_customers_shop ON customers(shop_id);
    CREATE INDEX IF NOT EXISTS idx_customers_mobile ON customers(mobile);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_shop_no ON invoices(shop_id, invoice_no);
    CREATE INDEX IF NOT EXISTS idx_invoices_branch ON invoices(branch_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
    CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
  `);

  // Seed a default "Main Branch" for every shop so legacy data is branch-aware.
  const shopsWithoutBranch = database.prepare(`
    SELECT s.id FROM shops s
    WHERE NOT EXISTS (SELECT 1 FROM branches b WHERE b.shop_id = s.id)
  `).all();
  if (shopsWithoutBranch.length > 0) {
    const insertBranch = database.prepare(
      'INSERT INTO branches (shop_id, name, code, address, phone) VALUES (?, ?, ?, ?, ?)'
    );
    for (const shop of shopsWithoutBranch) {
      const fullShop = database.prepare('SELECT * FROM shops WHERE id = ?').get(shop.id);
      let code = 'MAIN';
      let attempt = 0;
      while (database.prepare('SELECT id FROM branches WHERE shop_id = ? AND name = ?').get(shop.id, 'Main Branch')) {
        code = `MAIN-${++attempt}`;
        break;
      }
      insertBranch.run(shop.id, 'Main Branch', code, fullShop.address || '', '');
    }
    // Clean any legacy branch rows that recorded the owner name as a phone
    database.exec(`UPDATE branches SET phone = '' WHERE phone IS NOT NULL AND phone = (SELECT owner_name FROM shops WHERE shops.id = branches.shop_id)`);
  }

  // Staff identity, account status, session revocation, language preference
  addColumn('users', 'staff_id', 'TEXT');
  addColumn('users', 'is_active', 'INTEGER DEFAULT 1');
  addColumn('users', 'token_version', 'INTEGER DEFAULT 0');
  addColumn('users', 'language', "TEXT DEFAULT 'en'");

  // Staff assignment to a specific store location/branch + lifecycle tracking
  addColumn('shop_users', 'location_id', 'INTEGER');
  addColumn('shop_users', 'branch_id', 'INTEGER');
  addColumn('shop_users', 'updated_at', 'DATETIME');

  // Product archival metadata (archived products keep their transaction history)
  addColumn('products', 'archived_at', 'DATETIME');

  // Product-level GST rate
  addColumn('products', 'gst_rate', 'REAL DEFAULT 0');

  // Remove product image columns (image feature was removed from the product)
  const dropColumn = (table, column) => {
    const columns = database.prepare(`PRAGMA table_info(${table})`).all();
    if (columns.some((c) => c.name === column)) {
      database.exec(`ALTER TABLE ${table} DROP COLUMN ${column}`);
    }
  };
  dropColumn('products', 'image_url');
  dropColumn('products', 'image_source');
  dropColumn('products', 'image_fetched_at');

  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_staff_id
      ON users(staff_id) WHERE staff_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_products_shop_barcode ON products(shop_id, barcode);
    CREATE INDEX IF NOT EXISTS idx_products_shop_sku ON products(shop_id, sku);
    CREATE INDEX IF NOT EXISTS idx_shop_users_shop ON shop_users(shop_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_shop_users_branch ON shop_users(shop_id, branch_id);
  `);

  // Backfill staff IDs for any existing non-owner accounts that lack one.
  const missing = database.prepare(
    "SELECT id FROM users WHERE (role IS NULL OR role <> 'OWNER') AND (staff_id IS NULL OR staff_id = '')"
  ).all();
  if (missing.length > 0) {
    const next = database.prepare("SELECT COALESCE(MAX(CAST(SUBSTR(staff_id, 5) AS INTEGER)), 1000) AS n FROM users WHERE staff_id LIKE 'STF-%'").get().n;
    let counter = Math.max(Number(next) || 0, 1000);
    const update = database.prepare('UPDATE users SET staff_id = ? WHERE id = ?');
    for (const row of missing) {
      counter += 1;
      update.run(`STF-${counter}`, row.id);
    }
  }

  // ---- GST & Supplier extension (additive migration; preserves all records) ----
  database.exec(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_code TEXT NOT NULL,
      shop_id INTEGER NOT NULL,
      branch_id INTEGER,
      name TEXT NOT NULL,
      company_name TEXT,
      gstin TEXT,
      mobile TEXT,
      alt_mobile TEXT,
      email TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      state_code TEXT,
      pin_code TEXT,
      gst_registration_type TEXT NOT NULL DEFAULT 'UNREGISTERED',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      purchase_no TEXT NOT NULL,
      supplier_id INTEGER,
      supplier_name TEXT,
      supplier_gstin TEXT,
      supplier_invoice_no TEXT,
      supplier_invoice_date DATE,
      supply_type TEXT NOT NULL DEFAULT 'INTRA',
      subtotal REAL NOT NULL DEFAULT 0,
      discount_total REAL NOT NULL DEFAULT 0,
      tax_total REAL NOT NULL DEFAULT 0,
      cgst_total REAL NOT NULL DEFAULT 0,
      sgst_total REAL NOT NULL DEFAULT 0,
      igst_total REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      notes TEXT,
      created_by INTEGER,
      is_voided INTEGER DEFAULT 0,
      void_reason TEXT,
      voided_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL,
      shop_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      hsn_code TEXT,
      quantity REAL NOT NULL DEFAULT 0,
      unit_cost REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 0,
      taxable_value REAL NOT NULL DEFAULT 0,
      cgst_amount REAL NOT NULL DEFAULT 0,
      sgst_amount REAL NOT NULL DEFAULT 0,
      igst_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      location_id INTEGER,
      batch_allocations TEXT,
      FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_suppliers_shop ON suppliers(shop_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_shop_gstin
      ON suppliers(shop_id, gstin) WHERE gstin IS NOT NULL AND gstin <> '' AND status <> 'ARCHIVED';
    CREATE INDEX IF NOT EXISTS idx_purchases_shop ON purchases(shop_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_purchases_branch ON purchases(branch_id, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_shop_no ON purchases(shop_id, purchase_no);
    CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id);
  `);

  // Product-level GST configuration (HSN classification, tax category,
  // inclusive/exclusive pricing override and effective date)
  addColumn('products', 'hsn_code', 'TEXT');
  addColumn('products', 'tax_category', 'TEXT');
  addColumn('products', 'tax_inclusive', 'INTEGER');
  addColumn('products', 'gst_effective_from', 'DATE');

  // Branch GST business details (each branch can have its own GSTIN)
  addColumn('branches', 'legal_name', 'TEXT');
  addColumn('branches', 'gstin', 'TEXT');
  addColumn('branches', 'state', 'TEXT');
  addColumn('branches', 'state_code', 'TEXT');
  addColumn('branches', 'registered_address', 'TEXT');
  addColumn('branches', 'gst_registration_type', 'TEXT');

  // Invoice-level GST breakdown + supply snapshot (historical tax preservation)
  addColumn('invoices', 'supply_type', "TEXT DEFAULT 'INTRA'");
  addColumn('invoices', 'cgst_total', 'REAL NOT NULL DEFAULT 0');
  addColumn('invoices', 'sgst_total', 'REAL NOT NULL DEFAULT 0');
  addColumn('invoices', 'igst_total', 'REAL NOT NULL DEFAULT 0');
  addColumn('invoices', 'branch_gstin', 'TEXT');
  addColumn('invoices', 'place_of_supply', 'TEXT');

  // Invoice-item GST/HSN snapshot columns
  addColumn('invoice_items', 'hsn_code', 'TEXT');
  addColumn('invoice_items', 'cgst_amount', 'REAL NOT NULL DEFAULT 0');
  addColumn('invoice_items', 'sgst_amount', 'REAL NOT NULL DEFAULT 0');
  addColumn('invoice_items', 'igst_amount', 'REAL NOT NULL DEFAULT 0');

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_invoice_items_hsn ON invoice_items(hsn_code);
    CREATE INDEX IF NOT EXISTS idx_invoice_items_rate ON invoice_items(tax_rate);
    CREATE INDEX IF NOT EXISTS idx_purchases_invoice_no ON purchases(supplier_invoice_no);
  `);

  // ---- Legacy customer self-scanning cleanup ----
  // The self-scanning feature has been removed. Drop its tables (children
  // first to satisfy foreign keys) so existing databases do not retain
  // unused self-scanning data.
  database.exec(`
    DROP TABLE IF EXISTS order_items;
    DROP TABLE IF EXISTS stock_reservations;
    DROP TABLE IF EXISTS payments;
    DROP TABLE IF EXISTS verification_logs;
    DROP TABLE IF EXISTS orders;
    DROP TABLE IF EXISTS cart_items;
    DROP TABLE IF EXISTS carts;
    DROP TABLE IF EXISTS scan_events;
    DROP TABLE IF EXISTS shopping_sessions;
    DROP TABLE IF EXISTS customer_otps;
  `);

  // Remove the self-scan-only invoice columns when the SQLite build supports
  // ALTER TABLE ... DROP COLUMN. Ignore failures so startup never breaks.
  const invoiceColumns = database.prepare('PRAGMA table_info(invoices)').all().map((c) => c.name);
  for (const legacyColumn of ['source', 'self_scan_order_id']) {
    if (invoiceColumns.includes(legacyColumn)) {
      try {
        database.exec(`ALTER TABLE invoices DROP COLUMN ${legacyColumn}`);
      } catch (err) {
        console.warn(`Could not drop legacy invoice column ${legacyColumn}: ${err.message}`);
      }
    }
  }
}

export default db;
