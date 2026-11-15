/* Supplementary tests: GST math + sale validation. */
const BASE = 'http://localhost:5000/api';
let token = null;
let pass = 0, fail = 0;

function log(name, ok, detail = '') {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`);
}

async function req(method, path, body, extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  headers['x-shop-id'] = 1;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  return { status: res.status, data };
}

async function main() {
  const login = await req('POST', '/auth/login', { email: 'demo@smartstock.ai', password: 'password123' });
  token = login.data.token;

  // ---- GST billing: create product with 5% GST, stock it, sell it ----
  const branch = (await req('GET', '/branches')).data.branches[0];
  const locations = (await req('GET', '/locations')).data.allLocations || (await req('GET', '/locations')).data.locations;
  const locId = locations?.[0]?.id;

  const catRes = await req('POST', '/categories', { name: `GST Test Cat ${Date.now().toString(36)}` });
  const categoryId = catRes.data.category?.id || catRes.data.categories?.[0]?.id;

  const create = await req('POST', '/products', {
    name: 'GST Test Atta 5kg',
    brand: 'Aashirvaad',
    variant: '5 kg',
    categoryId,
    purchasePrice: 200,
    sellingPrice: 250,
    minStockLevel: 2,
    gstRate: 5,
    defaultLocationId: locId
  });
  log('create product with gst', create.status === 201 && create.data.product.gst_rate === 5, JSON.stringify(create.data.product?.gst_rate));
  const product = create.data.product;

  // Stock in 10 units
  await req('POST', '/inventory/stock-in', { productId: product.id, quantity: 10, locationId: locId, purchasePrice: 200 });

  // Sell 2 units: subtotal 500, GST 5% = 25, grand 525 (exclusive)
  const sale = await req('POST', '/billing/invoices', {
    branchId: branch.id,
    items: [{ productId: product.id, quantity: 2 }],
    paymentMethod: 'CASH'
  });
  const inv = sale.data.invoice;
  log('gst sale math', sale.status === 201 && inv.subtotal === 500 && inv.tax_total === 25 && inv.grand_total === 525,
    `sub=${inv?.subtotal} tax=${inv?.tax_total} grand=${inv?.grand_total}`);
  const item = sale.data.items?.[0];
  log('gst item breakdown', item && item.tax_rate === 5 && item.taxable_value === 500 && item.tax_amount === 25,
    `rate=${item?.tax_rate} taxable=${item?.taxable_value} tax=${item?.tax_amount}`);
  const stockAfter = (await req('GET', `/products/${product.id}`)).data.product.current_stock;
  log('gst sale stock deduction', stockAfter === 8, `stock=${stockAfter}`);

  // invalid gst rate
  const badGst = await req('POST', '/products', { name: 'Bad GST', gstRate: 150, categoryId });
  log('invalid gst rejected', badGst.status === 400, badGst.data.error);

  // expired stock cannot be sold: the sellable pool excludes expired batches,
  // but valid stock remains sellable while any of it is available
  await req('POST', '/inventory/stock-in', {
    productId: product.id, quantity: 3, locationId: locId,
    expiryDate: '2020-01-01', batchNumber: 'EXP-TEST-' + Date.now().toString(36)
  });
  const totalStock = (await req('GET', `/products/${product.id}`)).data.product.current_stock;
  const goodSale = await req('POST', '/billing/invoices', {
    branchId: branch.id, items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'CASH'
  });
  log('valid stock sellable despite expired batch', goodSale.status === 201, goodSale.data.error);
  const remainingStock = (await req('GET', `/products/${product.id}`)).data.product.current_stock;
  const overExpired = await req('POST', '/billing/invoices', {
    branchId: branch.id, items: [{ productId: product.id, quantity: remainingStock }], paymentMethod: 'CASH'
  });
  log('expired stock not sellable', overExpired.status === 400 && /expired/i.test(overExpired.data.error || ''), overExpired.data.error);

  // cleanup GST test product (no transactions were voided; product has tx so it archives)
  await req('DELETE', `/products/${product.id}`);

  console.log(`\n==== ${pass}/${pass + fail} passed ====`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => { console.error('crashed', e); process.exit(2); });
