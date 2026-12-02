import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';
import { generateSystemAlerts } from '../sampleData.js';

const router = express.Router();

// Step 9: Stock In (Receiving New Stock)
router.post('/stock-in', authenticateToken, requireShopAccess('inventory:add'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const {
      productId,
      quantity,
      purchasePrice,
      batchNumber,
      mfgDate,
      expiryDate,
      locationId,
      referenceNo,
      reason = 'Stock In / Purchase Received'
    } = req.body;

    const qty = Number(quantity);
    if (!productId || !qty || qty <= 0) {
      return res.status(400).json({ error: 'Valid product and positive quantity are required' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const locId = locationId || product.default_location_id;
    if (!locId) {
      return res.status(400).json({ error: 'Storage location must be selected for stock-in' });
    }

    const costPrice = purchasePrice !== undefined ? Number(purchasePrice) : product.purchase_price;
    const batchNo = batchNumber ? batchNumber.trim().toUpperCase() : `BAT-${Date.now().toString().slice(-6)}`;

    const now = new Date();
    const isExpired = expiryDate && new Date(expiryDate) < now;

    const transaction = db.transaction(() => {
      // 1. Create or update batch
      const batchResult = db.prepare(`
        INSERT INTO batches (
          shop_id, product_id, batch_number, initial_quantity, current_quantity,
          purchase_price, mfg_date, expiry_date, location_id, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, batchNo, qty, qty, costPrice,
        mfgDate || null, expiryDate || null, locId,
        isExpired ? 'EXPIRED' : 'ACTIVE'
      );
      const batchId = batchResult.lastInsertRowid;

      // 2. Update aggregate inventory level for location
      db.prepare(`
        INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET 
          quantity = quantity + excluded.quantity,
          updated_at = CURRENT_TIMESTAMP
      `).run(shopId, productId, locId, qty);

      // 3. Record traceable stock transaction
      db.prepare(`
        INSERT INTO stock_transactions (
          shop_id, transaction_type, product_id, batch_id, to_location_id,
          quantity, unit_price, total_value, reference_no, reason, user_id
        ) VALUES (?, 'STOCK_IN', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, batchId, locId, qty, costPrice, qty * costPrice,
        referenceNo || `IN-${Date.now().toString().slice(-6)}`,
        reason, req.user.id
      );

      // 4. If purchase price changed, log in price_history and update product master
      if (costPrice !== product.purchase_price && costPrice > 0) {
        db.prepare(`
          INSERT INTO price_history (shop_id, product_id, price_type, old_price, new_price, reason, changed_by)
          VALUES (?, ?, 'PURCHASE', ?, ?, 'Purchase price update from stock-in', ?)
        `).run(shopId, productId, product.purchase_price, costPrice, req.user.id);

        db.prepare(`UPDATE products SET purchase_price = ? WHERE id = ?`).run(costPrice, productId);
      }
    });

    transaction();
    generateSystemAlerts(shopId);

    res.status(201).json({
      message: `Stock-in of ${qty} units confirmed successfully`,
      productId,
      batchNumber: batchNo
    });
  } catch (err) {
    console.error('Stock-in error:', err);
    res.status(500).json({ error: 'Failed to record stock-in transaction' });
  }
});

// Step 9: Stock Out (Sales, Dispatches, Outward Movements)
router.post('/stock-out', authenticateToken, requireShopAccess('inventory:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const {
      productId,
      quantity,
      batchId,
      locationId,
      reason = 'Sale / Outward Dispatch',
      referenceNo
    } = req.body;

    const qty = Number(quantity);
    if (!productId || !qty || qty <= 0) {
      return res.status(400).json({ error: 'Valid product and positive quantity required' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Step 11 Business Rule Check: Expired batches must not be sold
    if (batchId) {
      const batch = db.prepare('SELECT * FROM batches WHERE id = ? AND shop_id = ?').get(batchId, shopId);
      if (!batch) {
        return res.status(404).json({ error: 'Specified batch not found' });
      }
      if (batch.expiry_date && new Date(batch.expiry_date) < new Date()) {
        return res.status(400).json({
          error: `Batch ${batch.batch_number} has expired on ${batch.expiry_date} and cannot be sold. Please use Damaged/Expired Stock disposal.`
        });
      }
      if (batch.current_quantity < qty) {
        return res.status(400).json({
          error: `Insufficient batch quantity. Batch ${batch.batch_number} has only ${batch.current_quantity} units available.`
        });
      }
    }

    // Check location inventory
    const locId = locationId || product.default_location_id;
    const invLevel = db.prepare('SELECT quantity FROM inventory_levels WHERE shop_id = ? AND product_id = ? AND location_id = ?').get(shopId, productId, locId);
    
    if (!invLevel || invLevel.quantity < qty) {
      return res.status(400).json({
        error: `Insufficient stock at location. Available: ${invLevel ? invLevel.quantity : 0}, Requested: ${qty}`
      });
    }

    const transaction = db.transaction(() => {
      // 1. Decrement inventory level
      db.prepare(`
        UPDATE inventory_levels 
        SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
        WHERE shop_id = ? AND product_id = ? AND location_id = ?
      `).run(qty, shopId, productId, locId);

      // 2. Decrement batch quantity if batch selected, or auto-pick FEFO
      let deductedBatchId = batchId || null;
      if (deductedBatchId) {
        db.prepare(`
          UPDATE batches 
          SET current_quantity = current_quantity - ?
          WHERE id = ?
        `).run(qty, deductedBatchId);
      } else {
        // Automatic FEFO deduction (First Expiring First Out)
        const activeBatches = db.prepare(`
          SELECT * FROM batches 
          WHERE product_id = ? AND current_quantity > 0 
          ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC
        `).all(productId);

        let remainingToDeduct = qty;
        for (const b of activeBatches) {
          if (remainingToDeduct <= 0) break;
          const take = Math.min(b.current_quantity, remainingToDeduct);
          db.prepare('UPDATE batches SET current_quantity = current_quantity - ? WHERE id = ?').run(take, b.id);
          remainingToDeduct -= take;
          deductedBatchId = b.id;
        }
      }

      // 3. Record stock transaction
      db.prepare(`
        INSERT INTO stock_transactions (
          shop_id, transaction_type, product_id, batch_id, from_location_id,
          quantity, unit_price, total_value, reference_no, reason, user_id
        ) VALUES (?, 'STOCK_OUT', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, deductedBatchId, locId, qty,
        product.selling_price, qty * product.selling_price,
        referenceNo || `OUT-${Date.now().toString().slice(-6)}`,
        reason, req.user.id
      );
    });

    transaction();
    generateSystemAlerts(shopId);

    res.json({
      message: `Stock out of ${qty} units recorded successfully`,
      productId,
      quantity: qty
    });
  } catch (err) {
    console.error('Stock-out error:', err);
    res.status(500).json({ error: 'Failed to record stock-out transaction' });
  }
});

// Step 9: Transfer Stock (Between Locations)
router.post('/transfer', authenticateToken, requireShopAccess('inventory:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { productId, fromLocationId, toLocationId, quantity, batchId, reason = 'Internal Location Transfer' } = req.body;

    const qty = Number(quantity);
    if (!productId || !fromLocationId || !toLocationId || !qty || qty <= 0) {
      return res.status(400).json({ error: 'Product, source location, destination location, and quantity are required' });
    }

    if (fromLocationId === toLocationId) {
      return res.status(400).json({ error: 'Source and destination locations cannot be identical' });
    }

    // Verify source stock
    const sourceStock = db.prepare(`
      SELECT quantity FROM inventory_levels 
      WHERE shop_id = ? AND product_id = ? AND location_id = ?
    `).get(shopId, productId, fromLocationId);

    if (!sourceStock || sourceStock.quantity < qty) {
      return res.status(400).json({
        error: `Insufficient stock at source location. Available: ${sourceStock ? sourceStock.quantity : 0}`
      });
    }

    const transaction = db.transaction(() => {
      // 1. Decrement source location
      db.prepare(`
        UPDATE inventory_levels 
        SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
        WHERE shop_id = ? AND product_id = ? AND location_id = ?
      `).run(qty, shopId, productId, fromLocationId);

      // 2. Increment destination location
      db.prepare(`
        INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET 
          quantity = quantity + excluded.quantity,
          updated_at = CURRENT_TIMESTAMP
      `).run(shopId, productId, toLocationId, qty);

      // 3. Update batch location if batch specified
      if (batchId) {
        db.prepare('UPDATE batches SET location_id = ? WHERE id = ?').run(toLocationId, batchId);
      }

      // 4. Record stock transfer transaction
      db.prepare(`
        INSERT INTO stock_transactions (
          shop_id, transaction_type, product_id, batch_id, from_location_id, to_location_id,
          quantity, reference_no, reason, user_id
        ) VALUES (?, 'TRANSFER', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, batchId || null, fromLocationId, toLocationId,
        qty, `TRF-${Date.now().toString().slice(-6)}`, reason, req.user.id
      );
    });

    transaction();

    res.json({
      message: `Successfully transferred ${qty} units from location ${fromLocationId} to ${toLocationId}. Total inventory unchanged.`
    });
  } catch (err) {
    console.error('Transfer error:', err);
    res.status(500).json({ error: 'Failed to record stock transfer' });
  }
});

// Step 9: Record Returns
router.post('/returns', authenticateToken, requireShopAccess('inventory:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { productId, quantity, locationId, condition = 'RESTOCK', batchId, reason = 'Customer Return', referenceNo } = req.body;

    const qty = Number(quantity);
    if (!productId || !locationId || !qty || qty <= 0) {
      return res.status(400).json({ error: 'Product, location, and quantity are required' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const transaction = db.transaction(() => {
      if (condition === 'RESTOCK') {
        // Increment inventory
        db.prepare(`
          INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET 
            quantity = quantity + excluded.quantity,
            updated_at = CURRENT_TIMESTAMP
        `).run(shopId, productId, locationId, qty);

        if (batchId) {
          db.prepare('UPDATE batches SET current_quantity = current_quantity + ? WHERE id = ?').run(qty, batchId);
        }
      }

      // Record transaction
      db.prepare(`
        INSERT INTO stock_transactions (
          shop_id, transaction_type, product_id, batch_id, to_location_id,
          quantity, unit_price, total_value, reference_no, reason, user_id
        ) VALUES (?, 'RETURN', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, batchId || null, locationId, qty,
        product.selling_price, qty * product.selling_price,
        referenceNo || `RET-${Date.now().toString().slice(-6)}`,
        `Condition: ${condition}. Reason: ${reason}`,
        req.user.id
      );
    });

    transaction();
    generateSystemAlerts(shopId);

    res.json({ message: `Return of ${qty} units recorded successfully` });
  } catch (err) {
    console.error('Returns error:', err);
    res.status(500).json({ error: 'Failed to record return' });
  }
});

// Step 9: Record Damaged Stock / Expiry Disposal
router.post('/damage', authenticateToken, requireShopAccess('inventory:edit'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { productId, quantity, batchId, locationId, reason = 'Damage / Expiry Disposal', referenceNo } = req.body;

    const qty = Number(quantity);
    if (!productId || !locationId || !qty || qty <= 0) {
      return res.status(400).json({ error: 'Product, location, and quantity are required' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const inv = db.prepare('SELECT quantity FROM inventory_levels WHERE shop_id = ? AND product_id = ? AND location_id = ?').get(shopId, productId, locationId);
    if (!inv || inv.quantity < qty) {
      return res.status(400).json({ error: 'Insufficient stock at selected location to write off' });
    }

    const transaction = db.transaction(() => {
      // Deduct from inventory
      db.prepare(`
        UPDATE inventory_levels 
        SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP
        WHERE shop_id = ? AND product_id = ? AND location_id = ?
      `).run(qty, shopId, productId, locationId);

      // Deduct from batch
      if (batchId) {
        db.prepare('UPDATE batches SET current_quantity = current_quantity - ? WHERE id = ?').run(qty, batchId);
      }

      // Record transaction
      db.prepare(`
        INSERT INTO stock_transactions (
          shop_id, transaction_type, product_id, batch_id, from_location_id,
          quantity, unit_price, total_value, reference_no, reason, user_id
        ) VALUES (?, 'DAMAGE', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, batchId || null, locationId, qty,
        product.purchase_price, qty * product.purchase_price,
        referenceNo || `DMG-${Date.now().toString().slice(-6)}`,
        reason, req.user.id
      );
    });

    transaction();
    generateSystemAlerts(shopId);

    res.json({ message: `Disposal / Damaged stock write-off of ${qty} units recorded successfully` });
  } catch (err) {
    console.error('Damage record error:', err);
    res.status(500).json({ error: 'Failed to record damaged stock' });
  }
});

// Step 9: Stock Adjustment (Physical Count Variance)
router.post('/adjust', authenticateToken, requireShopAccess('inventory:full'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { productId, locationId, newQuantity, reason = 'Physical Count Audit Variance', referenceNo } = req.body;

    const newQty = Number(newQuantity);
    if (!productId || !locationId || newQty < 0) {
      return res.status(400).json({ error: 'Product, location, and non-negative quantity required' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').get(productId, shopId);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const currentInv = db.prepare(`
      SELECT quantity FROM inventory_levels 
      WHERE shop_id = ? AND product_id = ? AND location_id = ?
    `).get(shopId, productId, locationId);

    const oldQty = currentInv ? currentInv.quantity : 0;
    const delta = newQty - oldQty;

    if (delta === 0) {
      return res.json({ message: 'No adjustment needed. Count matches existing system quantity.' });
    }

    const transaction = db.transaction(() => {
      db.prepare(`
        INSERT INTO inventory_levels (shop_id, product_id, location_id, quantity)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(shop_id, product_id, location_id) DO UPDATE SET 
          quantity = excluded.quantity,
          updated_at = CURRENT_TIMESTAMP
      `).run(shopId, productId, locationId, newQty);

      db.prepare(`
        INSERT INTO stock_transactions (
          shop_id, transaction_type, product_id, to_location_id,
          quantity, unit_price, total_value, reference_no, reason, user_id
        ) VALUES (?, 'ADJUSTMENT', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId, productId, locationId, delta,
        product.purchase_price, Math.abs(delta) * product.purchase_price,
        referenceNo || `ADJ-${Date.now().toString().slice(-6)}`,
        `Adjusted from ${oldQty} to ${newQty}. Reason: ${reason}`,
        req.user.id
      );
    });

    transaction();
    generateSystemAlerts(shopId);

    res.json({
      message: `Inventory adjusted from ${oldQty} to ${newQty} (delta: ${delta > 0 ? '+' : ''}${delta})`
    });
  } catch (err) {
    console.error('Adjust stock error:', err);
    res.status(500).json({ error: 'Failed to record stock adjustment' });
  }
});

// Step 9: Inventory History / Audit Ledger
router.get('/history', authenticateToken, requireShopAccess('inventory:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const { transactionType, productId, limit = 100 } = req.query;

    let query = `
      SELECT t.*, 
        p.name as product_name, p.product_code, p.sku,
        b.batch_number,
        from_loc.name as from_location_name,
        to_loc.name as to_location_name,
        u.full_name as user_name
      FROM stock_transactions t
      JOIN products p ON t.product_id = p.id
      LEFT JOIN batches b ON t.batch_id = b.id
      LEFT JOIN locations from_loc ON t.from_location_id = from_loc.id
      LEFT JOIN locations to_loc ON t.to_location_id = to_loc.id
      LEFT JOIN users u ON t.user_id = u.id
      WHERE t.shop_id = ?
    `;
    const params = [shopId];

    if (transactionType) {
      query += ` AND t.transaction_type = ?`;
      params.push(transactionType);
    }

    if (productId) {
      query += ` AND t.product_id = ?`;
      params.push(productId);
    }

    query += ` ORDER BY t.created_at DESC LIMIT ?`;
    params.push(Number(limit) || 100);

    const history = db.prepare(query).all(...params);

    res.json({ history });
  } catch (err) {
    console.error('History error:', err);
    res.status(500).json({ error: 'Failed to fetch inventory ledger' });
  }
});

export default router;
