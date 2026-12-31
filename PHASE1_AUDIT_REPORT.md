# SmartMart — Phase 1: Complete Project Audit Report

**Date:** 2026-12-31  
**Scope:** Full-stack audit of frontend (`/frontend`) and backend (`/backend`)  
**Auditor:** Senior Full-Stack Architect  

---

## 1. Project Overview

| Aspect | Frontend | Backend |
|--------|----------|---------|
| **Framework** | React 19.3.1 + Vite 8.4.0 | Express 5.3.0 + Mongoose 9.13.1 |
| **Language** | ES Modules (JSX) | ES Modules (JS) |
| **Styling** | Tailwind CSS 4.3.5 (design tokens in `index.css`) | N/A |
| **State** | Zustand 5.1.0 (persisted auth, POS cart, held bills) | N/A |
| **Real-time** | Socket.IO client 4.8.4 | Socket.IO 4.8.4 |
| **API Client** | Axios 1.21.1 (interceptors, 15s timeout) | N/A |
| **Auth** | JWT (access + refresh), HttpOnly cookies | bcrypt 6.0.0, jsonwebtoken 9.0.3 |
| **Database** | N/A | MongoDB (Mongoose) |
| **Testing** | Node `--test` (128 tests, all pass) | Node `--test` (234 tests, all pass) |
| **Lint** | ESLint 10.16.0 (passes) | N/A (no lint script) |
| **Build** | Vite production build (3735 modules, 610kB main chunk) | N/A |

**Key Architectural Decisions:**
- Three roles only: `Admin`, `StoreManager`, `Cashier` (no "Owner" role)
- Mobile-first responsive design with breakpoints: mobile (<640px), tablet (640-1023px), desktop (≥1024px)
- Real-time dashboard sync via Socket.IO with role-scoped event subscriptions
- Idempotent checkout with fingerprinting and MongoDB transactions (replica-set aware)
- Comprehensive design token system in CSS custom properties (`--color-*`, `--radius-*`, `--shadow-*`, `--spacing-*`)

---

## 2. Backend Audit

### 2.1 Directory Structure & Module Organization
```
src/
├── app.js                    # Express app factory (helmet, cors, rate-limit, cookie-parser)
├── server.js                 # HTTP server + Socket.IO + job initialization
├── config/
│   ├── db.js                 # Mongoose connection with env validation
│   ├── env.js                # Zod-validated env schema with placeholder detection
│   ├── cors.js               # Dynamic origin allowlist + preview deployment support
│   └── network.js            # SERVER_LISTEN_HOST constant
├── constants/
│   ├── roles.js              # ROLES, ALL_ROLES, USER_STATUSES
│   ├── orderStatus.js        # BATCH_STATUS
│   ├── sales.js              # SALE_STATUS, TAX_TYPES
│   ├── stockTypes.js         # ADJUSTMENT_MODES, STOCK_MOVEMENT_TYPES
│   └── dashboardEvents.js    # DASHBOARD_EVENT_NAMES, DASHBOARD_EVENT_ROLES
├── middleware/
│   ├── auth.middleware.js    # JWT verification (access + refresh)
│   ├── role.middleware.js    # Role-based access control
│   ├── validate.middleware.js# Zod request validation
│   ├── error.middleware.js   # Global error normalization
│   ├── notFound.middleware.js# 404 handler
│   └── productImageUpload.middleware.js # Multer + Cloudinary
├── models/ (25 models)       # User, Product, Sale, PurchaseOrder, InventoryBatch, etc.
├── controllers/ (22)         # Thin handlers → services
├── services/ (28)            # Business logic, transactions, audit logs, notifications
├── routes/ (24)              # RESTful route definitions
├── validators/               # Zod schemas per resource
├── utils/
│   ├── ApiError.js           # Operational error class
│   └── sequenceGenerator.js  # Atomic counters for sale/PO numbers
├── jobs/                     # Cron jobs (notification sweep, payment reconciliation, PO email)
├── seeds/                    # Supermarket product seed (200+ items)
└── tests/                    # 234 unit/integration tests
```

### 2.2 API Surface Area (23 route modules)

| Module | Endpoints | Auth | Roles |
|--------|-----------|------|-------|
| `/health` | GET | Public | — |
| `/auth` | POST login, POST setup-admin, POST refresh, POST logout, GET me | Mixed | — |
| `/categories` | CRUD + list | JWT | Admin, StoreManager |
| `/products` | CRUD + list + image upload | JWT | Admin, StoreManager |
| `/inventory` | Overview, list, low-stock, expiring, detail, adjust | JWT | Admin, StoreManager |
| `/sales` | List, detail, analytics, trends, checkout, quote, coupons | JWT | All |
| `/sales-returns` | List, create, detail | JWT | All |
| `/purchase-orders` | CRUD, GRN, email | JWT | Admin, StoreManager |
| `/grns` | Create, list | JWT | Admin, StoreManager |
| `/suppliers` | CRUD | JWT | Admin, StoreManager |
| `/supplier-payments` | CRUD, overview | JWT | Admin, StoreManager |
| `/customers` | CRUD | JWT | All |
| `/coupons` | CRUD, validate, redeem | JWT | Admin, StoreManager |
| `/loyalty` | Settings, transactions | JWT | Admin, StoreManager |
| `/employees` | List, create, update, delete | JWT | Admin |
| `/audit-logs` | List, detail | JWT | Admin |
| `/notifications` | List, mark read | JWT | Admin, StoreManager |
| `/expenses` | CRUD | JWT | Admin, StoreManager |
| `/profit-loss` | Report | JWT | Admin |
| `/payments` | Razorpay order, verify, webhook | JWT | All |
| `/held-bills` | CRUD | JWT | Cashier |
| `/barcodes` | Generate, validate | JWT | Admin, StoreManager |

**Observations:**
- Consistent REST patterns: `GET /` (list with pagination), `POST /` (create), `GET /:id`, `PATCH /:id`, `DELETE /:id`
- Role middleware applied at route level via `role.middleware.js`
- Idempotency-Key header required for checkout (`/sales/checkout`)
- Webhook endpoint `/payments/webhook` uses raw body parser

### 2.3 Data Models (25 Mongoose Schemas)

**Core Models:**
- `User` — name, email, mobile, hashed password, role (Admin/StoreManager/Cashier), status, statusHistory
- `Product` — name, sku, barcode, categoryId, brand, costPrice, sellingPrice, gstRate (0/5/12/18/28), unit, imageUrl, minStockLevel, totalStock, isActive
- `Category` — name, slug, description, isActive
- `InventoryBatch` — productId, batchNo, quantity, purchasePrice, manufacturingDate, expiryDate, status (ACTIVE/DEPLETED/EXPIRED)
- `Sale` — saleNumber, items[], subtotal, discount, coupon, taxBreakdown[], totalAmount, loyalty, paymentStatus, payments[], idempotencyKey, requestFingerprint
- `PurchaseOrder` — poNumber, supplierId, items[], status (DRAFT/SENT/PARTIAL/RECEIVED/CANCELLED), expectedDate
- `StockMovement` — productId, batchId, movementType, quantity, quantityDelta, previousStock, updatedStock, reason, referenceType, referenceId

**Indexes Present:**
- `User`: `{ role: 1, status: 1, createdAt: -1 }`
- `Product`: `{ categoryId: 1, isActive: 1 }`, `{ sellingPrice: 1 }`, `{ name: 1 }`, `{ seedKey: 1 }` (unique, sparse)
- `InventoryBatch`: compound queries on `productId + status + expiryDate`
- `Sale`: `{ soldBy: 1, saleDate: -1 }`, `{ saleNumber: 1 }` (unique), `{ idempotencyKey: 1 }` (unique per user)

**Missing/Recommended Indexes:**
- `Sale`: compound index for date-range + status queries (dashboard analytics)
- `InventoryBatch`: `{ productId: 1, expiryDate: 1, status: 1 }` for FEFO queries
- `StockMovement`: `{ productId: 1, createdAt: -1 }` for history pagination

### 2.4 Critical Backend Flows

#### 2.4.1 Checkout (`sales.service.js:checkoutSale`)
```
1. Validate idempotency key + fingerprint
2. Start MongoDB session → transaction
3. Verify stock (product.totalStock + batch FEFO)
4. Deduct stock from batches (FEFO)
5. Calculate amounts (tax, discount, coupon, loyalty)
6. Create Sale document
7. Create Payment record (cash) or link Razorpay payment
8. Record coupon redemption
9. Record loyalty transactions (earned/redeemed)
10. Update product.totalStock (conditional $inc with $gte guard)
11. Record StockMovement per item
12. Record AuditLog
13. Create Notifications (low-stock, sale)
14. Commit transaction
15. Emit dashboard events (SALES_CHANGED, INVENTORY_CHANGED, etc.)
```

**Strengths:**
- Idempotent replay protection (fingerprint + idempotency key)
- FEFO batch deduction with automatic status transition to DEPLETED
- COGS calculation from batch purchasePrice
- Race-condition protection: `totalStock: { $gte: quantity }` filter on update
- Standalone fallback when transactions unsupported (non-replica-set)

**Risks:**
- No Redis-based distributed lock for high-concurrency checkout
- `deductStockFromBatches` not atomic across multiple products (sequential per item)
- Large transaction scope increases contention

#### 2.4.2 Inventory Adjustment (`inventory.service.js:adjustStock`)
```
1. Validate mode (ADD/SUBTRACT/SET), quantity
2. Optional transaction (runWithOptionalTransaction)
3. For SUBTRACT: FEFO batch deduction
4. For ADD: addBatchStock (merge by batchNo or create)
5. Conditional Product.totalStock update ($inc with $gte guard)
6. Record StockMovement
7. Record AuditLog
8. Create low-stock notification if threshold crossed
9. Emit INVENTORY_CHANGED + AUDIT_LOGS_CHANGED
```

#### 2.4.3 Purchase Order → GRN → Stock In
- `purchase.service.js`: PO lifecycle (DRAFT → SENT → PARTIAL/RECEIVED)
- `grn.service.js`: Goods Receipt Note creates `InventoryBatch` + updates `Product.totalStock`
- Email delivery job for PO notifications

### 2.5 Performance & Scalability Concerns

| Area | Current State | Risk | Recommendation |
|------|---------------|------|----------------|
| **Connection Pool** | Default Mongoose pool (100) | High connection count under load | Configure `maxPoolSize` based on CPU cores |
| **Query Patterns** | `lean()` used widely, `populate` selective | Good | Add `.hint()` for critical indexes |
| **Aggregation** | `getInventoryOverview`, `getLowStockProducts` use aggregation | Good | Consider materialized views for dashboard stats |
| **Transactions** | Checkout uses multi-document transactions | Contention risk | Shard by store; keep transactions short |
| **Caching** | No Redis/cache layer | Repeated dashboard queries | Add Redis for dashboard stats, product catalog |
| **Pagination** | Offset-based (skip/limit) | Degrades at high pages | Cursor-based for high-volume lists (audit logs, sales) |
| **Rate Limiting** | 500 req/15min global | May block legitimate bursts | Per-route limits; stricter on auth/checkout |
| **WebSocket** | Single Socket.IO server | Horizontal scaling needs sticky sessions / Redis adapter | Add `@socket.io/redis-adapter` for multi-instance |

### 2.6 Security Posture

| Control | Status | Notes |
|---------|--------|-------|
| Helmet CSP | Configured | Allows Razorpay domains |
| CORS | Dynamic allowlist | Preview deployments supported |
| Rate Limit | 500/15min global | No per-endpoint limits |
| JWT | Access + refresh, HttpOnly cookies | `secure: true` in production |
| Password Hash | bcrypt 10 rounds | Configurable via env |
| Input Validation | Zod schemas per route | `validate.middleware.js` |
| File Upload | Multer + Cloudinary, signature verification | Tested in `productImageUpload.middleware.test.js` |
| SQL/NoSQL Injection | Mongoose ODM (parameterized) | Safe by default |
| XSS | React auto-escapes | No `dangerouslySetInnerHTML` found |
| Audit Logs | Comprehensive (all mutations) | `auditLog.service.js` |

**Gaps:**
- No CORS `maxAge` header (preflight caching)
- No request body size limit on non-webhook routes (1MB JSON limit only)
- No helmet `hsts` in production config
- No CSP `report-uri` for violation monitoring

### 2.7 Background Jobs
| Job | Schedule | Purpose |
|-----|----------|---------|
| `notificationSweep` | `0 8 * * *` (daily 8 AM) | Clean old notifications |
| `paymentReconciliation` | Every 5 min | Verify pending Razorpay payments |
| `purchaseOrderEmailDelivery` | Every 10 min | Send PO emails to suppliers |

All jobs use `node-cron` pattern (custom implementation in `jobs/`). No job queue (BullMQ/pg-boss) — runs in-process.

---

## 3. Frontend Audit

### 3.1 Directory Structure & Module Organization
```
src/
├── main.jsx                  # Entry point
├── App.jsx                   # Routes + providers + layouts
├── index.css                 # Tailwind v4 + design tokens (CSS custom properties)
├── api/
│   ├── axiosClient.js        # Axios instance + interceptors (auth, 401 handling)
│   └── *.api.js              # 19 API modules (thin wrappers → axiosClient)
├── components/
│   ├── common/               # Button, Modal, Badge, Select, Input, Table, Pagination, LoadingState, EmptyState, ErrorState, NoticeBanner, PageHeader, SafeProductImage, ConfirmDialog
│   ├── dashboard/            # DashboardStatCard, LowStockOverview, NearExpiryCard, SectionHeading
│   ├── analytics/            # SalesTrendChart, BarChart, ComposedChart (Recharts)
│   ├── pos/                  # PosCartPanel, PosProductGrid, PosCategoryTabs, PosCustomerSelector
│   ├── inventory/            # StockStatusBadge, StockAdjustmentModal, ProductInventoryModal, StockMovementHistory
│   ├── products/             # ProductFormModal, ProductImageUpload
│   ├── purchases/            # PurchaseOrderDetailModal, PurchaseOrderFormModal
│   ├── sales/                # SaleDetailsModal, SaleReturnFormModal
│   ├── auth/                 # ProtectedRoute, PublicOnlyRoute, RoleProtectedRoute
│   ├── motion/               # PageTransition, AnimatedCard
│   └── charts/               # Rechart wrappers
├── pages/ (37 pages)
│   ├── admin/                # AdminDashboard, Employees, AuditLogs, Coupons, Loyalty, ProfitLoss
│   ├── auth/                 # Login, Signup, ChangePassword, Unauthorized
│   ├── dashboard/            # AdminDashboardPage, StoreManagerDashboardPage, CashierDashboardPage
│   ├── inventory/            # InventoryPage, StockValuationPage
│   ├── pos/                  # POSPage, CheckoutPage
│   ├── sales/                # SalesHistory, SaleDetails, SalesAnalytics, GSTReport, CashierReport, SalesReturns, NewSalesReturn
│   ├── products/             # ProductsPage, CategoriesPage
│   ├── customers/            # CustomersPage
│   ├── suppliers/            # SuppliersPage, SupplierPaymentsPage
│   ├── purchases/            # PurchasesPage
│   └── notifications/        # NotificationsPage
├── store/                    # Zustand stores: useAuthStore, usePosCartStore, useHeldBillsStore
├── providers/                # RealtimeProvider (Socket.IO), NotificationProvider
├── hooks/                    # useDebounce, useDialogFocus, useRoleAccess
├── utils/                    # formatCurrency, formatDate, formatDateTime, gstRates
├── constants/                # roles, navigation, dashboardEvents
└── layouts/                  # AppLayout, AdminLayout, AuthLayout
```

### 3.2 Design System & Tokens (index.css:3-59)

```css
@theme {
  --color-primary-50..900:   /* Indigo scale */
  --color-secondary-50..700: /* Slate scale */
  --color-neutral-50..900:   /* Neutral scale */
  --color-canvas: #f3f5f9;
  --color-surface: #ffffff;
  --color-surface-muted: #f7f9fc;
  --color-content: #0f172a;
  --color-content-muted: #64748b;
  --color-outline: #e4e8f0;
  --color-success-50..800:   /* Emerald scale */
  --color-warning-50..800:   /* Amber scale */
  --color-danger-50..800:    /* Rose scale */
  --font-sans: Inter, system-ui, sans-serif;
  --radius-control: 0.75rem;
  --radius-card: 1rem;
  --radius-panel: 1.25rem;
  --shadow-card: ...;
  --shadow-card-hover: ...;
  --shadow-overlay: ...;
  --spacing-control: 2.75rem; /* 44px touch target */
}
```

**Component-layer utilities** (`@layer components`): `.sm-table-wrap`, `.sm-table`, `.sm-filter-bar`, `.sm-surface-banner`, `.sm-input`, `.sm-icon-btn`, `.sm-mobile-card`, `.sm-shimmer`

**Strengths:**
- Semantic tokens (primary, success, warning, danger) — no hardcoded Tailwind colors in components
- CSS variables accessible in JS for charts (`var(--color-primary-600)`)
- Motion-reduce respected globally
- 44px minimum touch target (`--spacing-control`)
- Safe-area insets for notched devices

**Remaining Hardcoded Colors (to migrate):**
- `DashboardStatCard.jsx:5-15` — `ICON_ACCENTS` / `TOP_ACCENT_BARS` use legacy `indigo`, `emerald`, `amber`, `rose`, `violet` keys (should map to token names)
- `SalesTrendChart.jsx` — historically used hex; now uses CSS variables ✓
- `PosCartPanel.jsx` — gradient `from-primary-50 to-indigo-100/80` (legacy)
- `LoginPage.jsx` — gradient in icon
- `CashierDashboardPage.jsx` — `ICON_TONES` object with legacy keys

### 3.3 Key Pages & Features

| Page | Route | Roles | Key Components |
|------|-------|-------|----------------|
| Admin Dashboard | `/dashboard` | Admin | SalesTrendChart, DashboardStatCard, LowStockOverview, NearExpiryCard |
| StoreManager Dashboard | `/dashboard` | StoreManager | Similar to admin, no employee/coupon links |
| Cashier Dashboard | `/dashboard` | Cashier | Quick POS access, today's sales stats |
| POS Terminal | `/pos` | All | PosProductGrid, PosCartPanel, PosCategoryTabs, barcode scanner |
| Checkout | `/pos/checkout` | All | Payment methods (cash/Razorpay), coupon, loyalty, customer |
| Inventory | `/inventory` | Admin, SM | Tabs (Stock, Movements, Expiring), mobile cards + desktop table, filters |
| Products | `/products` | Admin, SM | CRUD modal, image upload, category management |
| Sales History | `/sales` | All | Paginated table, detail modal, export |
| Sales Analytics | `/analytics` | Admin, SM | Recharts (bar, line, composed), date granularity |
| Purchases | `/purchases` | Admin, SM | PO lifecycle, GRN, supplier payments |
| Customers | `/customers` | All | CRUD, loyalty points, purchase history |

### 3.4 State Management (Zustand)

| Store | Persisted | Key State |
|-------|-----------|-----------|
| `useAuthStore` | Yes (token, user) | token, user, isBootstrapping, isVerifyingSession, isAuthInitialized |
| `usePosCartStore` | Yes (per owner) | items[], ownerId, heldBills[], applyDiscount, redeemPoints |
| `useHeldBillsStore` | Yes (per owner) | bills[], ownerId |

**Pattern:** Owner-scoped persistence (cart/held bills isolated per cashier). `syncPosCartOwner()` called on auth change.

### 3.5 Real-time Architecture

`RealtimeProvider.jsx`:
- Single Socket.IO connection per session
- Role-scoped event subscriptions via `DASHBOARD_EVENT_ROLES`
- Automatic reconnection with exponential backoff
- `subscribeDashboardEvents(eventNames, refreshFn)` hook for components
- On reconnect: triggers all registered refresh callbacks

**Events Emitted from Backend:**
- `SALES_CHANGED`, `SALES_RETURNS_CHANGED`
- `INVENTORY_CHANGED`, `PRODUCTS_CHANGED`, `CATEGORIES_CHANGED`
- `COUPONS_CHANGED`, `COUPON_REDEMPTIONS_CHANGED`
- `LOYALTY_CHANGED`
- `CUSTOMERS_CHANGED`
- `AUDIT_LOGS_CHANGED`
- `notifications:new` (Admin, StoreManager only)

### 3.6 Responsive Patterns

**Mobile-first breakpoints in components:**
- `<640px`: Bottom sheets for filters (`filtersOpen` + `AnimatePresence`), card grids, hidden desktop tables
- `640-1023px`: 2-column grids, visible filter bar
- `≥1024px`: 4-column stat grids, sticky table headers, 12-col filter bar

**Touch optimizations:**
- `--spacing-control: 2.75rem` (44px) for all interactive elements
- `overscroll-behavior-y: none` on mobile with fixed navbar
- `@media (max-width: 639.98px)`: 16px font on inputs (prevents iOS zoom)
- Swipeable modals, pull-to-refresh disabled

### 3.7 Bundle Analysis (Production Build)

| Chunk | Size (gz) | Contents |
|-------|-----------|----------|
| `index-BptNjucR.js` | 194 kB | Main app + router + providers |
| `esm-DAi4NOLm.js` | 109 kB | Recharts (ComposedChart, BarChart, etc.) |
| `exceljs.min-CmhNln5U.js` | 255 kB | ExcelJS (export functionality) |
| `POSPage-BcJ7s7pm.js` | 19 kB | Lazy-loaded POS |
| `CheckoutPage-CFkm-Ver.js` | 14 kB | Lazy-loaded checkout |
| `PurchasesPage-CLO2rWcz.js` | 14 kB | Lazy-loaded purchases |
| `ProfitLossPage-CmIeqi60.js` | 30 kB | Lazy-loaded P&L |

**Warnings:**
- `esm-DAi4NOLm.js` (Recharts) > 500 kB raw — consider code-splitting chart types
- `exceljs.min` 926 kB raw — only loaded on export pages (lazy import recommended)

---

## 4. Cross-Cutting Concerns

### 4.1 Authentication & Authorization Flow

```
1. Login → POST /auth/login → { accessToken, refreshToken } (HttpOnly cookies)
2. Axios interceptor attaches Authorization: Bearer <accessToken>
3. 401 on API call → POST /auth/refresh (refreshToken cookie) → new accessToken
4. Refresh fails → clearAuth() → redirect /login
5. Role checks: middleware (backend) + RoleProtectedRoute (frontend)
```

**Token Config:**
- Access: 1d (configurable)
- Refresh: 7d
- Bcrypt: 10 rounds

### 4.2 Error Handling Consistency

**Backend:** `ApiError` class + `errorHandler` middleware → normalized `{ success, statusCode, message, errors }`

**Frontend:** Axios interceptor unwraps `response.data`; on error, creates `Error` with `status`, `errors`, `code`, `requestUrl`, `method`, `timeout`

**UI:** `ErrorState` component with retry button; `NoticeBanner` for toast-style messages

### 4.3 Audit Trail

Every mutation (sale, inventory adjust, PO, coupon, user) calls `recordAuditLog()` with:
- `actor` (userId, name, role)
- `action` (create, update, delete, checkout, adjust, etc.)
- `module` (sales, inventory, purchases, etc.)
- `changes` (before/after diff via `buildAuditChanges`)

Frontend: `/audit-logs` page with filters (date, module, actor, action)

### 4.4 Notifications

**Backend:** `notification.service.js` — event-key deduplication (upsert), recipient-scoped
**Frontend:** `NotificationProvider` + `NotificationsPage` — real-time badge, mark-read, pagination

---

## 5. Test Coverage Summary

| Suite | Tests | Focus Areas |
|-------|-------|-------------|
| Backend | 234 | Auth, products, inventory, sales, purchases, coupons, loyalty, payments, notifications, audit, seed validation |
| Frontend | 128 | Store persistence, cart logic, held bills, API query builders, formatters, role access, component behavior (jsdom) |

**Gaps:**
- No E2E tests (Cypress/Playwright)
- No visual regression tests
- No load/stress tests
- Frontend component tests limited to logic (no rendering tests)

---

## 6. Identified Technical Debt & Risks

### 6.1 High Priority

| ID | Area | Issue | Impact |
|----|------|-------|--------|
| BE-01 | Checkout | No distributed lock for concurrent checkout on same product | Oversell risk under high concurrency |
| BE-02 | Transactions | Large transaction scope (sale + payment + stock + audit + notifications) | Lock contention, longer rollback |
| BE-03 | Indexes | Missing compound indexes for dashboard analytics queries | Slow dashboard at scale |
| FE-01 | Bundle | Recharts + ExcelJS in main chunks | Slow initial load on low-end devices |
| FE-02 | Design Tokens | 5 components still use legacy color keys (`indigo`, `emerald`, etc.) | Inconsistent theming, dark mode impossible |

### 6.2 Medium Priority

| ID | Area | Issue |
|----|------|-------|
| BE-04 | Jobs | In-process cron — no persistence, no retry queue, blocks event loop |
| BE-05 | WebSocket | No Redis adapter — can't scale horizontally |
| BE-06 | Rate Limit | Global only — auth/checkout need stricter limits |
| FE-03 | Lazy Imports | ExcelJS imported eagerly in some pages |
| FE-04 | Chart Code-splitting | Recharts not split by chart type |
| FE-05 | Accessibility | No automated a11y testing (axe-core) |

### 6.3 Low Priority

| ID | Area | Issue |
|----|------|-------|
| BE-07 | Pagination | Offset-based — cursor pagination for audit logs, sales history |
| BE-08 | Logging | No structured logging (pino/winston) — console only |
| FE-06 | Storybook | No component documentation / visual testing |
| FE-07 | PWA | No service worker, no offline support for POS |

---

## 7. Phase 2+ Readiness Assessment

| Phase | Requirement | Status | Notes |
|-------|-------------|--------|-------|
| **2. Frontend Speed** | Code-split charts, lazy ExcelJS, optimize chunks | ⚠️ Partial | Recharts/ExcelJS need dynamic imports |
| **3. Backend Speed** | Add Redis cache, optimize indexes, connection pooling | ❌ Not started | Requires infrastructure |
| **4. Responsive UI/UX** | Audit mobile/tablet/desktop, fix touch targets | ✅ Good baseline | Design tokens + mobile patterns exist |
| **5. Performance Testing** | Lighthouse, k6, bundle budgets | ❌ Not started | Need CI integration |
| **6. Verification Report** | Regression suite, metrics dashboard | ❌ Not started | Need baseline metrics |

---

## 8. Immediate Action Items (Week 1)

### Backend
1. **Add compound indexes** for dashboard queries:
   ```js
   // Sale
   db.sales.createIndex({ soldBy: 1, saleDate: -1, status: 1 })
   // InventoryBatch
   db.inventorybatches.createIndex({ productId: 1, status: 1, expiryDate: 1 })
   // StockMovement
   db.stockmovements.createIndex({ productId: 1, createdAt: -1 })
   ```

2. **Configure Mongoose pool** in `config/db.js`:
   ```js
   await mongoose.connect(uri, {
     maxPoolSize: Math.max(4, process.env.NODE_POOL_SIZE || 20),
     serverSelectionTimeoutMS: 10000
   })
   ```

3. **Add per-route rate limits** (auth: 10/15min, checkout: 30/15min)

4. **Enable HSTS in production** in `app.js` helmet config

### Frontend
1. **Migrate remaining legacy color keys** in:
   - `DashboardStatCard.jsx` → map `tone` to token-based classes
   - `PosCartPanel.jsx` → use `var(--color-primary-50)` etc.
   - `LoginPage.jsx` → token-based gradient
   - `CashierDashboardPage.jsx` → token-based `ICON_TONES`

2. **Lazy-load ExcelJS** in export pages:
   ```js
   const ExcelJS = (await import('exceljs')).default
   ```

3. **Code-split Recharts** by chart type:
   ```js
   const SalesTrendChart = lazy(() => import('./SalesTrendChart'))
   const BarChart = lazy(() => import('./BarChart'))
   ```

4. **Add bundle size budget** in `vite.config.js`:
   ```js
   build: { chunkSizeWarningLimit: 500, rollupOptions: { output: { manualChunks: { recharts: ['recharts'], exceljs: ['exceljs'] }}}}
   ```

---

## 9. Architecture Decision Records (Implicit)

| Decision | Rationale |
|----------|-----------|
| Three roles (no Owner) | Simpler RBAC; Admin = superuser |
| Mongoose transactions for checkout | Atomicity across sale, stock, payment, audit |
| FEFO batch deduction | Regulatory compliance (expiry management) |
| Idempotency-Key + fingerprint | Duplicate prevention for unreliable networks |
| Socket.IO for real-time | Bidirectional, rooms, auto-reconnect |
| Zustand + persist | Lightweight, no provider boilerplate |
| Tailwind v4 + CSS variables | Design tokens accessible in JS (charts) |
| Mobile-first + 44px targets | POS used on tablets/phones by cashiers |
| Offset pagination | Simpler implementation; cursor later for high-volume |
| In-process cron | Zero infra dependency for MVP |

---

## 10. Appendix: File Inventory (Key Files)

### Backend Core
- `src/server.js` — Entry, jobs, Socket.IO
- `src/app.js` — Express middleware stack
- `src/config/env.js` — Zod env validation
- `src/config/db.js` — Mongoose connection
- `src/middleware/auth.middleware.js` — JWT verification
- `src/middleware/role.middleware.js` — RBAC
- `src/middleware/error.middleware.js` — Error normalization
- `src/utils/ApiError.js` — Operational errors
- `src/utils/sequenceGenerator.js` — Atomic counters

### Backend Services (Critical)
- `src/services/sales.service.js` — Checkout, quotes, analytics
- `src/services/inventory.service.js` — Stock, batches, adjustments
- `src/services/purchase.service.js` — PO lifecycle
- `src/services/grn.service.js` — Goods receipt
- `src/services/payments.service.js` — Razorpay integration
- `src/services/auditLog.service.js` — Audit trail
- `src/services/notification.service.js` — Notifications
- `src/services/dashboardEvent.service.js` — Real-time events

### Frontend Core
- `src/main.jsx` — Entry
- `src/App.jsx` — Routes, providers, layouts
- `src/index.css` — Design system
- `src/api/axiosClient.js` — API client
- `src/store/useAuthStore.js` — Auth state
- `src/store/usePosCartStore.js` — POS cart
- `src/providers/RealtimeProvider.jsx` — Socket.IO
- `src/layouts/AppLayout.jsx` — Main shell (sidebar, navbar)
- `src/layouts/AdminLayout.jsx` — Admin shell

### Frontend Pages (Representative)
- `src/pages/admin/AdminDashboardPage.jsx`
- `src/pages/dashboard/CashierDashboardPage.jsx`
- `src/pages/pos/POSPage.jsx`
- `src/pages/pos/CheckoutPage.jsx`
- `src/pages/inventory/InventoryPage.jsx`
- `src/pages/sales/SalesAnalyticsPage.jsx`
- `src/pages/purchases/PurchasesPage.jsx`

### Frontend Components (Representative)
- `src/components/dashboard/DashboardStatCard.jsx`
- `src/components/analytics/SalesTrendChart.jsx`
- `src/components/pos/PosCartPanel.jsx`
- `src/components/common/Button.jsx`
- `src/components/common/Modal.jsx`
- `src/components/common/LoadingState.jsx`

---

**End of Phase 1 Audit Report**

*This report provides the baseline for Phase 2 (Frontend Speed Optimization), Phase 3 (Backend Speed Optimization), Phase 4 (Responsive UI/UX Audit), Phase 5 (Performance Testing), and Phase 6 (Final Verification).*