import db from './db.js';

export function seedSampleInventory(shopId, shopType, userId) {
  const transaction = db.transaction(() => {
    // 1. Create Sections and Locations based on Shop Type
    let sectionsData = [];
    let categoriesData = [];
    let productsData = [];

    const now = new Date();
    const addDays = (d, days) => {
      const copy = new Date(d);
      copy.setDate(copy.getDate() + days);
      return copy.toISOString().split('T')[0];
    };

    if (shopType === 'Medical / Pharmacy') {
      sectionsData = [
        {
          name: 'Section A: Tablet & Capsule Dispensary',
          desc: 'Primary medicine racks for prescription and OTC drugs',
          locations: [
            { name: 'Rack T1 - Shelf 1', code: 'MED-T1-S1', type: 'Shelf', capacity: 200, unit: 'Boxes' },
            { name: 'Rack T1 - Shelf 2', code: 'MED-T1-S2', type: 'Shelf', capacity: 200, unit: 'Boxes' },
            { name: 'Rack T2 - Shelf 1', code: 'MED-T2-S1', type: 'Shelf', capacity: 150, unit: 'Boxes' }
          ]
        },
        {
          name: 'Section B: Syrups & Liquids',
          desc: 'Bottles, suspensions, and tonics',
          locations: [
            { name: 'Rack S1 - Shelf 1', code: 'MED-S1-S1', type: 'Shelf', capacity: 80, unit: 'Bottles' },
            { name: 'Rack S1 - Shelf 2', code: 'MED-S1-S2', type: 'Shelf', capacity: 80, unit: 'Bottles' }
          ]
        },
        {
          name: 'Section C: Cold Storage & Vaccines',
          desc: 'Refrigerated medicine storage (2-8°C)',
          locations: [
            { name: 'Fridge 01 - Tray A', code: 'MED-REF-01', type: 'Cold Storage', capacity: 50, unit: 'Vials' }
          ]
        }
      ];

      categoriesData = [
        { name: 'Antibiotics', desc: 'Prescription bacterial infection meds' },
        { name: 'Pain Relief & Analgesics', desc: 'Pain management and fever reduction' },
        { name: 'Cough & Cold', desc: 'Syrups, lozenges, and antihistamines' },
        { name: 'Cardiovascular & Diabetes', desc: 'Daily maintenance medications' },
        { name: 'First Aid & Surgical', desc: 'Bandages, antiseptics, and disposables' }
      ];

      productsData = [
        {
          name: 'Paracetamol 650mg',
          brand: 'Dolo',
          variant: 'Strip of 15',
          sku: 'MED-DOLO-650',
          barcode: '8901148201011',
          purchase_price: 24.50,
          selling_price: 33.00,
          min_stock_level: 20,
          cat_idx: 1,
          loc_code: 'MED-T1-S1',
          shop_specific: { strength: '650mg', manufacturer: 'Micro Labs', batch_tracking: true, prescription_req: false },
          batches: [
            { batch_no: 'DOL-2026-A1', qty: 45, p_price: 24.50, mfg: addDays(now, -180), exp: addDays(now, 240) },
            { batch_no: 'DOL-2025-X9', qty: 8, p_price: 23.00, mfg: addDays(now, -360), exp: addDays(now, 12) } // Near expiry!
          ]
        },
        {
          name: 'Amoxicillin & Clavulanate 625mg',
          brand: 'Augmentin',
          variant: 'Strip of 10',
          sku: 'MED-AUG-625',
          barcode: '8901148202022',
          purchase_price: 135.00,
          selling_price: 185.00,
          min_stock_level: 15,
          cat_idx: 0,
          loc_code: 'MED-T1-S2',
          shop_specific: { strength: '625mg', manufacturer: 'GSK', batch_tracking: true, prescription_req: true },
          batches: [
            { batch_no: 'AUG-8821', qty: 30, p_price: 135.00, mfg: addDays(now, -90), exp: addDays(now, 300) }
          ]
        },
        {
          name: 'Cetirizine 10mg Tablets',
          brand: 'Cetzine',
          variant: 'Strip of 10',
          sku: 'MED-CET-10',
          barcode: '8901148203033',
          purchase_price: 18.00,
          selling_price: 28.00,
          min_stock_level: 25,
          cat_idx: 2,
          loc_code: 'MED-T2-S1',
          shop_specific: { strength: '10mg', manufacturer: 'Dr. Reddy', batch_tracking: true, prescription_req: false },
          batches: [
            { batch_no: 'CET-OLD-04', qty: 6, p_price: 17.50, mfg: addDays(now, -400), exp: addDays(now, -10) } // EXPIRED!
          ]
        },
        {
          name: 'Benadryl Cough Formula 100ml',
          brand: 'Benadryl',
          variant: '100ml Syrup Bottle',
          sku: 'MED-BEN-100',
          barcode: '8901148204044',
          purchase_price: 78.00,
          selling_price: 110.00,
          min_stock_level: 12,
          cat_idx: 2,
          loc_code: 'MED-S1-S1',
          shop_specific: { strength: '100ml', manufacturer: 'Johnson & Johnson', batch_tracking: true, prescription_req: false },
          batches: [
            { batch_no: 'BEN-SYR-09', qty: 3, p_price: 78.00, mfg: addDays(now, -60), exp: addDays(now, 280) } // LOW STOCK (3 <= 12)
          ]
        },
        {
          name: 'Human Insulin 100 IU/ml (40 IU)',
          brand: 'Insulatard',
          variant: '10ml Vial',
          sku: 'MED-INS-40',
          barcode: '8901148205055',
          purchase_price: 145.00,
          selling_price: 195.00,
          min_stock_level: 8,
          cat_idx: 3,
          loc_code: 'MED-REF-01',
          shop_specific: { strength: '40 IU/ml', manufacturer: 'Novo Nordisk', cold_chain: '2-8 C', prescription_req: true },
          batches: [
            { batch_no: 'INS-NOV-11', qty: 15, p_price: 145.00, mfg: addDays(now, -30), exp: addDays(now, 180) }
          ]
        }
      ];
    } else if (shopType === 'Clothing Store') {
      sectionsData = [
        {
          name: 'Section A: Men\'s Apparel',
          desc: 'Formal and casual shirts, trousers, and denims',
          locations: [
            { name: 'Rack M1 - Shirts', code: 'CLO-M1-SH', type: 'Rack', capacity: 100, unit: 'Pieces' },
            { name: 'Rack M2 - Denims', code: 'CLO-M2-DN', type: 'Rack', capacity: 80, unit: 'Pieces' }
          ]
        },
        {
          name: 'Section B: Women\'s Fashion',
          desc: 'Kurtis, dresses, and ethnic wear',
          locations: [
            { name: 'Rack W1 - Ethnic', code: 'CLO-W1-ET', type: 'Rack', capacity: 90, unit: 'Pieces' }
          ]
        }
      ];

      categoriesData = [
        { name: 'Men\'s Shirts', desc: 'Casual and formal wear' },
        { name: 'Denim & Jeans', desc: 'Slim, regular, and relaxed fits' },
        { name: 'Women\'s Ethnic Wear', desc: 'Kurtas and sets' },
        { name: 'T-Shirts & Polos', desc: 'Daily wear cotton tees' }
      ];

      productsData = [
        {
          name: 'Slim Fit Oxford Cotton Shirt',
          brand: 'Urban Classic',
          variant: 'Size 40 / Sky Blue',
          sku: 'CLO-SH-OX-40',
          barcode: '8902233441011',
          purchase_price: 520.00,
          selling_price: 999.00,
          min_stock_level: 5,
          cat_idx: 0,
          loc_code: 'CLO-M1-SH',
          shop_specific: { size: '40 (L)', color: 'Sky Blue', material: '100% Combed Cotton', fit: 'Slim Fit' },
          batches: [
            { batch_no: 'LOT-SH-2026', qty: 18, p_price: 520.00, mfg: addDays(now, -60), exp: null }
          ]
        },
        {
          name: 'Stretch Denim Jeans Dark Indigo',
          brand: 'DenimCo',
          variant: 'Size 32',
          sku: 'CLO-JN-32-DK',
          barcode: '8902233442022',
          purchase_price: 750.00,
          selling_price: 1499.00,
          min_stock_level: 8,
          cat_idx: 1,
          loc_code: 'CLO-M2-DN',
          shop_specific: { size: '32', color: 'Dark Indigo', material: '98% Cotton 2% Elastane', fit: 'Tapered' },
          batches: [
            { batch_no: 'LOT-JN-88', qty: 22, p_price: 750.00, mfg: addDays(now, -45), exp: null }
          ]
        },
        {
          name: 'Floral Print Anarkali Kurti',
          brand: 'Aava Collections',
          variant: 'Size M / Mustard Yellow',
          sku: 'CLO-KU-AN-M',
          barcode: '8902233443033',
          purchase_price: 420.00,
          selling_price: 899.00,
          min_stock_level: 6,
          cat_idx: 2,
          loc_code: 'CLO-W1-ET',
          shop_specific: { size: 'M (38)', color: 'Mustard Yellow', material: 'Rayon Viscose', sleeve: '3/4 Sleeve' },
          batches: [
            { batch_no: 'LOT-KU-01', qty: 2, p_price: 420.00, mfg: addDays(now, -90), exp: null } // Low stock
          ]
        }
      ];
    } else {
      // Default to Grocery Store / General Department Store
      sectionsData = [
        {
          name: 'Section A: Rice and Grains',
          desc: 'Bulk grains, basmati, and staple rice bags',
          locations: [
            { name: 'Rack A1 - Shelf 1', code: 'GRC-A1-S1', type: 'Shelf', capacity: 100, unit: 'Bags' },
            { name: 'Rack A1 - Shelf 2', code: 'GRC-A1-S2', type: 'Shelf', capacity: 100, unit: 'Bags' },
            { name: 'Rack A2 - Pallet Bay', code: 'GRC-A2-PL', type: 'Pallet', capacity: 200, unit: 'Bags' }
          ]
        },
        {
          name: 'Section B: Snacks & Confectionery',
          desc: 'Biscuits, chips, chocolates, and breakfast cereals',
          locations: [
            { name: 'Rack B1 - Shelf 1', code: 'GRC-B1-S1', type: 'Shelf', capacity: 150, unit: 'Packets' },
            { name: 'Rack B2 - Shelf 1', code: 'GRC-B2-S1', type: 'Shelf', capacity: 150, unit: 'Packets' }
          ]
        },
        {
          name: 'Section C: Edible Oils & Ghee',
          desc: 'Cooking oils, cold pressed oils, and dairy fats',
          locations: [
            { name: 'Rack C1 - Shelf 1', code: 'GRC-C1-S1', type: 'Shelf', capacity: 80, unit: 'Cans/Bottles' }
          ]
        },
        {
          name: 'Section D: Dairy & Cold Beverage',
          desc: 'Milk, butter, curd, paneer, and chilled beverages',
          locations: [
            { name: 'Chiller Unit 1', code: 'GRC-CHL-01', type: 'Cold Storage', capacity: 60, unit: 'Units' }
          ]
        }
      ];

      categoriesData = [
        { name: 'Rice and Grains', desc: 'Staples, raw rice, steamed rice, pulses' },
        { name: 'Snacks & Biscuits', desc: 'Packaged snacks and baked goods' },
        { name: 'Edible Oils', desc: 'Refined sunflower, groundnut, and mustard oils' },
        { name: 'Dairy Products', desc: 'Milk, curd, butter, and cheese' },
        { name: 'Beverages', desc: 'Tea, coffee, juices, and health drinks' },
        { name: 'Cleaning & Household', desc: 'Detergents, soaps, and disinfectants' }
      ];

      productsData = [
        {
          name: 'Ponni Boiled Rice',
          brand: 'Sri Murugan Supreme',
          variant: '5 kg Bag',
          sku: 'GRC-RICE-PONNI-5KG',
          barcode: '8901030010011',
          purchase_price: 250.00,
          selling_price: 290.00,
          min_stock_level: 10,
          cat_idx: 0,
          loc_code: 'GRC-A1-S1',
          shop_specific: { weight: '5 kg', uom: 'kg', package_type: 'Poly Bag', shelf_life: '12 Months' },
          batches: [
            { batch_no: 'BAT-PN-2026-01', qty: 25, p_price: 250.00, mfg: addDays(now, -60), exp: addDays(now, 300) },
            { batch_no: 'BAT-PN-2026-02', qty: 15, p_price: 255.00, mfg: addDays(now, -30), exp: addDays(now, 330) }
          ]
        },
        {
          name: 'Royal Basmati Rice Classic',
          brand: 'India Gate',
          variant: '1 kg Pouch',
          sku: 'GRC-RICE-BASM-1KG',
          barcode: '8901030020022',
          purchase_price: 130.00,
          selling_price: 165.00,
          min_stock_level: 8,
          cat_idx: 0,
          loc_code: 'GRC-A1-S2',
          shop_specific: { weight: '1 kg', uom: 'kg', package_type: 'Zipper Pouch', shelf_life: '24 Months' },
          batches: [
            { batch_no: 'BAT-BAS-08', qty: 4, p_price: 130.00, mfg: addDays(now, -120), exp: addDays(now, 200) } // LOW STOCK (4 <= 8)
          ]
        },
        {
          name: 'Fortune Sunlite Refined Sunflower Oil',
          brand: 'Fortune',
          variant: '1 Litre Pouch',
          sku: 'GRC-OIL-SUN-1L',
          barcode: '8901030030033',
          purchase_price: 118.00,
          selling_price: 135.00,
          min_stock_level: 15,
          cat_idx: 2,
          loc_code: 'GRC-C1-S1',
          shop_specific: { weight: '1 L', uom: 'L', package_type: 'Pouch', shelf_life: '9 Months' },
          batches: [
            { batch_no: 'BAT-OIL-771', qty: 35, p_price: 118.00, mfg: addDays(now, -40), exp: addDays(now, 220) },
            { batch_no: 'BAT-OIL-650', qty: 6, p_price: 115.00, mfg: addDays(now, -250), exp: addDays(now, 15) } // NEAR EXPIRY (15 days)
          ]
        },
        {
          name: 'Britannia Good Day Butter Cookies',
          brand: 'Britannia',
          variant: '200g Family Pack',
          sku: 'GRC-SNK-GD-200G',
          barcode: '8901030040044',
          purchase_price: 32.00,
          selling_price: 45.00,
          min_stock_level: 20,
          cat_idx: 1,
          loc_code: 'GRC-B1-S1',
          shop_specific: { weight: '200 g', uom: 'g', package_type: 'Foil Pack', shelf_life: '6 Months' },
          batches: [
            { batch_no: 'BAT-GD-101', qty: 50, p_price: 32.00, mfg: addDays(now, -20), exp: addDays(now, 160) },
            { batch_no: 'BAT-GD-092', qty: 10, p_price: 30.00, mfg: addDays(now, -190), exp: addDays(now, -5) } // EXPIRED (5 days ago)
          ]
        },
        {
          name: 'Amul Taaza Homogenised Milk',
          brand: 'Amul',
          variant: '500ml Tetra Pack',
          sku: 'GRC-MLK-AMUL-500',
          barcode: '8901030050055',
          purchase_price: 26.00,
          selling_price: 32.00,
          min_stock_level: 10,
          cat_idx: 3,
          loc_code: 'GRC-CHL-01',
          shop_specific: { weight: '500 ml', uom: 'ml', package_type: 'Tetra Pak', shelf_life: '90 Days' },
          batches: [
            { batch_no: 'BAT-MLK-55', qty: 24, p_price: 26.00, mfg: addDays(now, -15), exp: addDays(now, 75) }
          ]
        }
      ];
    }

    // Insert Sections and Locations
    const locMap = {};
    for (const sec of sectionsData) {
      const secResult = db.prepare('INSERT INTO sections (shop_id, name, description) VALUES (?, ?, ?)').run(shopId, sec.name, sec.desc);
      const secId = secResult.lastInsertRowid;

      for (const loc of sec.locations) {
        const locResult = db.prepare(`
          INSERT INTO locations (shop_id, section_id, name, code, type, capacity, capacity_unit)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(shopId, secId, loc.name, loc.code, loc.type, loc.capacity, loc.unit);
        locMap[loc.code] = locResult.lastInsertRowid;
      }
    }

    // Insert Categories
    const catMap = [];
    for (const cat of categoriesData) {
      const catResult = db.prepare('INSERT INTO categories (shop_id, name, description) VALUES (?, ?, ?)').run(shopId, cat.name, cat.desc);
      catMap.push(catResult.lastInsertRowid);
    }

    // Insert Products, Batches, Stock Transactions and Inventory Levels
    for (let i = 0; i < productsData.length; i++) {
      const p = productsData[i];
      const prodCode = `PRD-${1000 + i + 1}`;
      const catId = catMap[p.cat_idx] || null;
      const locId = locMap[p.loc_code] || null;

      const prodResult = db.prepare(`
        INSERT INTO products (
          product_code, shop_id, category_id, name, brand, variant, sku, barcode,
          purchase_price, selling_price, min_stock_level, default_location_id, shop_specific_fields
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        prodCode, shopId, catId, p.name, p.brand, p.variant, p.sku, p.barcode,
        p.purchase_price, p.selling_price, p.min_stock_level, locId, JSON.stringify(p.shop_specific)
      );
      const productId = prodResult.lastInsertRowid;

      // Seed Initial Price History
      db.prepare(`
        INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
        VALUES (?, ?, 'PURCHASE', 0, ?, 'Initial registration price', ?)
      `).run(shopId, productId, p.purchase_price, userId);

      db.prepare(`
        INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
        VALUES (?, ?, 'SELLING', 0, ?, 'Initial catalog retail price', ?)
      `).run(shopId, productId, p.selling_price, userId);

      // Add Batches & Stock-In transactions
      let totalStockForProduct = 0;
      for (const b of p.batches) {
        const batchResult = db.prepare(`
          INSERT INTO batches (
            shop_id, product_id, batch_number, initial_quantity, current_quantity,
            purchase_price, mfg_date, expiry_date, location_id, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          shopId, productId, b.batch_no, b.qty, b.qty,
          b.p_price, b.mfg, b.exp, locId,
          b.exp && new Date(b.exp) < now ? 'EXPIRED' : 'ACTIVE'
        );
        const batchId = batchResult.lastInsertRowid;
        totalStockForProduct += b.qty;

        // Record official Stock-In transaction
        db.prepare(`
          INSERT INTO stock_transactions (
            shop_id, transaction_type, product_id, batch_id, to_location_id,
            quantity, unit_price, total_value, reference_no, reason, user_id
          ) VALUES (?, 'STOCK_IN', ?, ?, ?, ?, ?, ?, ?, 'Initial inventory stock-in', ?)
        `).run(
          shopId, productId, batchId, locId,
          b.qty, b.p_price, b.qty * b.p_price,
          `STK-IN-${b.batch_no}`, userId
        );
      }

      // Update aggregate inventory level
      if (locId) {
        db.prepare(`
          INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET quantity = quantity + excluded.quantity
        `).run(shopId, productId, locId, totalStockForProduct);
      }
    }

    // Mark shop setup as completed with 'SAMPLE'
    db.prepare(`UPDATE shops SET setup_completed = 1, setup_method = 'SAMPLE' WHERE id = ?`).run(shopId);

    // Refresh and populate Alerts automatically
    generateSystemAlerts(shopId);
  });

  transaction();
}

export function generateSystemAlerts(shopId) {
  const now = new Date().toISOString().split('T')[0];
  const shop = db.prepare('SELECT settings_json FROM shops WHERE id = ?').get(shopId);
  const settings = JSON.parse(shop?.settings_json || '{"expiry_warning_days":30}');
  const warnDays = settings.expiry_warning_days || 30;

  const warnDate = new Date();
  warnDate.setDate(warnDate.getDate() + warnDays);
  const warnDateStr = warnDate.toISOString().split('T')[0];

  // 1. Clear previous unread automated alerts
  db.prepare(`DELETE FROM alerts WHERE shop_id = ? AND is_resolved = 0`).run(shopId);

  // 2. Low-Stock Alerts (Sum of active quantity <= min_stock_level)
  const lowStockProducts = db.prepare(`
    SELECT p.id, p.name, p.min_stock_level, COALESCE(SUM(i.quantity), 0) as current_stock
    FROM products p
    LEFT JOIN inventory_levels i ON p.id = i.product_id
    WHERE p.shop_id = ? AND p.is_active = 1
    GROUP BY p.id
    HAVING current_stock <= p.min_stock_level
  `).all(shopId);

  for (const item of lowStockProducts) {
    db.prepare(`
      INSERT INTO alerts (shop_id, type, product_id, title, message, severity)
      VALUES (?, 'LOW_STOCK', ?, ?, ?, 'WARNING')
    `).run(
      shopId, item.id,
      `Low Stock: ${item.name}`,
      `Current stock is ${item.current_stock} units, which is below the minimum threshold of ${item.min_stock_level}.`
    );
  }

  // 3. Near-Expiry Batches (expiry_date between now and warnDate)
  const nearExpiryBatches = db.prepare(`
    SELECT b.id as batch_id, b.batch_number, b.expiry_date, b.current_quantity, p.id as product_id, p.name as product_name
    FROM batches b
    JOIN products p ON b.product_id = p.id
    WHERE b.shop_id = ? AND b.current_quantity > 0 AND b.expiry_date IS NOT NULL
      AND b.expiry_date >= ? AND b.expiry_date <= ?
  `).all(shopId, now, warnDateStr);

  for (const b of nearExpiryBatches) {
    db.prepare(`
      INSERT INTO alerts (shop_id, type, product_id, batch_id, title, message, severity)
      VALUES (?, 'NEAR_EXPIRY', ?, ?, ?, ?, 'WARNING')
    `).run(
      shopId, b.product_id, b.batch_id,
      `Near Expiry: Batch ${b.batch_number}`,
      `${b.product_name} (${b.current_quantity} units remaining) will expire on ${b.expiry_date}.`
    );
  }

  // 4. Expired Batches (expiry_date < now)
  const expiredBatches = db.prepare(`
    SELECT b.id as batch_id, b.batch_number, b.expiry_date, b.current_quantity, p.id as product_id, p.name as product_name
    FROM batches b
    JOIN products p ON b.product_id = p.id
    WHERE b.shop_id = ? AND b.current_quantity > 0 AND b.expiry_date IS NOT NULL
      AND b.expiry_date < ?
  `).all(shopId, now);

  for (const b of expiredBatches) {
    db.prepare(`
      INSERT INTO alerts (shop_id, type, product_id, batch_id, title, message, severity)
      VALUES (?, 'EXPIRED', ?, ?, ?, ?, 'CRITICAL')
    `).run(
      shopId, b.product_id, b.batch_id,
      `Expired Stock Alert: Batch ${b.batch_number}`,
      `${b.product_name} (${b.current_quantity} units) expired on ${b.expiry_date}. Blocked from sale. Physical write-off required.`
    );
  }
}
