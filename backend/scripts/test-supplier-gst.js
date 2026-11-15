/* Integration tests for suppliers, purchases, GST engine, and GST reports. */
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

const round2 = (n) => Math.round(n * 100) / 100;

async function main() {
  const uid = Date.now().toString(36);

  // ---------- auth + regression baseline ----------
  const login = await req('POST', '/auth/login', { email: 'demo@smartstock.ai', password: 'password123' });
  token = login.data.token;
  expect('login', login.status === 200 && !!token);

  const branchesRes = await req('GET', '/branches');
  const branches = branchesRes.data.branches || [];
  expect('branches list', branches.length >= 1);
  const branch = branches[0];

  const reportsRes = await req('GET', '/reports/dashboard');
  expect('baseline sales reports work', reportsRes.status === 200, reportsRes.data.error);

  const aiRes = await req('GET', '/ai/status');
  expect('baseline AI status works', aiRes.status === 200, aiRes.data.error);

  // ---------- supplier CRUD ----------
  const supCreate = await req('POST', '/suppliers', {
    name: `GST Supplier ${uid}`, mobile: '98400' + Math.floor(10000 + Math.random() * 89999),
    gstin: `33ABCDE${Math.floor(1000 + Math.random() * 8999)}F1Z5`,
    state: 'Tamil Nadu', stateCode: '33', address: 'Chennai'
  });
  expect('create supplier', supCreate.status === 201 && !!supCreate.data.supplier?.id, supCreate.data.error);
  const supplier = supCreate.data.supplier;
  expect('supplier code generated', /^SUP-\d{4}$/.test(supplier?.supplier_code || ''), supplier?.supplier_code);

  const supDupGstin = await req('POST', '/suppliers', {
    name: `Dup GSTIN ${uid}`, gstin: supplier.gstin
  });
  expect('duplicate GSTIN rejected', supDupGstin.status === 409, supDupGstin.data.error);

  const supDupName = await req('POST', '/suppliers', { name: `gst supplier ${uid}`, mobile: supplier.mobile });
  expect('duplicate name+mobile rejected', supDupName.status === 409, supDupName.data.error);

  const supUpd = await req('PUT', `/suppliers/${supplier.id}`, { contactPerson: undefined, company_name: 'x' });
  // update with arbitrary field should not crash; then real update
  const supUpd2 = await req('PUT', `/suppliers/${supplier.id}`, { mobile: supplier.mobile, city: 'Coimbatore' });
  expect('update supplier', supUpd2.status === 200 && supUpd2.data.supplier?.city === 'Coimbatore', supUpd2.data.error);

  const supList = await req('GET', `/suppliers?search=${encodeURIComponent(supplier.name)}`);
  expect('supplier search', supList.status === 200 && (supList.data.suppliers || []).some((s) => s.id === supplier.id));

  // dedicated GST branch with Tamil Nadu state code for intra/inter derivation
  const gstBranch = await req('POST', '/branches', {
    name: `GST Flow Branch ${uid}`, state: 'Tamil Nadu', stateCode: '33', gstRegistrationType: 'REGULAR'
  });
  expect('create GST branch with state', gstBranch.status === 201 && gstBranch.data.branch?.state_code === '33', gstBranch.data.error);
  const gstBranchId = gstBranch.data.branch.id;

  // ---------- purchase with intra-state GST (Tamil Nadu supplier + TN branch) ----------
  const prodCreate = await req('POST', '/products', {
    name: `GST Purchase Prod ${uid}`, brand: 'TestBrand', sellingPrice: 130, purchasePrice: 100,
    minStockLevel: 2, gstRate: 18, hsnCode: '1905', taxCategory: 'TestCat'
  });
  expect('create product with HSN', prodCreate.status === 201 && prodCreate.data.product?.hsn_code === '1905', prodCreate.data.error);
  const product = prodCreate.data.product;

  const purCreate = await req('POST', '/purchases', {
    supplierId: supplier.id,
    branchId: gstBranchId,
    supplierInvoiceNo: `INV-${uid}`,
    items: [
      { productId: product.id, quantity: 10, unitCost: 100, discount: 20, gstRate: 18, batchNumber: `BAT-${uid}`, expiryDate: '2027-06-30' }
    ],
    receiveStock: true,
    notes: 'test purchase'
  });
  expect('create purchase', purCreate.status === 201 && !!purCreate.data.purchase?.id, purCreate.data.error);
  const purchase = purCreate.data.purchase;
  // taxable = 10*100 - 20 = 980 ; intra-state: cgst=88.2 sgst=88.2 igst=0 tax=176.4 grand=1156.4
  expect('purchase taxable math', round2(purchase?.subtotal || 0) === 1000 && round2(purchase?.discount_total || 0) === 20, `sub=${purchase?.subtotal} disc=${purchase?.discount_total}`);
  expect('purchase intra CGST split', round2(purchase?.cgst_total || 0) === 88.2 && round2(purchase?.sgst_total || 0) === 88.2 && round2(purchase?.igst_total || 0) === 0, `cgst=${purchase?.cgst_total} sgst=${purchase?.sgst_total} igst=${purchase?.igst_total}`);
  expect('purchase supply type intra', purchase?.supply_type === 'INTRA', purchase?.supply_type);
  expect('purchase snapshot supplier gstin', purchase?.supplier_gstin === supplier.gstin);

  // stock receipt created batch + raised inventory
  const detail = await req('GET', `/products/${product.id}`);
  expect('purchase received stock', Number(detail.data.product?.current_stock || 0) >= 10, `stock=${detail.data.product?.current_stock}`);

  // ---------- inter-state: supplier from another state ----------
  const supInter = await req('POST', '/suppliers', {
    name: `Interstate Supplier ${uid}`, gstin: `29ABCDE${Math.floor(1000 + Math.random() * 8999)}F1Z2`,
    state: 'Karnataka', stateCode: '29'
  });
  expect('create interstate supplier', supInter.status === 201, supInter.data.error);

  const purInter = await req('POST', '/purchases', {
    supplierId: supInter.data.supplier.id,
    branchId: gstBranchId,
    items: [{ productId: product.id, quantity: 5, unitCost: 100, gstRate: 18 }],
    receiveStock: true
  });
  expect('inter-state purchase igst', purInter.status === 201 && round2(purInter.data.purchase?.igst_total || 0) === 90 && round2(purInter.data.purchase?.cgst_total || 0) === 0 && purInter.data.purchase?.supply_type === 'INTER', `igst=${purInter.data.purchase?.igst_total} type=${purInter.data.purchase?.supply_type}`);

  // ---------- purchase void reverses stock ----------
  const stockBefore = Number((await req('GET', `/products/${product.id}`)).data.product?.current_stock || 0);
  const voidRes = await req('POST', `/purchases/${purInter.data.purchase.id}/void`, { reason: 'test void' });
  expect('void purchase', voidRes.status === 200, voidRes.data.error);
  const voidedPur = await req('GET', `/purchases/${purInter.data.purchase.id}`);
  expect('purchase marked voided', voidedPur.data.purchase?.is_voided === 1, `is_voided=${voidedPur.data.purchase?.is_voided}`);
  const stockAfter = Number((await req('GET', `/products/${product.id}`)).data.product?.current_stock || 0);
  expect('void reversed stock', stockBefore - stockAfter === 5, `before=${stockBefore} after=${stockAfter}`);
  const reVoid = await req('POST', `/purchases/${purInter.data.purchase.id}/void`, { reason: 'double' });
  expect('double void rejected', reVoid.status === 400 && /already voided/i.test(reVoid.data.error || ''), reVoid.data.error);

  // ---------- billing GST: inclusive vs exclusive vs exempt ----------
  const prodExc = await req('POST', '/products', {
    name: `Exclusive Prod ${uid}`, sellingPrice: 100, purchasePrice: 50, gstRate: 18, taxInclusive: false, hsnCode: '1006'
  });
  const prodInc = await req('POST', '/products', {
    name: `Inclusive Prod ${uid}`, sellingPrice: 118, purchasePrice: 50, gstRate: 18, taxInclusive: true
  });
  const prodExempt = await req('POST', '/products', {
    name: `Exempt Prod ${uid}`, sellingPrice: 50, purchasePrice: 30, gstRate: 0
  });
  expect('create billing products', prodExc.status === 201 && prodInc.status === 201 && prodExempt.status === 201,
    [prodExc.error, prodInc.error, prodExempt.error].filter(Boolean).join('; '));

  // give each billing product initial stock at the first storage location
  const locations = ((await req('GET', '/locations')).data.allLocations
    || (await req('GET', '/locations')).data.locations) || [];
  const locId = locations[0]?.id;
  for (const p of [prodExc.data.product, prodInc.data.product, prodExempt.data.product]) {
    const si = await req('POST', '/inventory/stock-in', { productId: p.id, quantity: 10, locationId: locId, purchasePrice: 50 });
    if (si.status >= 300) { expect(`stock-in for billing product ${p.name}`, false, si.data.error); }
  }

  const bill = async (payload) => req('POST', '/billing/invoices', payload);
  const customerId = undefined;

  // exclusive: 2 units @100 (18%): taxable=200 tax=36 grand=236
  const invExc = await bill({
    branchId: gstBranchId, supplyType: 'INTRA',
    items: [{ productId: prodExc.data.product.id, quantity: 2 }]
  });
  expect('exclusive invoice totals', invExc.status === 201 && round2(invExc.data.invoice?.subtotal || 0) === 200 && round2(invExc.data.invoice?.tax_total || 0) === 36 && round2(invExc.data.invoice?.grand_total || 0) === 236,
    `sub=${invExc.data.invoice?.subtotal} tax=${invExc.data.invoice?.tax_total} grand=${invExc.data.invoice?.grand_total} :: ${invExc.data.error}`);
  expect('exclusive invoice cgst/sgst', round2(invExc.data.invoice?.cgst_total || 0) === 18 && round2(invExc.data.invoice?.sgst_total || 0) === 18);
  expect('invoice item hsn snapshot', (invExc.data.items || []).every((it) => it.product_id !== prodExc.data.product.id || it.hsn_code === '1006'), (invExc.data.items || [])[0]?.hsn_code);

  // inclusive: 1 unit @118 (18%): gross subtotal=118, taxable=100, tax=18, grand=118
  const invInc = await bill({
    branchId: gstBranchId,
    items: [{ productId: prodInc.data.product.id, quantity: 1 }]
  });
  expect('inclusive invoice totals', invInc.status === 201 && round2(invInc.data.invoice?.subtotal || 0) === 118 && round2(invInc.data.invoice?.tax_total || 0) === 18 && round2(invInc.data.invoice?.grand_total || 0) === 118,
    `sub=${invInc.data.invoice?.subtotal} tax=${invInc.data.invoice?.tax_total} grand=${invInc.data.invoice?.grand_total} :: ${invInc.data.error}`);

  // exempt: 1 unit @50 : taxable=50 tax=0 grand=50
  const invExempt = await bill({
    branchId: gstBranchId,
    items: [{ productId: prodExempt.data.product.id, quantity: 1 }]
  });
  expect('exempt invoice totals', invExempt.status === 201 && round2(invExempt.data.invoice?.tax_total || 0) === 0 && round2(invExempt.data.invoice?.grand_total || 0) === 50,
    `tax=${invExempt.data.invoice?.tax_total} grand=${invExempt.data.invoice?.grand_total}`);

  // inter-state override: exclusive product 1 unit @100 (18%) IGST=18
  const invInter = await bill({
    branchId: gstBranchId, supplyType: 'INTER',
    items: [{ productId: prodExc.data.product.id, quantity: 1 }]
  });
  expect('inter-state invoice igst', invInter.status === 201 && round2(invInter.data.invoice?.igst_total || 0) === 18 && round2(invInter.data.invoice?.cgst_total || 0) === 0 && invInter.data.invoice?.supply_type === 'INTER',
    `igst=${invInter.data.invoice?.igst_total} type=${invInter.data.invoice?.supply_type} :: ${invInter.data.error}`);

  // invalid supply type rejected
  const invBad = await bill({ branchId: gstBranchId, supplyType: 'WRONG', items: [{ productId: prodExc.data.product.id, quantity: 1 }] });
  expect('invalid supply type rejected', invBad.status === 400, invBad.data.error);

  // ---------- GST reports ----------
  const gstSales = await req('GET', '/reports/gst/sales?rate=18');
  expect('gst sales report', gstSales.status === 200 && Array.isArray(gstSales.data.rates) && gstSales.data.rates.some((r) => Number(r.rate) === 18), gstSales.data.error);
  const r18 = (gstSales.data.rates || []).find((r) => Number(r.rate) === 18);
  expect('gst sales rate totals sane', r18 && round2(r18.taxable_value) >= 200 && round2(r18.cgst) + round2(r18.sgst) + round2(r18.igst) > 0,
    `taxable=${r18?.taxable_value} cgst=${r18?.cgst} sgst=${r18?.sgst} igst=${r18?.igst}`);

  const gstSalesAll = await req('GET', '/reports/gst/sales');
  expect('gst exempt split present', gstSalesAll.status === 200 && Number(gstSalesAll.data.totals?.exemptValue) >= 50, `exempt=${gstSalesAll.data.totals?.exemptValue}`);

  const gstHsn = await req('GET', '/reports/gst/sales?hsn=1006');
  expect('gst hsn filter', gstHsn.status === 200 && (gstHsn.data.hsn || []).some((h) => h.hsn_code === '1006'), JSON.stringify((gstHsn.data.hsn || []).slice(0, 1)));

  const gstPur = await req('GET', `/reports/gst/purchases?supplierId=${supplier.id}`);
  expect('gst purchases report', gstPur.status === 200 && (gstPur.data.rates || []).some((r) => Number(r.rate) === 18) && (gstPur.data.suppliers || []).some((s) => s.supplier_id === supplier.id), gstPur.data.error);

  const gstInv = await req('GET', '/reports/gst/invoices?rate=18');
  expect('gst invoices report', gstInv.status === 200 && (gstInv.data.invoices || []).some((i) => i.supply_type === 'INTER') && (gstInv.data.invoices || []).some((i) => i.supply_type === 'INTRA'),
    `count=${(gstInv.data.invoices || []).length}`);

  // CSV exports respond as CSV
  for (const type of ['sales', 'purchases', 'invoices', 'hsn']) {
    const res = await fetch(`${BASE}/reports/gst/export?type=${type}`, {
      headers: { Authorization: `Bearer ${token}`, 'x-shop-id': '1' }
    });
    const text = await res.text();
    expect(`gst csv export ${type}`, res.status === 200 && res.headers.get('content-type').includes('text/csv') && text.includes(',') && text.length > 20,
      `status=${res.status} len=${text.length}`);
  }

  // ---------- supplier aggregate + archive ----------
  const supDetail = await req('GET', `/suppliers/${supplier.id}`);
  expect('supplier detail aggregates', supDetail.status === 200 && supDetail.data.summary?.purchaseCount >= 1 && supDetail.data.summary?.totalPurchased > 0,
    `count=${supDetail.data.summary?.purchaseCount} total=${supDetail.data.summary?.totalPurchased}`);
  expect('supplier detail lists product', (supDetail.data.products || []).some((p) => p.product_id === product.id));

  const archWithPurchases = await req('DELETE', `/suppliers/${supplier.id}`);
  expect('archive supplier with purchases -> archived', archWithPurchases.status === 200 && archWithPurchases.data.mode === 'ARCHIVED', JSON.stringify(archWithPurchases.data).slice(0, 150));

  // supplier without purchases can be fully removed
  const supTemp = await req('POST', '/suppliers', { name: `Temp No Purchase ${uid}` });
  const delTemp = await req('DELETE', `/suppliers/${supTemp.data.supplier.id}`);
  expect('delete supplier without purchases', delTemp.status === 200 && (delTemp.data.mode === 'DELETED' || delTemp.data.supplier?.status === 'ARCHIVED'), JSON.stringify(delTemp.data).slice(0, 150));

  // archived supplier cannot receive a new purchase
  const purArchived = await req('POST', '/purchases', {
    supplierId: supplier.id, branchId: gstBranchId,
    items: [{ productId: product.id, quantity: 1, unitCost: 10 }]
  });
  expect('archived supplier purchase rejected', purArchived.status === 404, purArchived.data.error);

  // ---------- branch GST fields ----------
  const branchGst = await req('POST', '/branches', {
    name: `GST Branch ${uid}`, legalName: 'Legal Shop Pvt Ltd',
    gstin: `33AAAAA${Math.floor(1000 + Math.random() * 8999)}A1Z5`, state: 'Tamil Nadu', stateCode: '33',
    gstRegistrationType: 'REGULAR', registeredAddress: 'GST Road'
  });
  expect('create branch with gstin', branchGst.status === 201 && branchGst.data.branch?.gstin?.startsWith('33'), branchGst.data.error);

  const badGstin = await req('POST', '/branches', { name: `Bad GSTIN ${uid}`, gstin: 'BAD' });
  expect('invalid gstin rejected', badGstin.status === 400, badGstin.data.error);

  // ---------- regression ----------
  const posRes = await req('GET', '/billing/pos/products');
  expect('pos products include hsn_code', posRes.status === 200 && 'hsn_code' in ((posRes.data.products || [])[0] || {}), posRes.data.error);

  console.log(`\n==== ${results.filter((r) => r.ok).length}/${results.length} passed ====`);
  if (results.some((r) => !r.ok)) process.exit(1);
}

main().catch((e) => { console.error('Test runner crashed:', e); process.exit(1); });
