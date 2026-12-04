# GadgetGo — Server

Express 5 + TypeScript API for the GadgetGo equipment rental marketplace.

## Stack

| Concern | Choice |
| --- | --- |
| Runtime | Node 20+ |
| Framework | Express 5 |
| Database | MongoDB (Mongoose for domain models, native driver for BetterAuth) |
| Auth | BetterAuth + JWT (`jsonwebtoken`) |
| Payments | Stripe Checkout + webhooks |
| Validation | Zod |
| Build | tsup (ESM bundle) |

## Getting started

```bash
npm install
cp .env.example .env         # then fill in the values
npm run seed:admin           # creates the admin account + featured reviews
npm run seed:demo            # optional: demo owner + approved catalogue
npm run dev
```

Runs on <http://localhost:5000>. Health check: `GET /api/health`.

### Environment

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGODB_URI` | yes | Atlas connection string |
| `BETTER_AUTH_SECRET` | yes | 16+ chars; also signs the JWT |
| `BETTER_AUTH_URL` | yes | Public origin of the Next.js app; the client proxies `/api/auth/*` here, so OAuth redirects and cookies use the app's host |
| `CLIENT_URL` | yes | Frontend origin — used for CORS, trusted origins, and Stripe redirects |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Google sign-in is skipped if absent |
| `STRIPE_SECRET_KEY` | no | Checkout returns 503 if absent |
| `STRIPE_WEBHOOK_SECRET` | no | Required for the webhook to accept events |
| `IMGBB_API_KEY` | no | Image uploads return 503 if absent |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | no | Used only by `npm run seed:admin` |
| `OWNER_EMAIL` / `OWNER_PASSWORD` | no | Used only by `npm run seed:demo` |

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Watch mode via tsx |
| `npm run build` | Bundle to `dist/` |
| `npm run start` | Run the built server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run seed:admin` | Create/promote admin, seed reviews |
| `npm run seed:demo` | Create/promote demo owner, seed eight approved listings |
| `npm run smoke` | End-to-end check against a running API (uses `SMOKE_BASE_URL`, defaults to `BETTER_AUTH_URL`) |

## Auth model

1. BetterAuth handles credentials and Google OAuth at `/api/auth/*`.
2. `databaseHooks.user.create.before` forces `role: "customer"` on every signup,
   including Google. The field is `input: false`, so a client cannot self-assign
   a role.
3. `POST /api/session/token` exchanges the BetterAuth session for a JWT and sets
   it as the `gg_token` httpOnly cookie.
4. Protected routes run through `verifyToken`, then a role guard.
5. `advanced.database.generateId` makes BetterAuth store UUID strings, so the
   user id in the JWT `sub`, `ownerId` and `customerId` stay plain strings.
   `userFilter()` in `models/user.model.ts` still resolves legacy ObjectId rows.

Middleware in `src/middleware/verifyToken.ts`:

| Export | Allows |
| --- | --- |
| `verifyToken` | Any signed-in user |
| `verifyCustomer` / `verifyRenter` | Customer only (`verifyRenter` is the alias the brief names) |
| `verifyOwner` | Owner only |
| `verifyAdmin` | Admin only |
| `verifyOwnerOrAdmin` | Owner or admin |

## API

```
POST   /api/session/token              mint JWT cookie
GET    /api/session/me                 current user
POST   /api/session/logout             clear cookie

GET    /api/equipment                  public — search, filter, sort, paginate
GET    /api/equipment/featured         public — newest approved
GET    /api/equipment/:id              public (owner/admin can preview pending)
GET    /api/equipment/:id/availability
GET    /api/equipment/mine             owner
GET    /api/equipment/admin/all        admin — every review state
POST   /api/equipment                  owner
PATCH  /api/equipment/:id              owner (own) | admin
DELETE /api/equipment/:id              owner (own) | admin
PATCH  /api/equipment/:id/status       admin — approve / reject

GET    /api/favorites                  customer
POST   /api/favorites/:equipmentId     customer
DELETE /api/favorites/:equipmentId     customer

POST   /api/bookings/quote             customer — price + availability
POST   /api/bookings/checkout          customer — booking + Stripe session
GET    /api/bookings/mine              customer
GET    /api/bookings/owner             owner
GET    /api/bookings                  admin
PATCH  /api/bookings/:id/status        owner (own) | admin

POST   /api/payments/webhook           Stripe (raw body, signature verified)
GET    /api/payments/verify            success-page fallback
GET    /api/payments/mine              customer

GET    /api/users/me                   any
PATCH  /api/users/me                   any
GET    /api/users                      admin
PATCH  /api/users/:id/role             admin
DELETE /api/users/:id                  admin

GET    /api/analytics/admin            admin
GET    /api/analytics/owner            owner
GET    /api/reviews/featured           public
POST   /api/reviews                    signed-in — one testimonial per account
POST   /api/uploads                    authenticated — proxies imgbb
```

## Two things that must not be reordered

**`src/app.ts` middleware order.** Stripe signs the raw request body, and
BetterAuth reads the raw stream itself. Both are mounted *before*
`express.json()`. Moving that parser earlier makes every webhook signature fail.

**`src/utils/availability.ts`.** Availability is an overlap aggregation, not a
stock counter. It sums only bookings whose date range intersects the request:

```
startDate <= requestedEnd  AND  endDate >= requestedStart
```

That is what allows two non-overlapping bookings of the same unit.

## Stripe

```bash
stripe listen --forward-to localhost:5000/api/payments/webhook
```

Copy the printed `whsec_…` into `STRIPE_WEBHOOK_SECRET`. In production, register
the deployed URL in the Stripe dashboard.

The success page also calls `GET /api/payments/verify`, because locally the
browser usually lands before the webhook fires. Both paths upsert on the unique
`stripeSessionId`, so a Stripe retry cannot double-record a payment.

**Currency.** Stripe does not settle BDT, so prices are stored and charged in
USD (`CURRENCY` in `src/constants.ts`). Changing the display currency without
changing the Stripe currency will produce a mismatch at checkout.

## Demo data

```bash
npm run seed:admin   # admin@gadgetgo.dev / Admin123 + featured testimonials
npm run seed:demo    # owner@gadgetgo.dev  / Owner123 + eight approved listings
```

Both scripts are idempotent. Override the credentials with `ADMIN_EMAIL` /
`ADMIN_PASSWORD` and `OWNER_EMAIL` / `OWNER_PASSWORD` before running them. The
client registers customers normally, so no customer seed is needed.

## Deployment

The API can run on Render, Railway, Fly, or Vercel with MongoDB Atlas. On
serverless hosts, the API connects to MongoDB on demand and reuses the
connection within a warm instance. Configure Atlas Network Access for the
backend host's outbound IPs; avoid `0.0.0.0/0` in production.

Set `NODE_ENV=production` so cookies switch to `SameSite=None; Secure` —
without that, the Vercel frontend loses the session on every cross-site request.
After deploying, verify the whole chain with
`SMOKE_BASE_URL=https://your-app.vercel.app npm run smoke`.
