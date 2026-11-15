/* Integration tests for branches, customers, billing, and record deletion. */
const BASE = 'http://localhost:5000/api';
let token = null;
let results = [];

function log(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`);
}

async function req(method, path, body, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  headers['x-shop-id'] = 1;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, data };
}

function expect(name, cond, detail) {
  log(name, !!cond, typeof detail === 'string' ? detail : JSON.stringify(detail)?.slice(0, 300));
}

async function main() {
  // ---------- auth ----------
  const login = await req('POST', '/auth/login', { email: 'demo@smartstock.ai', password: 'password123' });
  token = login.data.token;
  expect('login', login.status === 200 && !!token);

  // ---------- unauthenticated access denied ----------
  const noAuth = await fetch(`${BASE}/branches`);
  expect('branches require auth', noAuth.status === 401);

  // ---------- branch CRUD ----------
  const branches1 = await req('GET', '/branches');
  const mainBranch = branches1.data.branches[0];
  expect('list branches', branches1.status === 200 && branches1.data.branches.length >= 1);

  const uid = Date.now().toString(36);
  const createBranch = await req('POST', '/branches', { name: `Test Branch B ${uid}`, code: 'TB-B', address: 'Test addr' });
  expect('create branch', createBranch.status === 201 && !!createBranch.data.branch?.id, createBranch.data.error);
  const branchB = createBranch.data.branch;

  const dupBranch = await req('POST', '/branches', { name: `test branch b ${uid}` });
  expect('duplicate branch rejected', dupBranch.status === 409);

  const updBranch = await req('PUT', `/branches/${branchB.id}`, { phone: '044-1234567' });
  expect('update branch', updBranch.status === 200 && updBranch.data.branch.phone === '044-1234567');

  // ---------- customer CRUD + branch isolation ----------
  const mobile = '98765' + Math.floor(10000 + Math.random() * 89999);
  const c1 = await req('POST', '/customers', { branchId: mainBranch.id, name: 'Isolation Test', mobile });
  expect('create customer branch A', c1.status === 201 && c1.data.customer.mobile === mobile, c1.data.error);

  const dupC = await req('POST', '/customers', { branchId: mainBranch.id, name: 'Dup', mobile });
  expect('same mobile same branch rejected', dupC.status === 409);

  const c2 = await req('POST', '/customers', { branchId: branchB.id, name: 'Isolation Test B', mobile });
  expect('same mobile other branch allowed', c2.status === 201, c2.data.error);

  const badMobile = await req('POST', '/customers', { branchId: mainBranch.id, name: 'Bad', mobile: 'abc123' });
  expect('invalid mobile rejected', badMobile.status === 400);

  const lookupA = await req('GET', `/customers/lookup?branchId=${mainBranch.id}&mobile=${mobile}`);
  expect('lookup returns branch A record', lookupA.data.found && lookupA.data.customer.name === 'Isolation Test');

  const lookupB = await req('GET', `/customers/lookup?branchId=${branchB.id}&mobile=${mobile}`);
  expect('lookup returns branch B record', lookupB.data.found && lookupB.data.customer.name === 'Isolation Test B');

  const updC = await req('PUT', `/customers/${c1.data.customer.id}`, { name: 'Isolation Test Updated', email: 't@t.com' });
  expect('update customer', updC.status === 200 && updC.data.customer.name === 'Isolation Test Updated');

  // ---------- billing / POS ----------
  const posSearch = await req('GET', '/billing/pos/products?search=');
  const posProducts = posSearch.data.products;
  expect('pos product search', posSearch.status === 200 && posProducts.length > 0);
  const withStock = posProducts.find((p) => p.current_stock > 0);
  expect('pos has product with stock', !!withStock, withStock?.name);

  const barcodeProd = posProducts.find((p) => !p.barcode);
  if (barcodeProd) {
    // set a unique barcode to test barcode lookup
    const uniqueBarcode = '89012345' + String(Date.now()).slice(-5);
    const setBarcode = await req('PUT', `/products/${barcodeProd.id}`, { barcode: uniqueBarcode });
    expect('set barcode for lookup test', setBarcode.status === 200, setBarcode.data.error);
    const byBarcode = await req('GET', '/billing/pos/products?barcode=' + uniqueBarcode);
    expect('pos barcode lookup', byBarcode.data.products.some((p) => p.id === barcodeProd.id));
  }

  // stock before
  const before = await req('GET', `/products/${withStock.id}`);
  const stockBefore = before.data.product.current_stock;

  // insufficient stock rejection
  const tooMuch = await req('POST', '/billing/invoices', {
    branchId: mainBranch.id,
    items: [{ productId: withStock.id, quantity: stockBefore + 1000 }],
    paymentMethod: 'CASH'
  });
  expect('insufficient stock rejected', tooMuch.status === 400, tooMuch.data.error);

  // sale: 2 units with 10 discount on the line + 5 order-level, payment UPI
  const sale = await req('POST', '/billing/invoices', {
    branchId: mainBranch.id,
    customerId: c1.data.customer.id,
    items: [{ productId: withStock.id, quantity: 2, discount: 10 }],
    orderDiscount: 5,
    paymentMethod: 'UPI'
  });
  const invoice = sale.data.invoice;
  expect('complete sale', sale.status === 201 && !!invoice?.invoice_no, sale.data.error);
  expect('invoice customer bound', invoice.customer_id === c1.data.customer.id && invoice.customer_name === 'Isolation Test Updated');
  expect('payment method stored', invoice.payment_method === 'UPI');
  expect('invoice math: grand = subtotal - discounts + tax', Math.abs(invoice.grand_total - (invoice.subtotal - invoice.discount_total + invoice.tax_total)) < 0.05,
    `sub=${invoice.subtotal} disc=${invoice.discount_total} tax=${invoice.tax_total} grand=${invoice.grand_total}`);

  // stock after deducted
  const after = await req('GET', `/products/${withStock.id}`);
  expect('stock deducted', after.data.product.current_stock === stockBefore - 2, `${stockBefore} -> ${after.data.product.current_stock}`);

  // ledger recorded
  const history = await req('GET', '/inventory/history');
  const ledgerRows = history.data.history?.filter((t) => t.reference_no === invoice.invoice_no);
  expect('stock ledger has invoice references', !!ledgerRows && ledgerRows.length >= 1);

  // history + filters
  const invoicesList = await req('GET', `/billing/invoices?invoiceNo=${invoice.invoice_no}`);
  expect('billing history search', invoicesList.data.invoices.some((i) => i.id === invoice.id));

  const detail = await req('GET', `/billing/invoices/${invoice.id}`);
  expect('invoice detail + items', detail.data.invoice.invoice_no === invoice.invoice_no && detail.data.items.length === 1 && detail.data.customer?.id === c1.data.customer.id);

  const byDate = await req('GET', `/billing/invoices?startDate=2000-01-01&endDate=2099-01-01&branchId=${branchB.id}`);
  expect('date/branch filter isolation', !byDate.data.invoices.some((i) => i.id === invoice.id));

  // void restores stock
  const stockBeforeVoid = (await req('GET', `/products/${withStock.id}`)).data.product.current_stock;
  const voidRes = await req('POST', `/billing/invoices/${invoice.id}/void`, { reason: 'Test void' });
  expect('void invoice', voidRes.status === 200, voidRes.data.error);
  const stockAfterVoid = (await req('GET', `/products/${withStock.id}`)).data.product.current_stock;
  expect('void restocks', stockAfterVoid === stockBeforeVoid + 2, `${stockBeforeVoid} -> ${stockAfterVoid}`);
  const voidAgain = await req('POST', `/billing/invoices/${invoice.id}/void`, { reason: 'double' });
  expect('double void rejected', voidAgain.status === 400);

  // voided invoice preserved in history with includeVoided
  const inclVoid = await req('GET', '/billing/invoices?includeVoided=true&invoiceNo=' + invoice.invoice_no);
  expect('voided invoice preserved', inclVoid.data.invoices.some((i) => i.id === invoice.id && i.is_voided === 1));

  // invalid payment method
  const badPay = await req('POST', '/billing/invoices', {
    branchId: mainBranch.id,
    items: [{ productId: withStock.id, quantity: 1 }],
    paymentMethod: 'CRYPTO'
  });
  expect('invalid payment method rejected', badPay.status === 400);

  // empty cart
  const emptyCart = await req('POST', '/billing/invoices', { branchId: mainBranch.id, items: [] });
  expect('empty cart rejected', emptyCart.status === 400);

  // sale with customer auto-registration from mobile
  const sale2 = await req('POST', '/billing/invoices', {
    branchId: branchB.id,
    customer: { name: 'Inline Customer', mobile: '9' + Math.floor(100000000 + Math.random() * 899999999) },
    items: [{ productId: withStock.id, quantity: 1 }],
    paymentMethod: 'CASH'
  });
  expect('sale with inline customer registration', sale2.status === 201 && !!sale2.data.customer?.id, sale2.data.error);

  // ---------- customer purchase history (branch-specific) ----------
  const hist = await req('GET', `/customers/${c1.data.customer.id}/history`);
  expect('customer history scoped', hist.status === 200 && hist.data.branch.id === mainBranch.id, hist.data.error);
  // The voided invoice should NOT count in totals; before void there was 1 invoice
  expect('history excludes voided totals', hist.data.summary.totalSpent === 0);

  // delete customer with invoices -> archived
  const delC = await req('DELETE', `/customers/${c1.data.customer.id}`);
  expect('customer with invoices archived', delC.status === 200 && delC.data.mode === 'ARCHIVED', delC.data.error);

  // after archive, mobile is free for re-registration in same branch
  const reReg = await req('POST', '/customers', { branchId: mainBranch.id, name: 'Re-registered', mobile });
  expect('mobile reusable after archive', reReg.status === 201, reReg.data.error);

  // delete branch with records -> deactivated
  const delBranch = await req('DELETE', `/branches/${branchB.id}`);
  expect('branch with records deactivated', delBranch.status === 200 && delBranch.data.mode === 'DEACTIVATED', delBranch.data.error);

  // ---------- batch delete ----------
  const catRes = await req('POST', '/categories', { name: `Batch Test Cat ${Date.now().toString(36)}` });
  const bCatId = catRes.data.category?.id;
  const bProd = await req('POST', '/products', {
    name: 'Batch Delete Test Item', categoryId: bCatId, purchasePrice: 10, sellingPrice: 15, gstRate: 5
  });
  const bProdId = bProd.data.product?.id;
  const locs = await req('GET', '/locations');
  const bLocId = (locs.data.allLocations || [])[0]?.id;
  await req('POST', '/inventory/stock-in', { productId: bProdId, quantity: 4, locationId: bLocId });
  const withStockBatches = await req('GET', `/batches?status=ACTIVE`);
  const stockBatch = withStockBatches.data.batches.find((b) => b.product_id === bProdId);
  const delWithStock = await req('DELETE', `/batches/${stockBatch.id}`);
  expect('batch with stock not deletable', delWithStock.status === 400, delWithStock.data.error);

  // drain the stock then delete: history exists (STOCK_IN tx) -> archived
  await req('POST', '/inventory/stock-out', { productId: bProdId, quantity: 4, locationId: bLocId, reason: 'test drain' });
  const delZeroStock = await req('DELETE', `/batches/${stockBatch.id}`);
  expect('empty batch with history archived', delZeroStock.status === 200 && delZeroStock.data.mode === 'ARCHIVED', delZeroStock.data.error);

  const archBatch = await req('GET', '/batches?status=ARCHIVED');
  expect('archived batch preserved', archBatch.status === 200 && archBatch.data.batches.some((b) => b.id === stockBatch.id));

  // brand-new empty batch (no history) -> permanent delete
  const emptyProd = await req('POST', '/products', {
    name: 'Empty Batch Delete Item', categoryId: bCatId, purchasePrice: 5, sellingPrice: 8
  });
  const emptyProdId = emptyProd.data.product?.id;
  const emptyDel = await req('DELETE', `/products/${emptyProdId}`);
  expect('unused product hard deleted', emptyDel.status === 200 && emptyDel.data.mode === 'DELETED', emptyDel.data.error);

  // ---------- product deletion: STRICT STOCK ZERO RULE ----------
  const ruleName = 'Stock Zero Rule Item ' + Date.now().toString(36);
  const stockRuleProd = await req('POST', '/products', {
    name: ruleName, categoryId: bCatId, purchasePrice: 10, sellingPrice: 20, gstRate: 5
  });
  const ruleProdId = stockRuleProd.data.product?.id;
  await req('POST', '/inventory/stock-in', { productId: ruleProdId, quantity: 6, locationId: bLocId });
  const delWithStock2 = await req('DELETE', `/products/${ruleProdId}`);
  expect('product with stock blocked from delete', delWithStock2.status === 409, delWithStock2.data.error);
  expect('stock-zero rejection message exact', delWithStock2.data.error ===
    'This product cannot be deleted because stock is still available. Sell or transfer the remaining stock first.',
    delWithStock2.data.error);
  const stillThere = await req('GET', `/products/${ruleProdId}`);
  expect('blocked product untouched (stock preserved)', stillThere.data.product?.current_stock === 6,
    `stock=${stillThere.data.product?.current_stock}`);

  // sell all stock via POS, then delete: history exists -> archived, history preserved
  const drainSale = await req('POST', '/billing/invoices', {
    branchId: mainBranch.id,
    items: [{ productId: ruleProdId, quantity: 6 }],
    paymentMethod: 'CASH'
  });
  expect('drain sale for stock-zero rule', drainSale.status === 201, drainSale.data.error);
  const delZeroStockProd = await req('DELETE', `/products/${ruleProdId}`);
  expect('zero-stock product with history archived', delZeroStockProd.status === 200 && delZeroStockProd.data.mode === 'ARCHIVED', delZeroStockProd.data.error);
  // historical invoice items still reference the archived product snapshot
  const drainDetail = await req('GET', `/billing/invoices/${drainSale.data.invoice.id}`);
  expect('archived product invoice history preserved',
    drainDetail.data.items.length === 1 && drainDetail.data.items[0].product_name === ruleName);

  // ---------- section delete ----------
  const secName = `Test Section ${Date.now().toString(36)}`;
  const newSec = await req('POST', '/locations/sections', { name: secName, description: 'audit' });
  const secId = newSec.data.section?.id || newSec.data.sectionId;
  expect('create section', newSec.status === 201 && !!secId, JSON.stringify(newSec.data).slice(0, 120));
  const secLoc = await req('POST', '/locations', { sectionId: secId, name: 'Sec Delete Shelf', type: 'Shelf' });
  const secLocId = secLoc.data.location?.id;
  expect('create location in section', secLoc.status === 201 && !!secLocId, secLoc.data.error);
  const delSec = await req('DELETE', `/locations/sections/${secId}`);
  expect('section deleted, locations preserved', delSec.status === 200 && delSec.data.unassignedLocations === 1, delSec.data.error);
  const locAfter = await req('GET', '/locations');
  const unassignedStill = locAfter.data.allLocations?.find((l) => l.id === secLocId);
  expect('location preserved after section delete', !!unassignedStill && unassignedStill.is_active === 1);
  const cleanupLoc = await req('DELETE', `/locations/${secLocId}`);
  expect('location delete works', cleanupLoc.status === 200, cleanupLoc.data.error);

  // ---------- regression: existing modules ----------
  const dash = await req('GET', '/reports/dashboard');
  expect('dashboard still works', dash.status === 200);
  const cats = await req('GET', '/categories');
  expect('categories still works', cats.status === 200);
  const inv = await req('GET', '/inventory/history');
  expect('inventory history still works', inv.status === 200);
  const ai = await req('GET', '/ai/status');
  expect('Gemini AI status still works', ai.status === 200);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n==== ${results.length - failed.length}/${results.length} passed ====`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((e) => { console.error('Test runner crashed:', e); process.exit(2); });

