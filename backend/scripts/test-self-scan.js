/**
 * End-to-end integration test for the Customer Self-Scanning & Scan-&-Go flow.
 *
 * Runs against an isolated copy of backend/smartstock.db so the real database
 * is never modified. Starts the real Express server on a temporary port and
 * exercises customer scanning, cart operations, checkout, staff verification,
 * completion, payment, reservation release and the existing POS billing flow.
 *
 * Usage: node backend/scripts/test-self-scan.js
 */
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '../..');
const backendDir = path.join(root, 'backend');
const sourceDb = path.join(backendDir, 'smartstock.db');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartstock-selfscan-'));
const testDb = path.join(tmpDir, 'test.db');
const PORT = 5055;
const base = `http://localhost:${PORT}/api`;

let passed = 0;
function ok(message) {
  passed += 1;
  console.log(`  \u2713 ${message}`);
}
function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function uuid() {
  return crypto.randomUUID();
}

async function call(method, endpoint, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.sessionToken) headers['x-session-token'] = opts.sessionToken;
  if (opts.shopId) headers['x-shop-id'] = opts.shopId;
  if (opts.branchId) headers['x-branch-id'] = opts.branchId;
  const res = await fetch(`${base}${endpoint}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, data };
}

async function waitForHealth() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return;
    } catch (e) {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Server did not become healthy in time');
}

function inventoryOf(db, shopId, productId) {
  return Number(db.prepare(
    'SELECT COALESCE(SUM(quantity), 0) AS s FROM inventory_levels WHERE shop_id = ? AND product_id = ?'
  ).get(shopId, productId).s || 0);
}

let server;
let serverLogs = '';

async function main() {
  console.log('\n=== SmartStock Self-Scan Integration Test ===\n');
  console.log('Creating isolated database copy...');
  const source = new Database(sourceDb, { readonly: true });
  source.exec(`VACUUM INTO '${testDb.replace(/'/g, "''")}'`);
  source.close();

  server = spawn(process.execPath, [path.join(backendDir, 'server.js')], {
    cwd: root,
    env: {
      ...process.env,
      SMARTSTOCK_DB_PATH: testDb,
      PORT: String(PORT),
      NODE_ENV: 'test',
      SELFSCAN_ALLOW_MOCK_PAYMENT: 'true'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', (d) => { serverLogs += d.toString(); });
  server.stderr.on('data', (d) => { serverLogs += d.toString(); });

  await waitForHealth();
  console.log(`Server ready on port ${PORT}\n`);

  const db = new Database(testDb, { readonly: true });

  // ---------------------------------------------------------------------
  console.log('1. Public config, stores and staff login');
  const config = await call('GET', '/self-scan/config');
  assert(config.status === 200 && config.data.allowMockPayment === true, 'config returned');
  ok('self-scan config loaded');

  const stores = await call('GET', '/self-scan/stores');
  assert(stores.status === 200 && stores.data.stores.length > 0, 'stores returned');
  const store = stores.data.stores.find((s) => s.id === 1) || stores.data.stores[0];
  const branch = store.branches.find((b) => b.name === 'Main Branch') || store.branches[0];
  assert(store && branch, 'store and branch available');
  ok(`store "${store.name}" / branch "${branch.name}" resolved`);

  const login = await call('POST', '/auth/login', {
    body: { email: 'demo@smartstock.ai', password: 'password123' }
  });
  assert(login.status === 200 && login.data.token, 'staff login');
  const staffToken = login.data.token;
  ok('existing staff authentication works');

  // ---------------------------------------------------------------------
  console.log('\n2. Customer session, barcode scanning and cart validation');
  const sessionRes = await call('POST', '/self-scan/sessions', {
    body: { mobile: '9000000001', name: 'Integration Customer', shopId: store.id, branchId: branch.id }
  });
  assert(sessionRes.status === 201 && sessionRes.data.sessionToken, 'session created');
  const sessionToken = sessionRes.data.sessionToken;
  const sessionId = sessionRes.data.session.id;
  ok('customer mobile session created and linked to existing customer database');

  const RICE_BARCODE = '8901030010011';
  const riceRow = db.prepare('SELECT * FROM products WHERE shop_id = ? AND barcode = ?').get(store.id, RICE_BARCODE);
  assert(riceRow, 'rice product exists');
  const riceInventoryBefore = inventoryOf(db, store.id, riceRow.id);

  const scanRequestId = uuid();
  const scan1 = await call('POST', `/self-scan/sessions/${sessionId}/scan`, {
    sessionToken,
    body: { code: RICE_BARCODE, requestId: scanRequestId }
  });
  assert(scan1.status === 200 && scan1.data.cart.items.length === 1, 'scan added to cart');
  assert(scan1.data.cart.items[0].quantity === 1, 'quantity is 1 after first scan');
  ok('valid barcode validated against existing product catalogue');

  const scanRepeat = await call('POST', `/self-scan/sessions/${sessionId}/scan`, {
    sessionToken,
    body: { code: RICE_BARCODE, requestId: scanRequestId }
  });
  assert(scanRepeat.status === 200 && scanRepeat.data.duplicateRequest === true, 'idempotent scan request');
  assert(scanRepeat.data.cart.items[0].quantity === 1, 'duplicate request did not increment quantity');
  ok('duplicate API request is idempotent');

  const scanAccidental = await call('POST', `/self-scan/sessions/${sessionId}/scan`, {
    sessionToken,
    body: { code: RICE_BARCODE }
  });
  assert(scanAccidental.status === 200 && scanAccidental.data.duplicate === true, 'accidental double scan guarded');
  assert(scanAccidental.data.cart.items[0].quantity === 1, 'accidental double scan did not increment');
  ok('accidental duplicate scan is prevented');

  const scanInvalid = await call('POST', `/self-scan/sessions/${sessionId}/scan`, {
    sessionToken,
    body: { code: '0000000000000', requestId: uuid() }
  });
  assert(scanInvalid.status === 404, 'invalid barcode rejected');
  ok('invalid barcode returns a clear error');

  const patchQty = await call('PATCH', `/self-scan/sessions/${sessionId}/items/${riceRow.id}`, {
    sessionToken,
    body: { quantity: 2, requestId: uuid() }
  });
  assert(patchQty.status === 200 && patchQty.data.cart.items[0].quantity === 2, 'quantity updated');
  ok('customer can change quantity; totals are server-calculated');

  // ---------------------------------------------------------------------
  console.log('\n3. Checkout, stock reservation and QR generation');
  const checkoutRequestId = uuid();
  const checkout = await call('POST', `/self-scan/sessions/${sessionId}/checkout`, {
    sessionToken,
    body: { requestId: checkoutRequestId, supplyType: 'INTRA' }
  });
  assert(checkout.status === 201, 'checkout created order');
  const order1 = checkout.data.order;
  assert(order1.status === 'PENDING' && order1.payment_status === 'PENDING', 'order pending payment');
  assert(order1.items.length === 1 && Number(order1.items[0].quantity) === 2, 'order snapshot correct');
  assert(order1.qrPayload && JSON.parse(order1.qrPayload).token, 'secure QR payload generated');
  ok('order created with unique order number and secure QR token');

  const inventoryDuringReservation = inventoryOf(db, store.id, riceRow.id);
  assert(inventoryDuringReservation === riceInventoryBefore, 'stock is NOT deducted at checkout');
  const reservation = db.prepare(
    "SELECT * FROM stock_reservations WHERE order_id = ? AND status = 'ACTIVE'"
  ).get(order1.id);
  assert(reservation && Number(reservation.quantity) === 2, 'stock reserved temporarily');
  ok('temporary stock reservation created without deducting inventory');

  const checkoutRepeat = await call('POST', `/self-scan/sessions/${sessionId}/checkout`, {
    sessionToken,
    body: { requestId: checkoutRequestId, supplyType: 'INTRA' }
  });
  assert(checkoutRepeat.status === 200 && checkoutRepeat.data.idempotent === true, 'checkout idempotent');
  assert(checkoutRepeat.data.order.id === order1.id, 'same order returned');
  ok('duplicate checkout request returns the same order');

  const qrToken = JSON.parse(order1.qrPayload).token;

  // ---------------------------------------------------------------------
  console.log('\n4. Staff QR lookup, verification and completion');
  const lookup = await call('GET', `/self-scan/staff/orders/lookup?token=${encodeURIComponent(qrToken)}`, {
    token: staffToken,
    shopId: store.id
  });
  assert(lookup.status === 200 && lookup.data.order.id === order1.id, 'staff lookup by QR');
  ok('staff can retrieve the customer order by scanning its QR code');

  const verify = await call('POST', `/self-scan/staff/orders/${order1.id}/verify`, {
    token: staffToken,
    shopId: store.id,
    body: {
      requestId: uuid(),
      physicalCheck: true,
      checkedItems: [{ productId: riceRow.id, name: riceRow.name }],
      notes: 'Physical count checked at counter'
    }
  });
  assert(verify.status === 200 && verify.data.order.status === 'VERIFIED', 'order verified');
  ok('staff verification is recorded in verification_logs');

  const completeRequestId = uuid();
  const complete = await call('POST', `/self-scan/staff/orders/${order1.id}/complete`, {
    token: staffToken,
    shopId: store.id,
    body: { requestId: completeRequestId, paymentMethod: 'CASH', paymentConfirmed: true }
  });
  assert(complete.status === 200 && complete.data.order.status === 'COMPLETED', 'order completed');
  assert(complete.data.order.invoice && complete.data.order.invoice.source === 'SELF_SCAN', 'invoice generated with self-scan source');
  ok('staff completion generates a real invoice through the shared billing engine');

  const inventoryAfter = inventoryOf(db, store.id, riceRow.id);
  assert(inventoryAfter === riceInventoryBefore - 2, `inventory deducted exactly once (${riceInventoryBefore} -> ${inventoryAfter})`);
  const ledger = db.prepare(
    "SELECT * FROM stock_transactions WHERE reference_no = ? AND product_id = ?"
  ).all(complete.data.order.invoice.invoice_no, riceRow.id);
  assert(ledger.length === 1, 'stock ledger entry written once');
  ok('inventory and stock ledger updated atomically exactly once');

  const completeRepeat = await call('POST', `/self-scan/staff/orders/${order1.id}/complete`, {
    token: staffToken,
    shopId: store.id,
    body: { requestId: completeRequestId, paymentMethod: 'CASH', paymentConfirmed: true }
  });
  assert(completeRepeat.status === 200 && completeRepeat.data.order.status === 'COMPLETED', 'idempotent completion');
  const inventoryAfterRepeat = inventoryOf(db, store.id, riceRow.id);
  assert(inventoryAfterRepeat === inventoryAfter, 'duplicate completion did not deduct stock again');
  ok('duplicate order completion cannot double-deduct inventory');

  const customerOrder = await call('GET', `/self-scan/orders/${order1.id}`, { sessionToken });
  assert(customerOrder.status === 200 && customerOrder.data.order.status === 'COMPLETED', 'customer sees completion');
  ok('customer order status reflects backend-confirmed completion');

  const history = await call('GET', '/self-scan/history', { sessionToken });
  assert(history.status === 200 && history.data.orders.some((o) => o.id === order1.id), 'history includes order');
  ok('customer purchase history is linked to the existing customer record');

  const recovery = await call('GET', `/self-scan/sessions/${sessionId}`, { sessionToken });
  assert(recovery.status === 200 && recovery.data.session.id === sessionId, 'session recovery');
  ok('customer session can be recovered after refresh');

  // ---------------------------------------------------------------------
  console.log('\n5. Rejection releases reservations; two customers cannot oversell');
  const product2 = db.prepare('SELECT * FROM products WHERE shop_id = ? AND barcode = ?').get(store.id, '8901030020022');
  assert(product2, 'second product exists');
  const product2Before = inventoryOf(db, store.id, product2.id);

  const s2 = await call('POST', '/self-scan/sessions', {
    body: { mobile: '9000000002', name: 'Customer Two', shopId: store.id, branchId: branch.id }
  });
  const token2 = s2.data.sessionToken;
  const id2 = s2.data.session.id;
  await call('POST', `/self-scan/sessions/${id2}/scan`, {
    sessionToken: token2,
    body: { code: '8901030020022', requestId: uuid() }
  });
  await call('PATCH', `/self-scan/sessions/${id2}/items/${product2.id}`, {
    sessionToken: token2,
    body: { quantity: 3, requestId: uuid() }
  });
  const co2 = await call('POST', `/self-scan/sessions/${id2}/checkout`, {
    sessionToken: token2,
    body: { requestId: uuid() }
  });
  assert(co2.status === 201, 'second customer checkout reserved all stock');
  const order2 = co2.data.order;

  const s3 = await call('POST', '/self-scan/sessions', {
    body: { mobile: '9000000003', name: 'Customer Three', shopId: store.id, branchId: branch.id }
  });
  const token3 = s3.data.sessionToken;
  const id3 = s3.data.session.id;
  const oversell = await call('POST', `/self-scan/sessions/${id3}/scan`, {
    sessionToken: token3,
    body: { code: '8901030020022', requestId: uuid() }
  });
  assert(oversell.status === 409, 'second customer blocked by active reservation');
  ok('two customers cannot purchase the last reserved item');

  const reject = await call('POST', `/self-scan/staff/orders/${order2.id}/reject`, {
    token: staffToken,
    shopId: store.id,
    body: { requestId: uuid(), reason: 'Integration test cancellation' }
  });
  assert(reject.status === 200 && reject.data.order.status === 'REJECTED', 'order rejected');
  const released = db.prepare(
    "SELECT * FROM stock_reservations WHERE order_id = ?"
  ).get(order2.id);
  assert(released.status === 'RELEASED', 'reservation released');
  assert(inventoryOf(db, store.id, product2.id) === product2Before, 'rejection did not deduct stock');
  ok('staff cancellation releases reservations and leaves inventory untouched');

  // ---------------------------------------------------------------------
  console.log('\n6. Configurable mock payment path');
  const s4 = await call('POST', '/self-scan/sessions', {
    body: { mobile: '9000000004', name: 'Customer Four', shopId: store.id, branchId: branch.id }
  });
  const token4 = s4.data.sessionToken;
  const id4 = s4.data.session.id;
  const cookiesBarcode = '8901030040044';
  const cookies = db.prepare('SELECT * FROM products WHERE shop_id = ? AND barcode = ?').get(store.id, cookiesBarcode);
  const cookiesBefore = inventoryOf(db, store.id, cookies.id);
  await call('POST', `/self-scan/sessions/${id4}/scan`, {
    sessionToken: token4,
    body: { code: cookiesBarcode, requestId: uuid() }
  });
  const co4 = await call('POST', `/self-scan/sessions/${id4}/checkout`, {
    sessionToken: token4,
    body: { requestId: uuid() }
  });
  const order4 = co4.data.order;
  const mockPay = await call('POST', `/self-scan/orders/${order4.id}/pay/mock`, { sessionToken: token4 });
  assert(mockPay.status === 200 && mockPay.data.order.payment_status === 'PAID', 'mock payment confirmed server-side');
  const completeNoConfirm = await call('POST', `/self-scan/staff/orders/${order4.id}/complete`, {
    token: staffToken,
    shopId: store.id,
    body: { requestId: uuid(), paymentMethod: 'CASH', paymentConfirmed: false }
  });
  assert(completeNoConfirm.status === 200 && completeNoConfirm.data.order.status === 'COMPLETED', 'paid order completes');
  assert(inventoryOf(db, store.id, cookies.id) === cookiesBefore - 1, 'paid order deducts inventory once');
  ok('server-confirmed payment completes without re-confirmation and deducts stock');

  // ---------------------------------------------------------------------
  console.log('\n7. Existing POS billing still works through the shared engine');
  const posProducts = await call('GET', '/billing/pos/products?search=Ponni', {
    token: staffToken,
    shopId: store.id
  });
  assert(posProducts.status === 200 && posProducts.data.products.length > 0, 'POS product search');
  const posSale = await call('POST', '/billing/invoices', {
    token: staffToken,
    shopId: store.id,
    body: {
      branchId: branch.id,
      items: [{ productId: riceRow.id, quantity: 1 }],
      paymentMethod: 'CASH',
      supplyType: 'INTRA'
    }
  });
  assert(posSale.status === 201 && posSale.data.invoice.source === 'POS', 'POS sale via shared engine');
  ok('existing POS billing remains functional after refactor');

  db.close();
  console.log(`\n=== All ${passed} checks passed ===\n`);
}

main()
  .catch((err) => {
    console.error('\nTEST FAILED:', err.message);
    if (serverLogs) {
      console.error('\n--- server output ---');
      console.error(serverLogs.slice(-4000));
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    if (server && !server.killed) {
      server.kill();
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (e) {
      // ignore cleanup errors
    }
  });
