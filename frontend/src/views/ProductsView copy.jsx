import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Search, Plus, Filter, QrCode, ArrowDownLeft, ArrowUpRight,
  AlertTriangle, CheckCircle2, Tag, MapPin, Layers, Sparkles
} from 'lucide-react';
import AddProductModal from './AddProductModal';
import QRModal from '../components/QRModal';

export default function ProductsView({ onNavigate, onTriggerStockIn, onTriggerStockOut }) {
  const { currentShop, can } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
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

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">Product Catalog</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage product master records, barcodes, QR codes, and storage locations
          </p>
        </div>

        {can('add_products') && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by product name, SKU, or barcode..."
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
            <option value="">All Categories</option>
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
            <span>Low Stock</span>
          </button>
        </div>
      </div>

      {/* Product Table / Cards */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading catalog...
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center text-slate-400 space-y-3">
            <Tag className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-600">No products found</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {search || selectedCategory || lowStockOnly
                ? 'No matching items. Try clearing your filters.'
                : 'Your catalog is empty. Click "+ Add Product" or use Import CSV / Sample data.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-5 font-bold">Product</th>
                  <th className="py-3 px-4 font-bold">Category</th>
                  <th className="py-3 px-4 font-bold">SKU / Barcode</th>
                  <th className="py-3 px-4 font-bold">Storage Location</th>
                  <th className="py-3 px-4 font-bold text-right">Price</th>
                  <th className="py-3 px-4 font-bold text-center">Available Stock</th>
                  <th className="py-3 px-5 font-bold text-right">Actions</th>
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
                          {p.category_name || 'Uncategorized'}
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
                          <span className="text-slate-400 italic">Unassigned</span>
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
                              Low
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">Min: {p.min_stock_level}</div>
                      </td>

                      {/* Actions: QR Code, Stock In/Out */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedProductForQr(p)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                            title="Generate & Print QR Code"
                          >
                            <QrCode className="w-4 h-4 text-slate-600" />
                          </button>
                          {can('stock_in') && (
                            <button
                              onClick={() => onTriggerStockIn && onTriggerStockIn(p)}
                              className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition"
                              title="Record Stock In"
                            >
                              <ArrowDownLeft className="w-4 h-4" />
                            </button>
                          )}
                          {can('stock_out') && (
                            <button
                              onClick={() => onTriggerStockOut && onTriggerStockOut(p)}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg transition"
                              title="Record Stock Out / Sale"
                            >
                              <ArrowUpRight className="w-4 h-4" />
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
