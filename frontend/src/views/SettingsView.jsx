import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Settings, Sliders, HardDriveDownload, RefreshCw, CheckCircle2,
  AlertCircle, Building2, DollarSign, Shield, Languages
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../i18n';

export default function SettingsView() {
  const { currentShop, refreshShops, canModule, t, language, setLanguage } = useAuth();
  const [languageSaving, setLanguageSaving] = useState(false);

  const [name, setName] = useState(currentShop?.name || '');
  const [ownerName, setOwnerName] = useState(currentShop?.owner_name || '');
  const [address, setAddress] = useState(currentShop?.address || '');
  const [currency, setCurrency] = useState(currentShop?.currency || 'INR (₹)');
  const [branchesCount, setBranchesCount] = useState(currentShop?.branches_count || 1);

  // Settings JSON preferences
  const [warnDays, setWarnDays] = useState(30);
  const [lowStockDefault, setLowStockDefault] = useState(5);
  const [pickingStrategy, setPickingStrategy] = useState('FEFO');

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (currentShop) {
      setName(currentShop.name);
      setOwnerName(currentShop.owner_name || '');
      setAddress(currentShop.address || '');
      setCurrency(currentShop.currency || 'INR (₹)');
      setBranchesCount(currentShop.branches_count || 1);

      try {
        const parsed = JSON.parse(currentShop.settings_json || '{}');
        if (parsed.expiry_warning_days) setWarnDays(parsed.expiry_warning_days);
        if (parsed.low_stock_default) setLowStockDefault(parsed.low_stock_default);
        if (parsed.picking_strategy) setPickingStrategy(parsed.picking_strategy);
      } catch (e) {}
    }
  }, [currentShop]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiRequest(`/shops/${currentShop.id}`, 'PUT', {
        name,
        ownerName,
        address,
        currency,
        branchesCount: Number(branchesCount) || 1,
        settings: {
          expiry_warning_days: Number(warnDays) || 30,
          low_stock_default: Number(lowStockDefault) || 5,
          picking_strategy: pickingStrategy
        }
      });

      setSuccess(t('settings.saved'));
      refreshShops();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update settings');
    } finally {
      setLoading(false);
    }
  };

  const handleLanguageChange = async (code) => {
    if (code === language || languageSaving) return;
    setLanguageSaving(true);
    try {
      await setLanguage(code);
      setSuccess(t('settings.languageSaved'));
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.message || 'Failed to save language preference');
    } finally {
      setLanguageSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const token = localStorage.getItem('smartstock_token');
      const res = await fetch(`/api/import-export/backup`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-shop-id': currentShop.id
        }
      });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartstock_${currentShop.name.replace(/\s+/g, '_')}_backup.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError('Backup export failed');
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      
      {/* Header */}
      <div>
        <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <span className="p-2 bg-slate-100 text-slate-700 rounded-xl">
            <Settings className="w-5 h-5" />
          </span>
          {t('settings.title')}
        </h2>
        <p className="text-xs text-slate-500 mt-1">{t('settings.subtitle')}</p>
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

      {/* Main Settings Form */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
        <form onSubmit={handleSaveSettings} className="space-y-6">
          
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2">
            {t('settings.profile')}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.shopName')} *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.ownerName')}</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.currency')}</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              >
                <option value="INR (₹)">INR (₹)</option>
                <option value="USD ($)">USD ($)</option>
                <option value="EUR (€)">EUR (€)</option>
                <option value="GBP (£)">GBP (£)</option>
                <option value="AED (د.إ)">AED (د.إ)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.branches')}</label>
              <input
                type="number"
                min="1"
                value={branchesCount}
                onChange={(e) => setBranchesCount(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.address')}</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>

          {/* Section 2: Inventory Rules */}
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 pb-2 pt-4">
            {t('settings.rules')}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.warnDays')}</label>
              <input
                type="number"
                min="1"
                max="365"
                value={warnDays}
                onChange={(e) => setWarnDays(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.lowStockDefault')}</label>
              <input
                type="number"
                min="1"
                value={lowStockDefault}
                onChange={(e) => setLowStockDefault(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{t('settings.picking')}</label>
              <select
                value={pickingStrategy}
                onChange={(e) => setPickingStrategy(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="FEFO">{t('settings.fefo')}</option>
                <option value="FIFO">{t('settings.fifo')}</option>
              </select>
            </div>
          </div>

          {canModule('settings', 'edit') && (
            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                {loading ? t('settings.saving') : t('settings.save')}
              </button>
            </div>
          )}

        </form>
      </div>

      {/* Language & Regional Preferences */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Languages className="w-5 h-5 text-violet-600" />
          <h3 className="font-bold text-slate-900 text-base">{t('settings.languageTitle')}</h3>
        </div>
        <p className="text-xs text-slate-500">{t('settings.languageDesc')}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => handleLanguageChange(lang.code)}
              disabled={languageSaving}
              className={`px-3 py-3 rounded-2xl border text-left transition disabled:opacity-60 ${
                language === lang.code
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
              }`}
            >
              <div className="text-sm font-bold">{lang.native}</div>
              <div className="text-[10px] text-slate-400 font-medium">{lang.label}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Backup and Data Export */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <HardDriveDownload className="w-5 h-5 text-blue-600" />
          <h3 className="font-bold text-slate-900 text-base">{t('settings.backupTitle')}</h3>
        </div>
        <p className="text-xs text-slate-500">{t('settings.backupDesc')}</p>

        <button
          onClick={handleDownloadBackup}
          className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition inline-flex items-center gap-2"
        >
          <HardDriveDownload className="w-4 h-4 text-emerald-400" />
          <span>{t('settings.exportBackup')}</span>
        </button>
      </div>

    </div>
  );
}
