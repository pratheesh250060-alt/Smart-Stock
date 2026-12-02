import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { translate } from '../i18n';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('smartstock_token'));
  const [ownedShops, setOwnedShops] = useState([]);
  const [staffShops, setStaffShops] = useState([]);
  const [currentShop, setCurrentShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState(0);
  const [language, setLanguageState] = useState(localStorage.getItem('smartstock_language') || 'en');

  const t = (key, params) => translate(language, key, params || {});

  const setLanguage = async (lang) => {
    setLanguageState(lang);
    localStorage.setItem('smartstock_language', lang);
    if (localStorage.getItem('smartstock_token')) {
      try {
        await apiRequest('/auth/language', 'PUT', { language: lang });
      } catch (e) {
        // Language still applies locally; the preference will sync on the next request.
      }
    }
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Fetch current user and shops
  const fetchCurrentUser = async () => {
    if (!localStorage.getItem('smartstock_token')) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setOwnedShops(data.ownedShops || []);
      setStaffShops(data.staffShops || []);

      // Honour an explicit local choice; otherwise restore the saved account preference.
      const localLanguage = localStorage.getItem('smartstock_language');
      if (!localLanguage && data.user?.language) {
        setLanguageState(data.user.language);
      }

      const all = [...(data.ownedShops || []), ...(data.staffShops || [])];
      
      const storedShopId = localStorage.getItem('smartstock_shop_id');
      let active = null;

      if (storedShopId) {
        active = all.find(s => s.id.toString() === storedShopId.toString());
      }
      if (!active && all.length > 0) {
        active = all[0];
        localStorage.setItem('smartstock_shop_id', active.id);
      }

      setCurrentShop(active || null);
    } catch (err) {
      console.error('Failed to load user profile:', err);
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, [token]);

  // Fetch alert count whenever active shop changes
  const fetchAlertsCount = async () => {
    if (!currentShop) return;
    try {
      const data = await apiRequest('/alerts');
      setUnreadAlertsCount(data.counts ? data.counts.total : (data.alerts?.length || 0));
    } catch (e) {
      // Ignore background alert fetch errors
    }
  };

  useEffect(() => {
    if (currentShop) {
      fetchAlertsCount();
      const interval = setInterval(fetchAlertsCount, 30000); // 30 sec poll
      return () => clearInterval(interval);
    }
  }, [currentShop]);

  const login = async (identifier, password) => {
    const data = await apiRequest('/auth/login', 'POST', {
      identifier,
      email: identifier,
      password
    });
    localStorage.setItem('smartstock_token', data.token);
    setToken(data.token);
    setUser(data.user);
    await fetchCurrentUser();
    return data;
  };

  const register = async (formData) => {
    const data = await apiRequest('/auth/register', 'POST', formData);
    localStorage.setItem('smartstock_token', data.token);
    setToken(data.token);
    setUser(data.user);
    await fetchCurrentUser();
    return data;
  };

  const logout = () => {
    localStorage.removeItem('smartstock_token');
    localStorage.removeItem('smartstock_shop_id');
    setToken(null);
    setUser(null);
    setOwnedShops([]);
    setStaffShops([]);
    setCurrentShop(null);
  };

  const switchShop = (shopId) => {
    const all = [...ownedShops, ...staffShops];
    const found = all.find(s => s.id.toString() === shopId.toString());
    if (found) {
      localStorage.setItem('smartstock_shop_id', found.id);
      setCurrentShop(found);
    }
  };

  // Determine role & permissions in current shop
  const isOwner = currentShop && currentShop.owner_id === user?.id;

  const getStaffPermissions = () => {
    if (!currentShop || isOwner) return null;
    const staffRec = staffShops.find(s => s.id === currentShop.id);
    if (!staffRec) return {};
    if (staffRec.permissions && typeof staffRec.permissions === 'object') {
      return staffRec.permissions;
    }
    try {
      return JSON.parse(staffRec.permissions_json || '{}');
    } catch {
      return {};
    }
  };

  const can = (permission) => {
    if (isOwner) return true;
    const perms = getStaffPermissions();
    return !!perms?.[permission];
  };

  const LEVEL_VALUES = { NONE: 0, VIEW: 1, ADD: 2, EDIT: 3, FULL: 4 };

  const normalizeLevel = (value) => {
    if (typeof value === 'number') {
      return ['NONE', 'VIEW', 'ADD', 'EDIT', 'FULL'][Math.max(0, Math.min(4, value))];
    }
    const key = String(value || 'NONE').trim().toUpperCase().replace(/[\s-]+/g, '_');
    const aliases = {
      NO_ACCESS: 'NONE', NOACCESS: 'NONE', NA: 'NONE', 'N/A': 'NONE',
      VIEW_ONLY: 'VIEW', READ: 'VIEW', CREATE: 'ADD', UPDATE: 'EDIT',
      FULL_ACCESS: 'FULL', MANAGE: 'FULL', ALL: 'FULL'
    };
    return aliases[key] || key;
  };

  const moduleLevel = (moduleKey) => {
    if (isOwner) return 'FULL';
    const perms = getStaffPermissions();
    return normalizeLevel(perms?.modules?.[moduleKey] || 'NONE');
  };

  const canModule = (moduleKey, minimumLevel = 'VIEW') => {
    if (isOwner) return true;
    const actual = LEVEL_VALUES[moduleLevel(moduleKey)] || 0;
    const required = LEVEL_VALUES[normalizeLevel(minimumLevel)] || 0;
    return actual >= required;
  };

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      ownedShops,
      staffShops,
      allShops: [...ownedShops, ...staffShops],
      currentShop,
      isOwner,
      can,
      canModule,
      moduleLevel,
      login,
      register,
      logout,
      switchShop,
      refreshShops: fetchCurrentUser,
      unreadAlertsCount,
      refreshAlerts: fetchAlertsCount,
      language,
      setLanguage,
      t
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
