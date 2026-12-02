import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  FolderTree, Plus, Edit2, Trash2, CheckCircle2, AlertCircle,
  Tag, ShieldCheck, X
} from 'lucide-react';

export default function CategoriesView() {
  const { currentShop, canModule } = useAuth();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/categories');
      setCategories(data.categories || []);
    } catch (err) {
      setError(err.message || 'Failed to load categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [currentShop]);

  const handleOpenAdd = (parent = null) => {
    setEditingCat(null);
    setName('');
    setDescription('');
    setParentId(parent ? parent.id : '');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cat) => {
    setEditingCat(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setParentId(cat.parent_id || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingCat) {
        await apiRequest(`/categories/${editingCat.id}`, 'PUT', {
          name,
          description,
          parentId: parentId ? Number(parentId) : null
        });
        setSuccess('Category updated successfully');
      } else {
        await apiRequest('/categories', 'POST', {
          name,
          description,
          parentId: parentId ? Number(parentId) : null
        });
        setSuccess('Category created successfully');
      }
      setIsModalOpen(false);
      fetchCategories();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.message || 'Operation failed');
    }
  };

  // Safe delete handler (Prompt requirement: Deleting category does NOT delete products)
  const handleDelete = async (cat) => {
    const confirm = window.confirm(`Delete category "${cat.name}"? Products currently in this category will NOT be deleted and will safely remain uncategorized.`);
    if (!confirm) return;

    try {
      await apiRequest(`/categories/${cat.id}`, 'DELETE');
      setSuccess(`Category "${cat.name}" deleted. All associated products were preserved.`);
      fetchCategories();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.message || 'Failed to delete category');
    }
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-purple-100 text-purple-700 rounded-xl">
              <FolderTree className="w-5 h-5" />
            </span>
            Product Categories & Hierarchy
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 6: Manage department categories and subcategories. Deleting a category never deletes its products.
          </p>
        </div>

        {canModule('products', 'add') && (
          <button
            onClick={() => handleOpenAdd()}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        )}
      </div>

      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Categories List */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Loading categories...</div>
        ) : categories.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs space-y-2">
            <FolderTree className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">No categories created yet</p>
            <p>Organize your products by adding your first category.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {categories.map((cat) => (
              <div key={cat.id} className="p-4 px-6 flex items-center justify-between hover:bg-slate-50 transition">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-xs">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span>{cat.name}</span>
                      {cat.parent_name && (
                        <span className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-500 rounded font-normal">
                          Subcategory of: {cat.parent_name}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{cat.description || 'No description'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-bold">
                    {cat.product_count} Products
                  </span>

                  {(canModule('products', 'add') || canModule('products', 'edit') || canModule('products', 'full')) && (
                    <div className="flex items-center gap-1">
                      {canModule('products', 'add') && (
                        <button
                          onClick={() => handleOpenAdd(cat)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-medium transition"
                          title="Add Subcategory"
                        >
                          + Subcategory
                        </button>
                      )}
                      {canModule('products', 'edit') && (
                        <button
                          onClick={() => handleOpenEdit(cat)}
                          className="p-1.5 hover:bg-slate-100 text-slate-500 rounded-lg transition"
                          title="Edit / Rename"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {canModule('products', 'full') && (
                        <button
                          onClick={() => handleDelete(cat)}
                          className="p-1.5 hover:bg-rose-50 text-rose-500 rounded-lg transition"
                          title="Delete (Safely unlinks products)"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Create or Edit Category */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900 text-base">
                {editingCat ? 'Edit Category' : 'Create Category'}
              </h3>
              <button onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rice and Grains, Edible Oils"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Parent Category (Optional)</label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="">None (Top Level Category)</option>
                  {categories.filter(c => c.id !== editingCat?.id).map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Daily grocery staple grains"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700"
                >
                  {editingCat ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
