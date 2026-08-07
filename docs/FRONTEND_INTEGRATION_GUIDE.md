# Frontend Integration Guide

This document describes the **currently implemented** backend exactly as it exists in this repository (`rss-angular-shopfront-backend`) today. It is written for the Angular frontend team (`rss-angular-shopfront-frontend`) to replace the existing CommerceTools integration with this custom backend.

Every endpoint, field, validation rule, and error code listed here was verified directly against the backend source code (`src/`), its test suite (`tests/`), and the generated OpenAPI document — not inferred or assumed. Nothing in this document describes planned or future functionality; deferred/unimplemented items are explicitly called out in §11.

Source of truth precedence for this backend: `docs/API_CONTRACT.md` → `docs/DATABASE_SCHEMA.md` → actual source code. This guide is a **derived, implementation-accurate summary** for frontend consumption — if anything here ever appears to conflict with `docs/API_CONTRACT.md`, that document (and the code) wins.

---

## 1. Backend overview

- **Technology stack**: Node.js, TypeScript, Express 5, PostgreSQL, Prisma 6.x, Zod, JWT (`jsonwebtoken`), bcrypt, Vitest/Supertest, `@asteasolutions/zod-to-openapi`, `swagger-ui-express`.
- **Local backend URL**: `http://localhost:3000`
- **API base URL**: `http://localhost:3000/api/v1`
- **Swagger UI**: `http://localhost:3000/api-docs`
- **OpenAPI JSON**: `http://localhost:3000/openapi.json`
- **Health-check URL**: `http://localhost:3000/health` — returns `{"status":"ok"}`, no auth, outside the `/api/v1` surface.
- **Local PostgreSQL dependency**: required. The backend does not run without a reachable PostgreSQL instance (`DATABASE_URL`). No bundled/managed Postgres startup is included in this repo (no Docker Compose file exists here) — you must have PostgreSQL installed and running yourself.
- **Current deployment status**: **local development only.** Nothing is deployed anywhere.
- **Production deployment (Railway) is intentionally deferred** until this frontend integration is complete and verified locally.

---

## 2. Local development setup

**Install dependencies:**
```
npm install
```

**Required environment variables** (create a `.env` file at the repo root — see `.env.example` for the placeholder template):

| Variable | Required | Default | Notes |
|---|---|---|---|
| `NODE_ENV` | no | `development` | `development` \| `production` \| `test` |
| `PORT` | no | `3000` | Backend listens on this port |
| `CORS_ORIGIN` | no | `http://localhost:4200` | Must match the Angular dev server's origin exactly |
| `DATABASE_URL` | **yes** | — | e.g. `postgresql://user:password@localhost:5432/dbname` |
| `JWT_SECRET` | **yes** | — | Min 16 characters; the backend refuses to start without this |
| `JWT_EXPIRES_IN` | no | `1h` | Passed to `jsonwebtoken`'s `expiresIn` option |

The `CORS_ORIGIN` default already matches Angular's default dev port (`4200`) — no change needed for standard local Angular dev.

**Start PostgreSQL**: not automated by this repo. Ensure a PostgreSQL server is running and reachable at whatever `DATABASE_URL` you configure (locally installed Postgres, an existing dev instance, etc.).

**Run Prisma migrations:**
```
npm run db:generate
npm run db:migrate
```
(`db:migrate` runs `prisma migrate dev`, applying the 3 existing migrations to your database.)

**Seed the database**: `npm run db:seed` runs `prisma/seed.ts`, which upserts 6 categories and 20 products (by their unique `key`, so re-running it is safe and never creates duplicates) — enough realistic data to exercise the product/category endpoints locally. It refuses to run when `NODE_ENV=production`. The auth/profile/address flows still work with zero seed data, since they create their own rows.

**Start the backend:**
```
npm run dev
```
(watches and auto-reloads; `npm run build && npm start` for a compiled run.)

**Expected local ports:**
- Backend: `3000`
- Angular (assumed): `4200`
- PostgreSQL (assumed, per `.env.example`): `5432`

**Verify the backend is working:**
```
curl http://localhost:3000/health
```
Expect `{"status":"ok"}`. Then check `http://localhost:3000/api-docs` in a browser for the interactive API explorer.

---

## 3. Complete endpoint inventory

All paths below are relative to the API base URL `http://localhost:3000/api/v1` unless marked otherwise. The standard error shape (§6) applies to every non-2xx response; only endpoint-specific error codes are called out per endpoint below.

### Authentication

#### Register
- **Method / URL**: `POST /api/v1/auth/register`
- **Purpose**: create a new customer account plus its shipping (and optionally distinct billing) address, in one atomic operation.
- **Auth required**: No.
- **Headers**: `Content-Type: application/json`
- **Path params**: none. **Query params**: none.
- **Request body**:
  ```json
  {
    "email": "ada@example.com",
    "password": "Password123",
    "firstName": "Ada",
    "lastName": "Lovelace",
    "dateOfBirth": "1990-05-14",
    "country": "GE",
    "street": "Rustaveli Ave 1",
    "city": "Tbilisi",
    "postalCode": "0108",
    "useSameAddressForBilling": true
  }
  ```
  If `useSameAddressForBilling` is `false`, also required: `billingCountry`, `billingStreet`, `billingCity`, `billingPostalCode` (same shapes as the shipping fields).
- **Validation rules**:
  - `email`: valid email format, normalized (`trim().toLowerCase()`), must be unique.
  - `password`: min 8 characters, must contain at least one letter and one digit.
  - `firstName`, `lastName`, `street`, `city`, `postalCode`, `billingStreet`, `billingCity`, `billingPostalCode`: non-empty strings (trimmed).
  - `dateOfBirth`: must parse as a valid date and be in the past.
  - `country` / `billingCountry`: one of `"GE"`, `"US"`, `"DE"`.
  - `postalCode` format depends on `country` (and `billingPostalCode` on `billingCountry`): `GE` → exactly 4 digits; `US` → 5 digits or ZIP+4 (`12345` or `12345-6789`); `DE` → exactly 5 digits.
- **Success**: `201 Created`, body = `UserResponse` (see §5 `User`).
- **Errors**: `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_EXISTS`.

#### Login
- **Method / URL**: `POST /api/v1/auth/login`
- **Purpose**: authenticate and receive a JWT access token.
- **Auth required**: No.
- **Request body**: `{ "email": "ada@example.com", "password": "Password123" }`
- **Validation**: `email` valid format; `password` non-empty.
- **Success**: `200 OK`
  ```json
  {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": { "id": "uuid", "email": "ada@example.com", "firstName": "Ada", "lastName": "Lovelace" }
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS` (identical response whether the email is unknown or the password is wrong — deliberate, do not build UI that assumes these are distinguishable).

#### Logout
- **Method / URL**: `POST /api/v1/auth/logout`
- **Purpose**: stateless session end — see §4 for the full behavioral explanation.
- **Auth required**: Yes.
- **Headers**: `Authorization: Bearer <token>`
- **Request body**: none.
- **Success**: `204 No Content` — empty body.
- **Errors**: `401 UNAUTHORIZED` (missing/malformed/expired/invalid token).

---

### Users / Profile

#### Get current user
- **Method / URL**: `GET /api/v1/users/me`
- **Auth required**: Yes.
- **Success**: `200 OK`, body = `UserResponse` (includes `addresses`, `defaultShippingAddressId`, `defaultBillingAddressId`).
- **Errors**: `401 UNAUTHORIZED`.

#### Update current user
- **Method / URL**: `PATCH /api/v1/users/me`
- **Auth required**: Yes.
- **Request body**: `{ "firstName": "Grace", "lastName": "Hopper", "email": "grace@example.com", "dateOfBirth": "1985-01-01" }` — **all four fields required** (not partial-patch semantics despite the HTTP verb).
- **Validation**: same rules as register's `firstName`/`lastName`/`email`/`dateOfBirth`; email uniqueness re-checked (excluding the caller's own current row).
- **Success**: `200 OK`, body = `UserResponse`.
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `409 EMAIL_ALREADY_EXISTS`.

#### Change password
- **Method / URL**: `PATCH /api/v1/users/me/password`
- **Auth required**: Yes.
- **Request body**: `{ "currentPassword": "Password123", "newPassword": "NewPassword456" }`
- **Validation**: `currentPassword` non-empty; `newPassword` min 8 chars, letter + digit.
- **Success**: `200 OK`, body = `UserResponse` (password itself is never returned, obviously).
- **Errors**: `400 VALIDATION_ERROR` (weak new password), `400 INVALID_CURRENT_PASSWORD` (wrong current password — note: **400, not 401**, specifically so the frontend doesn't mistake it for session expiry), `401 UNAUTHORIZED` (missing/bad token).

---

### User addresses

All five endpoints require auth and are scoped to the caller's own addresses. Every one of them returns the **same response shape** — an `AddressSummaryResponse` containing the caller's full current address list plus both default ids — not just the single address touched. This lets the frontend refresh its whole address view from any one mutation's response without a second round trip.

#### Create address
- **Method / URL**: `POST /api/v1/users/me/addresses`
- **Request body**: `{ "streetName": "1600 Amphitheatre Pkwy", "city": "Mountain View", "country": "US", "postalCode": "94043" }`
- **Validation**: all fields required; `postalCode` format validated against `country` (same rules as registration). New addresses are **not** automatically made a default.
- **Success**: `201 Created`, body = `AddressSummaryResponse`.
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.

#### Update address
- **Method / URL**: `PATCH /api/v1/users/me/addresses/:addressId`
- **Path param**: `addressId` (UUID).
- **Request body**: same shape as create.
- **Success**: `200 OK`, body = `AddressSummaryResponse`.
- **Errors**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 NOT_FOUND`.

#### Delete address
- **Method / URL**: `DELETE /api/v1/users/me/addresses/:addressId`
- **Path param**: `addressId` (UUID). No body.
- **Success**: `200 OK` (**not 204** — deliberately returns the refreshed `AddressSummaryResponse** body). If the deleted address was a default (shipping and/or billing), the corresponding `default*AddressId` field becomes `null` in the response — **no other address is automatically promoted to default.**
- **Errors**: `401 UNAUTHORIZED`, `404 NOT_FOUND`.

#### Set default shipping address
- **Method / URL**: `PATCH /api/v1/users/me/addresses/:addressId/default-shipping`
- **Path param**: `addressId` (UUID). No body.
- **Success**: `200 OK`, body = `AddressSummaryResponse` with `defaultShippingAddressId` now equal to `addressId`.
- **Errors**: `401 UNAUTHORIZED`, `404 NOT_FOUND`.

#### Set default billing address
- **Method / URL**: `PATCH /api/v1/users/me/addresses/:addressId/default-billing`
- Identical pattern to default-shipping, for `defaultBillingAddressId`.
- **Errors**: `401 UNAUTHORIZED`, `404 NOT_FOUND`.

> **Ownership behavior (all five endpoints)**: if `addressId` doesn't exist **or** belongs to a different user, the backend returns a uniform `404 NOT_FOUND` in both cases. It never returns `403`, and it never reveals which of the two situations occurred. Do not build frontend logic that tries to distinguish "not yours" from "doesn't exist."

---

### Categories

#### Get categories
- **Method / URL**: `GET /api/v1/categories`
- **Auth required**: No.
- **Query params**: none — this endpoint has no filtering/pagination.
- **Success**: `200 OK`, body = `Category[]` (a bare array, not wrapped in an envelope):
  ```json
  [{ "id": "uuid", "key": "tableware", "name": "Tableware", "imageUrl": null }]
  ```
- **Errors**: `500` only (no documented client-error case).

---

### Products

There is **one** list endpoint that handles listing, search, category filtering, and pagination together — not separate endpoints. There is **one** detail endpoint.

#### Get product list (also handles search, category filtering, pagination)
- **Method / URL**: `GET /api/v1/products`
- **Auth required**: No.
- **Query parameters** (all optional):

  | Param | Type | Default | Notes |
  |---|---|---|---|
  | `search` | string | — | Case-insensitive free-text match against product `name` **or** `description`. |
  | `categoryId` | string (UUID) | — | Filters to products in that category. Must be a valid UUID or the request is rejected with `400`. |
  | `limit` | integer | `50` | `0`–`100` inclusive. |
  | `offset` | integer | `0` | ≥ `0`. |

- **Validation**: malformed `categoryId` (not a UUID), non-numeric `limit`/`offset`, `limit` > `100`, or negative `offset` all → `400 VALIDATION_ERROR`.
- **Success**: `200 OK`
  ```json
  {
    "items": [ /* Product[] — see §5 */ ],
    "meta": { "total": 42, "limit": 50, "offset": 0 }
  }
  ```
- **Errors**: `400 VALIDATION_ERROR`.

#### Get product details by key
- **Method / URL**: `GET /api/v1/products/:key`
- **Path param**: `key` — the product's stable slug (**not** a UUID — this is the same identifier used in existing product URLs).
- **Auth required**: No.
- **Success**: `200 OK`, body = a single `Product` (identical shape to a list item — there is no separate lightweight/detail DTO).
- **Errors**: `404 NOT_FOUND` if no product has that key.

---

## 4. Authentication integration guide

- **JWT login flow**: `POST /auth/login` (or `/auth/register` immediately followed by `/auth/login`, since register does not itself return a token) returns `{ accessToken, user }`. Store `accessToken` client-side (this contract doesn't mandate a storage mechanism — the current Angular app already uses `localStorage` for the CommerceTools token; continuing to use `localStorage` for the JWT is a reasonable continuation, not a requirement of this backend).
- **Authorization header format**: `Authorization: Bearer <accessToken>` — exact scheme, case-sensitive `Bearer` prefix with one space.
- **Token expiry**: **1 hour** by default (server-configured via `JWT_EXPIRES_IN`, currently `1h`). There is **no refresh token** — when the token expires, the user must log in again. Do not build a silent-refresh flow; none exists server-side.
- **Logout behavior — this is stateless.** `POST /auth/logout` does not invalidate the token server-side in any way (no denylist, no session store). A token that was valid before a logout call remains cryptographically valid until it naturally expires. **The frontend is entirely responsible for ending the session** by deleting its locally stored token after calling logout (or even without calling it — the endpoint's only real purpose is to give the frontend a definitive 401-vs-204 signal about whether the token was still valid at that moment).
- **What the frontend must do after logout**: remove the stored `accessToken` (and any cached user/profile state) immediately, regardless of the logout call's outcome, and navigate to a logged-out state (e.g. the login page).
- **Missing/invalid/expired token behavior**: every protected endpoint returns `401 UNAUTHORIZED` with the standard error shape (§6) — the same code for all three cases (missing header, malformed/garbage token, and expired token). The frontend cannot and should not try to distinguish these.
- **Routes requiring authentication**: everything under `/users/me*` (profile + all 5 address endpoints) and `POST /auth/logout`. Everything else (`register`, `login`, `GET /products*`, `GET /categories`) is public.
- **Recommended Angular interceptor behavior**: attach `Authorization: Bearer <token>` to every outgoing request when a token is present in storage; don't attach it when absent (public endpoints work fine either way, but there's no reason to send a token they don't need).
- **Recommended 401 handling**: on any `401` response (from any endpoint, not just logout), clear the stored token/profile state and redirect to login — a `401` at any point means the current session is no longer valid, full stop; there's no recovery path (no refresh token) other than re-authenticating.

---

## 5. Frontend data models

These interfaces match the backend's actual request/response shapes exactly — verified against `src/modules/*/*.schema.ts`, `src/shared/dto/user.dto.ts`, `src/modules/*/*.types.ts`, and the generated OpenAPI schemas (which are drift-tested against live responses in this backend's own test suite).

```typescript
// --- Auth ---

interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string; // ISO date, e.g. "1990-05-14"
  country: 'GE' | 'US' | 'DE';
  street: string;
  city: string;
  postalCode: string;
  useSameAddressForBilling: boolean;
  billingCountry?: 'GE' | 'US' | 'DE';
  billingStreet?: string;
  billingCity?: string;
  billingPostalCode?: string;
}

interface LoginRequest {
  email: string;
  password: string;
}

interface AuthResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
  };
}

// --- User / Profile ---

interface User {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null; // ISO date, date-only (e.g. "1990-05-14")
  addresses: Address[];
  defaultShippingAddressId: string | null;
  defaultBillingAddressId: string | null;
}

interface UpdateProfileRequest {
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: string;
}

interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// --- Addresses ---

interface Address {
  id: string;
  streetName: string;
  city: string;
  country: string;
  postalCode: string;
}

// Used for BOTH create and update — identical shape on the backend.
interface CreateAddressRequest {
  streetName: string;
  city: string;
  country: 'GE' | 'US' | 'DE';
  postalCode: string;
}
type UpdateAddressRequest = CreateAddressRequest;

// Returned by all 5 address endpoints (create/update/delete/set-default-shipping/set-default-billing)
interface AddressSummaryResponse {
  addresses: Address[];
  defaultShippingAddressId: string | null;
  defaultBillingAddressId: string | null;
}

// --- Categories ---

interface Category {
  id: string;
  key: string | null;
  name: string;
  imageUrl: string | null;
}

// --- Products ---
// NOTE: the backend uses ONE shape for both list items and single-product detail.

interface Product {
  id: string; // this is the product's stable "key" slug, not an internal UUID
  name: string;
  price: number; // decimal major units, e.g. 24.99
  description: string | null;
  categoryId: string | null;
  image: string | null;
  detailedImage: string | null;
  createdAt: string; // ISO datetime
  lastModifiedAt: string; // ISO datetime
}

interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
}

interface ProductListResponse {
  items: Product[];
  meta: PaginationMeta;
}

// --- Errors ---

interface ApiErrorDetail {
  field: string;
  message: string;
}

interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details: ApiErrorDetail[];
  };
}
```

---

## 6. Error-handling contract

**Standard error response structure** (every non-2xx response, no exceptions):
```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable message",
    "details": []
  }
}
```

**Error codes actually returned by this backend today:**

| Code | HTTP status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Any request body/query fails Zod validation. `details` is populated with one `{field, message}` per failing field. |
| `INVALID_CREDENTIALS` | 401 | Login with unknown email or wrong password — identical response for both. |
| `INVALID_CURRENT_PASSWORD` | 400 | Password change with the wrong current password. Deliberately `400`, not `401`. |
| `UNAUTHORIZED` | 401 | Missing, malformed, or expired/invalid JWT on any protected route. |
| `EMAIL_ALREADY_EXISTS` | 409 | Register, or profile update, with an email already used by another account. |
| `NOT_FOUND` | 404 | Unknown product `key`, or an `addressId` that doesn't exist / isn't owned by the caller (uniform — see §3's address ownership note). |
| `INTERNAL_SERVER_ERROR` | 500 | Unhandled server error. No stack trace or internal detail is ever included. |

**Validation error format**: `details: [{ "field": "email", "message": "Invalid email address" }, ...]` — field names match the request body's own field names (including nested billing fields like `billingPostalCode`). Suitable for direct field-level form error mapping.

**Authentication errors**: always `UNAUTHORIZED`/401 for token problems; always `INVALID_CREDENTIALS`/401 for login problems. Never distinguish sub-reasons in the response — don't build UI copy that tries to say "wrong password" vs "no such account," the backend won't tell you which.

**Ownership/not-found behavior**: see the address ownership note in §3 — always `404`, never `403`, and never distinguishable.

**Duplicate-email behavior**: `409 EMAIL_ALREADY_EXISTS`, generic message, no `details` needed (it's not a field-validation failure, it's a conflict).

**Invalid password behavior**: two distinct cases with two distinct codes — weak new password during a password change is `VALIDATION_ERROR`/400; wrong *current* password during a password change is `INVALID_CURRENT_PASSWORD`/400. Both are 400, so status code alone won't tell you which — check `error.code`.

**Product/category errors**: products → `404 NOT_FOUND` for an unknown key, `400 VALIDATION_ERROR` for bad list query params. Categories → no documented client-error case (list-only, no params).

**How Angular should display/map these**: recommend a central mapping from `error.code` → user-facing message/behavior (§8's "central API error handling"), with `VALIDATION_ERROR`'s `details` array driving per-field form errors specifically, and every other code driving a single generic message (toast/banner) — there's no need for per-code custom UI beyond `VALIDATION_ERROR` and the auth-expiry redirect on `UNAUTHORIZED`.

---

## 7. CommerceTools replacement mapping

Built from `docs/API_CONTRACT.md` §11's already-researched frontend evidence (the file paths below are cited there, not invented here) plus this backend's actual implemented endpoints.

| Frontend responsibility | Existing CommerceTools integration to replace | New backend endpoint | Recommended Angular service |
|---|---|---|---|
| Public/anonymous token handling | `PublicTokenService` (`public-token.ts`), CT `client_credentials` flow | *(none — removed entirely)* | — (delete this service) |
| Token storage | `Token` (`token.ts`) storing public + customer tokens | *(customer token only)* | `AuthService` / token storage helper |
| HTTP token attachment | `auth-interceptor.ts` (public/customer token branching, public-token refresh-on-401) | Attach `Authorization: Bearer <jwt>` when present; clear+redirect on 401 | `AuthInterceptor` |
| Login | `Auth.login()` (`auth.ts`) — CT OAuth password grant | `POST /auth/login` | `AuthService` |
| Registration | `Auth.register()` (`auth.ts`) — CT `POST /customers` | `POST /auth/register` | `AuthService` |
| Logout | `Auth.logout()` (`auth.ts`) — local-only today, no CT call | `POST /auth/logout` (new — frontend must now actually call this, then clear local state) | `AuthService` |
| Get profile | `Auth.getMyProfile()` (`auth.ts`) — CT `GET /me` | `GET /users/me` | `UserService` |
| Update profile | `Auth.updateMyProfile()` (`auth.ts`) — CT actions-array `POST /me` | `PATCH /users/me` | `UserService` |
| Change password | `Auth.changePassword()` (`auth.ts`) — CT `POST /me/password` | `PATCH /users/me/password` | `UserService` |
| Add/update/delete address, set defaults | `Auth.addAddress`/`updateAddress`/`deleteAddress`/`setDefaultShippingAddress`/`setDefaultBillingAddress` (`auth.ts`) — CT actions-array `POST /me` | `POST`/`PATCH`/`DELETE /users/me/addresses[...]` | `AddressService` |
| Category listing | `CategoryService.fetchCategories()` (`category.service.ts`) — CT `GET /categories` | `GET /categories` | `CategoryService` |
| Product listing | `ProductService.fetchAllProducts()` (`product.service.ts`) — CT `GET /product-projections` | `GET /products` | `ProductService` |
| Product details | `ProductService.fetchProductByKey()` (`product.service.ts`) — CT `GET /product-projections/key={key}` | `GET /products/:key` | `ProductService` |
| Product-to-frontend mapping | `adaptCtToProduct()` (`product.adapter.ts`) | *(none needed — response already matches the frontend's internal `Product` shape)* | — (delete this adapter) |
| Search | `SearchService.fetchFoundProducts()` (`search.service.ts`) — CT `GET /product-projections/search` | `GET /products?search=...` | `ProductService` (or existing `SearchService`, if the Angular repo keeps it as a thin wrapper — to be decided when that repo is inspected) |
| Category filtering | `FilteringService.filterByCategory()` (`filtering.service.ts`) — purely client-side over the full fetched catalog today | `GET /products?categoryId=...` available server-side now, but **not required** — client-side filtering over `GET /products`'s results remains a valid choice | `ProductService` / `FilteringService` |
| Pagination | Client-side only today (`catalog.ts`'s `currentPage`/`itemsPerPage`) | `GET /products?limit=&offset=` available server-side now, but **not required** — `meta.total` is provided if you choose to switch to server-side paging | `ProductService` |

Beyond these table rows, no other Angular file paths are asserted — the Angular repository itself will be inspected separately to confirm current structure before any implementation.

---

## 8. Recommended Angular API structure

(Proposal only — no implementation code.)

- **`ApiConfig` / environment configuration**: a single `apiBaseUrl` value (`http://localhost:3000/api/v1` for local dev), read from Angular's environment files, used by every service below — avoids hardcoding the base URL per service.
- **`AuthService`**: `register()`, `login()`, `logout()`, plus token storage read/write (or delegates storage to a small dedicated token helper, mirroring the existing `Token` service's shape minus the removed public-token methods).
- **`UserService`**: `getProfile()`, `updateProfile()`, `changePassword()`.
- **`AddressService`**: `createAddress()`, `updateAddress()`, `deleteAddress()`, `setDefaultShipping()`, `setDefaultBilling()` — all returning the same `AddressSummaryResponse` shape, so the caller can refresh its whole address view uniformly regardless of which mutation ran.
- **`CategoryService`**: `getCategories()`.
- **`ProductService`**: `getProducts(params?: { search?; categoryId?; limit?; offset? })`, `getProductByKey(key)`.
- **`AuthInterceptor`**: attaches the bearer token when present; on any `401`, clears stored auth state and redirects to login (§4).
- **`AuthGuard`**: route guard checking for a stored token before allowing navigation to profile/address routes — client-side convenience only, the real enforcement is always server-side.
- **API DTO vs. frontend model separation**: because these backend DTOs were deliberately designed to already match the frontend's pre-existing internal shapes (per `docs/API_CONTRACT.md`'s own stated design intent — no more `masterVariant`/localized-name-wrapper/`results`-envelope translation needed), a heavy adapter layer like the old `product.adapter.ts` is not needed. Keep the interfaces in §5 as the single source of truth for both "wire" and "view" model — introduce a separate view-model layer only if/when a specific screen genuinely needs derived fields the API doesn't provide (the existing `discountPrice`/`getOldPrice()` client-side-only field is one such case already known to exist).
- **Central API error handling**: one shared place (either the interceptor itself or a dedicated error-mapping service invoked by it) that parses `ApiErrorResponse.error.code` and either (a) attaches `details` to reactive form controls for `VALIDATION_ERROR`, (b) triggers the logout-and-redirect flow for `UNAUTHORIZED`, or (c) surfaces a generic message for everything else — per §6.

---

## 9. Suggested frontend integration order

1. **Environment configuration** — add `apiBaseUrl` to Angular environment files.
2. **Shared HTTP layer** — `AuthInterceptor` + central error handling, before any real feature work depends on it.
3. **Authentication** — register, login, logout, token storage; this unblocks everything else that requires a bearer token.
4. **Profile** — get/update profile, change password.
5. **Addresses** — CRUD + set-default-shipping/billing (depends on auth being solid, since every address call is protected).
6. **Categories** — independent of auth, can be done in parallel with steps 3–5 if useful.
7. **Product list** — depends on categories only if you want category-filter UI wired up; otherwise independent.
8. **Product details**.
9. **Search / filtering / pagination** — extends the product list work; decide server-side vs. client-side per §7's notes before implementing.
10. **CommerceTools cleanup** — remove `PublicTokenService`, `product.adapter.ts`, CT-shaped interfaces, `customerVersion`/`version` plumbing throughout `ProfilePage` (all specifically named in `docs/API_CONTRACT.md` §11).
11. **Full local end-to-end testing** — §10's checklist, run against the real local backend.

---

## 10. Local integration checklist

**Environment running:**
- [ ] PostgreSQL running locally, migrations applied (`npm run db:migrate` in the backend repo)
- [ ] Backend running on `http://localhost:3000` (`npm run dev`), `GET /health` returns `{"status":"ok"}`
- [ ] Angular frontend running on `http://localhost:4200`
- [ ] `CORS_ORIGIN` in the backend's `.env` matches the Angular dev server's actual origin

**Verification scenarios:**
- [ ] Register a new account → `201`, correct `UserResponse` shape
- [ ] Login with that account → `200`, `accessToken` present and usable
- [ ] Logout → `204`, frontend clears its stored token
- [ ] Token persistence across a page reload (if the frontend intends to keep sessions across reloads)
- [ ] `GET /users/me` with the stored token → `200` with the expected profile
- [ ] Update profile (name/email/DOB) → reflected on next `GET /users/me`
- [ ] Change password → old password stops working, new password logs in successfully
- [ ] Create, update, delete an address; verify the address list UI updates from each response
- [ ] Set default shipping, set default billing; verify both ids update correctly and independently
- [ ] Delete the current default address; verify the corresponding default id becomes empty in the UI (no auto-promotion)
- [ ] Categories load and render
- [ ] Product list loads and renders
- [ ] Product details page loads by key
- [ ] Search returns filtered results
- [ ] Category filtering works (whichever approach — client- or server-side — is chosen)
- [ ] Pagination works (whichever approach is chosen)
- [ ] An invalid/expired token triggers the app's logout-and-redirect flow, not a silent failure
- [ ] Backend unavailable (stop the backend process) — frontend shows a reasonable error state, not a blank screen or unhandled exception
- [ ] Empty states (no addresses yet, no products matching a search) render sensibly rather than erroring

---

## 11. Known limitations and deferred work

- **Railway deployment is deferred** — nothing is deployed; this is local-only.
- **Production environment variables are not configured** anywhere.
- **No dedicated `prisma migrate deploy` npm script exists** — CI applies migrations directly with `npx prisma migrate deploy` (see `.github/workflows/ci.yml`); only the dev-oriented `db:migrate` (`prisma migrate dev`) is exposed as an npm script today.
- **Monitoring/observability is deferred** — no error tracking or uptime monitoring; server-side logging is currently `console.error`-only (no structured/leveled logging with request-correlation IDs).

**None of the above block local Angular integration.** They are production-deployment and observability concerns only — not gaps in the API itself. Rate limiting (`/auth/login`, `/auth/register`), Helmet security headers, and a GitHub Actions CI pipeline (typecheck/lint/format/test on every push and pull request — `.github/workflows/ci.yml`) are all already implemented. Every functional API endpoint documented in §3 is fully implemented, covered by the project's automated integration test suite (`npm test`), and stable for local development against.

---

## 12. Frontend handoff summary

> **Backend repository**: `rss-angular-shopfront-backend` (custom Node.js/Express/Prisma/PostgreSQL backend replacing CommerceTools).
> **API base URL (local dev)**: `http://localhost:3000/api/v1`. Swagger UI: `http://localhost:3000/api-docs`.
> **Implemented modules**: Authentication (register/login/logout), Users/Profile (get/update/change password), Addresses (create/update/delete/set-default-shipping/set-default-billing), Categories (list), Products (list with search/category-filter/pagination, detail-by-key). 14 endpoints total, all implemented, tested, and documented.
> **Authentication approach**: stateless JWT, `Authorization: Bearer <token>` header, 1-hour expiry, no refresh token, logout is a client-side-only concern (server does not invalidate tokens).
> **Main frontend migration goal**: replace the existing CommerceTools integration in this Angular app with calls to the above backend, preserving existing UI/routes/behavior as closely as possible (per `docs/API_CONTRACT.md` §11's detailed file-by-file migration map).
> **Deployment status**: local development only — production (Railway) deployment is intentionally deferred until this integration is complete.
> **Full integration guide**: `docs/FRONTEND_INTEGRATION_GUIDE.md` in the backend repository (this document) — contains the complete endpoint inventory, TypeScript data models, error contract, and a suggested integration order.
