/**
 * Normalize a phone/mobile number for consistent storage and lookup.
 * Keeps 7-15 digits; strips country code 91 and leading zero for 10-digit
 * Indian mobile numbers. Returns the normalized string or null if invalid.
 */
export function normalizeMobile(input) {
  if (input === undefined || input === null) return null;
  const digits = String(input).replace(/\D/g, '');
  if (!digits || digits.length < 7 || digits.length > 15) return null;

  let normalized = digits;
  // 0xxxxxxxxxx (11 digits with trunk zero) -> drop leading 0
  if (normalized.length === 11 && normalized.startsWith('0')) {
    normalized = normalized.slice(1);
  }
  // 91xxxxxxxxxx (12 digits with India country code) -> drop 91
  if (normalized.length === 12 && normalized.startsWith('91')) {
    normalized = normalized.slice(2);
  }
  // 091xxxxxxxxxx (13 digits: trunk zero + country code)
  if (normalized.length === 13 && normalized.startsWith('091')) {
    normalized = normalized.slice(3);
  }
  return normalized;
}

export function nextInvoiceNumber(database, shopId) {
  const row = database.prepare(`
    SELECT COALESCE(MAX(CAST(SUBSTR(invoice_no, 5) AS INTEGER)), 0) AS n
    FROM invoices WHERE shop_id = ? AND invoice_no LIKE 'INV-%'
  `).get(shopId);
  const next = Number(row.n) + 1;
  return `INV-${String(next).padStart(5, '0')}`;
}

export function nextPurchaseNumber(database, shopId) {
  const row = database.prepare(`
    SELECT COALESCE(MAX(CAST(SUBSTR(purchase_no, 5) AS INTEGER)), 0) AS n
    FROM purchases WHERE shop_id = ? AND purchase_no LIKE 'PUR-%'
  `).get(shopId);
  const next = Number(row.n) + 1;
  return `PUR-${String(next).padStart(5, '0')}`;
}
