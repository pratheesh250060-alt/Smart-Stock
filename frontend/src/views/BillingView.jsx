import React, { useState, useEffect, useRef, useCallback } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  ShoppingCart, Search, Trash2, Plus, Minus, UserRound, UserPlus,
  Printer, Loader2, AlertTriangle, CheckCircle2, X, ScanBarcode, ReceiptText
} from 'lucide-react';

const PAYMENT_METHODS = [
  { value: 'CASH', labelKey: 'billing.cash' },
  { value: 'UPI', labelKey: 'billing.upi' },
  { value: 'CARD', labelKey: 'billing.card' },
  { value: 'OTHER', labelKey: 'billing.other' }
];

export default function BillingView() {
  const { currentShop, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';

  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [orderDiscount, setOrderDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [supplyType, setSupplyType] = useState('INTRA');
  const [customer, setCustomer] = useState(null);
  const [mobileQuery, setMobileQuery] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [registering, setRegistering] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [lastInvoice, setLastInvoice] = useState(null);
  const barcodeRef = useRef(null);

  const loadBranches = useCallback(async () => {
    try {
      const data = await apiRequest('/branches');
      const list = data.branches || [];
      setBranches(list);
      if (list.length > 0) {
        setBranchId((prev) => (prev && list.some((b) => String(b.id) === String(prev)) ? prev : String(list[0].id)));
      }
    } catch (e) {
      setError(e.message || 'Failed to load branches');
    }
  }, []);

  const loadProducts = useCallback(async (term) => {
    try {
      const data = await apiRequest(`/billing/pos/products${term ? `?search=${encodeURIComponent(term)}` : ''}`);
      setProducts(data.products || []);
    } catch (e) {
      setError(e.message || 'Failed to load products');
    }
  }, []);

  useEffect(() => { loadBranches(); }, [loadBranches, currentShop]);
  useEffect(() => { loadProducts(search); }, [currentShop]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced text search
  useEffect(() => {
    const id = setTimeout(() => loadProducts(search), 350);
    return () => clearTimeout(id);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const addToCart = (product) => {
    setError(null);
    if (Number(product.current_stock) <= 0) {
      setError(`"${product.name}" is out of stock`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        if (existing.quantity + 1 > Number(product.current_stock)) {
          setError(`Only ${product.current_stock} units of "${product.name}" available`);
          return prev;
        }
        return prev.map((i) => (i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, {
        product_id: product.id,
        name: product.name,
        brand: product.brand,
        product_code: product.product_code,
        unit_price: Number(product.selling_price),
        tax_rate: Number(product.gst_rate || 0),
        quantity: 1,
        stock: Number(product.current_stock)
      }];
    });
  };

  const changeQty = (productId, delta) => {
    setCart((prev) => prev
      .map((i) => {
        if (i.product_id !== productId) return i;
        const next = i.quantity + delta;
        if (next > i.stock) {
          setError(`Only ${i.stock} units of "${i.name}" available`);
          return i;
        }
        return { ...i, quantity: next };
      })
      .filter((i) => i.quantity > 0));
  };

  const removeFromCart = (productId) => setCart((prev) => prev.filter((i) => i.product_id !== productId));

  const handleBarcode = async (e) => {
    e.preventDefault();
    const code = barcodeRef.current?.value?.trim();
    if (!code) return;
    try {
      const data = await apiRequest(`/billing/pos/products?barcode=${encodeURIComponent(code)}`);
      if (data.products && data.products.length === 1) {
        addToCart(data.products[0]);
        barcodeRef.current.value = '';
      } else {
        setError(`No product found for code "${code}"`);
      }
    } catch (err) {
      setError(err.message || 'Barcode lookup failed');
    }
  };

  // Customer lookup by mobile (branch-scoped on the backend)
  const lookupCustomer = async () => {
    setError(null);
    if (!branchId) { setError('Select a branch first'); return; }
    if (!mobileQuery.trim()) { setCustomer(null); return; }
    try {
      const data = await apiRequest(`/customers/lookup?branchId=${branchId}&mobile=${encodeURIComponent(mobileQuery.trim())}`);
      if (data.found) {
        setCustomer(data.customer);
        setRegistering(false);
      } else {
        setCustomer(null);
        setRegistering(true);
      }
    } catch (e) {
      setError(e.message || 'Customer lookup failed');
    }
  };

  const registerCustomer = async () => {
    setError(null);
    if (!newCustomerName.trim()) { setError('Enter the customer name to register'); return; }
    try {
      const data = await apiRequest('/customers', 'POST', { branchId, name: newCustomerName.trim(), mobile: mobileQuery.trim() });
      setCustomer(data.customer);
      setRegistering(false);
      setNotice('Customer registered successfully');
    } catch (e) {
      setError(e.message || 'Failed to register customer');
    }
  };

  // Client-side mirror of the backend math for display only
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const subtotal = cart.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  const orderDiscountNum = Math.min(Number(orderDiscount) || 0, subtotal);
  const taxTotal = round2(cart.reduce((s, i) => s + (i.unit_price * i.quantity) * (i.tax_rate / 100), 0));
  const cgstTotal = supplyType === 'INTER' ? 0 : round2(taxTotal / 2);
  const sgstTotal = supplyType === 'INTER' ? 0 : round2(taxTotal - cgstTotal);
  const igstTotal = supplyType === 'INTER' ? taxTotal : 0;
  const grandTotal = Math.max(0, round2(subtotal + taxTotal - orderDiscountNum));

  const completeSale = async () => {
    setError(null);
    if (cart.length === 0) { setError('Cart is empty'); return; }
    setCompleting(true);
    try {
      const payload = {
        branchId,
        items: cart.map((i) => ({ productId: i.product_id, quantity: i.quantity })),
        orderDiscount: orderDiscountNum,
        paymentMethod,
        supplyType,
        customerId: customer ? customer.id : undefined
      };
      const data = await apiRequest('/billing/invoices', 'POST', payload);
      setLastInvoice({ ...data, currency });
      setCart([]);
      setOrderDiscount('');
      setCustomer(null);
      setMobileQuery('');
      setNewCustomerName('');
      setNotice(data.message || 'Sale completed');
      loadProducts(search);
    } catch (e) {
      setError(e.message || 'Failed to complete sale');
    } finally {
      setCompleting(false);
    }
  };

  const printInvoice = () => window.print();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('billing.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('billing.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">{t('billing.branch')}:</span>
          <select
            value={branchId}
            onChange={(e) => { setBranchId(e.target.value); setCustomer(null); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium print:hidden">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /><span>{error}</span></div>
          <button onClick={() => setError(null)} className="p-1 rounded-lg hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-medium print:hidden">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /><span>{notice}</span></div>
          <button onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Product search & grid */}
        <div className="lg:col-span-3 space-y-4 print:hidden">
          <form onSubmit={handleBarcode} className="flex gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                ref={barcodeRef}
                placeholder="Scan barcode and press Enter"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 ring-emerald-500/30 outline-none"
              />
            </div>
          </form>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('billing.searchProducts')}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 ring-emerald-500/30 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
            {products.map((p) => (
              <button
                key={p.id}
                onClick={() => addToCart(p)}
                className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 bg-white transition"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-800 truncate">{p.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{p.brand || p.category_name || ''}</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] font-black text-emerald-700">{formatMoney(p.selling_price, currency)}</span>
                    <span className={`text-[9px] px-1 py-0.5 rounded font-bold ${p.current_stock > 0 ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-600'}`}>
                      {p.current_stock > 0 ? `${t('billing.stock')}: ${p.current_stock}` : t('billing.outOfStock')}
                    </span>
                  </div>
                </div>
              </button>
            ))}
            {products.length === 0 && (
              <div className="col-span-full text-center text-xs text-slate-400 py-8">No products match your search</div>
            )}
          </div>
        </div>

        {/* Cart + checkout */}
        <div className="lg:col-span-2 space-y-3">
          {/* Customer */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 print:hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5"><UserRound className="w-3.5 h-3.5 text-emerald-600" /> {t('billing.customer')}</span>
              {customer && (
                <button onClick={() => { setCustomer(null); setMobileQuery(''); }} className="text-[10px] text-rose-600 hover:underline font-semibold">
                  {t('billing.remove')}
                </button>
              )}
            </div>
            {customer ? (
              <div className="text-xs">
                <div className="font-bold text-slate-800">{customer.name}</div>
                <div className="text-slate-500">📱 {customer.mobile}</div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    value={mobileQuery}
                    onChange={(e) => setMobileQuery(e.target.value)}
                    onBlur={lookupCustomer}
                    onKeyDown={(e) => e.key === 'Enter' && lookupCustomer()}
                    placeholder={t('billing.selectCustomer')}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <button type="button" onClick={lookupCustomer} className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600">
                    {t('billing.searchProducts').split(' ')[0]}
                  </button>
                </div>
                {registering && (
                  <div className="flex gap-2">
                    <input
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      placeholder={t('billing.name')}
                      className="flex-1 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 text-xs"
                    />
                    <button type="button" onClick={registerCustomer} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1">
                      <UserPlus className="w-3.5 h-3.5" /> {t('billing.registerCustomer')}
                    </button>
                  </div>
                )}
                {!registering && <div className="text-[10px] text-slate-400">{t('billing.walkIn')}</div>}
              </div>
            )}
          </div>

          {/* Cart */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden print:hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5"><ShoppingCart className="w-3.5 h-3.5 text-teal-600" /> {t('billing.cart')} ({cart.length})</span>
              {cart.length > 0 && <button onClick={() => setCart([])} className="text-[10px] text-rose-600 font-semibold hover:underline">Clear</button>}
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
              {cart.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-400">{t('billing.emptyCart')}</div>
              )}
              {cart.map((i) => (
                <div key={i.product_id} className="flex items-center gap-2.5 px-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-bold text-slate-800 truncate">{i.name}</div>
                    <div className="text-[10px] text-slate-400">{formatMoney(i.unit_price, currency)} {i.tax_rate > 0 && `· GST ${i.tax_rate}%`}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => changeQty(i.product_id, -1)} className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                    <span className="w-6 text-center text-[11px] font-black">{i.quantity}</span>
                    <button onClick={() => changeQty(i.product_id, 1)} className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                  </div>
                  <div className="w-16 text-right text-[11px] font-black text-slate-800">{formatMoney(i.unit_price * i.quantity, currency)}</div>
                  <button onClick={() => removeFromCart(i.product_id)} className="p-1 text-slate-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 space-y-1.5">
              <div className="flex justify-between text-[11px] text-slate-600"><span>{t('billing.subtotal')}</span><span className="font-bold">{formatMoney(subtotal, currency)}</span></div>
              <div className="flex justify-between text-[11px] text-slate-600 items-center">
                <span>{t('billing.orderDiscount')}</span>
                <input
                  type="number" min="0" step="0.01" value={orderDiscount}
                  onChange={(e) => setOrderDiscount(e.target.value)}
                  className="w-20 px-2 py-1 rounded-lg border border-slate-200 text-right text-[11px]"
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>{supplyType === 'INTER' ? t('gst.igst') : `${t('gst.cgst')} + ${t('gst.sgst')}`}</span>
                <span className="font-bold">
                  {supplyType === 'INTER'
                    ? formatMoney(igstTotal, currency)
                    : `${formatMoney(cgstTotal, currency)} + ${formatMoney(sgstTotal, currency)}`}
                </span>
              </div>
              <div className="flex justify-between text-sm pt-1 border-t border-slate-200 mt-1">
                <span className="font-black text-slate-800">{t('billing.grandTotal')}</span>
                <span className="font-black text-emerald-700">{formatMoney(grandTotal, currency)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-500">{t('gst.supplyType')}:</span>
                <select value={supplyType} onChange={(e) => setSupplyType(e.target.value)} className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                  <option value="INTRA">{t('gst.intraState')}</option>
                  <option value="INTER">{t('gst.interState')}</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-500">{t('billing.paymentMethod')}:</span>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                  {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{t(m.labelKey)}</option>)}
                </select>
              </div>
              <button
                onClick={completeSale}
                disabled={completing || cart.length === 0}
                className="w-full mt-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-md shadow-emerald-600/20 transition active:scale-95 flex items-center justify-center gap-2"
              >
                {completing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {completing ? 'Processing...' : t('billing.completeSale')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice success / print modal */}
      {lastInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center overflow-y-auto p-4 print:static print:bg-white print:p-0 print:overflow-visible">
          <div className="bg-white rounded-2xl w-full max-w-lg my-8 print:my-0 print:max-w-none print:shadow-none print:rounded-none">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" /> {t('billing.saleComplete')}
              </div>
              <button onClick={() => setLastInvoice(null)} className="p-1 hover:bg-slate-100 rounded-lg print:hidden"><X className="w-4 h-4" /></button>
            </div>

            {/* Printable invoice */}
            <div className="p-5 text-xs" id="pos-invoice">
              <div className="text-center mb-3">
                <div className="font-black text-base text-slate-900">{lastInvoice.invoice?.shop_name || currentShop?.name}</div>
                <div className="text-slate-500">{lastInvoice.invoice?.shop_address || currentShop?.address}</div>
                <div className="text-slate-500">{lastInvoice.invoice?.branch_name || ''}</div>
              </div>
              <div className="flex justify-between mb-2">
                <span className="font-bold">{t('billing.invoiceNo')}: {lastInvoice.invoice?.invoice_no}</span>
                <span>{lastInvoice.invoice?.created_at ? new Date(lastInvoice.invoice.created_at).toLocaleString() : ''}</span>
              </div>
              {(lastInvoice.invoice?.branch_gstin || lastInvoice.invoice?.place_of_supply) && (
                <div className="mb-2 text-[10px] text-slate-500">
                  {lastInvoice.invoice?.branch_gstin && <div>GSTIN: <span className="font-mono font-semibold">{lastInvoice.invoice.branch_gstin}</span></div>}
                  {lastInvoice.invoice?.place_of_supply && <div>{t('gst.placeOfSupply')}: {lastInvoice.invoice.place_of_supply}</div>}
                </div>
              )}
              {lastInvoice.customer && (
                <div className="mb-2">Customer: <span className="font-semibold">{lastInvoice.customer.name}</span> ({lastInvoice.customer.mobile})</div>
              )}
              <table className="w-full border-t border-b border-slate-200 my-2">
                <thead>
                  <tr className="text-left text-[10px] text-slate-500">
                    <th className="py-1">{t('billing.items')}</th>
                    <th className="py-1 text-right">{t('billing.qty')}</th>
                    <th className="py-1 text-right">Price</th>
                    <th className="py-1 text-right">{t('billing.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(lastInvoice.items || []).map((it) => (
                    <tr key={it.id} className="border-t border-slate-100">
                      <td className="py-1 font-semibold">
                        {it.product_name}
                        {it.hsn_code ? <span className="text-[9px] text-slate-400 font-mono ml-1">HSN {it.hsn_code}</span> : null}
                      </td>
                      <td className="py-1 text-right">{it.quantity}</td>
                      <td className="py-1 text-right">{formatMoney(it.unit_price, lastInvoice.currency)}</td>
                      <td className="py-1 text-right font-bold">{formatMoney(it.line_total, lastInvoice.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 mt-2">
                <div className="flex justify-between"><span>{t('billing.subtotal')}</span><span className="font-semibold">{formatMoney(lastInvoice.invoice?.subtotal, lastInvoice.currency)}</span></div>
                <div className="flex justify-between"><span>{t('billing.discount')}</span><span className="font-semibold">-{formatMoney(lastInvoice.invoice?.discount_total, lastInvoice.currency)}</span></div>
                {Number(lastInvoice.invoice?.igst_total) > 0 ? (
                  <div className="flex justify-between"><span>{t('gst.igst')}{Number(lastInvoice.invoice?.tax_inclusive) === 1 ? ' (incl.)' : ''}</span><span className="font-semibold">{formatMoney(lastInvoice.invoice?.igst_total, lastInvoice.currency)}</span></div>
                ) : (
                  <>
                    <div className="flex justify-between"><span>{t('gst.cgst')}{Number(lastInvoice.invoice?.tax_inclusive) === 1 ? ' (incl.)' : ''}</span><span className="font-semibold">{formatMoney(lastInvoice.invoice?.cgst_total, lastInvoice.currency)}</span></div>
                    <div className="flex justify-between"><span>{t('gst.sgst')}{Number(lastInvoice.invoice?.tax_inclusive) === 1 ? ' (incl.)' : ''}</span><span className="font-semibold">{formatMoney(lastInvoice.invoice?.sgst_total, lastInvoice.currency)}</span></div>
                  </>
                )}
                <div className="flex justify-between text-sm font-black border-t border-slate-200 pt-1 mt-1">
                  <span>{t('billing.grandTotal')}</span>
                  <span>{formatMoney(lastInvoice.invoice?.grand_total, lastInvoice.currency)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>{t('billing.paymentMethod')}: {lastInvoice.invoice?.payment_method} · {lastInvoice.invoice?.payment_status}</span>
                </div>
              </div>
              <div className="text-center text-[10px] text-slate-400 mt-4">{t('billing.thankYou')}</div>
            </div>

            <div className="p-4 border-t border-slate-100 flex gap-2 print:hidden">
              <button onClick={printInvoice} className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-2">
                <Printer className="w-4 h-4" /> {t('billing.print')}
              </button>
              <button onClick={() => setLastInvoice(null)} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2">
                <ReceiptText className="w-4 h-4" /> {t('billing.newSale')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
