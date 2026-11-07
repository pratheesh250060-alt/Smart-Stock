import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';

const router = express.Router();

// Step 4B: Preview CSV text/file content and extract headers & rows
router.post('/preview-csv', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const { csvContent } = req.body;

    if (!csvContent || typeof csvContent !== 'string') {
      return res.status(400).json({ error: 'Valid CSV content string is required' });
    }

    const lines = csvContent.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length < 2) {
      return res.status(400).json({ error: 'CSV file must contain a header row and at least one data row' });
    }

    // Simple robust CSV line parser handling quotes
    const parseCsvLine = (line) => {
      const result = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          inQuotes = !inQuotes;
        } else if (c === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += c;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const headers = parseCsvLine(lines[0]);
    const previewRows = lines.slice(1, 11).map((line, idx) => {
      const values = parseCsvLine(line);
      const rowObj = { _rowId: idx + 1 };
      headers.forEach((h, i) => {
        rowObj[h] = values[i] !== undefined ? values[i] : '';
      });
      return rowObj;
    });

    const totalRows = lines.length - 1;

    // Standard inventory fields for mapping
    const targetFields = [
      { key: 'name', label: 'Product Name', required: true },
      { key: 'category', label: 'Category Name', required: false },
      { key: 'brand', label: 'Brand', required: false },
      { key: 'variant', label: 'Variant / Pack Size', required: false },
      { key: 'sku', label: 'SKU Code', required: false },
      { key: 'barcode', label: 'Barcode / UPC', required: false },
      { key: 'purchase_price', label: 'Purchase Price', required: false },
      { key: 'selling_price', label: 'Selling Price', required: true },
      { key: 'min_stock_level', label: 'Minimum Stock Level', required: false },
      { key: 'storage_location', label: 'Storage Location Code/Name', required: false }
    ];

    // Smart auto-match mapping
    const suggestedMapping = {};
    headers.forEach(h => {
      const lower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (lower.includes('name') || lower.includes('product') || lower.includes('title') || lower.includes('item')) {
        if (!suggestedMapping['name']) suggestedMapping['name'] = h;
      } else if (lower.includes('category') || lower.includes('cat')) {
        suggestedMapping['category'] = h;
      } else if (lower.includes('brand') || lower.includes('mfg')) {
        suggestedMapping['brand'] = h;
      } else if (lower.includes('variant') || lower.includes('size') || lower.includes('weight')) {
        suggestedMapping['variant'] = h;
      } else if (lower.includes('sku') || lower.includes('code')) {
        suggestedMapping['sku'] = h;
      } else if (lower.includes('barcode') || lower.includes('upc') || lower.includes('ean')) {
        suggestedMapping['barcode'] = h;
      } else if (lower.includes('cost') || lower.includes('purchase')) {
        suggestedMapping['purchase_price'] = h;
      } else if (lower.includes('price') || lower.includes('selling') || lower.includes('mrp') || lower.includes('rate')) {
        suggestedMapping['selling_price'] = h;
      } else if (lower.includes('min') || lower.includes('reorder')) {
        suggestedMapping['min_stock_level'] = h;
      } else if (lower.includes('location') || lower.includes('rack') || lower.includes('shelf')) {
        suggestedMapping['storage_location'] = h;
      }
    });

    res.json({
      headers,
      previewRows,
      totalRows,
      targetFields,
      suggestedMapping
    });
  } catch (err) {
    console.error('CSV Preview error:', err);
    res.status(500).json({ error: 'Failed to process CSV file' });
  }
});

// Step 4B: Validate mapped rows and flag errors
router.post('/validate-import', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { rows, mapping } = req.body;

    if (!Array.isArray(rows) || !mapping) {
      return res.status(400).json({ error: 'Rows array and field mapping required' });
    }

    const validatedRows = [];
    let errorCount = 0;

    // Existing SKUs and Barcodes for collision checks
    const existingProducts = db.prepare('SELECT sku, barcode FROM products WHERE shop_id = ?').all(shopId);
    const existingSkus = new Set(existingProducts.map(p => p.sku && p.sku.toUpperCase()).filter(Boolean));
    const existingBarcodes = new Set(existingProducts.map(p => p.barcode).filter(Boolean));

    const seenSkusInBatch = new Set();

    rows.forEach((row, idx) => {
      const errors = [];
      const rowId = row._rowId || idx + 1;

      // Extract values according to mapping
      const name = (mapping.name ? row[mapping.name] : row.name || '').toString().trim();
      const category = (mapping.category ? row[mapping.category] : row.category || '').toString().trim();
      const brand = (mapping.brand ? row[mapping.brand] : row.brand || '').toString().trim();
      const variant = (mapping.variant ? row[mapping.variant] : row.variant || '').toString().trim();
      const sku = (mapping.sku ? row[mapping.sku] : row.sku || '').toString().trim().toUpperCase();
      const barcode = (mapping.barcode ? row[mapping.barcode] : row.barcode || '').toString().trim();
      const purchasePriceStr = (mapping.purchase_price ? row[mapping.purchase_price] : row.purchase_price || '0').toString().trim();
      const sellingPriceStr = (mapping.selling_price ? row[mapping.selling_price] : row.selling_price || '0').toString().trim();
      const minStockStr = (mapping.min_stock_level ? row[mapping.min_stock_level] : row.min_stock_level || '5').toString().trim();
      const storageLocation = (mapping.storage_location ? row[mapping.storage_location] : row.storage_location || '').toString().trim();

      // Validation Rules
      if (!name) {
        errors.push('Product Name is required.');
      }

      const purchasePrice = parseFloat(purchasePriceStr) || 0;
      if (isNaN(purchasePrice) || purchasePrice < 0) {
        errors.push('Purchase Price must be a non-negative number.');
      }

      const sellingPrice = parseFloat(sellingPriceStr) || 0;
      if (isNaN(sellingPrice) || sellingPrice <= 0) {
        errors.push('Selling Price must be a positive number.');
      }

      const minStock = parseFloat(minStockStr) || 0;
      if (isNaN(minStock) || minStock < 0) {
        errors.push('Minimum Stock Level must be non-negative.');
      }

      if (sku) {
        if (existingSkus.has(sku)) {
          errors.push(`SKU '${sku}' already exists in your shop.`);
        }
        if (seenSkusInBatch.has(sku)) {
          errors.push(`Duplicate SKU '${sku}' found in spreadsheet.`);
        }
        seenSkusInBatch.add(sku);
      }

      if (barcode && existingBarcodes.has(barcode)) {
        errors.push(`Barcode '${barcode}' already assigned to another product.`);
      }

      if (errors.length > 0) {
        errorCount++;
      }

      validatedRows.push({
        _rowId: rowId,
        name,
        category,
        brand,
        variant,
        sku,
        barcode,
        purchase_price: purchasePrice,
        selling_price: sellingPrice,
        min_stock_level: minStock,
        storage_location: storageLocation,
        isValid: errors.length === 0,
        errors
      });
    });

    res.json({
      validatedRows,
      totalRows: validatedRows.length,
      validCount: validatedRows.length - errorCount,
      errorCount,
      canImport: errorCount === 0
    });
  } catch (err) {
    console.error('Validate import error:', err);
    res.status(500).json({ error: 'Failed to validate spreadsheet data' });
  }
});

// Step 4B: Commit verified import rows into database
router.post('/commit-import', authenticateToken, requireShopAccess('add_products'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { rows } = req.body;

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'No rows provided to commit' });
    }

    const transaction = db.transaction(() => {
      // Cache categories and locations
      const categoriesMap = {};
      const catRows = db.prepare('SELECT id, name FROM categories WHERE shop_id = ?').all(shopId);
      catRows.forEach(c => { categoriesMap[c.name.toLowerCase()] = c.id; });

      const locationsMap = {};
      const locRows = db.prepare('SELECT id, name, code FROM locations WHERE shop_id = ?').all(shopId);
      locRows.forEach(l => {
        locationsMap[l.code.toUpperCase()] = l.id;
        locationsMap[l.name.toLowerCase()] = l.id;
      });

      let insertedCount = 0;

      for (const row of rows) {
        if (!row.name || !row.name.trim()) continue;

        // Auto-create category if missing
        let catId = null;
        if (row.category && row.category.trim()) {
          const catKey = row.category.trim().toLowerCase();
          if (categoriesMap[catKey]) {
            catId = categoriesMap[catKey];
          } else {
            const newCat = db.prepare('INSERT INTO categories (shop_id, name) VALUES (?, ?)').run(shopId, row.category.trim());
            catId = newCat.lastInsertRowid;
            categoriesMap[catKey] = catId;
          }
        }

        // Match location
        let locId = null;
        if (row.storage_location && row.storage_location.trim()) {
          const locKey = row.storage_location.trim().toUpperCase();
          if (locationsMap[locKey]) {
            locId = locationsMap[locKey];
          }
        }

        // Generate product code
        const countRow = db.prepare('SELECT COUNT(*) as count FROM products WHERE shop_id = ?').get(shopId);
        const productCode = `PRD-${1000 + countRow.count + 1}`;
        const autoSku = row.sku ? row.sku.trim().toUpperCase() : `${productCode}-${row.name.substring(0, 3).toUpperCase()}`;

        const prodResult = db.prepare(`
          INSERT INTO products (
            product_code, shop_id, category_id, name, brand, variant, sku, barcode,
            purchase_price, selling_price, min_stock_level, default_location_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          productCode, shopId, catId, row.name.trim(),
          row.brand || null, row.variant || null, autoSku, row.barcode || null,
          Number(row.purchase_price) || 0, Number(row.selling_price) || 0,
          Number(row.min_stock_level) || 5, locId
        );

        const productId = prodResult.lastInsertRowid;

        // Price history record
        db.prepare(`
          INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
          VALUES (?, ?, 'SELLING', 0, ?, 'Imported catalog selling price', ?)
        `).run(shopId, productId, Number(row.selling_price) || 0, req.user.id);

        insertedCount++;
      }

      // Mark shop setup as completed with IMPORT
      db.prepare(`UPDATE shops SET setup_completed = 1, setup_method = 'IMPORT' WHERE id = ?`).run(shopId);

      return insertedCount;
    });

    const totalInserted = transaction();

    res.json({
      message: `Successfully imported ${totalInserted} products into shop catalog. Initial stock remains 0 until stock-in.`
    });
  } catch (err) {
    console.error('Commit import error:', err);
    res.status(500).json({ error: 'Failed to commit imported products' });
  }
});

// Full Shop Backup & Data Export (JSON)
router.get('/backup', authenticateToken, requireShopAccess('change_settings'), (req, res) => {
  try {
    const shopId = req.shop.id;

    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
    const sections = db.prepare('SELECT * FROM sections WHERE shop_id = ?').all(shopId);
    const locations = db.prepare('SELECT * FROM locations WHERE shop_id = ?').all(shopId);
    const categories = db.prepare('SELECT * FROM categories WHERE shop_id = ?').all(shopId);
    const products = db.prepare('SELECT * FROM products WHERE shop_id = ?').all(shopId);
    const batches = db.prepare('SELECT * FROM batches WHERE shop_id = ?').all(shopId);
    const inventory = db.prepare('SELECT * FROM inventory_levels WHERE shop_id = ?').all(shopId);
    const transactions = db.prepare('SELECT * FROM stock_transactions WHERE shop_id = ?').all(shopId);
    const priceHistory = db.prepare('SELECT * FROM price_history WHERE shop_id = ?').all(shopId);

    const backupData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      shop,
      sections,
      locations,
      categories,
      products,
      batches,
      inventory,
      transactions,
      priceHistory
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=smartstock_backup_${shop.name.replace(/\s+/g, '_')}_${Date.now()}.json`);
    res.send(JSON.stringify(backupData, null, 2));
  } catch (err) {
    console.error('Backup error:', err);
    res.status(500).json({ error: 'Failed to generate backup' });
  }
});

export default router;
