# SmartStock AI — Intelligent Multi-Shop Inventory Management Platform

> **Tagline:** Smart Inventory. Better Control.  
> **Location:** `C:\Users\Harish V\.gemini\antigravity\scratch\smartstock-ai`  
> **Running URL:** `http://localhost:5000`

SmartStock AI is a comprehensive, production-grade retail inventory management application designed according to the complete 15-step specification. It seamlessly supports retail formats including **Grocery Stores, Medical / Pharmacies, Clothing Stores, Electronics Stores, Cosmetics Shops, Hardware Stores, and General Department Stores**.

---

## 🌟 Complete 15-Step Feature Implementation

### Step 1: Welcome Page
- Branding: **SmartStock AI** with the tagline *"Smart Inventory. Better Control."*
- Landing overview showcasing supported retail formats and key capabilities.
- Actions: **Get Started**, **Sign In**, **Create an Account**, and **1-Click Demo Launcher**.

### Step 2: Create an Account
- Registration fields: **Full Name**, **Email Address**, **Phone Number (optional)**, **Password**, and **Confirm Password**.
- Client and server-side validation with bcrypt password hashing and JWT token security.
- Isolation between different shop owners and accounts.

### Step 3: Create Your Shop
- Business setup wizard:
  - **Shop Name** (e.g. *Sri Murugan Stores*)
  - **Shop Type** (Grocery Store, Medical / Pharmacy, Clothing Store, Electronics Store, Cosmetics Store, Hardware Store, General Department Store, or Other with custom business type input)
  - **Owner Name**
  - **Shop Address**
  - **Number of Branches**
  - **Currency** (INR ₹, USD $, EUR €, GBP £, etc.)
- Dynamic product master fields adapt automatically based on the selected shop type.

### Step 4: Choose an Inventory Setup Method
- **Option A (Start from Scratch):** Clean slate to create custom categories, storage locations, and manual products.
- **Option B (Import Existing Inventory):** Upload CSV/Excel spreadsheets, map columns interactively, preview data, validate errors, edit cells in-place, and commit clean records.
- **Option C (Use Sample Inventory):** Instant pre-loaded catalog tailored specifically to the chosen shop type (with realistic sections, racks, shelves, batches, expiries, and transactions).

### Step 5: Physical Shop Storage Structure & AI Shelf Setup
- Hierarchical layout mapping: **Shop &rarr; Sections &rarr; Racks &rarr; Shelves / Bins / Pallets / Cold Storage**.
- Configurable capacity tracking with real-time occupancy percentages.
- **AI-Assisted Shelf Setup:**
  - Computer vision detection simulator for shelf photographs.
  - Generates suggested rack and shelf tiers with confidence ratings.
  - **Strict guardrail enforced:** Detections are labeled as suggestions requiring owner verification before saving; capacity cannot be assumed from photos alone.

### Step 6: Create Product Categories
- Hierarchical category tree with subcategory support.
- Add, rename, edit, and deactivate categories.
- **Safety guarantee:** Deleting a category never deletes its associated products. Products are safely preserved and unlinked.

### Step 7: Add Products
- Master product information: Name, Brand, Category, Variant, SKU (auto-generated or custom), Existing Barcode, Purchase Price, Selling Price, Minimum Stock Level, Default Location, and Image.
- **Dynamic shop-type fields:**
  - *Grocery:* Weight, Unit of Measure (kg, g, L, ml, pcs), Package Type.
  - *Pharmacy:* Drug Strength, Manufacturer, Prescription (Rx) flag, Cold Storage (2-8°C).
  - *Clothing:* Size, Colour, Material/Fabric, Fit.
  - *Electronics:* Model Number, Warranty Period, Serial Tracking flag.
  - *Cosmetics:* Shade/Tone, Volume.
  - *Hardware:* Material, Dimensions.
- Auto-generates unique Product Code (e.g. `PRD-1001`).
- **Strict Rule Enforced:** Creating a product sets initial stock to **0**. Initial physical inventory is recorded only through verified Stock-In transactions.

### Step 8: Generate & Scan QR Codes
- **Three Primary QR Code Types:**
  1. **Product QR Code:** Product details, SKU, selling price, current stock, default shelf.
  2. **Location QR Code:** Location code, section, capacity, occupancy %, stored product list.
  3. **Batch QR Code:** Batch number, product, expiry date, purchase cost, movements.
- **Printable Labels:** Single label view and A4 multi-label sticker sheets.
- **Universal Scanner Modal:**
  - Live HTML5 camera scanner (webcam/phone camera).
  - Manual code input and instant simulation test presets.
  - **Strict Rule Enforced:** Scanning an item displays full details but **never alters stock automatically**. Users must select and confirm their desired action (Stock In, Stock Out, Transfer, Audit).

### Step 9: Daily Inventory Operations
- **Stock In:** Receive deliveries, assign batch numbers, manufacturing dates, expiry dates, purchase costs, and shelf locations.
- **Stock Out:** Record sales/dispatches with automatic First-Expired First-Out (FEFO) recommendation.
- **Transfer Stock:** Move items between racks (e.g. Rack A1 &rarr; Rack A2). Validates that total shop inventory remains invariant.
- **Returns:** Customer or supplier returns (Restock vs Quarantine Damaged).
- **Damaged Stock:** Record breakage, spoilage, or expired stock disposal.
- **Stock Adjustments:** Physical inventory audit cycle count reconciliation.
- **Traceable Ledger:** Complete audit trail of every stock transaction with timestamps, users, and CSV download.

### Step 10: Manage Prices & Price History
- Maintains separate purchase prices (cost) and selling prices (retail).
- Preserves previous purchase costs across batches.
- Every price revision creates an immutable entry in `price_history`. Previous completed sales and past transactions are permanently preserved.

### Step 11: Real-Time Alerts & Expiry Rules
- **Low-Stock Alert:** Triggered whenever current stock &le; minimum threshold.
- **Near-Expiry Alert:** Identifies lots expiring within the configurable warning window (default: 30 days).
- **Expired Stock Alert:** Identifies expired lots. **Strict business rule:** Expired stock is blocked from sale and flagged for physical disposal.
- 1-click action shortcuts ("Stock In" for low stock, "Dispose Stock" for expired lots).

### Step 12: Centralized Dashboard & Analytics
- Key metrics: Active Products, Total Stock Units, Low Stock Alert Count, Near-Expiry Count, Expired Count, Today's Sales Value, and Inventory Purchase Valuation.
- Storage capacity utilization gauges for racks approaching &ge; 70% occupancy.
- Stock breakdown by category.
- **Fast vs Slow Moving Analytics:** Strictly computed from actual recorded transactions (no invented or synthetic sales numbers).
- Comprehensive reports with CSV export: Product-wise stock, Location occupancy, Batch expiry valuation.

### Step 13: Owner and Staff Access Control
- Multi-user, multi-shop platform with complete tenant isolation.
- Role-based access control (Owner vs Staff).
- Granular permission matrix enforced on the backend:
  - View inventory
  - Add & edit products
  - Manage locations
  - Record stock-in
  - Record stock-out
  - Change prices
  - View reports & financials
  - Manage staff accounts
  - Change shop settings

### Step 14 & 15: Application Navigation & User Journey
- Unified sidebar matching the exact Step 14 hierarchy.
- Seamless flow: Register &rarr; Create Shop &rarr; Setup Method &rarr; Locations &rarr; Categories &rarr; Products &rarr; Stock In &rarr; QR Codes &rarr; Daily Stock &rarr; Alerts &rarr; Reports.

---

## 🚀 Quick Start Guide

### 1. Default Demo Store Credentials
- **URL:** [http://localhost:5000](http://localhost:5000)
- **Email:** `demo@smartstock.ai`
- **Password:** `password123`
- Pre-loaded with **Sri Murugan Stores** (Grocery format) containing realistic grains, oils, cookies, milk, physical storage racks, active lots, near-expiry lots, and expired demo lots.

### 2. Running the Application
From the project folder (`smartstock-ai`):

```bash
# Start the full-stack server (serves frontend + backend on port 5000)
npm start
```

Or for development with hot-reloading:
```bash
# Terminal 1: Backend
npm run dev:backend

# Terminal 2: Frontend
npm run dev:frontend
```

---

## Self-Scanning / Scan & Go

SmartStock includes a separate, mobile-first customer website that uses the **same backend, database, products, inventory, customers, invoices and reports** as the staff application. Existing billing/POS, inventory, QR, alerts and reporting flows are unchanged.

### How it works
1. Customer opens the customer website on their phone, picks a store/branch, and enters their mobile number.
2. They scan product barcodes with the phone camera (or type the barcode).
3. The cart is recalculated server-side using the live product catalogue, GST rules and available stock.
4. Checkout creates a `PENDING` order and temporarily reserves stock — inventory is **not** deducted yet.
5. The customer shows the order QR code to a staff member.
6. Staff open **Billing & POS → Self-Scan Verification**, scan the QR, verify the items, collect payment and complete the order.
7. Completion generates a real invoice through the shared billing engine and deducts inventory exactly once. Rejected or expired orders release their reservations.

### Running locally
```bash
# One-time install (backend, staff app, customer app)
npm run install:all

# Terminal 1: backend API on http://localhost:5000
npm run dev:backend

# Terminal 2: staff application on http://localhost:3000
npm run dev:frontend

# Terminal 3: customer website on http://localhost:5001
npm run dev:customer
```

The customer website proxies `/api` to the backend, so no extra configuration is needed in development.

### Testing on a phone over Wi-Fi
1. Keep the phone and computer on the same network.
2. Find the computer's LAN IP (`ipconfig` on Windows).
3. Allow Node.js through the Windows firewall if prompted.
4. Open `http://<computer-lan-ip>:5001` on the phone.

**Camera note:** browsers only allow camera access on `localhost` or HTTPS. Over a plain `http://<lan-ip>` address, the live camera is usually blocked — use the **Manual** barcode tab, or serve the customer site over HTTPS. Barcode scanning itself works normally on `localhost`.

### Optional environment variables (`backend/.env`)
| Variable | Default | Purpose |
| --- | --- | --- |
| `SMARTSTOCK_DB_PATH` | `backend/smartstock.db` | Alternate SQLite file (tests/backups) |
| `SELFSCAN_SESSION_TTL_HOURS` | `4` | Customer session lifetime |
| `SELFSCAN_RESERVATION_TTL_MINUTES` | `20` | Stock reservation window after checkout |
| `SELFSCAN_OTP_ENABLED` | `false` | Require an OTP to start a session |
| `SELFSCAN_OTP_TTL_MINUTES` | `10` | OTP validity |
| `SELFSCAN_ALLOW_MOCK_PAYMENT` | `false` | Show the development "simulate payment" button |

No SMS gateway is bundled. When OTP is enabled in non-production, the code is returned to the client and logged so the flow can be tested; production must wire a real provider.

### Automated test
```bash
npm run test:selfscan
```
This runs the end-to-end flow against an isolated copy of the database (scan → cart → checkout → QR lookup → verification → completion → idempotency → reservation/oversell → mock payment → existing POS regression) and leaves the real database untouched.

### Notes
- Inventory is shop-wide in the existing schema; a branch's self-scan order validates against its shop's inventory.
- A pre-change database backup is kept under `backups/`.
- The customer app is additive: `frontend/` and `backend/` continue to work exactly as before.

---

## 🛠️ Technology Stack
- **Backend:** Node.js, Express 5, Better-SQLite3 (with WAL mode & foreign keys), JWT, Bcrypt.js, Multer.
- **Frontend:** React 19, Vite, Tailwind CSS, Lucide Icons, QRCode.react, Html5-Qrcode.
- **Customer App:** Separate React 19 + Vite mobile web app (`customer-web/`) sharing the same API.
- **Database:** Local SQLite database (`smartstock.db`) with zero external database configuration needed.
