# MongoDB Product Search Performance Report

## Summary

The POS catalog search is a case-insensitive, unanchored substring search over
`name`, `sku`, `barcode`, and `brand`. Its exact `countDocuments()` runs the
same broad filter. On the local 100,000-product fixture, the list query for an
exact-looking SKU or barcode examined all 100,000 products, and the count query
examined all 100,000 products. A normal B-tree index cannot make that search
semantics selective.

The separate exact SKU and barcode lookup endpoints behaved differently: the
SKU request used `sku_1`, the barcode request used `barcode_1`, and each
execution plan examined one key and one document at every tested size.

Two candidate compound indexes were created only in the isolated `after`
databases. They materially improved sorted category browsing and inactive
product filtering, including their count operations. They did not reduce work
for substring search. They have **not** been added to the application schema or
production, pending a production migration decision.

## Environment and safety

- MongoDB Community Server 8.0.11 was installed and its local Windows service
  was running on `127.0.0.1:27017`.
- The baseline database `smartmart_performance_test` and the seven
  size-/phase-specific targets were checked read-only and had no collections
  before seeding.
- The scripts require `MONGODB_TEST_URI`, validate its database name against
  `--phase` and `--size`, reject equality with `MONGODB_URI`, and require an
  explicit confirmation variable for remote test clusters.
- No production URI was used. `MONGODB_URI` was not changed or printed; the
  test URI was set only in the benchmark command process. The actual
  `backend/.env` file was not edited.
- The scripts refuse unmarked databases, unexpected collections, unexpected
  products, and dataset-size mismatches. They do not drop or clear databases.
- The eight synthetic databases are intentionally left on the local MongoDB
  instance. No production data or indexes were touched.

Test database names:

| Phase | 1,000 | 10,000 | 50,000 | 100,000 |
|---|---|---|---|---|
| Baseline | `smartmart_performance_test` | `smartmart_performance_test_baseline_10000` | `smartmart_performance_test_baseline_50000` | `smartmart_performance_test_baseline_100000` |
| Candidate indexes | `smartmart_performance_test_after_1000` | `smartmart_performance_test_after_10000` | `smartmart_performance_test_after_50000` | `smartmart_performance_test_after_100000` |

## Query path and original bottlenecks

`GET /api/v1/products` validates the query and calls `getProducts()`. The
service escapes user input, then builds an `$or` of four `/term/i` regular
expressions. It sorts, paginates, and concurrently calls `countDocuments()` on
the same filter. POS uses the existing `view=pos` projection and requests
available stock. POS text search calls this listing endpoint with a debounce,
an `AbortController`, and stale-response protection. The barcode scanner uses
the separate barcode lookup API.

Measured issues:

1. Generic product search does not turn an exact-looking SKU or barcode string
   into an equality query. Its `$or` regex still examines the full dataset at
   large sizes.
2. The count query is the primary broad-search cost: the measured count plan
   was `COLLSCAN` for name, partial name, SKU/barcode regex, and brand search.
3. Sorting by name let some listing plans use `name_1`, but this did not make
   unanchored case-insensitive regex selective. For the 100k inactive filter,
   the original name-ordered plan examined 68,357 documents to return 24.
4. Existing `{ categoryId: 1, isActive: 1 }` supported an index-only exact
   category/status count, but not the requested name sort. At 100k, the
   category list plan examined 5,000 documents to return 24.
5. Exact lookup endpoints are already efficient and should not be replaced with
   regex search: the measured direct SKU and barcode lookups used their unique
   indexes and examined one document/key.

Priority for the measured product-search scope:

- **High:** unanchored search regex plus exact total count. At 100k, the
  baseline exact-looking SKU and barcode list cases examined all products;
  their local API medians were about 310–316 ms. Search count also examined
  all 100k products and had a 182 ms median.
- **Medium:** category/status filtering with name sorting, and inactive lists.
  The existing indexes did not satisfy those list sort/filter patterns
  together; the test-only compound candidates reduced the examined product
  documents substantially.
- **Low:** exact SKU/barcode lookup. Existing equality endpoints used their
  unique indexes and examined one document/key at every size.

## Dataset and benchmark method

The deterministic seeder generated exactly 1k, 10k, 50k, and 100k products in
each phase. Fixtures include 20 categories, eight brands, varied product
names/units/GST values, 90% active and 10% inactive products, and unique
`PF-...` SKUs and `SM...` barcodes. Repeated name/brand terms provide exact and
partial matches. The seed uses `$setOnInsert`, a unique deterministic `seedKey`,
and batched writes; rerunning the same phase/size does not duplicate products.
The repeated `Organic Oat Milk` match term is part of the inactive fixture
slice; the combined active/category search uses a separate matching name.

For each query case:

- The benchmark builds the filter with the application’s exported
  `buildProductSearchFilter()`.
- List query and exact-count execution plans are captured five times with
  `explain("executionStats")`. The count explain uses the equivalent
  `$match`/`$count` pipeline and Mongoose-cast filter so the aggregation explain
  exposes the count scan’s execution statistics.
- Exact `countDocuments()` latency and authenticated HTTP API latency each use
  two warm-ups followed by 20 measured requests. API response totals and
  response shapes are checked against the exact count.
- API timing is local HTTP on the same host and includes authentication,
  Express/controller/service work, category population, and the POS stock
  lookup. It is not a Render/Vercel or network measurement.
- Explain `executionTimeMillis` is the MongoDB-reported integer millisecond
  value; median/p95 below are across five explain runs. API and count latency
  medians/p95s are across 20 measured runs. No cache flush or concurrent-load
  test was performed, so small API timing differences should not be treated as
  a controlled causal comparison.

Cases run: name, partial name, exact-looking SKU regex, partial SKU, exact-
looking barcode regex, partial barcode, brand, empty search, category,
active/inactive, pagination, and combined search/category/status filters.
Exact SKU and barcode API lookups were measured separately.

## Existing and candidate indexes

The Product model’s indexes were checked before the candidate runs:

| Index | Existing definition | Query reason |
|---|---|---|
| `_id_` | MongoDB default | Product ID lookup |
| `sku_1` | Unique SKU | Exact SKU endpoint |
| `barcode_1` | Unique, sparse barcode | Exact barcode endpoint |
| `categoryId_1_isActive_1` | `{ categoryId: 1, isActive: 1 }` | Category/status equality and exact count |
| `sellingPrice_1` | `{ sellingPrice: 1 }` | Existing price filters |
| `name_1` | `{ name: 1 }` | Name ordering and existing name access |
| `seedKey_1` | Unique, sparse | Idempotent synthetic fixture ownership |

Candidate indexes created only in the `after` databases:

| Test-only index | Measured benefit | Cost / caveat |
|---|---|---|
| `perf_pos_active_name` `{ isActive: 1, name: 1 }` | Supports name-sorted active/inactive lists and index-only active/inactive counts. At 100k, inactive list work fell from 68,357 documents/keys to 24/24; inactive count changed from 100k documents examined to 0 documents and 10k keys. | Extra index storage and write maintenance; it does not accelerate the broad text regex. |
| `perf_pos_category_active_name` `{ categoryId: 1, isActive: 1, name: 1 }` | Supports category/status equality and name sort. At 100k, category list work fell from 5,000 documents/keys to 24/24. | Extends an existing `{ categoryId, isActive }` index and overlaps its prefix; count already used the existing index, so the extension’s count benefit was not demonstrated. |

Observed Product index storage before → after adding both candidates in the
same test database:

| Dataset | Before bytes | After bytes | Added bytes | Candidate build time (both) |
|---:|---:|---:|---:|---:|
| 1,000 | 184,320 | 233,472 | 49,152 (26.7%) | 52.63 ms |
| 10,000 | 921,600 | 1,069,056 | 147,456 (16.0%) | 90.82 ms |
| 50,000 | 3,346,432 | 3,932,160 | 585,728 (17.5%) | 310.47 ms |
| 100,000 | 6,479,872 | 7,614,464 | 1,134,592 (17.5%) | 969.76 ms |

Index-build time and storage are local fixture observations, not production
capacity estimates. Write throughput overhead was not separately measured.
No candidate was added to `Product.js` or built outside the explicitly named
test databases.

## Listing query measurements

`Docs examined` and `keys examined` are medians from list-query
`executionStats`; MongoDB execution time is median/p95 in milliseconds from
five explains; API timing is median/p95 in milliseconds from 20 requests.
Each cell is **baseline → candidate-index phase**. API timings are observed
local timings, not a promise of improvement.

| Products | Query case | Total | Docs examined | Keys examined | MongoDB ms med/p95 | API ms med/p95 |
|---:|---|---:|---:|---:|---:|---:|
| 1,000 | Name search | 100 | 707→707 | 707→707 | 5/5→6/7 | 11.573/17.126→25.784/40.568 |
| 1,000 | Partial name | 100 | 707→707 | 707→707 | 5/5→5/9 | 15.261/17.200→13.711/26.739 |
| 1,000 | Exact-looking SKU regex | 1 | 1,000→1,000 | 1,000→1,000 | 10/10→6/8 | 9.852/11.447→13.159/13.851 |
| 1,000 | Partial SKU | 100 | 228→228 | 228→228 | 3/4→4/4 | 8.419/9.780→11.809/13.310 |
| 1,000 | Exact-looking barcode regex | 1 | 1,000→1,000 | 1,000→1,000 | 6/7→6/6 | 9.668/10.291→9.940/10.723 |
| 1,000 | Partial barcode | 1,000 | 24→24 | 24→24 | 1/1→1/1 | 7.533/9.275→8.053/9.715 |
| 1,000 | Brand | 125 | 47→47 | 47→47 | 3/4→3/4 | 8.085/9.137→8.287/10.885 |
| 1,000 | Empty search | 1,000 | 24→24 | 24→24 | 0/0→0/0 | 6.828/8.601→7.663/9.135 |
| 1,000 | Category | 50 | 50→24 | 50→24 | 0/0→0/0 | 7.070/8.794→6.934/8.681 |
| 1,000 | Active | 900 | 24→24 | 24→24 | 0/0→0/0 | 6.613/7.094→15.786/27.224 |
| 1,000 | Inactive | 100 | 707→24 | 707→24 | 1/1→0/0 | 7.494/8.956→9.083/14.540 |
| 1,000 | Pagination | 50 | 50→0 | 50→50 | 0/1→1/1 | 4.893/6.530→6.275/6.999 |
| 1,000 | Combined filters | 17 | 50→50 | 50→50 | 1/1→1/2 | 7.032/7.999→14.911/18.476 |
| 10,000 | Name search | 1,000 | 6,857→6,857 | 6,857→6,857 | 47/52→53/63 | 29.912/34.591→84.889/140.947 |
| 10,000 | Partial name | 1,000 | 6,857→6,857 | 6,857→6,857 | 46/47→60/107 | 27.444/28.513→69.555/87.925 |
| 10,000 | Exact-looking SKU regex | 1 | 10,000→10,000 | 10,000→10,000 | 59/59→86/100 | 37.258/40.558→91.771/149.159 |
| 10,000 | Partial SKU | 100 | 2,178→2,178 | 2,178→2,178 | 32/33→44/52 | 23.709/24.888→49.218/58.744 |
| 10,000 | Exact-looking barcode regex | 1 | 10,000→10,000 | 10,000→10,000 | 56/57→70/76 | 36.694/42.643→38.180/41.109 |
| 10,000 | Partial barcode | 10,000 | 24→24 | 24→24 | 1/1→1/2 | 14.912/16.233→16.459/18.340 |
| 10,000 | Brand | 1,250 | 47→47 | 47→47 | 28/29→27/28 | 23.116/23.903→24.945/26.338 |
| 10,000 | Empty search | 10,000 | 24→24 | 24→24 | 0/0→0/0 | 8.889/11.583→9.734/13.188 |
| 10,000 | Category | 500 | 500→24 | 500→24 | 2/2→0/0 | 7.770/9.596→8.082/10.428 |
| 10,000 | Active | 9,000 | 24→24 | 24→24 | 0/0→0/0 | 9.216/11.102→8.392/9.637 |
| 10,000 | Inactive | 1,000 | 6,857→24 | 6,857→24 | 9/9→0/0 | 16.448/17.954→7.471/8.888 |
| 10,000 | Pagination | 500 | 500→24 | 500→96 | 2/2→1/1 | 7.829/8.877→7.124/7.960 |
| 10,000 | Combined filters | 167 | 500→24 | 500→24 | 4/4→0/1 | 10.101/12.157→9.014/12.308 |
| 50,000 | Name search | 5,000 | 34,191→34,191 | 34,191→34,191 | 150/152→147/154 | 109.283/113.911→191.067/280.861 |
| 50,000 | Partial name | 5,000 | 34,191→34,191 | 34,191→34,191 | 150/150→194/211 | 109.928/118.470→169.017/239.378 |
| 50,000 | Exact-looking SKU regex | 1 | 50,000→50,000 | 50,000→50,000 | 195/198→199/200 | 160.154/166.664→207.838/233.698 |
| 50,000 | Partial SKU | 100 | 10,844→10,844 | 10,844→10,844 | 78/81→75/77 | 94.444/103.944→115.971/159.209 |
| 50,000 | Exact-looking barcode regex | 1 | 50,000→50,000 | 50,000→50,000 | 196/241→245/271 | 155.542/161.263→208.479/216.000 |
| 50,000 | Partial barcode | 50,000 | 24→24 | 24→24 | 2/3→1/2 | 48.726/55.775→50.365/54.351 |
| 50,000 | Brand | 6,250 | 47→47 | 47→47 | 46/47→43/48 | 90.048/105.187→92.028/97.469 |
| 50,000 | Empty search | 50,000 | 24→24 | 24→24 | 0/0→0/0 | 20.215/22.350→21.481/23.163 |
| 50,000 | Category | 2,500 | 2,500→24 | 2,500→24 | 8/9→0/1 | 11.190/12.267→6.905/8.143 |
| 50,000 | Active | 45,000 | 24→24 | 24→24 | 0/0→0/0 | 23.188/24.443→15.935/18.051 |
| 50,000 | Inactive | 5,000 | 34,191→24 | 34,191→24 | 49/50→0/0 | 56.044/58.730→7.438/10.895 |
| 50,000 | Pagination | 2,500 | 2,500→24 | 2,500→96 | 9/9→0/1 | 11.381/12.925→7.186/8.920 |
| 50,000 | Combined filters | 834 | 2,500→24 | 2,500→24 | 16/19→0/1 | 14.424/15.605→16.850/18.951 |
| 100,000 | Name search | 10,000 | 68,357→68,357 | 68,357→68,357 | 316/374→319/335 | 221.177/269.776→305.523/312.518 |
| 100,000 | Partial name | 10,000 | 68,357→68,357 | 68,357→68,357 | 300/389→297/301 | 242.937/301.075→377.353/503.265 |
| 100,000 | Exact-looking SKU regex | 1 | 100,000→100,000 | 100,000→100,000 | 403/415→415/430 | 316.284/321.610→480.643/629.167 |
| 100,000 | Partial SKU | 100 | 21,678→21,678 | 21,678→21,678 | 167/174→155/194 | 180.790/184.265→203.066/270.654 |
| 100,000 | Exact-looking barcode regex | 1 | 100,000→100,000 | 100,000→100,000 | 408/418→425/437 | 310.272/327.139→408.720/422.565 |
| 100,000 | Partial barcode | 99,999 | 24→24 | 24→24 | 1/1→2/2 | 93.603/100.153→97.993/134.981 |
| 100,000 | Brand | 12,500 | 47→47 | 47→47 | 84/130→86/86 | 174.808/210.167→173.744/179.590 |
| 100,000 | Empty search | 100,000 | 24→24 | 24→24 | 0/0→0/0 | 35.829/37.539→36.227/38.443 |
| 100,000 | Category | 5,000 | 5,000→24 | 5,000→24 | 17/18→0/1 | 16.126/17.838→7.516/8.319 |
| 100,000 | Active | 90,000 | 24→24 | 24→24 | 0/0→0/0 | 42.033/43.644→24.156/25.780 |
| 100,000 | Inactive | 10,000 | 68,357→24 | 68,357→24 | 109/110→0/0 | 114.881/118.025→7.891/8.832 |
| 100,000 | Pagination | 5,000 | 5,000→24 | 5,000→96 | 17/19→0/1 | 16.209/17.751→7.362/8.708 |
| 100,000 | Combined filters | 1,667 | 5,000→24 | 5,000→24 | 31/32→0/1 | 22.300/23.957→21.393/22.396 |

`0` in MongoDB `executionTimeMillis` is MongoDB's millisecond-resolution
measurement, not an assertion that the operation consumed no time. The
pagination case at 1k has no rows on page 4 because its exact filtered total is
50; the candidate plan therefore examines no product documents.

## Exact lookup and count measurements

Separate equality lookups used the expected index and examined one product/key
at all sizes. API cells are median/p95 ms, baseline → candidate phase:

| Products | Exact SKU API | Exact barcode API |
|---:|---:|---:|
| 1,000 | 4.828/7.336→10.153/14.456 | 5.649/6.709→13.635/18.072 |
| 10,000 | 6.191/6.969→5.600/8.932 | 7.252/9.248→6.225/7.328 |
| 50,000 | 4.940/5.760→6.726/7.988 | 5.544/6.267→11.744/13.982 |
| 100,000 | 5.227/7.133→5.115/7.889 | 5.865/6.893→5.817/6.597 |

The candidate indexes do not cover these lookups; timing variation is noise,
not an index improvement claim. `sku_1`/`barcode_1` and 1 document/key examined
were confirmed by `executionStats`.

The table below reports the separate exact-count operation. Count latency is
median/p95 ms; count execution statistics are median documents/keys examined,
baseline → candidate phase:

| Products | Count case | Docs examined | Keys examined | Count latency ms |
|---:|---|---:|---:|---:|
| 1,000 | Search | 1,000→1,000 | 0→0 | 3.562/4.270→8.250/12.055 |
| 1,000 | Category/status | 0→0 | 50→50 | 1.290/1.855→1.348/2.282 |
| 1,000 | Active | 1,000→0 | 0→900 | 1.433/1.962→1.605/2.516 |
| 1,000 | Inactive | 1,000→0 | 0→100 | 1.879/2.590→3.346/6.748 |
| 10,000 | Search | 10,000→10,000 | 0→0 | 18.848/19.591→19.907/20.677 |
| 10,000 | Category/status | 0→0 | 500→500 | 1.364/1.888→1.583/2.132 |
| 10,000 | Active | 10,000→0 | 0→9,000 | 4.853/5.176→3.402/3.748 |
| 10,000 | Inactive | 10,000→0 | 0→1,000 | 4.729/5.529→1.785/2.619 |
| 50,000 | Search | 50,000→50,000 | 0→0 | 86.988/89.573→87.821/99.683 |
| 50,000 | Category/status | 0→0 | 2,500→2,500 | 1.770/2.369→2.071/2.686 |
| 50,000 | Active | 50,000→0 | 0→45,000 | 18.418/19.270→10.887/11.417 |
| 50,000 | Inactive | 50,000→0 | 0→5,000 | 17.651/18.532→2.725/3.397 |
| 100,000 | Search | 100,000→100,000 | 0→0 | 181.928/251.395→173.636/185.738 |
| 100,000 | Category/status | 0→0 | 5,000→5,000 | 2.455/2.873→3.122/3.597 |
| 100,000 | Active | 100,000→0 | 0→90,000 | 37.403/39.247→19.525/20.400 |
| 100,000 | Inactive | 100,000→0 | 0→10,000 | 34.792/36.183→3.334/3.764 |

Search counts remain collection scans regardless of the candidate indexes.
Active/inactive counts become index-only scans (`docsExamined=0`), but still
read one index key per matching product. Category/status counts already used
the existing category/status index; adding `name` did not improve those count
plans. Count operations for the combined category/search case still examine
all products in that selected category because the regex remains residual.

## Conclusions and recommendations

1. **Keep exact scan paths exact.** The barcode scanner already calls the
   barcode lookup API. Continue using equality endpoints for complete barcodes
   and SKUs; do not route exact identifiers through generic substring search.
2. **Do not add more ordinary B-tree indexes for the generic regex.** The
   candidate indexes made no difference to text-search documents examined.
   The generic endpoint's exact-looking SKU/barcode regex still examined all
   products and its count performed a full scan.
3. **Candidate filter indexes are promising but not deployed.** The measured
   list/count improvements for inactive and category-sorted queries may justify
   a reviewed production migration. Evaluate write rate, index size, actual
   production query proportions, and an explicit rollback plan first. No
   production index was created.
4. **Evaluate a dedicated search index in an isolated Atlas test cluster.**
   Atlas Search autocomplete/ngram or a normalized search representation may
   support fast partial search, but matching semantics, analyzer behavior,
   exact identifier precedence, category/status filters, pagination, and
   counts must be compatibility-tested before changing the endpoint. Atlas
   Search was not available on the local Community server and is not measured
   here.
5. **Exact totals remain expensive for substring search.** The UI currently
   uses pagination totals, so removing or approximating them would change the
   response/business-facing behavior and was not done.
6. API timings are local and the candidate-index phase showed substantial
   timing variability on some search requests despite unchanged execution
   work. Use query-plan/document-count changes as the stronger causal evidence;
   remeasure under controlled cache and concurrency conditions before
   forecasting production latency.

Not measured: Render/Vercel network latency, production data/query distribution,
Atlas Search, concurrent users, cold-cache behavior, write throughput impact,
and production index rollout. No index-size or latency results in this report
should be treated as production guarantees.

## Files and validation

Performance benchmark work:

- `backend/scripts/performanceMongoDb.js` — test URI, exact database name,
  ownership marker, allowlist, and credential-safe error guard.
- `backend/scripts/seed-performance-products.js` — deterministic,
  idempotent test-data fixture generator.
- `backend/scripts/benchmark-product-search.js` — execution plans, repeated
  count/API timings, exact lookup checks, and optional test-only candidate
  index creation.
- `backend/tests/performanceMongoDb.test.js` — URI, target naming, ownership,
  and error redaction tests.
- `backend/src/services/product.service.js` — shared search-filter builder
  exported so the benchmark exercises the application's filter definition;
  API filtering and response behavior remain unchanged.
- `backend/.env.example` and `backend/package.json` — safe local test URI
  guidance and benchmark commands.

Previously implemented POS request cancellation, stale-response protection,
and POS projection changes were retained; this phase did not rewrite them.
Related files already changed as part of those earlier POS optimizations are:
`frontend/src/pages/pos/POSPage.jsx`,
`frontend/src/components/pos/ProductSearchPanel.jsx`,
`frontend/src/api/product.api.js`,
`frontend/tests/productSearchPanel.test.js`,
`backend/src/validators/product.validator.js`, and
`backend/tests/catalog.test.js`. `frontend/src/components/pos/PosCartPanel.jsx`
had a pre-existing user edit and was not changed for this task.

Validation:

- Backend focused catalog + benchmark-safety tests: **10/10 passed**.
- POS product-search frontend tests: **3/3 passed**.
- Frontend ESLint: **passed**.
- Frontend production build: **passed** (Vite reports existing chunks over
  500 kB).
- Full backend suite: **218/219 passed**. The remaining return-number test
  expects hard-coded `RETURN-20261210-0001` but generated
  `RETURN-20261228-0001` (`backend/tests/sales-returns.test.js:462`); this
  date-sensitive failure is unrelated to search.
- Full frontend suite: **111/116 passed**. Five unrelated failures are in
  `adminDashboardRealtime.test.js`, `couponSelection.test.js`,
  `customerManagement.test.js`, `loyaltyCheckout.test.js`, and
  `profitLoss.test.js`; no changes were made to those modules.
- Backend ESLint is not configured in `backend/package.json`.
- No production data, deployment, or Git push occurred.

## Reproduction

Run commands from `backend/`. The URI below is intentionally local and
test-only. For each phase/size, the script requires the URI path to exactly
match the named database. The seed operation is idempotent and does not delete
or reset data.

```powershell
Set-Location 'D:\Code Wibe Projects\SmartMart\backend'

# Baseline: run once for each size. The 1k database has the short base name.
foreach ($size in @(1000, 10000, 50000, 100000)) {
  if ($size -eq 1000) {
    $db = 'smartmart_performance_test'
  } else {
    $db = "smartmart_performance_test`_baseline`_$size"
  }
  $env:MONGODB_TEST_URI = "mongodb://127.0.0.1:27017/$db"
  npm run benchmark:seed:products -- --phase baseline --size $size
  if ($LASTEXITCODE -ne 0) { throw 'Baseline seed stopped; inspect the safe error.' }
  npm run benchmark:product-search -- --phase baseline --size $size `
    --output "$env:TEMP\smartmart-product-search-baseline-$size.json"
  if ($LASTEXITCODE -ne 0) { throw 'Baseline benchmark stopped; inspect the safe error.' }
}

# Candidate indexes: each after database is isolated from baseline.
foreach ($size in @(1000, 10000, 50000, 100000)) {
  $db = "smartmart_performance_test`_after`_$size"
  $env:MONGODB_TEST_URI = "mongodb://127.0.0.1:27017/$db"
  npm run benchmark:seed:products -- --phase after --size $size
  if ($LASTEXITCODE -ne 0) { throw 'After-phase seed stopped; inspect the safe error.' }
  npm run benchmark:product-search -- --phase after --size $size `
    --apply-candidate-indexes `
    --output "$env:TEMP\smartmart-product-search-after-$size.json"
  if ($LASTEXITCODE -ne 0) { throw 'After-phase benchmark stopped; inspect the safe error.' }
}

Remove-Item Env:MONGODB_TEST_URI -ErrorAction SilentlyContinue
```

For an Atlas test cluster, use only a separately provisioned isolated test
cluster and set `SMARTMART_TEST_MONGODB_CONFIRMED=YES` after verifying that
cluster. Never use the production URI or production data.
