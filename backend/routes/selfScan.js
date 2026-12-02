import express from 'express';
import crypto from 'crypto';
import db from '../db.js';
import { authenticateToken, requireShopAccess } from '../middleware/auth.js';
import { normalizeMobile } from '../utils/numbering.js';
import { createSale, parseSettings, allowedPaymentMethods, round2 } from '../services/sales.js';

const router = express.Router();

const SESSION_TTL_HOURS = Number(process.env.SELFSCAN_SESSION_TTL_HOURS || 4);
const RESERVATION_TTL_MINUTES = Number(process.env.SELFSCAN_RESERVATION_TTL_MINUTES || 20);
const OTP_ENABLED = String(process.env.SELFSCAN_OTP_ENABLED || 'false').toLowerCase() === 'true';
const OTP_TTL_MINUTES = Number(process.env.SELFSCAN_OTP_TTL_MINUTES || 10);
const ALLOW_MOCK_PAYMENT = String(process.env.SELFSCAN_ALLOW_MOCK_PAYMENT || 'false').toLowerCase() === 'true';
const IS_PRODUCTION = String(process.env.NODE_ENV || 'development').toLowerCase() === 'production';

function randomToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('hex');
}

function fail(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

function isPast(value) {
  if (!value) return false;
  return Boolean(db.prepare("SELECT datetime(?) < datetime('now') AS expired").get(value).expired);
}

function parseBody(req) {
  return req.body && typeof req.body === 'object' ? req.body : {};
}

function requestIdOf(req) {
  const id = parseBody(req).requestId;
  return id === undefined || id === null || id === '' ? null : String(id);
}

/* -------------------------------------------------------------------------- */
/* Stock helpers                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Sellable units = physical inventory - expired batch stock - active reservations.
 * Reservations are shop-wide because the existing inventory schema is shop-wide.
 */
function availableStock(shopId, productId, excludeOrderId = null) {
  const total = Number(db.prepare(
    'SELECT COALESCE(SUM(quantity), 0) AS s FROM inventory_levels WHERE shop_id = ? AND product_id = ?'
  ).get(shopId, productId).s || 0);

  const expired = Number(db.prepare(`
    SELECT COALESCE(SUM(current_quantity), 0) AS s FROM batches
    WHERE shop_id = ? AND product_id = ? AND current_quantity > 0
      AND expiry_date IS NOT NULL AND date(expiry_date) < date('now')
  `).get(shopId, productId).s || 0);

  let sql = `
    SELECT COALESCE(SUM(quantity), 0) AS s FROM stock_reservations
    WHERE shop_id = ? AND product_id = ? AND status = 'ACTIVE'
      AND datetime(expires_at) > datetime('now')
  `;
  const params = [shopId, productId];
  if (excludeOrderId) {
    sql += ' AND order_id <> ?';
    params.push(excludeOrderId);
  }
  const reserved = Number(db.prepare(sql).get(...params).s || 0);
  return Math.max(0, round2(total - expired - reserved));
}

function releaseExpiredOrders() {
  const expired = db.prepare(`
    SELECT id, session_id FROM orders
    WHERE status IN ('PENDING', 'VERIFIED')
      AND invoice_id IS NULL
      AND payment_status <> 'PAID'
      AND expires_at IS NOT NULL
      AND datetime(expires_at) < datetime('now')
  `).all();
  if (expired.length === 0) return 0;

  const tx = db.transaction(() => {
    for (const order of expired) {
      db.prepare(`
        UPDATE orders SET status = 'EXPIRED', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status IN ('PENDING', 'VERIFIED')
      `).run(order.id);
      db.prepare(`
        UPDATE stock_reservations SET status = 'EXPIRED', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = ? AND status = 'ACTIVE'
      `).run(order.id);
      db.prepare(`
        UPDATE payments SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = ? AND status = 'PENDING'
      `).run(order.id);
      if (order.session_id) {
        db.prepare(`
          UPDATE shopping_sessions
          SET current_order_id = NULL, last_activity_at = CURRENT_TIMESTAMP
          WHERE id = ? AND current_order_id = ?
        `).run(order.session_id, order.id);
      }
    }
  });
  tx();
  return expired.length;
}

/* -------------------------------------------------------------------------- */
/* Cart helpers                                                               */
/* -------------------------------------------------------------------------- */

function computeLine({ quantity, unitPrice, taxRate, taxInclusive, supplyType = 'INTRA' }) {
  const qty = Number(quantity);
  const gross = round2(unitPrice * qty);
  const taxableValue = taxInclusive
    ? round2(gross / (1 + Number(taxRate) / 100))
    : gross;
  const taxAmount = taxInclusive
    ? round2(gross - taxableValue)
    : round2(taxableValue * Number(taxRate) / 100);
  const lineTotal = taxInclusive ? gross : round2(taxableValue + taxAmount);
  const cgstAmount = supplyType === 'INTER' ? 0 : round2(taxAmount / 2);
  const sgstAmount = supplyType === 'INTER' ? 0 : round2(taxAmount - cgstAmount);
  const igstAmount = supplyType === 'INTER' ? taxAmount : 0;
  return { gross, taxableValue, taxAmount, lineTotal, cgstAmount, sgstAmount, igstAmount };
}

function buildCart(session, supplyType = 'INTRA') {
  const cart = db.prepare('SELECT * FROM carts WHERE session_id = ?').get(session.id);
  if (!cart) return null;

  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(session.shop_id);
  const settings = parseSettings(shop);
  const defaultTaxInclusive = settings.tax_inclusive === true || settings.tax_inclusive === 'true';

  const rows = db.prepare(`
    SELECT ci.*, p.name, p.brand, p.variant, p.sku, p.barcode, p.product_code,
      p.selling_price, p.gst_rate, p.hsn_code, p.is_active,
      p.tax_inclusive AS product_tax_inclusive
    FROM cart_items ci
    JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = ?
    ORDER BY ci.id ASC
  `).all(cart.id);

  const items = [];
  for (const row of rows) {
    const currentPrice = round2(row.selling_price);
    const taxRate = Number(row.gst_rate || 0);
    const lineTaxInclusive = row.product_tax_inclusive === null || row.product_tax_inclusive === undefined
      ? defaultTaxInclusive
      : Number(row.product_tax_inclusive) === 1;
    const money = computeLine({
      quantity: row.quantity,
      unitPrice: currentPrice,
      taxRate,
      taxInclusive: lineTaxInclusive,
      supplyType
    });
    items.push({
      cartItemId: row.id,
      productId: row.product_id,
      name: row.name,
      brand: row.brand,
      variant: row.variant,
      sku: row.sku,
      barcode: row.barcode,
      productCode: row.product_code,
      hsnCode: row.hsn_code,
      quantity: Number(row.quantity),
      unitPrice: currentPrice,
      previousUnitPrice: Number(row.unit_price),
      priceChanged: Math.abs(Number(row.unit_price) - currentPrice) > 0.001,
      gstRate: taxRate,
      taxInclusive: lineTaxInclusive,
      taxableValue: money.taxableValue,
      taxAmount: money.taxAmount,
      lineTotal: money.lineTotal,
      availableStock: availableStock(session.shop_id, row.product_id),
      isActive: row.is_active === 1
    });
  }

  const subtotal = round2(items.reduce((s, i) => s + i.unitPrice * i.quantity, 0));
  const taxTotal = round2(items.reduce((s, i) => s + i.taxAmount, 0));
  const cgstTotal = supplyType === 'INTER' ? 0 : round2(taxTotal / 2);
  const sgstTotal = supplyType === 'INTER' ? 0 : round2(taxTotal - cgstTotal);
  const igstTotal = supplyType === 'INTER' ? taxTotal : 0;
  const grandTotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));

  return {
    cartId: cart.id,
    items,
    itemCount: items.length,
    totalUnits: round2(items.reduce((s, i) => s + i.quantity, 0)),
    subtotal,
    taxTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    grandTotal,
    taxInclusive: defaultTaxInclusive,
    priceChanges: items.filter((i) => i.priceChanged).length,
    currency: shop?.currency || 'INR (₹)'
  };
}

function getOrderDetail(order) {
  if (!order) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(order.id);
  const payment = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1').get(order.id);
  const session = order.session_id
    ? db.prepare('SELECT id, mobile, customer_name FROM shopping_sessions WHERE id = ?').get(order.session_id)
    : null;
  const invoice = order.invoice_id
    ? db.prepare('SELECT * FROM invoices WHERE id = ?').get(order.invoice_id)
    : null;
  const invoiceItems = invoice
    ? db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC').all(invoice.id)
    : [];
  const branch = db.prepare('SELECT id, name, code, address FROM branches WHERE id = ?').get(order.branch_id);
  const shop = db.prepare('SELECT id, name, type, currency, address FROM shops WHERE id = ?').get(order.shop_id);
  const verificationLogs = db.prepare(
    'SELECT * FROM verification_logs WHERE order_id = ? ORDER BY id ASC'
  ).all(order.id);

  let verificationSample = [];
  try { verificationSample = JSON.parse(order.verification_sample_json || '[]'); } catch (e) { verificationSample = []; }

  return {
    ...order,
    verificationSample,
    items,
    payment: payment || null,
    session,
    invoice,
    invoiceItems,
    branch,
    shop,
    verificationLogs,
    allowMockPayment: ALLOW_MOCK_PAYMENT,
    qrPayload: JSON.stringify({
      app: 'SmartStock',
      type: 'SELFSCAN_ORDER',
      orderId: order.id,
      orderNo: order.order_no,
      token: order.qr_token
    })
  };
}

function serializeSession(session) {
  const customer = session.customer_id
    ? db.prepare('SELECT id, name, mobile, email FROM customers WHERE id = ?').get(session.customer_id)
    : null;
  const branch = db.prepare('SELECT id, name, code, address FROM branches WHERE id = ?').get(session.branch_id);
  const shop = db.prepare('SELECT id, name, type, currency, address FROM shops WHERE id = ?').get(session.shop_id);
  const cart = buildCart(session);
  let currentOrder = null;
  if (session.current_order_id) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND session_id = ?').get(session.current_order_id, session.id);
    if (order) currentOrder = getOrderDetail(order);
  }
  return {
    id: session.id,
    status: session.status,
    mobile: session.mobile,
    customerName: session.customer_name,
    expiresAt: session.expires_at,
    customer,
    branch,
    shop,
    cart,
    currentOrderId: session.current_order_id,
    currentOrder
  };
}

function nextOrderNumber() {
  const row = db.prepare(`
    SELECT COALESCE(MAX(CAST(SUBSTR(order_no, 4) AS INTEGER)), 0) AS n
    FROM orders WHERE order_no LIKE 'SS-%'
  `).get();
  return `SS-${String(Number(row.n) + 1).padStart(5, '0')}`;
}

/* -------------------------------------------------------------------------- */
/* Customer session authentication                                            */
/* -------------------------------------------------------------------------- */

function authenticateSelfScan(req, res, next) {
  const headerToken = req.headers['x-session-token'];
  const bearer = String(req.headers.authorization || '');
  const token = headerToken || (bearer.startsWith('Bearer ') ? bearer.slice(7) : null);

  if (!token) {
    return res.status(401).json({ error: 'Shopping session token required' });
  }

  const session = db.prepare('SELECT * FROM shopping_sessions WHERE session_token = ?').get(String(token));
  if (!session) {
    return res.status(401).json({ error: 'Shopping session not found. Please sign in again.' });
  }
  if (session.status === 'EXPIRED' || session.status === 'CANCELLED') {
    return res.status(401).json({ error: 'This shopping session has ended. Please start a new session.' });
  }
  if (isPast(session.expires_at)) {
    db.prepare("UPDATE shopping_sessions SET status = 'EXPIRED' WHERE id = ?").run(session.id);
    releaseExpiredOrders();
    return res.status(401).json({ error: 'This shopping session has expired. Please start a new session.' });
  }

  req.selfScanSession = session;
  next();
}

function sessionMatches(req, res) {
  const session = req.selfScanSession;
  if (Number(req.params.id) !== Number(session.id)) {
    res.status(403).json({ error: 'This session does not belong to the current shopping session' });
    return false;
  }
  return true;
}

/* -------------------------------------------------------------------------- */
/* Public configuration & store directory                                     */
/* -------------------------------------------------------------------------- */

router.get('/config', (req, res) => {
  res.json({
    otpEnabled: OTP_ENABLED,
    allowMockPayment: ALLOW_MOCK_PAYMENT,
    reservationMinutes: RESERVATION_TTL_MINUTES
  });
});

router.get('/stores', (req, res) => {
  try {
    const shops = db.prepare(`
      SELECT s.id, s.name, s.type, s.currency, s.address
      FROM shops s
      WHERE EXISTS (SELECT 1 FROM branches b WHERE b.shop_id = s.id AND b.is_active = 1)
      ORDER BY s.name ASC
    `).all();

    const result = shops.map((shop) => ({
      ...shop,
      branches: db.prepare(`
        SELECT id, name, code, address, phone
        FROM branches WHERE shop_id = ? AND is_active = 1
        ORDER BY name ASC
      `).all(shop.id)
    }));
    res.json({ stores: result });
  } catch (err) {
    console.error('Self-scan stores error:', err);
    res.status(500).json({ error: 'Failed to load stores' });
  }
});

/* -------------------------------------------------------------------------- */
/* Optional OTP                                                               */
/* -------------------------------------------------------------------------- */

router.post('/otp/request', (req, res) => {
  try {
    if (!OTP_ENABLED) {
      return res.json({ otpRequired: false, message: 'OTP is not enabled on this server' });
    }
    const mobile = normalizeMobile(parseBody(req).mobile);
    if (!mobile) {
      return res.status(400).json({ error: 'A valid mobile number is required' });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.prepare(`
      INSERT INTO customer_otps (mobile, code, expires_at)
      VALUES (?, ?, datetime('now', ?))
    `).run(mobile, code, `+${OTP_TTL_MINUTES} minutes`);

    // No SMS gateway is bundled. In non-production the code is returned so the
    // feature can be exercised locally; production must wire a real provider.
    console.log(`[SelfScan OTP] ${mobile} -> ${code}`);
    res.json({
      otpRequired: true,
      expiresInMinutes: OTP_TTL_MINUTES,
      devOtp: IS_PRODUCTION ? undefined : code
    });
  } catch (err) {
    console.error('Self-scan OTP error:', err);
    res.status(500).json({ error: 'Failed to generate OTP' });
  }
});

function verifyOtp(mobile, code) {
  if (!OTP_ENABLED) return true;
  if (!code) return false;
  const row = db.prepare(`
    SELECT * FROM customer_otps
    WHERE mobile = ? AND consumed = 0 AND datetime(expires_at) > datetime('now')
    ORDER BY id DESC LIMIT 1
  `).get(mobile);
  if (!row || String(row.code) !== String(code)) return false;
  db.prepare('UPDATE customer_otps SET consumed = 1 WHERE id = ?').run(row.id);
  return true;
}

/* -------------------------------------------------------------------------- */
/* Customer shopping session                                                  */
/* -------------------------------------------------------------------------- */

router.post('/sessions', (req, res) => {
  try {
    const body = parseBody(req);
    const mobile = normalizeMobile(body.mobile);
    if (!mobile) {
      return res.status(400).json({ error: 'A valid mobile number is required (7-15 digits)' });
    }

    const shopId = Number(body.shopId);
    const branchId = Number(body.branchId);
    if (!shopId || !branchId) {
      return res.status(400).json({ error: 'Store and branch are required' });
    }

    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
    if (!shop) return res.status(404).json({ error: 'Store not found' });

    const branch = db.prepare(
      'SELECT * FROM branches WHERE id = ? AND shop_id = ? AND is_active = 1'
    ).get(branchId, shopId);
    if (!branch) return res.status(404).json({ error: 'Branch not found in the selected store' });

    if (!verifyOtp(mobile, body.otp)) {
      return res.status(401).json({ error: 'Invalid or expired OTP' });
    }

    let customer = db.prepare(
      'SELECT * FROM customers WHERE branch_id = ? AND mobile = ? AND is_active = 1'
    ).get(branch.id, mobile);

    if (!customer) {
      const name = String(body.name || '').trim() || `Customer ${mobile.slice(-4)}`;
      try {
        const inserted = db.prepare(`
          INSERT INTO customers (shop_id, branch_id, name, mobile)
          VALUES (?, ?, ?, ?)
        `).run(shop.id, branch.id, name, mobile);
        customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(inserted.lastInsertRowid);
      } catch (e) {
        // Concurrent registration: fall back to the existing record.
        customer = db.prepare(
          'SELECT * FROM customers WHERE branch_id = ? AND mobile = ? AND is_active = 1'
        ).get(branch.id, mobile);
        if (!customer) throw e;
      }
    }

    const sessionToken = randomToken(24);
    const sessionResult = db.prepare(`
      INSERT INTO shopping_sessions (
        session_token, shop_id, branch_id, customer_id, mobile, customer_name, status, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', datetime('now', ?))
    `).run(
      sessionToken,
      shop.id,
      branch.id,
      customer.id,
      mobile,
      customer.name,
      `+${SESSION_TTL_HOURS} hours`
    );

    const sessionId = sessionResult.lastInsertRowid;
    db.prepare(`
      INSERT INTO carts (session_id, shop_id, branch_id, status)
      VALUES (?, ?, ?, 'ACTIVE')
    `).run(sessionId, shop.id, branch.id);

    const session = db.prepare('SELECT * FROM shopping_sessions WHERE id = ?').get(sessionId);
    res.status(201).json({
      message: 'Shopping session started',
      sessionToken,
      session: serializeSession(session)
    });
  } catch (err) {
    console.error('Create self-scan session error:', err);
    res.status(500).json({ error: 'Failed to start shopping session' });
  }
});

router.get('/sessions/:id', authenticateSelfScan, (req, res) => {
  if (!sessionMatches(req, res)) return;
  releaseExpiredOrders();
  const session = db.prepare('SELECT * FROM shopping_sessions WHERE id = ?').get(req.selfScanSession.id);
  res.json({ session: serializeSession(session) });
});

router.get('/sessions/:id/cart', authenticateSelfScan, (req, res) => {
  if (!sessionMatches(req, res)) return;
  const cart = buildCart(req.selfScanSession, String(req.query.supplyType || 'INTRA').toUpperCase());
  res.json({ cart });
});

/* -------------------------------------------------------------------------- */
/* Barcode scanning & cart operations                                         */
/* -------------------------------------------------------------------------- */

router.post('/sessions/:id/scan', authenticateSelfScan, (req, res) => {
  if (!sessionMatches(req, res)) return;
  const session = req.selfScanSession;
  const body = parseBody(req);
  const code = String(body.code || '').trim();
  const requestId = requestIdOf(req);

  if (!code) return res.status(400).json({ error: 'Barcode or product code is required' });

  try {
    if (requestId) {
      const previous = db.prepare(
        'SELECT * FROM scan_events WHERE session_id = ? AND request_id = ?'
      ).get(session.id, requestId);
      if (previous) {
        const product = previous.product_id
          ? db.prepare('SELECT * FROM products WHERE id = ?').get(previous.product_id)
          : null;
        return res.json({
          duplicateRequest: true,
          cart: buildCart(session),
          product: product ? {
            id: product.id,
            name: product.name,
            barcode: product.barcode,
            sku: product.sku,
            unitPrice: round2(product.selling_price)
          } : null
        });
      }
    }

    const product = db.prepare(`
      SELECT * FROM products
      WHERE shop_id = ? AND is_active = 1
        AND (barcode = ? OR sku = ? OR product_code = ?)
      LIMIT 1
    `).get(session.shop_id, code, code, code);

    if (!product) {
      db.prepare(`
        INSERT INTO scan_events (session_id, request_id, barcode, action, quantity, success, message)
        VALUES (?, ?, ?, 'SCAN', 1, 0, ?)
      `).run(session.id, requestId, code, 'Product not found');
      return res.status(404).json({
        error: `No product found for "${code}" in this store. Check the barcode or ask a staff member.`
      });
    }

    // Accidental double-trigger guard: the same product within 2 seconds does
    // not silently increase the quantity. The cart UI can increase it explicitly.
    const recent = db.prepare(`
      SELECT id FROM scan_events
      WHERE session_id = ? AND product_id = ? AND success = 1 AND action = 'SCAN'
        AND datetime(created_at) > datetime('now', '-2 seconds')
      ORDER BY id DESC LIMIT 1
    `).get(session.id, product.id);

    if (recent && !requestId) {
      return res.json({
        duplicate: true,
        message: 'This item was just scanned. Use + in the cart to increase the quantity.',
        cart: buildCart(session),
        product: {
          id: product.id,
          name: product.name,
          barcode: product.barcode,
          sku: product.sku,
          unitPrice: round2(product.selling_price)
        }
      });
    }

    const cart = db.prepare('SELECT * FROM carts WHERE session_id = ?').get(session.id);
    const existing = db.prepare(
      'SELECT * FROM cart_items WHERE cart_id = ? AND product_id = ?'
    ).get(cart.id, product.id);
    const nextQuantity = (existing ? Number(existing.quantity) : 0) + 1;
    const available = availableStock(session.shop_id, product.id);

    if (nextQuantity > available) {
      db.prepare(`
        INSERT INTO scan_events (session_id, request_id, product_id, barcode, action, quantity, success, message)
        VALUES (?, ?, ?, ?, 'SCAN', 1, 0, ?)
      `).run(session.id, requestId, product.id, code, 'Insufficient stock');
      return res.status(409).json({
        error: `Only ${available} unit(s) of "${product.name}" are currently available.`,
        availableStock: available
      });
    }

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO cart_items (cart_id, product_id, quantity, unit_price, gst_rate)
        VALUES (?, ?, 1, ?, ?)
        ON CONFLICT(cart_id, product_id) DO UPDATE SET
          quantity = quantity + 1,
          unit_price = excluded.unit_price,
          gst_rate = excluded.gst_rate,
          updated_at = CURRENT_TIMESTAMP
      `).run(cart.id, product.id, round2(product.selling_price), Number(product.gst_rate || 0));

      db.prepare(`
        INSERT INTO scan_events (session_id, request_id, product_id, barcode, action, quantity, success)
        VALUES (?, ?, ?, ?, 'SCAN', 1, 1)
      `).run(session.id, requestId, product.id, code);

      db.prepare('UPDATE shopping_sessions SET last_activity_at = CURRENT_TIMESTAMP WHERE id = ?').run(session.id);
    });
    tx();

    res.json({
      duplicate: false,
      product: {
        id: product.id,
        name: product.name,
        brand: product.brand,
        variant: product.variant,
        barcode: product.barcode,
        sku: product.sku,
        productCode: product.product_code,
        unitPrice: round2(product.selling_price),
        gstRate: Number(product.gst_rate || 0),
        availableStock: Math.max(0, available - 1)
      },
      cart: buildCart(session)
    });
  } catch (err) {
    if (String(err.message || '').includes('UNIQUE constraint failed')) {
      return res.json({ duplicateRequest: true, cart: buildCart(session) });
    }
    console.error('Self-scan scan error:', err);
    res.status(500).json({ error: 'Failed to add the scanned product' });
  }
});

router.patch('/sessions/:id/items/:productId', authenticateSelfScan, (req, res) => {
  if (!sessionMatches(req, res)) return;
  const session = req.selfScanSession;
  const productId = Number(req.params.productId);
  const quantity = Number(parseBody(req).quantity);
  const requestId = requestIdOf(req);

  if (!productId || !Number.isFinite(quantity) || quantity < 0) {
    return res.status(400).json({ error: 'A valid product and non-negative quantity are required' });
  }

  try {
    if (requestId) {
      const previous = db.prepare(
        'SELECT id FROM scan_events WHERE session_id = ? AND request_id = ?'
      ).get(session.id, requestId);
      if (previous) return res.json({ duplicateRequest: true, cart: buildCart(session) });
    }

    const cart = db.prepare('SELECT * FROM carts WHERE session_id = ?').get(session.id);
    const product = db.prepare(
      'SELECT * FROM products WHERE id = ? AND shop_id = ? AND is_active = 1'
    ).get(productId, session.shop_id);
    if (!product) return res.status(404).json({ error: 'Product not found in this store' });

    if (quantity > 0) {
      const available = availableStock(session.shop_id, product.id);
      if (quantity > available) {
        return res.status(409).json({
          error: `Only ${available} unit(s) of "${product.name}" are currently available.`,
          availableStock: available
        });
      }
    }

    const tx = db.transaction(() => {
      if (quantity === 0) {
        db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?').run(cart.id, product.id);
      } else {
        db.prepare(`
          INSERT INTO cart_items (cart_id, product_id, quantity, unit_price, gst_rate)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(cart_id, product_id) DO UPDATE SET
            quantity = excluded.quantity,
            unit_price = excluded.unit_price,
            gst_rate = excluded.gst_rate,
            updated_at = CURRENT_TIMESTAMP
        `).run(cart.id, product.id, quantity, round2(product.selling_price), Number(product.gst_rate || 0));
      }
      db.prepare(`
        INSERT INTO scan_events (session_id, request_id, product_id, action, quantity, success)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(session.id, requestId, product.id, quantity === 0 ? 'REMOVE' : 'SET_QTY', quantity);
      db.prepare('UPDATE shopping_sessions SET last_activity_at = CURRENT_TIMESTAMP WHERE id = ?').run(session.id);
    });
    tx();

    res.json({ cart: buildCart(session) });
  } catch (err) {
    if (String(err.message || '').includes('UNIQUE constraint failed')) {
      return res.json({ duplicateRequest: true, cart: buildCart(session) });
    }
    console.error('Self-scan cart update error:', err);
    res.status(500).json({ error: 'Failed to update the cart' });
  }
});

router.delete('/sessions/:id/items/:productId', authenticateSelfScan, (req, res) => {
  if (!sessionMatches(req, res)) return;
  const session = req.selfScanSession;
  const productId = Number(req.params.productId);
  if (!productId) return res.status(400).json({ error: 'Product is required' });

  try {
    const cart = db.prepare('SELECT * FROM carts WHERE session_id = ?').get(session.id);
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?').run(cart.id, productId);
      db.prepare(`
        INSERT INTO scan_events (session_id, request_id, product_id, action, quantity, success)
        VALUES (?, NULL, ?, 'REMOVE', 0, 1)
      `).run(session.id, productId);
    });
    tx();
    res.json({ cart: buildCart(session) });
  } catch (err) {
    console.error('Self-scan remove item error:', err);
    res.status(500).json({ error: 'Failed to remove the item' });
  }
});

/* -------------------------------------------------------------------------- */
/* Checkout: create order + reserve stock (no inventory deduction yet)        */
/* -------------------------------------------------------------------------- */

router.post('/sessions/:id/checkout', authenticateSelfScan, (req, res) => {
  if (!sessionMatches(req, res)) return;
  const session = req.selfScanSession;
  const body = parseBody(req);
  const requestId = requestIdOf(req);
  const supplyType = String(body.supplyType || 'INTRA').toUpperCase();

  if (!['INTRA', 'INTER'].includes(supplyType)) {
    return res.status(400).json({ error: 'Supply type must be INTRA or INTER' });
  }

  releaseExpiredOrders();

  try {
    if (requestId) {
      const existing = db.prepare(
        'SELECT * FROM orders WHERE session_id = ? AND idempotency_key = ?'
      ).get(session.id, requestId);
      if (existing) {
        return res.json({ order: getOrderDetail(existing), idempotent: true });
      }
    }

    const activeOrder = db.prepare(`
      SELECT * FROM orders
      WHERE session_id = ? AND status IN ('PENDING', 'VERIFIED', 'PAID') AND invoice_id IS NULL
      ORDER BY id DESC LIMIT 1
    `).get(session.id);
    if (activeOrder) {
      return res.json({ order: getOrderDetail(activeOrder), existing: true });
    }

    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(session.shop_id);
    const branch = db.prepare(
      'SELECT * FROM branches WHERE id = ? AND shop_id = ? AND is_active = 1'
    ).get(session.branch_id, session.shop_id);
    if (!branch) return res.status(400).json({ error: 'The selected branch is no longer active' });

    const settings = parseSettings(shop);
    const defaultTaxInclusive = settings.tax_inclusive === true || settings.tax_inclusive === 'true';

    const tx = db.transaction(() => {
      const cart = db.prepare('SELECT * FROM carts WHERE session_id = ?').get(session.id);
      if (!cart) fail('Cart not found', 400);

      const rows = db.prepare(`
        SELECT ci.*, p.name, p.brand, p.variant, p.sku, p.barcode, p.product_code,
          p.selling_price, p.gst_rate, p.hsn_code, p.is_active,
          p.tax_inclusive AS product_tax_inclusive, p.default_location_id
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        WHERE ci.cart_id = ?
        ORDER BY ci.id ASC
      `).all(cart.id);

      if (rows.length === 0) fail('The cart is empty', 400);

      const lines = [];
      for (const row of rows) {
        if (row.is_active !== 1) {
          fail(`"${row.name}" is no longer available. Please remove it from the cart.`, 409);
        }
        const quantity = Number(row.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) {
          fail('Every cart item needs a positive quantity', 400);
        }
        const available = availableStock(session.shop_id, row.product_id);
        if (quantity > available) {
          fail(`Insufficient stock for "${row.name}". Available: ${available}, requested: ${quantity}.`, 409);
        }

        const unitPrice = round2(row.selling_price);
        const taxRate = Number(row.gst_rate || 0);
        const lineTaxInclusive = row.product_tax_inclusive === null || row.product_tax_inclusive === undefined
          ? defaultTaxInclusive
          : Number(row.product_tax_inclusive) === 1;
        const money = computeLine({ quantity, unitPrice, taxRate, taxInclusive: lineTaxInclusive, supplyType });

        db.prepare(`
          UPDATE cart_items SET unit_price = ?, gst_rate = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(unitPrice, taxRate, row.id);

        lines.push({
          product_id: row.product_id,
          product_name: row.name,
          product_code: row.product_code,
          barcode: row.barcode,
          brand: row.brand,
          variant: row.variant,
          hsn_code: row.hsn_code,
          unit_price: unitPrice,
          quantity,
          discount: 0,
          gst_rate: taxRate,
          tax_inclusive: lineTaxInclusive ? 1 : 0,
          taxable_value: money.taxableValue,
          tax_amount: money.taxAmount,
          cgst_amount: money.cgstAmount,
          sgst_amount: money.sgstAmount,
          igst_amount: money.igstAmount,
          line_total: money.lineTotal,
          location_id: row.default_location_id || db.prepare(`
            SELECT location_id FROM inventory_levels
            WHERE shop_id = ? AND product_id = ? AND quantity > 0
            ORDER BY quantity DESC LIMIT 1
          `).get(session.shop_id, row.product_id)?.location_id || null
        });
      }

      const subtotal = round2(lines.reduce((s, l) => s + l.unit_price * l.quantity, 0));
      const taxTotal = round2(lines.reduce((s, l) => s + l.tax_amount, 0));
      const cgstTotal = round2(lines.reduce((s, l) => s + l.cgst_amount, 0));
      const sgstTotal = round2(lines.reduce((s, l) => s + l.sgst_amount, 0));
      const igstTotal = round2(lines.reduce((s, l) => s + l.igst_amount, 0));
      const grandTotal = round2(lines.reduce((s, l) => s + l.line_total, 0));
      const totalUnits = round2(lines.reduce((s, l) => s + l.quantity, 0));

      const verificationMode = (totalUnits >= 12 || grandTotal >= 1000 || Math.random() < 0.2)
        ? 'PHYSICAL'
        : 'AUTO';
      const sample = lines
        .slice()
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.min(3, lines.length))
        .map((l) => ({ productId: l.product_id, name: l.product_name, quantity: l.quantity }));

      const orderNo = nextOrderNumber();
      const qrToken = randomToken(24);
      const expiresAt = db.prepare("SELECT datetime('now', ?) AS value").get(`+${RESERVATION_TTL_MINUTES} minutes`).value;

      const orderResult = db.prepare(`
        INSERT INTO orders (
          order_no, qr_token, shop_id, branch_id, session_id, customer_id,
          customer_name, customer_mobile, status, payment_status,
          verification_mode, verification_sample_json, subtotal, discount_total,
          tax_total, cgst_total, sgst_total, igst_total, grand_total, tax_inclusive,
          supply_type, currency, idempotency_key, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PENDING', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderNo,
        qrToken,
        session.shop_id,
        session.branch_id,
        session.id,
        session.customer_id || null,
        session.customer_name || null,
        session.mobile,
        verificationMode,
        JSON.stringify(sample),
        subtotal,
        taxTotal,
        cgstTotal,
        sgstTotal,
        igstTotal,
        grandTotal,
        defaultTaxInclusive ? 1 : 0,
        supplyType,
        shop.currency || 'INR (₹)',
        requestId,
        expiresAt
      );
      const orderId = orderResult.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_name, product_code, barcode, brand, variant,
          hsn_code, unit_price, quantity, discount, gst_rate, tax_inclusive,
          taxable_value, tax_amount, cgst_amount, sgst_amount, igst_amount,
          line_total, location_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const line of lines) {
        insertItem.run(
          orderId,
          line.product_id,
          line.product_name,
          line.product_code,
          line.barcode,
          line.brand,
          line.variant,
          line.hsn_code,
          line.unit_price,
          line.quantity,
          line.discount,
          line.gst_rate,
          line.tax_inclusive,
          line.taxable_value,
          line.tax_amount,
          line.cgst_amount,
          line.sgst_amount,
          line.igst_amount,
          line.line_total,
          line.location_id
        );
      }

      const insertReservation = db.prepare(`
        INSERT INTO stock_reservations (order_id, shop_id, branch_id, product_id, quantity, status, expires_at)
        VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?)
        ON CONFLICT(order_id, product_id) DO UPDATE SET
          quantity = quantity + excluded.quantity,
          status = 'ACTIVE',
          expires_at = excluded.expires_at,
          updated_at = CURRENT_TIMESTAMP
      `);
      for (const line of lines) {
        insertReservation.run(
          orderId,
          session.shop_id,
          session.branch_id,
          line.product_id,
          line.quantity,
          expiresAt
        );
      }

      db.prepare(`
        INSERT INTO payments (order_id, shop_id, branch_id, provider, amount, status, idempotency_key)
        VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
      `).run(
        orderId,
        session.shop_id,
        session.branch_id,
        ALLOW_MOCK_PAYMENT ? 'MOCK' : 'COUNTER',
        grandTotal,
        requestId
      );

      db.prepare(`
        UPDATE shopping_sessions
        SET current_order_id = ?, last_activity_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(orderId, session.id);

      return orderId;
    });

    let orderId;
    try {
      orderId = tx();
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    res.status(201).json({ order: getOrderDetail(order), idempotent: false });
  } catch (err) {
    console.error('Self-scan checkout error:', err);
    res.status(500).json({ error: 'Failed to create the checkout order' });
  }
});

/* -------------------------------------------------------------------------- */
/* Customer order status, mock payment, history                               */
/* -------------------------------------------------------------------------- */

router.get('/orders/:id', authenticateSelfScan, (req, res) => {
  const session = req.selfScanSession;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (Number(order.session_id) !== Number(session.id)) {
    return res.status(403).json({ error: 'This order does not belong to your shopping session' });
  }
  releaseExpiredOrders();
  const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ order: getOrderDetail(fresh) });
});

router.post('/orders/:id/pay/mock', authenticateSelfScan, (req, res) => {
  if (!ALLOW_MOCK_PAYMENT) {
    return res.status(403).json({ error: 'Simulated payments are disabled on this server' });
  }
  const session = req.selfScanSession;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (Number(order.session_id) !== Number(session.id)) {
    return res.status(403).json({ error: 'This order does not belong to your shopping session' });
  }
  if (['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(order.status)) {
    return res.status(409).json({ error: `This order is ${order.status.toLowerCase()} and cannot be paid` });
  }
  if (order.payment_status === 'PAID') {
    return res.json({ order: getOrderDetail(order), alreadyPaid: true });
  }
  if (isPast(order.expires_at)) {
    releaseExpiredOrders();
    return res.status(409).json({ error: 'This order has expired. Please checkout again.' });
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE payments
      SET status = 'PAID', method = 'MOCK', provider_ref = ?, confirmed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE order_id = ? AND status <> 'PAID'
    `).run(`MOCK-${Date.now()}`, order.id);
    db.prepare(`
      UPDATE orders
      SET payment_status = 'PAID',
          status = CASE WHEN status = 'PENDING' THEN 'PAID' ELSE status END,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(order.id);
  });
  tx();

  const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ order: getOrderDetail(fresh) });
});

router.get('/history', authenticateSelfScan, (req, res) => {
  const session = req.selfScanSession;
  const orders = db.prepare(`
    SELECT o.*, i.invoice_no, i.payment_method, i.created_at AS invoice_created_at,
      (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
    FROM orders o
    LEFT JOIN invoices i ON i.id = o.invoice_id
    WHERE o.shop_id = ? AND o.branch_id = ?
      AND (o.customer_id = ? OR (o.customer_id IS NULL AND o.customer_mobile = ?))
    ORDER BY o.created_at DESC
    LIMIT 100
  `).all(session.shop_id, session.branch_id, session.customer_id || -1, session.mobile);

  res.json({ orders });
});

/* -------------------------------------------------------------------------- */
/* Staff verification & completion                                            */
/* -------------------------------------------------------------------------- */

function loadStaffOrder(req, res) {
  const order = db.prepare(
    'SELECT * FROM orders WHERE id = ? AND shop_id = ?'
  ).get(req.params.id, req.shop.id);
  if (!order) {
    res.status(404).json({ error: 'Self-scan order not found for this store' });
    return null;
  }
  return order;
}

router.get('/staff/orders/lookup', authenticateToken, requireShopAccess('billing:edit'), (req, res) => {
  try {
    releaseExpiredOrders();
    let token = String(req.query.token || '').trim();
    const orderNo = String(req.query.orderNo || '').trim();
    if (!token && !orderNo) {
      return res.status(400).json({ error: 'A QR token or order number is required' });
    }

    if (token.startsWith('{')) {
      try {
        const parsed = JSON.parse(token);
        token = parsed.token || parsed.qr_token || token;
      } catch (e) {
        // Raw token, keep as-is
      }
    }

    const order = db.prepare(`
      SELECT * FROM orders
      WHERE shop_id = ? AND (qr_token = ? OR order_no = ?)
      LIMIT 1
    `).get(req.shop.id, token || orderNo, orderNo || token);

    if (!order) return res.status(404).json({ error: 'Order not found. Check the QR code or order number.' });
    if (req.query.branchId && Number(order.branch_id) !== Number(req.query.branchId)) {
      return res.status(404).json({ error: 'This order belongs to a different branch' });
    }

    res.json({ order: getOrderDetail(order) });
  } catch (err) {
    console.error('Self-scan staff lookup error:', err);
    res.status(500).json({ error: 'Failed to look up the order' });
  }
});

router.get('/staff/orders', authenticateToken, requireShopAccess('billing:edit'), (req, res) => {
  try {
    releaseExpiredOrders();
    const { branchId, status } = req.query;
    let sql = `
      SELECT o.*, b.name AS branch_name,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
        (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS total_units
      FROM orders o
      LEFT JOIN branches b ON b.id = o.branch_id
      WHERE o.shop_id = ?
    `;
    const params = [req.shop.id];
    if (branchId) { sql += ' AND o.branch_id = ?'; params.push(branchId); }
    if (status) { sql += ' AND o.status = ?'; params.push(String(status).toUpperCase()); }
    sql += ' ORDER BY o.created_at DESC LIMIT 100';

    const orders = db.prepare(sql).all(...params);
    res.json({ orders });
  } catch (err) {
    console.error('Self-scan staff orders error:', err);
    res.status(500).json({ error: 'Failed to load self-scan orders' });
  }
});

router.get('/staff/orders/:id', authenticateToken, requireShopAccess('billing:edit'), (req, res) => {
  const order = loadStaffOrder(req, res);
  if (!order) return;
  releaseExpiredOrders();
  const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ order: getOrderDetail(fresh) });
});

router.post('/staff/orders/:id/verify', authenticateToken, requireShopAccess('billing:edit'), (req, res) => {
  const order = loadStaffOrder(req, res);
  if (!order) return;
  const body = parseBody(req);
  const requestId = requestIdOf(req);

  if (['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(order.status)) {
    return res.status(409).json({ error: `This order is already ${order.status.toLowerCase()}` });
  }

  if (requestId) {
    const previous = db.prepare(
      'SELECT id FROM verification_logs WHERE order_id = ? AND request_id = ?'
    ).get(order.id, requestId);
    if (previous) {
      return res.json({ order: getOrderDetail(order), idempotent: true });
    }
  }

  const physicalCheck = body.physicalCheck === true;
  const checkedItems = Array.isArray(body.checkedItems) ? body.checkedItems : [];
  const notes = body.notes ? String(body.notes).trim() : null;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO verification_logs (order_id, shop_id, branch_id, action, staff_id, request_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      order.shop_id,
      order.branch_id,
      physicalCheck ? 'PHYSICAL_CHECK' : 'APPROVED',
      req.user.id,
      requestId,
      JSON.stringify({ physicalCheck, checkedItems, notes })
    );

    db.prepare(`
      UPDATE orders
      SET status = CASE WHEN status = 'PENDING' THEN 'VERIFIED' ELSE status END,
          verified_by = ?, verified_at = CURRENT_TIMESTAMP,
          verification_mode = ?,
          notes = COALESCE(?, notes),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(req.user.id, physicalCheck ? 'PHYSICAL' : 'AUTO', notes, order.id);
  });
  tx();

  const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ message: 'Verification recorded', order: getOrderDetail(fresh) });
});

router.post('/staff/orders/:id/complete', authenticateToken, requireShopAccess('billing:edit'), (req, res) => {
  try {
    releaseExpiredOrders();
    const order = loadStaffOrder(req, res);
    if (!order) return;
    const body = parseBody(req);
    const requestId = requestIdOf(req);

    if (order.status === 'COMPLETED') {
      return res.json({ order: getOrderDetail(order), idempotent: true });
    }
    if (['REJECTED', 'CANCELLED', 'EXPIRED'].includes(order.status)) {
      return res.status(409).json({ error: `This order is ${order.status.toLowerCase()} and cannot be completed` });
    }

    if (requestId) {
      const previous = db.prepare(
        "SELECT id FROM verification_logs WHERE order_id = ? AND request_id = ? AND action = 'COMPLETED'"
      ).get(order.id, requestId);
      if (previous) {
        return res.json({ order: getOrderDetail(order), idempotent: true });
      }
    }

    const method = String(body.paymentMethod || 'CASH').toUpperCase();
    if (!allowedPaymentMethods(req.shop).includes(method)) {
      return res.status(400).json({ error: `Unsupported payment method: ${body.paymentMethod}` });
    }
    if (order.payment_status !== 'PAID' && body.paymentConfirmed !== true) {
      return res.status(400).json({
        error: 'Payment must be confirmed by an authorized staff member before completing this order'
      });
    }

    const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(order.id);
    if (orderItems.length === 0) {
      return res.status(400).json({ error: 'This order has no items' });
    }

    const branch = db.prepare('SELECT * FROM branches WHERE id = ? AND shop_id = ?').get(order.branch_id, req.shop.id);
    if (!branch) return res.status(400).json({ error: 'Order branch not found' });

    const saleItems = orderItems.map((item) => ({
      productId: item.product_id,
      quantity: item.quantity,
      discount: item.discount,
      unitPrice: item.unit_price,
      gstRate: item.gst_rate,
      taxInclusive: item.tax_inclusive,
      hsnCode: item.hsn_code
    }));

    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
      if (!fresh) fail('Order not found', 404);
      if (fresh.status === 'COMPLETED') return { already: true, order: fresh };
      if (['REJECTED', 'CANCELLED', 'EXPIRED'].includes(fresh.status)) {
        fail(`This order is ${fresh.status.toLowerCase()} and cannot be completed`, 409);
      }
      if (isPast(fresh.expires_at) && fresh.payment_status !== 'PAID') {
        fail('This order has expired. The stock reservation was released.', 409);
      }

      const sale = createSale({
        shop: req.shop,
        branch,
        user: req.user,
        items: saleItems,
        customerId: fresh.customer_id || undefined,
        paymentMethod: method,
        supplyType: fresh.supply_type,
        notes: `Self-scan order ${fresh.order_no}`,
        useQuotedPrices: true,
        taxInclusiveOverride: Number(fresh.tax_inclusive) === 1,
        source: 'SELF_SCAN',
        selfScanOrderId: fresh.id
      });

      // The order total must match the invoice exactly. A mismatch means the
      // catalogue changed after checkout, so the whole completion is rolled
      // back and the customer is asked to ee-checkout.
      if (Math.abs(Number(sale.invoice.grand_total) - Number(fresh.grand_total)) > 0.01) {
        fail(
          `The order total changed (quoted ${fresh.grand_total}, current ${sale.invoice.grand_total}). Please ask the customer to ee-checkout.`,
          409
        );
      }

      db.prepare(`
        UPDATE orders
        SET status = 'COMPLETED', payment_status = 'PAID', invoice_id = ?,
            completed_by = ?, completed_at = CURRENT_TIMESTAMP,
            verified_by = COALESCE(verified_by, ?),
            verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(sale.invoice.id, req.user.id, req.user.id, fresh.id);

      db.prepare(`
        UPDATE stock_reservations SET status = 'CONSUMED', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = ? AND status = 'ACTIVE'
      `).run(fresh.id);

      db.prepare(`
        UPDATE payments
        SET status = 'PAID', method = ?, confirmed_by = ?, confirmed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE order_id = ?
      `).run(method, req.user.id, fresh.id);

      db.prepare(`
        INSERT INTO verification_logs (order_id, shop_id, branch_id, action, staff_id, request_id, details)
        VALUES (?, ?, ?, 'COMPLETED', ?, ?, ?)
      `).run(
        fresh.id,
        fresh.shop_id,
        fresh.branch_id,
        req.user.id,
        requestId,
        JSON.stringify({ paymentMethod: method, invoiceId: sale.invoice.id, invoiceNo: sale.invoice.invoice_no })
      );

      db.prepare(`
        UPDATE shopping_sessions SET status = 'COMPLETED', last_activity_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(fresh.session_id);

      return { sale };
    });

    let result;
    try {
      result = tx();
    } catch (err) {
      if (err.status) return res.status(err.status).json({ error: err.message });
      throw err;
    }

    const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
    res.json({
      message: result?.sale
        ? `Order ${fresh.order_no} completed. Invoice ${result.sale.invoice.invoice_no} generated.`
        : `Order ${fresh.order_no} was already completed`,
      order: getOrderDetail(fresh)
    });
  } catch (err) {
    console.error('Self-scan complete order error:', err);
    res.status(500).json({ error: 'Failed to complete the self-scan order. No inventory was deducted.' });
  }
});

router.post('/staff/orders/:id/reject', authenticateToken, requireShopAccess('billing:edit'), (req, res) => {
  const order = loadStaffOrder(req, res);
  if (!order) return;
  const body = parseBody(req);
  const requestId = requestIdOf(req);
  const reason = String(body.reason || '').trim();

  if (!reason) return res.status(400).json({ error: 'A rejection reason is required' });
  if (order.status === 'COMPLETED') {
    return res.status(409).json({ error: 'Completed orders cannot be rejected. Void the invoice instead.' });
  }
  if (['REJECTED', 'CANCELLED'].includes(order.status)) {
    return res.json({ order: getOrderDetail(order), idempotent: true });
  }

  if (requestId) {
    const previous = db.prepare(
      'SELECT id FROM verification_logs WHERE order_id = ? AND request_id = ?'
    ).get(order.id, requestId);
    if (previous) return res.json({ order: getOrderDetail(order), idempotent: true });
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE orders
      SET status = 'REJECTED', payment_status = 'CANCELLED', rejected_reason = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status NOT IN ('COMPLETED', 'REJECTED', 'CANCELLED')
    `).run(reason, order.id);

    db.prepare(`
      UPDATE stock_reservations SET status = 'RELEASED', updated_at = CURRENT_TIMESTAMP
      WHERE order_id = ? AND status = 'ACTIVE'
    `).run(order.id);

    db.prepare(`
      UPDATE payments SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP
      WHERE order_id = ? AND status = 'PENDING'
    `).run(order.id);

    db.prepare(`
      INSERT INTO verification_logs (order_id, shop_id, branch_id, action, staff_id, request_id, details)
      VALUES (?, ?, ?, 'REJECTED', ?, ?, ?)
    `).run(order.id, order.shop_id, order.branch_id, req.user.id, requestId, JSON.stringify({ reason }));

    db.prepare(`
      UPDATE shopping_sessions
      SET current_order_id = NULL, status = 'ACTIVE', last_activity_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(order.session_id);
  });
  tx();

  const fresh = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ message: `Order ${order.order_no} rejected and stock reservations released`, order: getOrderDetail(fresh) });
});

export default router;
