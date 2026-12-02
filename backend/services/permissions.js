/**
 * Central module-level permission model.
 *
 * Staff permissions are stored in shop_users.permissions_json. New records keep
 * both the module levels and the legacy boolean flags so older clients and any
 * un-migrated route guards continue to work.
 *
 * Levels: NONE (0) < VIEW (1) < ADD (2) < EDIT (3) < FULL (4)
 */

export const LEVEL_VALUES = {
  NONE: 0,
  VIEW: 1,
  ADD: 2,
  EDIT: 3,
  FULL: 4
};

export const LEVEL_NAMES = ['NONE', 'VIEW', 'ADD', 'EDIT', 'FULL'];

export const MODULES = {
  dashboard: { label: 'Dashboard', readOnly: true },
  products: { label: 'Products & Categories', readOnly: false },
  inventory: { label: 'Inventory (Stock In / Out / Transfer)', readOnly: false },
  billing: { label: 'Billing & POS', readOnly: false },
  locations: { label: 'Locations & Shelves', readOnly: false },
  batches: { label: 'Batches', readOnly: false },
  expiry: { label: 'Expiry & Alerts', readOnly: false },
  customers: { label: 'Customers', readOnly: false },
  reports: { label: 'Reports & Analytics', readOnly: true },
  staff: { label: 'Staff Management', readOnly: false },
  settings: { label: 'Shop Settings', readOnly: false },
  ai: { label: 'AI Analytics', readOnly: true }
};

export const MODULE_KEYS = Object.keys(MODULES);

export const LEGACY_KEYS = [
  'view_inventory',
  'add_products',
  'add_locations',
  'stock_in',
  'stock_out',
  'manage_customers',
  'change_prices',
  'view_reports',
  'manage_staff',
  'change_settings',
  'use_ai'
];

// Defaults preserve the behaviour of the original flat permission matrix.
export const DEFAULT_MODULES = {
  dashboard: 'VIEW',
  products: 'VIEW',
  inventory: 'EDIT',
  billing: 'EDIT',
  locations: 'VIEW',
  batches: 'VIEW',
  expiry: 'VIEW',
  customers: 'EDIT',
  reports: 'NONE',
  staff: 'NONE',
  settings: 'NONE',
  ai: 'NONE'
};

const LEVEL_ALIASES = {
  '0': 'NONE',
  '1': 'VIEW',
  '2': 'ADD',
  '3': 'EDIT',
  '4': 'FULL',
  NO_ACCESS: 'NONE',
  NOACCESS: 'NONE',
  NONE: 'NONE',
  NA: 'NONE',
  'N/A': 'NONE',
  VIEW_ONLY: 'VIEW',
  VIEWONLY: 'VIEW',
  VIEW: 'VIEW',
  READ: 'VIEW',
  ADD: 'ADD',
  CREATE: 'ADD',
  VIEW_ADD: 'ADD',
  EDIT: 'EDIT',
  UPDATE: 'EDIT',
  FULL: 'FULL',
  FULL_ACCESS: 'FULL',
  ALL: 'FULL',
  MANAGE: 'FULL'
};

export function normalizeLevel(value, fallback = 'NONE') {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const clamped = Math.max(0, Math.min(4, Math.round(value)));
    return LEVEL_NAMES[clamped];
  }
  const key = String(value).trim().toUpperCase().replace(/[\s-]+/g, '_');
  return LEVEL_ALIASES[key] || fallback;
}

export function levelValue(value) {
  return LEVEL_VALUES[normalizeLevel(value)] ?? 0;
}

export function normalizeModules(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const result = {};
  for (const key of MODULE_KEYS) {
    let level = normalizeLevel(source[key], 'NONE');
    // Read-only modules cannot exceed VIEW.
    if (MODULES[key].readOnly && levelValue(level) > LEVEL_VALUES.VIEW) {
      level = 'VIEW';
    }
    result[key] = level;
  }
  return result;
}

/**
 * Best-effort translation of the original boolean flags into module levels.
 * Used for records created before module permissions existed.
 */
export function deriveModulesFromLegacy(legacy = {}) {
  const p = legacy && typeof legacy === 'object' ? legacy : {};
  return normalizeModules({
    dashboard: p.view_inventory || p.view_reports ? 'VIEW' : 'NONE',
    products: p.add_products ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    inventory: p.stock_in && p.stock_out
      ? 'EDIT'
      : p.stock_in || p.stock_out
        ? 'ADD'
        : p.view_inventory
          ? 'VIEW'
          : 'NONE',
    billing: p.stock_out
      ? (p.manage_customers ? 'EDIT' : 'ADD')
      : p.manage_customers
        ? 'VIEW'
        : p.view_inventory
          ? 'VIEW'
          : 'NONE',
    locations: p.add_locations ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    batches: p.stock_in ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    expiry: p.stock_in ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    customers: p.manage_customers ? 'EDIT' : 'NONE',
    reports: p.view_reports ? 'VIEW' : 'NONE',
    staff: p.manage_staff ? 'FULL' : 'NONE',
    settings: p.change_settings ? 'FULL' : 'NONE',
    ai: p.use_ai ? 'VIEW' : 'NONE'
  });
}

/**
 * Derive the legacy booleans from module levels so every existing route guard
 * keeps working while clients migrate to module checks.
 */
export function legacyFromModules(modules = {}) {
  const m = normalizeModules(modules);
  const lv = (key) => levelValue(m[key]);
  return {
    view_inventory: ['dashboard', 'products', 'inventory', 'billing', 'locations', 'batches', 'expiry']
      .some((key) => lv(key) >= LEVEL_VALUES.VIEW),
    add_products: lv('products') >= LEVEL_VALUES.ADD,
    add_locations: lv('locations') >= LEVEL_VALUES.ADD,
    stock_in: lv('inventory') >= LEVEL_VALUES.ADD || lv('batches') >= LEVEL_VALUES.ADD || lv('expiry') >= LEVEL_VALUES.ADD,
    stock_out: lv('inventory') >= LEVEL_VALUES.EDIT || lv('billing') >= LEVEL_VALUES.ADD,
    manage_customers: lv('customers') >= LEVEL_VALUES.VIEW || lv('billing') >= LEVEL_VALUES.EDIT,
    change_prices: lv('products') >= LEVEL_VALUES.EDIT,
    view_reports: lv('reports') >= LEVEL_VALUES.VIEW || lv('dashboard') >= LEVEL_VALUES.VIEW,
    manage_staff: lv('staff') >= LEVEL_VALUES.VIEW,
    change_settings: lv('settings') >= LEVEL_VALUES.VIEW,
    use_ai: lv('ai') >= LEVEL_VALUES.VIEW
  };
}

/**
 * Normalize any stored/request permission payload into a complete object that
 * contains both module levels and legacy booleans.
 */
export function normalizePermissions(input = {}) {
  const raw = input && typeof input === 'object' ? input : {};
  const hasModules = raw.modules && typeof raw.modules === 'object';
  const modules = hasModules ? normalizeModules(raw.modules) : deriveModulesFromLegacy(raw);
  return {
    ...legacyFromModules(modules),
    modules
  };
}

export function parsePermissions(permissionsJson) {
  let raw = {};
  if (permissionsJson) {
    if (typeof permissionsJson === 'string') {
      try {
        raw = JSON.parse(permissionsJson);
      } catch (e) {
        raw = {};
      }
    } else if (typeof permissionsJson === 'object') {
      raw = permissionsJson;
    }
  }
  return normalizePermissions(raw);
}

export function ownerPermissions() {
  const modules = {};
  for (const key of MODULE_KEYS) {
    modules[key] = MODULES[key].readOnly ? 'VIEW' : 'FULL';
  }
  const legacy = {};
  for (const key of LEGACY_KEYS) legacy[key] = true;
  return { ...legacy, modules };
}

export function hasModulePermission(permissions, moduleKey, minimumLevel) {
  if (!MODULES[moduleKey]) return false;
  const perms = permissions && permissions.modules ? permissions : normalizePermissions(permissions || {});
  const actual = levelValue(perms.modules?.[moduleKey]);
  return actual >= levelValue(minimumLevel);
}

export function hasLegacyPermission(permissions, key) {
  const perms = permissions && permissions.modules ? permissions : normalizePermissions(permissions || {});
  return !!perms[key];
}

export function permissionsPayloadForClient(permissions) {
  const normalized = permissions && permissions.modules ? permissions : normalizePermissions(permissions || {});
  return {
    permissions: normalized,
    modules: normalized.modules
  };
}
