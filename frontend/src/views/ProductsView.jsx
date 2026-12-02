import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Search, Plus, Filter, QrCode, ArrowDownLeft, ArrowUpRight,
  AlertTriangle, CheckCircle2, Tag, MapPin, Layers, Sparkles,
  Pencil, Trash2, X, Loader2, Archive
} from 'lucide-react';
import AddProductModal from './AddProductModal';
import EditProductModal from './EditProductModal';
import QRModal from '../components/QRModal';

export default function ProductsView({ onNavigate, onTriggerStockIn, onTriggerStockOut }) {
  const { currentShop, canModule, t } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [selectedProductForQr, setSelectedProductForQr] = useState(null);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      let url = `/products?`;
      if (search) url += `search=${encodeURIComponent(search)}&`;
      if (selectedCategory) url += `categoryId=${selectedCategory}&`;
      if (lowStockOnly) url += `lowStockOnly=true&`;

      const data = await apiRequest(url);
      setProducts(data.products || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch products');
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const data = await apiRequest('/categories');
      setCategories(data.categories || []);
    } catch (e) {
      console.error('Failed to load categories:', e);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [currentShop, selectedCategory, lowStockOnly]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchProducts();
  };

  const handleDelete = async () => {
    if (!deletingProduct) return;
    setDeleteLoading(true);
    setError(null);
    try {
      const result = await apiRequest(`/products/${deletingProduct.id}`, 'DELETE');
      setNotice({
        type: 'success',
        message: result.mode === 'ARCHIVED' ? t('products.archived') : t('products.deleted')
      });
      setDeletingProduct(null);
      await fetchProducts();
    } catch (err) {
      setNotice({ type: 'error', message: err.message || 'Failed to delete product' });
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('products.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('products.subtitle')}</p>
        </div>

        {canModule('products', 'add') && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>{t('products.add')}</span>
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-medium ${
          notice.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="flex items-center gap-2">
            {notice.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{notice.message}</span>
          </div>
          <button onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5 transition">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('products.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
          />
        </form>

        <div className="flex gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">{t('products.allCategories')}</option>
            {categories.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLowStockOnly(!lowStockOnly)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
              lowStockOnly 
                ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>{t('products.lowStockFilter')}</span>
          </button>
        </div>
      </div>

      {/* Product Table / Cards */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
&nbsp;{t('products.loading')}
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center text-slate-400 space-y-3">
            <Tag className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-600">{t('products.noProducts')}</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {search || selectedCategory || lowStockOnly ? t('products.noMatch') : t('products.empty')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-5 font-bold">{t('products.product')}</th>
                  <th className="py-3 px-4 font-bold">{t('products.category')}</th>
                  <th className="py-3 px-4 font-bold">{t('products.sku')}</th>
                  <th className="py-3 px-4 font-bold">{t('products.storage')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t('products.price')}</th>
                  <th className="py-3 px-4 font-bold text-center">{t('products.available')}</th>
                  <th className="py-3 px-5 font-bold text-right">{t('products.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const isLowStock = p.current_stock <= p.min_stock_level;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition">

                      {/* Product Name & Brand */}
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-900 text-xs">{p.name}</div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          {p.brand ? `${p.brand} • ` : ''}{p.variant || 'Standard'}
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-[11px] font-medium">
                          {p.category_name || t('products.unassigned')}
                        </span>
                      </td>

                      {/* SKU & Barcode */}
                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        <div className="font-semibold text-slate-800">{p.sku}</div>
                        {p.barcode && <div className="text-slate-400 text-[10px]">BC: {p.barcode}</div>}
                      </td>

                      {/* Storage Location */}
                      <td className="py-3.5 px-4">
                        {p.default_location_name ? (
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <MapPin className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                            <span>{p.default_location_name}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">{t('products.unassigned')}</span>
                        )}
                      </td>

                      {/* Selling Price */}
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                        ₹{p.selling_price}
                      </td>

                      {/* Available Stock & Low Stock Badge */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5 font-bold">
                          <span className={`text-xs ${isLowStock ? 'text-amber-600' : 'text-slate-800'}`}>
                            {p.current_stock}
                          </span>
                          {isLowStock && (
                            <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-extrabold uppercase rounded">
                              {t('products.low')}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">{t('products.minStock')}: {p.min_stock_level}</div>
                      </td>

                      {/* Actions: QR Code, Stock In/Out */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedProductForQr(p)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                            title={t('products.qr')}
                          >
                            <QrCode className="w-4 h-4 text-slate-600" />
                          </button>
                          {canModule('inventory', 'add') && (
                            <button
                              onClick={() => onTriggerStockIn && onTriggerStockIn(p)}
                              className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition"
                              title={t('products.stockIn')}
                            >
                              <ArrowDownLeft className="w-4 h-4" />
                            </button>
                          )}
                          {canModule('inventory', 'edit') && (
                            <button
                              onClick={() => onTriggerStockOut && onTriggerStockOut(p)}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg transition"
                              title={t('products.stockOut')}
                            >
                              <ArrowUpRight className="w-4 h-4" />
                            </button>
                          )}
                          {canModule('products', 'edit') && (
                            <button
                              onClick={() => setEditingProduct(p)}
                              className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition"
                              title={t('products.edit')}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {canModule('products', 'full') && (
                            <button
                              onClick={() => (p.current_stock || 0) > 0 ? undefined : setDeletingProduct(p)}
                              disabled={(p.current_stock || 0) > 0}
                              className={`p-1.5 rounded-lg transition ${(p.current_stock || 0) > 0
                                ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                                : 'bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700'}`}
                              title={(p.current_stock || 0) > 0 ? t('products.deleteBlocked') : t('products.delete')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Product Modal */}
      {isAddModalOpen && (
        <AddProductModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onProductCreated={fetchProducts}
        />
      )}

      {/* Edit Product Modal */}
      <EditProductModal
        isOpen={!!editingProduct}
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
        onSaved={(message) => {
          setNotice({ type: 'success', message });
          fetchProducts();
        }}
      />

      {/* Delete Confirmation */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className=" bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100">
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                  <Archive className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">{t('products.deleteTitle')}</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t('products.deleteConfirm', { name: deletingProduct.name })}
              </p>
              {(deletingProduct.current_stock || 0) > 0 && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-amber-800 font-medium leading-relaxed">
                    {t('products.deleteBlocked')}
                  </p>
                </div>
              )}
              <div className="text-[11px] text-slate-400 font-mono">
                {deletingProduct.product_code} · {deletingProduct.sku}
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setDeletingProduct(null)}
                disabled={deleteLoading}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 transition disabled:opacity-60"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteLoading || (deletingProduct.current_stock || 0) > 0}
                className={`py-2.5 px-5 rounded-xl text-white font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-60 flex items-center gap-2 ${(deletingProduct.current_stock || 0) > 0
                  ? 'bg-slate-400 cursor-not-allowed'
                  : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'}`}
              >
                {deleteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {deleteLoading ? t('common.processing') : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Label Modal */}
      {selectedProductForQr && (
        <QRModal
          isOpen={!!selectedProductForQr}
          onClose={() => setSelectedProductForQr(null)}
          data={selectedProductForQr}
          type="PRODUCT"
          shopName={currentShop?.name}
        />
      )}

    </div>
  );
}
