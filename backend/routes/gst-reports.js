import express from 'express';
import db from '../db.js';
import { authenticateToken, requireShopAccess, resolveBranchFilter } from '../middleware/auth.js';

const router = express.Router();

// GST reporting endpoints. These are analytical reports built from actual
// transaction data — they are NOT government-filed GST returns; statutory
// filing and reconciliation remain separate processes.

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function dateFilter(query, scopedBranchId = null) {
  const clauses = [];
  const params = [];
  if (query.startDate) { clauses.push('date(i.created_at) >= date(?)'); params.push(query.startDate); }
  if (query.endDate) { clauses.push('date(i.created_at) <= date(?)'); params.push(query.endDate); }
  if (scopedBranchId) { clauses.push('i.branch_id = ?'); params.push(scopedBranchId); }
  return { clauses, params };
}

function purchaseDateFilter(query, scopedBranchId = null) {
  const clauses = [];
  const params = [];
  if (query.startDate) { clauses.push('date(p.created_at) >= date(?)'); params.push(query.startDate); }
  if (query.endDate) { clauses.push('date(p.created_at) <= date(?)'); params.push(query.endDate); }
  if (scopedBranchId) { clauses.push('p.branch_id = ?'); params.push(scopedBranchId); }
  return { clauses, params };
}

function commonFilters(query, rateColumn = 'it.tax_rate') {
  const clauses = [];
  const params = [];
  if (query.rate !== undefined && query.rate !== '') { clauses.push(`${rateColumn} = ?`); params.push(Number(query.rate)); }
  if (query.hsn) { clauses.push('it.hsn_code LIKE ?'); params.push(`%${String(query.hsn).trim()}%`); }
  if (query.supplierId) { clauses.push('p.supplier_id = ?'); params.push(query.supplierId); }
  return { clauses, params };
}

// ---------- SALES GST ----------
// Rate-wise sales GST summary + taxable/exempt split. Uses invoice_items
// snapshots, so later product GST changes never affect historical reports.
router.get('/sales', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const scopedBranchId = resolveBranchFilter(req, req.query.branchId);
    const { clauses: dateClauses, params: dateParams } = dateFilter(req.query, scopedBranchId);
    const { clauses: itemClauses, params: itemParams } = commonFilters(req.query);

    const where = `
      FROM invoice_items it
      JOIN invoices i ON it.invoice_id = i.id
      WHERE it.shop_id = ? AND i.is_voided = 0
      ${dateClauses.map((c) => `AND ${c}`).join(' ')}
      ${itemClauses.map((c) => `AND ${c}`).join(' ')}
    `;
    const allParams = [shopId, ...dateParams, ...itemParams];

    const byRate = db.prepare(`
      SELECT it.tax_rate AS rate,
        COUNT(DISTINCT i.id) AS invoices,
        SUM(it.quantity) AS units,
        COALESCE(SUM(it.taxable_value), 0) AS taxable_value,
        COALESCE(SUM(it.cgst_amount), 0) AS cgst,
        COALESCE(SUM(it.sgst_amount), 0) AS sgst,
        COALESCE(SUM(it.igst_amount), 0) AS igst,
        COALESCE(SUM(it.tax_amount), 0) AS tax_total,
        COALESCE(SUM(it.line_total), 0) AS total
      ${where}
      GROUP BY it.tax_rate
      ORDER BY it.tax_rate ASC
    `).all(...allParams);

    const hsnWise = db.prepare(`
      SELECT COALESCE(it.hsn_code, 'UNSPECIFIED') AS hsn_code,
        it.tax_rate AS rate,
        SUM(it.quantity) AS units,
        COALESCE(SUM(it.taxable_value), 0) AS taxable_value,
        COALESCE(SUM(it.cgst_amount), 0) AS cgst,
        COALESCE(SUM(it.sgst_amount), 0) AS sgst,
        COALESCE(SUM(it.igst_amount), 0) AS igst,
        COALESCE(SUM(it.tax_amount), 0) AS tax_total
      ${where}
      GROUP BY COALESCE(it.hsn_code, 'UNSPECIFIED'), it.tax_rate
      ORDER BY taxable_value DESC
      LIMIT 500
    `).all(...allParams);

    const totals = db.prepare(`
      SELECT COUNT(DISTINCT i.id) AS invoices,
        COALESCE(SUM(it.taxable_value), 0) AS taxable_value,
        COALESCE(SUM(it.cgst_amount), 0) AS cgst,
        COALESCE(SUM(it.sgst_amount), 0) AS sgst,
        COALESCE(SUM(it.igst_amount), 0) AS igst,
        COALESCE(SUM(it.tax_amount), 0) AS tax_total,
        COALESCE(SUM(CASE WHEN it.tax_rate = 0 THEN it.taxable_value ELSE 0 END), 0) AS exempt_value,
        COALESCE(SUM(CASE WHEN it.tax_rate = 0 THEN 0 ELSE it.taxable_value END), 0) as taxable_sales_value,
        COALESCE(SUM(it.line_total), 0) AS total
      ${where}
    `).get(...allParams);

    res.json({
      rates: byRate.map((r) => ({
        ...r,
        taxable_value: round2(r.taxable_value),
        cgst: round2(r.cgst),
        sgst: round2(r.sgst),
        igst: round2(r.igst),
        tax_total: round2(r.tax_total),
        total: round2(r.total)
      })),
      hsn: hsnWise.map((r) => ({
        ...r,
        taxable_value: round2(r.taxable_value),
        cgst: round2(r.cgst),
        sgst: round2(r.sgst),
        igst: round2(r.igst),
        tax_total: round2(r.tax_total)
      })),
      totals: {
        invoices: Number(totals.invoices || 0),
        taxableValue: round2(totals.taxable_value),
        cgst: round2(totals.cgst),
        sgst: round2(totals.sgst),
        igst: round2(totals.igst),
        taxTotal: round2(totals.tax_total),
        exemptValue: round2(totals.exempt_value),
        taxableSalesValue: round2(totals.taxable_sales_value),
        total: round2(totals.total)
      }
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('GST sales report error:', err);
    res.status(500).json({ error: 'Failed to build sales GST report' });
  }
});

// ---------- PURCHASE GST ----------
// Rate-wise purchase GST + supplier-wise purchase GST report.
router.get('/purchases', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const scopedBranchId = resolveBranchFilter(req, req.query.branchId);
    const { clauses: dateClauses, params: dateParams } = purchaseDateFilter(req.query, scopedBranchId);
    const { clauses: itemClauses, params: itemParams } = commonFilters(req.query, 'it.gst_rate');

    const where = `
      FROM purchase_items it
      JOIN purchases p ON it.purchase_id = p.id
      WHERE it.shop_id = ? AND p.is_voided = 0
      ${dateClauses.map((c) => `AND ${c}`).join(' ')}
      ${itemClauses.map((c) => `AND ${c}`).join(' ')}
    `;
    const allParams = [shopId, ...dateParams, ...itemParams];

    const byRate = db.prepare(`
      SELECT it.gst_rate AS rate,
        COUNT(DISTINCT p.id) AS purchases,
        SUM(it.quantity) AS units,
        COALESCE(SUM(it.taxable_value), 0) AS taxable_value,
        COALESCE(SUM(it.cgst_amount), 0) AS cgst,
        COALESCE(SUM(it.sgst_amount), 0) AS sgst,
        COALESCE(SUM(it.igst_amount), 0) AS igst,
        COALESCE(SUM(it.cgst_amount + it.sgst_amount + it.igst_amount), 0) AS tax_total
      ${where}
      GROUP BY it.gst_rate
      ORDER BY it.gst_rate ASC
    `).all(...allParams);

    const supplierFilters = [shopId, ...dateParams, ...itemParams];
    const supplierWhere = `
      FROM purchase_items it
      JOIN purchases p ON it.purchase_id = p.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE it.shop_id = ? AND p.is_voided = 0
      ${dateClauses.map((c) => `AND ${c}`).join(' ')}
      ${itemClauses.map((c) => `AND ${c}`).join(' ')}
    `;

    const bySupplier = db.prepare(`
      SELECT p.supplier_id, COALESCE(p.supplier_name, 'Unlinked') AS supplier_name,
        MAX(s.gstin) AS supplier_gstin, MAX(s.state_code) AS supplier_state_code,
        COUNT(DISTINCT p.id) AS purchases,
        COALESCE(SUM(it.taxable_value), 0) AS taxable_value,
        COALESCE(SUM(it.cgst_amount), 0) AS cgst,
        COALESCE(SUM(it.sgst_amount), 0) AS sgst,
        COALESCE(SUM(it.igst_amount), 0) AS igst,
        COALESCE(SUM(it.line_total), 0) AS total
      ${supplierWhere}
      GROUP BY p.supplier_id, p.supplier_name
      ORDER BY total DESC
      LIMIT 500
    `).all(...supplierFilters);

    res.json({
      rates: byRate.map((r) => ({
        rate: r.rate,
        purchases: Number(r.purchases || 0),
        units: Number(r.units || 0),
        taxable_value: round2(r.taxable_value),
        cgst: round2(r.cgst),
        sgst: round2(r.sgst),
        igst: round2(r.igst),
        tax_total: round2(r.tax_total)
      })),
      suppliers: bySupplier.map((r) => ({
        supplier_id: r.supplier_id,
        supplier_name: r.supplier_name,
        supplier_gstin: r.supplier_gstin,
        supplier_state_code: r.supplier_state_code,
        purchases: Number(r.purchases || 0),
        taxable_value: round2(r.taxable_value),
        cgst: round2(r.cgst),
        sgst: round2(r.sgst),
        igst: round2(r.igst),
        total: round2(r.total)
      }))
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('GST purchase report error:', err);
    res.status(500).json({ error: 'Failed to build purchase GST report' });
  }
});

// ---------- INVOICE-WISE GST DETAILS ----------
router.get('/invoices', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const scopedBranchId = resolveBranchFilter(req, req.query.branchId);
    const { clauses: dateClauses, params: dateParams } = dateFilter(req.query, scopedBranchId);
    const { clauses: itemClauses, params: itemParams } = commonFilters(req.query);

    // rate/hsn/supplier filters are item/purchase level — apply via EXISTS
    const existsClauses = itemClauses.map((c) =>
      c.replace(/it\.tax_rate/g, 'xit.tax_rate')
        .replace(/it\.hsn_code/g, 'xit.hsn_code')
        .replace(/p\.supplier_id/g, 'i.supplier_id')
    );

    const invoices = db.prepare(`
      SELECT i.id, i.invoice_no, i.created_at, i.branch_id, b.name AS branch_name,
        i.supply_type, i.branch_gstin, i.place_of_supply,
        i.customer_name, i.customer_mobile,
        i.subtotal, i.discount_total, i.tax_total, i.cgst_total, i.sgst_total,
        i.igst_total, i.grand_total, i.payment_method, i.payment_status,
        (SELECT COUNT(*) FROM invoice_items it WHERE it.invoice_id = i.id) AS item_count,
        (SELECT COALESCE(SUM(it.taxable_value), 0) FROM invoice_items it WHERE it.invoice_id = i.id) AS taxable_value,
        (SELECT GROUP_CONCAT(DISTINCT it.hsn_code) FROM invoice_items it WHERE it.invoice_id = i.id) AS hsn_codes
      FROM invoices i
      LEFT JOIN branches b ON i.branch_id = b.id
      WHERE i.shop_id = ? AND i.is_voided = 0
      ${dateClauses.map((c) => `AND ${c}`).join(' ')}
      ${existsClauses.map((c) => `AND EXISTS (SELECT 1 FROM invoice_items xit WHERE xit.invoice_id = i.id AND ${c})`).join(' ')}
      ORDER BY i.created_at DESC
      LIMIT 300
    `).all(shopId, ...dateParams, ...itemParams);

    res.json({
      invoices: invoices.map((r) => ({
        ...r,
        taxable_value: round2(r.taxable_value)
      }))
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('GST invoice report error:', err);
    res.status(500).json({ error: 'Failed to build invoice GST report' });
  }
});

// ---------- CSV EXPORT ----------
router.get('/export', authenticateToken, requireShopAccess('reports:view'), (req, res) => {
  try {
    const shopId = req.shop.id;
    const scopedBranchId = resolveBranchFilter(req, req.query.branchId);
    const type = String(req.query.type || 'sales').toLowerCase();

    let rows;
    let headers;

    if (type === 'purchases') {
      headers = ['Purchase No', 'Date', 'Supplier', 'Supplier GSTIN', 'Supply Type', 'HSN', 'GST %', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total'];
      rows = db.prepare(`
        SELECT p.purchase_no, p.created_at, COALESCE(p.supplier_name, 'Unlinked') AS supplier_name,
          p.supplier_gstin, p.supply_type, it.hsn_code, it.gst_rate, it.taxable_value,
          it.cgst_amount, it.sgst_amount, it.igst_amount, it.line_total
        FROM purchase_items it
        JOIN purchases p ON it.purchase_id = p.id
        WHERE it.shop_id = ? AND p.is_voided = 0
        ${scopedBranchId ? 'AND p.branch_id = ?' : ''}
        ORDER BY p.created_at DESC
      `).all(...[shopId, ...(scopedBranchId ? [scopedBranchId] : [])]);
    } else if (type === 'invoices') {
      headers = ['Invoice No', 'Date', 'Branch', 'Supply Type', 'Branch GSTIN', 'HSN Codes', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Tax Total', 'Grand Total'];
      rows = db.prepare(`
        SELECT i.invoice_no, i.created_at, b.name AS branch_name, i.supply_type, i.branch_gstin,
          (SELECT GROUP_CONCAT(DISTINCT it.hsn_code) FROM invoice_items it WHERE it.invoice_id = i.id) AS hsn_codes,
          (SELECT COALESCE(SUM(it.taxable_value), 0) FROM invoice_items it WHERE it.invoice_id = i.id) AS taxable_value,
          i.cgst_total, i.sgst_total, i.igst_total, i.tax_total, i.grand_total
        FROM invoices i
        LEFT JOIN branches b ON i.branch_id = b.id
        WHERE i.shop_id = ? AND i.is_voided = 0
        ${scopedBranchId ? 'AND i.branch_id = ?' : ''}
        ORDER BY i.created_at DESC
      `).all(...[shopId, ...(scopedBranchId ? [scopedBranchId] : [])]);
    } else if (type === 'hsn') {
      headers = ['HSN Code', 'GST %', 'Units Sold', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Tax Total'];
      rows = db.prepare(`
        SELECT COALESCE(it.hsn_code, 'UNSPECIFIED') AS hsn_code, it.tax_rate,
          SUM(it.quantity) AS units,
          SUM(it.taxable_value) AS taxable_value,
          SUM(it.cgst_amount) AS cgst, SUM(it.sgst_amount) AS sgst,
          SUM(it.igst_amount) AS igst, SUM(it.tax_amount) AS tax_total
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        WHERE it.shop_id = ? AND i.is_voided = 0
        ${scopedBranchId ? 'AND i.branch_id = ?' : ''}
        GROUP BY COALESCE(it.hsn_code, 'UNSPECIFIED'), it.tax_rate
        ORDER BY taxable_value DESC
      `).all(...[shopId, ...(scopedBranchId ? [scopedBranchId] : [])]);
    } else {
      headers = ['GST %', 'Invoices', 'Units', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Tax Total', 'Line Total'];
      rows = db.prepare(`
        SELECT it.tax_rate,
          COUNT(DISTINCT i.id) AS invoices,
          SUM(it.quantity) AS units,
          SUM(it.taxable_value) AS taxable_value,
          SUM(it.cgst_amount) AS cgst, SUM(it.sgst_amount) AS sgst,
          SUM(it.igst_amount) AS igst, SUM(it.tax_amount) AS tax_total,
          SUM(it.line_total) AS line_total
        FROM invoice_items it
        JOIN invoices i ON it.invoice_id = i.id
        WHERE it.shop_id = ? AND i.is_voided = 0
        ${scopedBranchId ? 'AND i.branch_id = ?' : ''}
        GROUP BY it.tax_rate
        ORDER BY it.tax_rate ASC
      `).all(...[shopId, ...(scopedBranchId ? [scopedBranchId] : [])]);
    }

    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      headers.join(','),
      ...rows.map((r) => [...Array(headers.length).keys()].map((i) => esc(Object.values(r)[i])).join(','))
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gst_${type}_report.csv"`);
    res.send('\uFEFF' + csv);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('GST export error:', err);
    res.status(500).json({ error: 'Failed to export GST report' });
  }
});

export default router;
