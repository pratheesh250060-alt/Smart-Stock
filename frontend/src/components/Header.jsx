import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../i18n';
import {
  Store, ChevronDown, Bell, QrCode, User, LogOut,
  Building2, PlusCircle, Check, Languages
} from 'lucide-react';

export default function Header({ onOpenScanner, onNavigate, activeView }) {
  const { user, currentShop, allShops, isOwner, switchShop, logout, unreadAlertsCount, t, language, setLanguage } = useAuth();
  const [shopMenuOpen, setShopMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      
      {/* Left: Active Shop Switcher */}
      <div className="flex items-center gap-4">
        <div className="relative">
          <button
            onClick={() => setShopMenuOpen(!shopMenuOpen)}
            className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/70 hover:bg-slate-100 transition text-sm"
          >
            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              <Store className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="font-semibold text-slate-800 leading-tight">
                {currentShop ? currentShop.name : t('header.selectShop')}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">
                {currentShop ? `${currentShop.type} · ${isOwner ? t('common.owner') : t('common.staff')}` : t('header.noShop')}
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 ml-1" />
          </button>

          {/* Shop Switcher Dropdown */}
          {shopMenuOpen && (
            <div 
              className="absolute left-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-100 p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
              onMouseLeave={() => setShopMenuOpen(false)}
            >
              <div className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t('header.myShops')}
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1">
                {allShops.map((shop) => (
                  <button
                    key={shop.id}
                    onClick={() => {
                      switchShop(shop.id);
                      setShopMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-sm transition ${
                      currentShop?.id === shop.id ? 'bg-emerald-50 text-emerald-800 font-medium' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <div className="truncate">
                        <div className="font-medium truncate">{shop.name}</div>
                        <div className="text-xs text-slate-400">{shop.type}</div>
                      </div>
                    </div>
                    {currentShop?.id === shop.id && <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
                  </button>
                ))}
              </div>

              <div className="pt-2 mt-2 border-t border-slate-100">
                <button
                  onClick={() => {
                    setShopMenuOpen(false);
                    onNavigate('CREATE_SHOP');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  {t('header.registerShop')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Actions: Quick Scanner, Alerts Bell, User Menu */}
      <div className="flex items-center gap-3">
        
        {/* Quick Scan Button */}
        <button
          onClick={onOpenScanner}
          className="flex items-center gap-2 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs shadow-emerald-600/20 transition active:scale-95"
        >
          <QrCode className="w-4 h-4" />
          <span>{t('header.quickScan')}</span>
        </button>

        {/* Notifications / Alerts Bell */}
        <button
          onClick={() => onNavigate('ALERTS')}
          className="relative p-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
          title={t('header.alerts')}
        >
          <Bell className="w-5 h-5" />
          {unreadAlertsCount > 0 && (
            <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-rose-600 text-white text-[10px] font-bold rounded-full animate-pulse shadow-xs">
              {unreadAlertsCount}
            </span>
          )}
        </button>

        {/* User Pill & Menu */}
        <div className="relative">
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2 p-1.5 pl-2.5 rounded-xl hover:bg-slate-100 border border-transparent hover:border-slate-200 transition"
          >
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-800 leading-tight">
                {user?.fullName || 'Shop Admin'}
              </div>
              <div className="text-[10px] text-slate-500 font-medium">
                {user?.email}
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {user?.fullName ? user.fullName[0].toUpperCase() : 'U'}
            </div>
          </button>

          {/* User Dropdown */}
          {userMenuOpen && (
            <div 
              className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-slate-100 p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
              onMouseLeave={() => setUserMenuOpen(false)}
            >
              <div className="px-3 py-2 border-b border-slate-100 text-xs">
                <div className="font-semibold text-slate-800">{user?.fullName}</div>
                <div className="text-slate-500 truncate">{user?.email}</div>
                <div className="mt-1 inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-semibold">
                  {t('header.globalRole')}: {user?.role}
                </div>
              </div>

              <div className="px-3 py-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  <Languages className="w-3 h-3" />
                  {t('common.language')}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => setLanguage(lang.code)}
                      className={`px-2 py-1 rounded-lg text-[11px] text-left transition ${
                        language === lang.code
                          ? 'bg-emerald-50 text-emerald-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {lang.native}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => {
                  setUserMenuOpen(false);
                  onNavigate('SETTINGS');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 mt-1 rounded-lg text-xs text-slate-700 hover:bg-slate-50 transition"
              >
                <User className="w-3.5 h-3.5 text-slate-400" />
                {t('header.shopSettings')}
              </button>

              <button
                onClick={() => {
                  setUserMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-600 hover:bg-rose-50 transition mt-1 font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('header.signOut')}
              </button>
            </div>
          )}
        </div>

      </div>

    </header>
  );
}
