# SmartMart

SmartMart is a MERN retail billing and inventory application. The original project plan lists Docker and MongoDB Atlas as part of its live-ready setup.

## Run with Docker Compose

Docker Compose runs the production Vite build in Nginx and the Node/Express API. MongoDB remains external: configure the existing `MONGODB_URI` for MongoDB Atlas or another MongoDB server reachable from the backend container. No database is created or seeded by Compose.

1. Create `backend/.env` from the example if it does not already exist. Keep the real file private:

   ```powershell
   if (-not (Test-Path .\backend\.env)) {
     Copy-Item .\backend\.env.example .\backend\.env
   }
   ```

2. Edit `backend/.env` and set at least:
   - `MONGODB_URI` — connection string for the database.
   - `JWT_SECRET` and `JWT_REFRESH_SECRET` — strong, unique secrets.
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` if product image uploads will be used.

   The backend `.env` file is passed to the backend container at runtime. It is not copied into either image. Compose overrides `NODE_ENV`, `PORT`, `CLIENT_URL`, and `TRUST_PROXY`.

   Production startup requires a MongoDB URI and unique JWT access/refresh secrets of at least 32 characters. Startup errors identify variable names only; secret values are not logged.

3. Validate the Compose file and build both images:

   ```powershell
   docker compose config
   docker compose build
   ```

4. Start the application:

   ```powershell
   docker compose up -d
   ```

   Open [http://localhost:8080](http://localhost:8080). The API is available to the frontend through the internal Compose network and is not published as a host port.

To stop the containers without deleting anything:

```powershell
docker compose down
```

## Production deployment checklist

- The included Nginx container serves HTTP only. Put it behind a trusted HTTPS load balancer or reverse proxy before exposing SmartMart publicly. Configure that proxy to forward WebSocket upgrades for `/socket.io/`.
- Set `SMARTMART_PUBLIC_URL` to the browser-visible origin, including `https://` and without a trailing slash, then rebuild the frontend image. Do not rely on the local default for a public deployment.
- The Compose backend trusts the single Nginx proxy hop for client IP handling and rate limiting. If additional trusted proxies sit between users and Nginx, adjust `TRUST_PROXY` to the actual trusted hop count; do not trust arbitrary forwarded headers.
- Keep the backend and MongoDB ports unpublished to the public internet. The Compose file publishes only the frontend port.
- Use a unique, least-privilege MongoDB database user. In Atlas, restrict the network access list to the deployment's outbound IP ranges where possible, retain TLS, and enable backups appropriate to the business's recovery objectives. Test restoring a backup before relying on it.
- Supply secrets through the deployment platform's secret manager where available. Do not put credentials in the frontend build, Docker image, source control, or screenshots.

## Prepare a demo dataset

Compose does not seed or reset the database. After confirming that the backend can reach the intended **test/demo database**, run the existing idempotent seed script from PowerShell:

```powershell
Push-Location .\backend
npm ci
npm run seed:products -- --confirm
Pop-Location
```

The script creates or completes only its own sample categories, products, and batches; it does not clear the database. Review its output and the target database before running it. Do not use the demo catalog seeder against a production catalog unless that is explicitly intended.

There are no built-in demo usernames or passwords. On a new database, use the login page's one-time **Create Initial Admin** setup and choose credentials yourself. Staff can request Cashier or Store Manager access from the public signup page; each request stays pending until an Admin reviews it in **Employee Requests**. Do not publish real credentials in the README; provide temporary demo credentials through a private channel only if separately provisioned.

## Staff accounts and POS scanners

- Public signup accepts Cashier and Store Manager roles only. New accounts cannot sign in until an Admin approves them. Admin access remains separate through the one-time initial Admin setup.
- Admins can approve or reject pending requests and disable or re-enable existing employee accounts from **Employee Requests**. Disabled accounts are rejected by protected APIs even if they still hold an older JWT.
- POS continues to support a USB/Bluetooth keyboard-emulation scanner and manual barcode entry. **Scan with Camera** is configured for EAN-13/8, UPC-A/E, Code 128/39/93, Codabar, ITF, GS1-128, GS1 DataBar RSS-14, QR Code, Data Matrix, PDF417, and Aztec. The installed ZXing-JS decoder does not support GS1 DataBar Limited or RSS Expanded.
- Admins can manage customer profiles and review purchase history from **Customers**. POS staff can search active profiles by name or mobile during checkout; selecting one links the sale to that profile. Walk-in sales remain available without creating a profile. Deleting a profile archives it so historical sales remain attached; the mobile number stays reserved to prevent duplicate records.
- Admins and Store Managers can view supplier balances and record full or partial payments against approved purchase orders from **Supplier Payments**. Outstanding balances use the saved purchase-order total, including tax; payment history retains the purchase-order reference and recorder.
- Saved customers earn loyalty points on net merchandise after manual and coupon discounts, before GST or point redemption. The initial rule is 1 point per ₹100 eligible spend, and 1 point redeems for ₹1 after GST; Admins can change both rules under **Loyalty Rules**. Accepted returns reverse earned points and restore redeemed points proportionally. Admins can review the transaction ledger and make reasoned point adjustments from a customer's purchase history.
- Admins can review completed sales by POS staff member under **Cashier Sales**, filter by sale date, and expand a staff member's paginated transaction details.
- Camera access is requested only after the user taps **Scan with Camera**. Browsers require HTTPS in production; `localhost` is allowed for development. Camera frames are processed in the browser and are not uploaded or stored.

## Razorpay Test Mode

Razorpay checkout is opt-in and accepts Test Mode keys only. Cash remains available without gateway configuration.

1. In the Razorpay Dashboard, switch to **Test Mode** and generate a Test Mode Key ID and Key Secret.
2. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in the private `backend/.env` file. Never add these values to frontend variables or source control. The backend rejects non-`rzp_test_` key IDs.
3. Configure a Test Mode webhook whose URL is reachable over HTTPS and ends in `/api/v1/payments/webhook`. Subscribe to `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`; copy the generated webhook secret to `RAZORPAY_WEBHOOK_SECRET`. A local `localhost` endpoint is not reachable by Razorpay unless exposed through a trusted development tunnel.
4. Restart the backend. A Razorpay order is created from server-calculated checkout totals; stock, coupon usage, loyalty updates, and sale creation occur only after a captured payment is verified. If stock or checkout validation changes after payment, SmartMart requests a full refund. Razorpay refunds for accepted sales returns require Admin or Store Manager approval and remain pending until gateway confirmation.

Use Razorpay's published Test Mode payment details and test only in the Test Mode dashboard. Do not enter real payment credentials. Leaving any Razorpay variable blank disables gateway operations without affecting Cash checkout.

### Payment API

All API paths are under `/api/v1`.

- `POST /payments/create-order` requires JWT/POS access and an `Idempotency-Key` header. Its body is the existing checkout payload (`items`, optional discount/coupon/customer/loyalty fields); client totals are rejected and the payable amount is calculated from stored products, coupons, and loyalty rules.
- `POST /payments/recover` requires JWT/POS access and the original `Idempotency-Key` header. It checks the stored checkout and Razorpay order after an interrupted browser session, returning an existing sale, safely resuming the order, or refusing to reopen checkout when a captured payment cannot be reconciled.
- `POST /payments/verify` requires JWT/POS access and accepts `internalOrderId`, `razorpayOrderId`, `razorpayPaymentId`, and `razorpaySignature`. SmartMart verifies the signature and fetches the captured payment/order from Razorpay before creating the sale.
- `GET /payments/:paymentId` requires JWT/POS access. Cashiers can view their own payment records; Admins and Store Managers can view any.
- `POST /payments/webhook` is the unauthenticated provider callback. It verifies `X-Razorpay-Signature` against the exact raw body and deduplicates `X-Razorpay-Event-Id`.
- `POST /sales-returns/:returnId/refund` requires Admin or Store Manager access and is the explicit approval/retry action for Razorpay return refunds.

### Container networking and URLs

Nginx serves the frontend and reverse-proxies `/api/` and `/socket.io/` to the `backend` service. This keeps browser API traffic same-origin and supports Socket.IO upgrades. The frontend build embeds `VITE_API_BASE_URL=/api/v1` and the public socket URL; changing the public URL requires rebuilding the frontend image.

For a non-local public URL, set `SMARTMART_PUBLIC_URL` before building and starting. In PowerShell:

```powershell
$env:SMARTMART_PUBLIC_URL = "https://your-public-host.example"
docker compose build
docker compose up -d
```

The same value configures backend CORS and the frontend Socket.IO URL. Set it without a trailing slash. If `SMARTMART_HTTP_PORT` changes from its default `8080`, set `SMARTMART_PUBLIC_URL` to the matching browser-visible origin as well. For local development, continue using the existing Vite and backend development commands; the Docker setup does not replace them.

If MongoDB runs on the host rather than Atlas or in another reachable network, `localhost` inside the backend container refers to that container. On Docker Desktop, use `host.docker.internal` in `MONGODB_URI` to reach a host MongoDB instance.

The backend health check verifies database readiness in production, not just that the process is serving HTTP. Container startup does not seed data or run migrations.
