import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { X, Pencil, AlertCircle, Save, Loader2 } from 'lucide-react';

export default function EditProductModal({ isOpen, product, onClose, onSaved }) {
  const { currentShop, t } = useAuth();
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    name: '', brand: '', categoryId: '', variant: '', sku: '', barcode: '',
    purchasePrice: '0', sellingPrice: '0', minStockLevel: '0', gstRate: '0',
    hsnCode: '', taxCategory: '', taxInclusive: 'DEFAULT', gstEffectiveFrom: '',
    defaultLocationId: '', quantity: '0', expiryDate: ''
  });
  const [shopSpecificFields, setShopSpecificFields] = useState({});
  const [expiryTouched, setExpiryTouched] = useState(false);
  const [quantityTouched, setQuantityTouched] = useState(false);

  useEffect(() => {
    if (!isOpen || !product) return;

    setForm({
      name: product.name || '',
      brand: product.brand || '',
      categoryId: product.category_id ? String(product.category_id) : '',
      variant: product.variant || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      purchasePrice: String(product.purchase_price ?? 0),
      sellingPrice: String(product.selling_price ?? 0),
      minStockLevel: String(product.min_stock_level ?? 0),
      gstRate: String(product.gst_rate ?? 0),
      hsnCode: product.hsn_code || '',
      taxCategory: product.tax_category || '',
      taxInclusive: product.tax_inclusive === null || product.tax_inclusive === undefined
        ? 'DEFAULT'
        : (Number(product.tax_inclusive) === 1 ? 'INCLUSIVE' : 'EXCLUSIVE'),
      gstEffectiveFrom: product.gst_effective_from ? String(product.gst_effective_from).slice(0, 10) : '',
      defaultLocationId: product.default_location_id ? String(product.default_location_id) : '',
      quantity: String(product.current_stock ?? 0),
      expiryDate: ''
    });
    setShopSpecificFields(product.shop_specific_fields || {});
    setExpiryTouched(false);
    setQuantityTouched(false);
    setError(null);

    const load = async () => {
      setFetching(true);
      try {
        const [catRes, locRes, detailRes] = await Promise.all([
          apiRequest('/categories'),
          apiRequest('/locations'),
          apiRequest(`/products/${product.id}`)
        ]);
        setCategories(catRes.categories || []);
        setLocations(locRes.allLocations || []);

        const batches = detailRes.batches || [];
        const activeBatch = batches.find((b) => Number(b.current_quantity) > 0);
        if (activeBatch?.expiry_date) {
          setForm((prev) => ({ ...prev, expiryDate: String(activeBatch.expiry_date).slice(0, 10) }));
        }
        if (detailRes.product) {
          setShopSpecificFields(detailRes.product.shop_specific_fields || {});
          setForm((prev) => ({
            ...prev,
            name: detailRes.product.name || prev.name,
            brand: detailRes.product.brand || '',
            categoryId: detailRes.product.category_id ? String(detailRes.product.category_id) : '',
            variant: detailRes.product.variant || '',
            sku: detailRes.product.sku || '',
            barcode: detailRes.product.barcode || '',
            purchasePrice: String(detailRes.product.purchase_price ?? 0),
            sellingPrice: String(detailRes.product.selling_price ?? 0),
            minStockLevel: String(detailRes.product.min_stock_level ?? 0),
            gstRate: String(detailRes.product.gst_rate ?? 0),
            hsnCode: detailRes.product.hsn_code || '',
            taxCategory: detailRes.product.tax_category || '',
            taxInclusive: detailRes.product.tax_inclusive === null || detailRes.product.tax_inclusive === undefined
              ? 'DEFAULT'
              : (Number(detailRes.product.tax_inclusive) === 1 ? 'INCLUSIVE' : 'EXCLUSIVE'),
            gstEffectiveFrom: detailRes.product.gst_effective_from ? String(detailRes.product.gst_effective_from).slice(0, 10) : '',
            defaultLocationId: detailRes.product.default_location_id ? String(detailRes.product.default_location_id) : '',
            quantity: String(detailRes.product.current_stock ?? 0)
          }));

          if (detailRes.product.default_location_id) {
            const atDefault = (detailRes.locationStock || []).find(
              (row) => String(row.location_id) === String(detailRes.product.default_location_id)
            );
            setForm((prev) => ({ ...prev, quantity: String(atDefault?.quantity ?? 0) }));
          }
        }
      } catch (err) {
        setError(err.message || 'Failed to load product details');
      } finally {
        setFetching(false);
      }
    };
    load();
  }, [isOpen, product]);

  if (!isOpen || !product) return null;

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        brand: form.brand,
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        variant: form.variant,
        sku: form.sku || null,
        barcode: form.barcode || null,
        purchasePrice: Number(form.purchasePrice) || 0,
        sellingPrice: Number(form.sellingPrice) || 0,
        minStockLevel: Number(form.minStockLevel) || 0,
        gstRate: Number(form.gstRate) || 0,
        hsnCode: form.hsnCode || null,
        taxCategory: form.taxCategory || null,
        taxInclusive: form.taxInclusive === 'DEFAULT' ? null : (form.taxInclusive === 'INCLUSIVE' ? true : false),
        gstEffectiveFrom: form.gstEffectiveFrom || null,
        defaultLocationId: form.defaultLocationId ? Number(form.defaultLocationId) : null,
        shopSpecificFields
      };
      if (quantityTouched) payload.quantity = Number(form.quantity) || 0;
      if (expiryTouched) payload.expiryDate = form.expiryDate || null;

      await apiRequest(`/products/${product.id}`, 'PUT', payload);
      onSaved && onSaved(t('products.updated'));
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to update product');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-100 flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <Pencil className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{t('products.editTitle')}</h3>
              <p className="text-xs text-slate-500">{product.product_code} · {currentShop?.name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {fetching && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form id="edit-product-form" onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.product')} *</label>
                <input
                  type="text" required value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.brand')}</label>
                <input
                  type="text" value={form.brand}
                  onChange={(e) => update('brand', e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('common.category')}</label>
                <select
                  value={form.categoryId} onChange={(e) => update('categoryId', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  <option value="">{t('products.unassigned')}</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.variant')}</label>
                <input
                  type="text" value={form.variant}
                  onChange={(e) => update('variant', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.storage')}</label>
                <select
                  value={form.defaultLocationId} onChange={(e) => update('defaultLocationId', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  <option value="">{t('products.unassigned')}</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.code})</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">SKU</label>
                <input
                  type="text" value={form.sku}
                  onChange={(e) => update('sku', e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.barcode')}</label>
                <input
                  type="text" value={form.barcode}
                  onChange={(e) => update('barcode', e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 bg-slate-50/70 rounded-2xl border border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.purchasePrice')}</label>
                <input
                  type="number" step="0.01" min="0" value={form.purchasePrice}
                  onChange={(e) => update('purchasePrice', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.sellingPrice')}</label>
                <input
                  type="number" step="0.01" min="0" value={form.sellingPrice}
                  onChange={(e) => update('sellingPrice', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('gst.rate')}</label>
                <input
                  type="number" step="0.01" min="0" max="100" list="edit-gst-rate-options" value={form.gstRate}
                  onChange={(e) => update('gstRate', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                />
                <datalist id="edit-gst-rate-options">
                  {[0, 0.25, 1.5, 3, 5, 12, 18, 28, 40].map((r) => <option key={r} value={r} />)}
                </datalist>
                <p className="text-[10px] text-slate-400 mt-1">{t('gst.rateHint')}</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.minStock')} Level</label>
                <input
                  type="number" min="0" value={form.minStockLevel}
                  onChange={(e) => update('minStockLevel', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50/70 rounded-2xl border border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('gst.hsn')}</label>
                <input
                  type="text" value={form.hsnCode}
                  onChange={(e) => update('hsnCode', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('gst.taxCategory')}</label>
                <input
                  type="text" value={form.taxCategory}
                  onChange={(e) => update('taxCategory', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('gst.pricingMode')}</label>
                <select
                  value={form.taxInclusive} onChange={(e) => update('taxInclusive', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium"
                >
                  <option value="DEFAULT">{t('gst.useShopDefault')}</option>
                  <option value="EXCLUSIVE">{t('gst.taxExclusive')}</option>
                  <option value="INCLUSIVE">{t('gst.taxInclusive')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('gst.effectiveFrom')}</label>
                <input
                  type="date" value={form.gstEffectiveFrom}
                  onChange={(e) => update('gstEffectiveFrom', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.currentStock')}</label>
                <input
                  type="number" min="0" value={form.quantity}
                  disabled={!form.defaultLocationId}
                  onChange={(e) => { setQuantityTouched(true); update('quantity', e.target.value); }}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold disabled:opacity-60"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  {form.defaultLocationId
                    ? 'Stock at the selected default location. Changes are recorded as an adjustment transaction.'
                    : 'Select a default storage location to edit stock quantity.'}
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">{t('products.expiryDate')}</label>
                <input
                  type="date" value={form.expiryDate}
                  onChange={(e) => { setExpiryTouched(true); update('expiryDate', e.target.value); }}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
                <p className="text-[10px] text-slate-400 mt-1">Applies to active batches with remaining stock.</p>
              </div>
            </div>
          </form>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button" onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 transition"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit" form="edit-product-form" disabled={loading || fetching}
            className="py-2.5 px-6 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition active:scale-95 disabled:opacity-60 flex items-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {loading ? t('common.saving') : t('products.saveChanges')}
          </button>
        </div>
      </div>
    </div>
  );
}
