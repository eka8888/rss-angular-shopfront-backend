# API Contract

## 1. Purpose

This API replaces the CommerceTools integration currently used by the Angular frontend in this repository (`rss-angular-shopfront-frontend`). It covers only the functionality that is **actually implemented today** against CommerceTools:

- Customer registration, login, logout
- Customer profile read/update, password change
- Customer address CRUD and default-address selection
- Product listing, single-product lookup, and text search
- Category listing

It intentionally does **not** cover cart, promo codes, checkout, or orders, because those flows are already implemented entirely client-side (`localStorage` + static JSON) and are not backed by CommerceTools today. See §12 (Out of Scope).

This document is planning-level only. No backend code exists yet, and no Angular source file has been modified to produce it.

---

## 2. Base URL

Development:
```
http://localhost:3000/api/v1
```

Production:
```
https://<backend-domain>/api/v1
```

`<backend-domain>` is a placeholder — the real production host is an **open question** (see §13). It will replace `environment.apiUrl` / `environment.authUrl` in `src/environments/environment.ts`.

---

## 3. General Conventions

- **Format**: JSON request and response bodies for all endpoints.
- **Casing**: `camelCase` for all field names (matches the existing frontend `Product`, `CustomerProfile`, etc. interfaces — no CommerceTools `snake_case`/mixed conventions carried over).
- **Dates**: ISO 8601 strings (`"2026-07-27T10:00:00.000Z"`), matching what the frontend already receives from CommerceTools (`CtProduct.createdAt` / `lastModifiedAt` are ISO strings consumed directly by `new Date(...)` in `src/app/shared/services/product.service.ts:23`).
- **Auth**: JWT Bearer token in the `Authorization: Bearer <token>` header for protected endpoints. There is no separate "public/anonymous" token concept (see §12 — the CommerceTools public-token flow is dropped).
- **Content-Type**: `application/json` for all requests with a body.
- **Errors**: a single, consistent shape for every 4xx/5xx response:

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable message",
    "details": []
  }
}
```

  - `code`: a stable, machine-readable string (e.g. `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `NOT_FOUND`, `EMAIL_ALREADY_EXISTS`, `UNAUTHORIZED`, `FORBIDDEN`).
  - `message`: safe to show to a user or log; must not leak stack traces or secrets.
  - `details`: optional array of field-level validation issues, e.g. `[{ "field": "email", "message": "Email is already registered" }]`. Empty array when not applicable.

  This directly maps onto the frontend's existing `ApiError` shape (`src/app/core/interceptors/auth-interceptor.ts:17-21`, `createApiError()` at lines 181-218), which already normalizes HTTP errors into `{ message, status, originalError }`. The interceptor will need to read `error.error.message` from this new shape instead of CommerceTools' `error.error?.message` (currently read at `auth-interceptor.ts:193`).

- **Pagination**: query params `limit` (default `50`, max `100`) and `offset` (default `0`) on list endpoints. Response includes a `meta` object (see §6). This mirrors the current CommerceTools call pattern (`?limit=50`, no offset ever sent) without expanding scope — see the "current usage" note in §6 for why this is optional today.
- **Search**: a single `search` query parameter carrying free text, applied to product name/description. See §8 for the endpoint-shape decision.
- **HTTP status codes**:
  - `200 OK` — successful GET/PATCH
  - `201 Created` — successful POST that creates a resource (register, add address)
  - `204 No Content` — successful DELETE
  - `400 Bad Request` — validation error
  - `401 Unauthorized` — missing/invalid/expired token, or bad login credentials
  - `403 Forbidden` — authenticated but not permitted (e.g. address belongs to another user)
  - `404 Not Found` — resource does not exist
  - `409 Conflict` — unique-constraint violation (e.g. email already registered)
  - `429 Too Many Requests` — rate limit exceeded on `/auth/login` or `/auth/register` (see §4's Rate Limiting note)
  - `500 Internal Server Error` — unhandled server error

---

## 4. Authentication Endpoints

### `POST /auth/register`

- **Purpose**: create a new customer account. Replaces the CommerceTools `POST {apiUrl}/{projectKey}/customers` call.
- **Frontend evidence**: `Auth.register()` — `src/app/core/services/auth.ts:92-152`; invoked from `RegisterPage.register()` — `src/app/features/auth/pages/register-page/register-page.ts:98-146`.
- **Auth required**: No.
- **Request body** (`RegisterRequest`, see §9): `email`, `password`, `firstName`, `lastName`, `dateOfBirth`, plus one shipping address (`country`, `street`, `city`, `postalCode`) and optionally a distinct billing address when `useSameAddressForBilling` is `false`.
- **Validation**:
  - `email`: required, valid email format, unique.
  - `password`: required, min length 8 (matches `APP_CONFIG.minPasswordLength` in `src/app/core/config/app-config.token.ts:6` and `register-page.ts:75`), must contain a letter and a number (matches `passwordStrengthValidator` — `src/app/shared/utils/password.validator.ts:3-14`).
  - `dateOfBirth`: required, valid date, must be in the past (matches `dateOfBirthValidator` — `src/app/shared/utils/profile.validator.ts:7-26`).
  - `firstName`, `lastName`, `street`, `city`, `country`, `postalCode`: required strings.
  - `postalCode`: format depends on `country` (Georgia: 4 digits; USA: 5 digits or ZIP+4; Germany: 5 digits) — matches `postalCodeValidator` — `src/app/shared/utils/profile.validator.ts:28-54`.
- **Success response**: `201 Created`, body: `UserResponse` (see §9). The frontend does not currently use the register response body directly — it immediately calls login (`register-page.ts:111-119`) — so the body only needs to be a valid `UserResponse`, not a token.
- **Error responses**: `400` (validation), `409` (`EMAIL_ALREADY_EXISTS`).
- **Angular files calling this**: `src/app/core/services/auth.ts` (`register`), `src/app/features/auth/pages/register-page/register-page.ts` (`register`).

### `POST /auth/login`

- **Purpose**: authenticate a customer and issue a JWT. Replaces CommerceTools `POST {authUrl}/oauth/{projectKey}/customers/token` (password grant).
- **Frontend evidence**: `Auth.login()` — `auth.ts:52-90`; called from `LoginPage.login()` — `src/app/features/auth/pages/login-page/login-page.ts:41-70` and `RegisterPage.register()` (auto-login after registration).
- **Auth required**: No.
- **Request body** (`LoginRequest`): `{ "email": string, "password": string }` — a simple JSON body, replacing the current `application/x-www-form-urlencoded` + Basic-Auth-header CommerceTools OAuth request (`auth.ts:55-71`).
- **Validation**: `email` required + valid format, `password` required.
- **Success response**: `200 OK`
  ```json
  {
    "accessToken": "jwt-token",
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe"
    }
  }
  ```
  This is a deliberate simplification of CommerceTools' `TokenResponse` (`access_token`, `expires_in`, `scope`, `token_type`, `refresh_token` — `src/app/core/models/auth.interface.ts:7-13`). No refresh token is issued (see §12).
- **Error responses**: `400` (validation), `401` (`INVALID_CREDENTIALS` — do not distinguish "email not found" from "wrong password", to avoid user enumeration).
- **Angular files calling this**: `auth.ts` (`login`), `login-page.ts`, `register-page.ts`.

### `POST /auth/logout`

- **Purpose**: server-side session/token invalidation hook. Today, `Auth.logout()` (`auth.ts:367-374`) only clears local state (`Token.clearCustomerToken()`, `AuthStore.clearCustomerToken()`) — there is **no** existing CommerceTools logout call.
- **Frontend evidence**: `ProfilePage.logout()` — `src/app/features/auth/pages/profile-page/profile-page.ts:359-362`; `Header.logout()` — `src/app/shared/components/header/header.ts:62-65`.
- **Auth required**: Yes (Bearer token).
- **Request body**: none.
- **Success response**: `204 No Content`.
- **Error responses**: `401` if no/invalid token.
- **Note**: because the current JWT design (§10) is a stateless, self-expiring token with no server-side session store or refresh token, this endpoint is a **no-op placeholder** for future revocation/denylisting. It preserves current frontend behavior (client just discards the token) while giving the backend a seam to add real invalidation later without another contract change. This is called out as an open decision in §13.
- **Angular files that would need to call this**: none today — `Auth.logout()` is currently synchronous and local-only. Wiring it to call `POST /auth/logout` is a **required frontend change** (see §11).

### `GET /users/me`

- **Purpose**: fetch the authenticated customer's profile. Replaces CommerceTools `GET {apiUrl}/{projectKey}/me`.
- **Frontend evidence**: `Auth.getMyProfile()` — `auth.ts:154-174`; called from `ProfilePage.loadProfile()` — `profile-page.ts:100-132`.
- **Auth required**: Yes.
- **Request body**: none.
- **Success response**: `200 OK`, body: `UserResponse` (see §9), including `addresses`, `defaultShippingAddressId`, `defaultBillingAddressId`.
- **Error responses**: `401` (missing/expired token).
- **Angular files calling this**: `auth.ts` (`getMyProfile`), `profile-page.ts`.

### `PATCH /users/me`

- **Purpose**: update first name, last name, email, date of birth. Replaces CommerceTools `POST {apiUrl}/{projectKey}/me` with `setFirstName`/`setLastName`/`changeEmail`/`setDateOfBirth` actions (`auth.ts:179-213`).
- **Frontend evidence**: `Auth.updateMyProfile()` — `auth.ts:176-213`; called from `ProfilePage.saveProfile()` — `profile-page.ts:134-164`.
- **Auth required**: Yes.
- **Request body** (`UpdateUserRequest`): `{ "firstName": string, "lastName": string, "email": string, "dateOfBirth": string }`. No `version` field (see design note below).
- **Validation**: same rules as registration for these fields; `email` uniqueness re-checked if changed.
- **Success response**: `200 OK`, body: `UserResponse`.
- **Error responses**: `400` (validation), `401`, `409` (`EMAIL_ALREADY_EXISTS`).
- **Angular files calling this**: `auth.ts` (`updateMyProfile`), `profile-page.ts` (`saveProfile`).

### `PATCH /users/me/password`

- **Purpose**: change the current customer's password. Replaces CommerceTools `POST {apiUrl}/{projectKey}/me/password` (`auth.ts:349-365`).
- **Frontend evidence**: `Auth.changePassword()` — `auth.ts:349-365`; called from `ProfilePage.changePassword()` — `profile-page.ts:165-217`.
- **Auth required**: Yes.
- **Request body** (`ChangePasswordRequest`): `{ "currentPassword": string, "newPassword": string }`. No `version` field (see design note below). `confirmPassword` is a client-only field (`profile-page.ts:174-181`) and is never sent to the API today, so it is not part of this DTO.
- **Validation**: `currentPassword` required; `newPassword` required, min length 8, letter+number (same `passwordStrengthValidator` rule).
- **Success response**: `200 OK`, body: `UserResponse` (frontend re-reads `profile.version` today at `profile-page.ts:195`; with `version` removed, the frontend change is to drop that line — see §11).
- **Error responses**: `400` (`current password is incorrect` is mapped by the frontend today at `profile-page.ts:207-208` from a `400` status — keep this convention: return `400` with `code: "INVALID_CURRENT_PASSWORD"` for a wrong current password, not `401`, to avoid the frontend interpreting it as session expiry).
- **Angular files calling this**: `auth.ts` (`changePassword`), `profile-page.ts` (`changePassword`).

> **Design note — dropping the CommerceTools `version` field for user endpoints.** CommerceTools uses optimistic-concurrency `version` numbers on every mutating customer call, and the frontend currently threads `customerVersion` through `ProfilePage` for exactly this reason (`profile-page.ts:49, 110, 154, 195`, etc.). Per this contract's MVP scope, the new backend does **not** implement optimistic concurrency — `PATCH /users/me` and `PATCH /users/me/password` simply apply the update. This is simpler and sufficient for a single-user-editing-own-profile flow with no concurrent-edit requirement evidenced in the repository. It **does** require removing all `version`/`customerVersion` plumbing from `auth.ts` and `profile-page.ts` (tracked in §11) — that removal is not performed by this document.

### Rate limiting

`POST /auth/register` and `POST /auth/login` share a single rate limit — 10 requests per 15-minute window per client — to blunt credential-stuffing and registration-abuse attempts. Exceeding it returns `429 Too Many Requests` with the standard error shape and `code: "RATE_LIMITED"`. Standard `RateLimit-*` response headers are included so a client can inspect its remaining budget. No other endpoint is rate-limited today. This is implemented in `src/middleware/rate-limit.ts` and applied in `src/modules/auth/auth.routes.ts`.

---

## 5. Address Endpoints

All address endpoints require authentication and operate only on addresses owned by the authenticated user.

### `POST /users/me/addresses`

- **Purpose**: add a new address. Replaces CommerceTools `POST {apiUrl}/{projectKey}/me` with an `addAddress` action (`auth.ts:215-247`).
- **Frontend evidence**: `Auth.addAddress()` — `auth.ts:215-247`; called from `ProfilePage.saveAddress()` — `profile-page.ts:227-265` (the "add" branch, when `editingAddressId` is null).
- **Request body** (`AddressRequest`): `{ "streetName": string, "city": string, "country": string, "postalCode": string }` — matches `AddressFormValue` exactly (`src/app/core/models/auth.interface.ts:67-72`). No CommerceTools `version` or `actions` wrapper.
- **Validation**: all fields required; `postalCode` format validated against `country` using the same rules as registration.
- **Response** (`AddressResponse`, `201 Created`): the created address plus the user's current `defaultShippingAddressId`/`defaultBillingAddressId` state, matching the shape `ProfilePage.applyUpdatedProfile()` expects (`profile-page.ts:364-375`) — i.e. this endpoint returns the same "address list summary" shape as `UserResponse.addresses` + the two default-id fields, not just the single new address, to avoid a second round-trip.
- **Authorization**: address is created under `req.user.id` (from the JWT) — the request body carries no `userId`.
- **Status codes**: `201`, `400` (validation), `401`.

### `PATCH /users/me/addresses/:addressId`

- **Purpose**: edit an existing address. Replaces CommerceTools `changeAddress` action (`auth.ts:249-283`).
- **Frontend evidence**: `Auth.updateAddress()` — `auth.ts:249-283`; called from `ProfilePage.saveAddress()` (the "edit" branch) and `ProfilePage.editAddress()` (`profile-page.ts:267-281`) for populating the form.
- **Request body** (`AddressRequest`): same shape as create.
- **Response**: `200 OK`, same shape as create response.
- **Validation**: same as create.
- **Authorization/ownership**: the server must verify `addressId` belongs to `req.user.id`; otherwise `404 NOT_FOUND` — resolved (§13): a uniform `404` is used for both "address does not exist" and "address belongs to another user," to avoid leaking existence of another user's address. No `403` is used for this case.
- **Status codes**: `200`, `400`, `401`, `404`.

### `DELETE /users/me/addresses/:addressId`

- **Purpose**: remove an address. Replaces CommerceTools `removeAddress` action (`auth.ts:285-303`).
- **Frontend evidence**: `Auth.deleteAddress()` — `auth.ts:285-303`; called from `ProfilePage.deleteAddress()` — `profile-page.ts:283-305`.
- **Request body**: none.
- **Response**: `200 OK` with updated `UserResponse`-shaped address summary (frontend calls `applyUpdatedProfile()` on the result — `profile-page.ts:294-295` — so the response must include the refreshed `addresses`/default-id fields, not an empty body). This repo's own convention favors `200` + body over a bare `204` here specifically because the frontend already depends on receiving the updated list.
- **Deleting the current default address — resolved**: if the deleted address was the default shipping and/or billing address, no replacement default is chosen automatically. `defaultShippingAddressId`/`defaultBillingAddressId` simply become `null` in the response until the user explicitly sets a new default via the endpoints below.
- **Authorization/ownership**: same as PATCH.
- **Status codes**: `200`, `401`, `404`.

### `PATCH /users/me/addresses/:addressId/default-shipping`

- **Purpose**: mark an address as the default shipping address. Replaces CommerceTools `setDefaultShippingAddress` action (`auth.ts:305-325`).
- **Frontend evidence**: `Auth.setDefaultShippingAddress()` — `auth.ts:305-325`; called from `ProfilePage.setDefaultShipping()` — `profile-page.ts:307-327`.
- **Request body**: none (the target address is identified by the path param; no CommerceTools `version` field is sent).
- **Response**: `200 OK`, updated `UserResponse`-shaped address summary.
- **Authorization/ownership**: same as PATCH above.
- **Status codes**: `200`, `401`, `404`.

### `PATCH /users/me/addresses/:addressId/default-billing`

- **Purpose**: mark an address as the default billing address. Replaces CommerceTools `setDefaultBillingAddress` action (`auth.ts:327-347`).
- **Frontend evidence**: `Auth.setDefaultBillingAddress()` — `auth.ts:327-347`; called from `ProfilePage.setDefaultBilling()` — `profile-page.ts:329-349`.
- **Request/response/authorization**: identical pattern to default-shipping.
- **Status codes**: `200`, `401`, `404`.

> **Ownership rule (applies to all five address endpoints)**: every address mutation must verify, server-side, that `address.userId === req.user.id` (derived from the JWT, never from the request body/path alone). This is the direct replacement for CommerceTools' own project/customer-scoped access control, which the frontend currently gets "for free" because `/me` is inherently scoped to the bearer token's customer.

---

## 6. Product Endpoints

### `GET /products`

- **Purpose**: list/search the catalog. Replaces CommerceTools `GET {apiUrl}/{projectKey}/product-projections` (`ProductService.fetchAllProducts()` — `src/app/shared/services/product.service.ts:52-58`) and `GET {apiUrl}/{projectKey}/product-projections/search` (`SearchService.fetchFoundProducts()` — `src/app/shared/services/search.service.ts:53-61`) as a single endpoint (see §8 for why).
- **Frontend evidence**:
  - `Catalog.ngOnInit()` — `src/app/features/shop/components/catalog/catalog.ts:157-163` (full listing, no query params sent today — CT call is hardcoded `?limit=50`).
  - `SearchService.fetchFoundProducts()` — `search.service.ts:53-61` (search-text query only).
- **Query parameters**:
  | Param | Type | Required | Notes |
  |---|---|---|---|
  | `search` | string | No | Free-text match against product name/description. Maps to the frontend's search box. |
  | `categoryId` | string | No | **Not currently sent by the frontend** — all category filtering happens client-side today in `FilteringService.filterByCategory()` (`src/app/shared/services/filtering.service.ts:37-61`) over the already-fetched full catalog. Included here only so the endpoint isn't a dead end if server-side filtering is adopted later. Flagged as uncertain in §13 — do not build frontend logic that depends on it yet. |
  | `limit` | number | No | Default `50`, max `100`. Matches the CT call's hardcoded `limit=50`. |
  | `offset` | number | No | Default `0`. **Not currently sent by the frontend** — `Catalog` paginates client-side (`currentPage`/`itemsPerPage`, `catalog.ts:58-84`) over the single fetched page. Included for API completeness only. |
  | `sort` | — | — | **Not implemented.** Sorting is done entirely client-side today via `ProductsSortPipe` (`src/app/shared/pipes/products-sort-pipe.ts`) over already-fetched data — the current frontend never sends a sort parameter to CommerceTools, so none is added here, per the "only what's needed" rule. |
- **Response** (`ProductListResponse`, `200 OK`):
  ```json
  {
    "items": [ /* ProductResponse[] */ ],
    "meta": {
      "total": 0,
      "limit": 50,
      "offset": 0
    }
  }
  ```
- **Validation**: `limit`/`offset` must be non-negative integers within bounds; invalid values → `400`.
- **Status codes**: `200`, `400`.
- **Angular files calling this**: `product.service.ts` (`fetchAllProducts`), `search.service.ts` (`fetchFoundProducts`), triggered from `catalog.ts` and the header search bar (`src/app/shared/components/header/header.ts:58-60`).

### `GET /products/:key`

- **Purpose**: fetch a single product by its stable key/slug. Replaces CommerceTools `GET {apiUrl}/{projectKey}/product-projections/key={key}` (`ProductService.fetchProductByKey()` — `product.service.ts:46-50`).
- **Frontend evidence**: `ProductDetailsPage.ngOnInit()` — `src/app/features/shop/pages/product-details-page/product-details-page.ts:76-81`; route param `:key` — `src/app/features/shop/shop.routes.ts:8-11`.
- **Path parameter**: `key` — the same human-readable slug used in the product detail route today (`Product.id` in the current frontend model, sourced from CT's `key` field, `src/app/shared/adapters/product.adapter.ts:13`).
- **Response** (`ProductResponse`, `200 OK`): single product.
- **Error responses**: `404` if no product with that key exists (the current frontend behavior is to redirect to `/404` when the product isn't found in the already-fetched list — `product-details-page.ts:52-58` — a `404` response is consistent with that behavior once the frontend is updated to react to it).
- **Status codes**: `200`, `404`.

**Product DTO** — see §9 (`ProductResponse`). It intentionally mirrors the frontend's existing internal `Product` interface (`src/app/shared/interfaces/product.interface.ts:3-14`) rather than CommerceTools' `CtProduct` (masterVariant/prices/images nesting, localized name/description objects). This makes `src/app/shared/adapters/product.adapter.ts` unnecessary going forward (see §11).

---

## 7. Category Endpoints

### `GET /categories`

- **Purpose**: list all categories. Replaces CommerceTools `GET {apiUrl}/{projectKey}/categories` (`CategoryService.fetchCategories()` — `src/app/shared/services/category.service.ts:38-42`).
- **Frontend evidence**: called from `Catalog.ngOnInit()` (`catalog.ts:177-183`) for the shop filter sidebar, and consumed by `CategoriesSection` (`src/app/features/home/components/categories-section/categories-section.ts`) for the home page category tiles.
- **Response** (`CategoryResponse[]`, `200 OK`):
  ```json
  [
    { "id": "uuid-or-key", "key": "tableware", "name": "Tableware", "imageUrl": null }
  ]
  ```
- **Fields actually needed**:
  - `id` — referenced by `Product.categoryId` and used for filtering (`filtering.service.ts:44-51`).
  - `name` — a **plain string**, not CommerceTools' `{ "en-US": string }` localized wrapper (`CtCategory.name` — `src/app/shared/interfaces/category.interface.ts:15-21`). The frontend currently reads `.name['en-US']` in three places (`filtering.service.ts:46`, `category.service.ts:20`) — unwrapping to a flat string is a **required frontend change**, tracked in §11.
  - `imageUrl` — the frontend currently derives an image path from a slugified category name client-side (`category.service.ts:18-32`, building `images/categories-section/${slug}.jpg`), not from any CT field. Whether this becomes a real backend-provided field or stays a client-side convention is an **open question** (§13); it is included here as optional/nullable so the DTO doesn't need to change either way.
  - `key` — kept because `CtCategory.key` already exists in the current model even though nothing in the app currently reads it; retained for parity/future routing needs, not because a frontend usage was found.
- **Status codes**: `200`.

---

## 8. Search Design Decision

**Decision: `GET /products?search=value`** (a query parameter on the existing list endpoint), not a separate `GET /products/search?q=value`.

**Justification:**
- The current frontend already treats "browse catalog" and "search catalog" as the *same* data source feeding the *same* `Catalog` component and the *same* `FilteringService`/`ProductsSortPipe` pipeline — `SearchService.searchResults` (`search.service.ts:26`) is the thing `FilteringService.filteredResults` (`filtering.service.ts:23-30`) filters, and `Catalog` renders `filteredResults()` regardless of whether the user typed a search term. There is no separate "search results page" or distinct UI mode.
- CommerceTools itself already exposes search as a variant of the product-projections resource (`/product-projections/search`), not a conceptually different resource — this contract keeps that same "one resource, one optional filter param" shape, just collapsed onto a single path.
- A single endpoint means one Product DTO, one pagination contract, and one client method to maintain — the smallest possible API surface, per the stated preference.
- No frontend flow requires search and full-listing to be reachable simultaneously in a way that would need two round trips — `SearchService.searchProducts()` (`search.service.ts:28-51`) always fully replaces the current result set, it doesn't merge with a separate listing call.

---

## 9. DTO Definitions

### `RegisterRequest`
| Field | Type | Required | Validation | Frontend mapping |
|---|---|---|---|---|
| email | string | yes | valid email, unique | `RegisterRequest.email` (`auth.interface.ts:16`) |
| password | string | yes | min 8, letter+number | `RegisterRequest.password` |
| firstName | string | yes | non-empty | `RegisterRequest.firstName` |
| lastName | string | yes | non-empty | `RegisterRequest.lastName` |
| dateOfBirth | string (ISO date) | yes | valid date, in the past | `RegisterRequest.dateOfBirth` |
| country | string (ISO 3166-1 alpha-2) | yes | one of the app's supported countries | mapped from `RegisterRequest.country` via `Auth.mapCountryCode()` (`auth.ts:389-403`) before sending — **unchanged**, backend keeps accepting ISO codes |
| street | string | yes | non-empty | `RegisterRequest.street` |
| city | string | yes | non-empty | `RegisterRequest.city` |
| postalCode | string | yes | format depends on `country` | `RegisterRequest.postalCode` |
| useSameAddressForBilling | boolean | yes | — | `RegisterRequest.useSameAddressForBilling` |
| billingCountry | string | only if `useSameAddressForBilling` is false | same as `country` | `RegisterRequest.billingCountry` |
| billingStreet | string | only if `useSameAddressForBilling` is false | non-empty | `RegisterRequest.billingStreet` |
| billingCity | string | only if `useSameAddressForBilling` is false | non-empty | `RegisterRequest.billingCity` |
| billingPostalCode | string | only if `useSameAddressForBilling` is false | format depends on `billingCountry` | `RegisterRequest.billingPostalCode` |

### `LoginRequest`
| Field | Type | Required | Validation |
|---|---|---|---|
| email | string | yes | valid email format |
| password | string | yes | non-empty |

### `AuthResponse`
| Field | Type | Required | Notes |
|---|---|---|---|
| accessToken | string | yes | JWT, opaque to the frontend |
| user | `UserResponse` (subset: id, email, firstName, lastName) | yes | frontend stores only the token today (`Token.setCustomerToken`, `auth.ts:75-83`); the nested `user` object is new and optional to consume immediately, but returned for forward compatibility |

### `UserResponse`
| Field | Type | Required | Frontend mapping |
|---|---|---|---|
| id | string (uuid) | yes | `CustomerProfile.id` (`auth.interface.ts:44`) |
| email | string | yes | `CustomerProfile.email` |
| firstName | string \| null | no | `CustomerProfile.firstName` (optional today) |
| lastName | string \| null | no | `CustomerProfile.lastName` |
| dateOfBirth | string (ISO date) \| null | no | `CustomerProfile.dateOfBirth` |
| addresses | `AddressResponse[]` | yes (may be empty) | `CustomerProfile.addresses` |
| defaultShippingAddressId | string \| null | no | `CustomerProfile.defaultShippingAddressId` |
| defaultBillingAddressId | string \| null | no | `CustomerProfile.defaultBillingAddressId` |

Note: **no `version` field** — see the design note at the end of §4.

### `UpdateUserRequest`
| Field | Type | Required | Validation |
|---|---|---|---|
| firstName | string | yes | non-empty |
| lastName | string | yes | non-empty |
| email | string | yes | valid email, unique (excluding self) |
| dateOfBirth | string (ISO date) | yes | valid date, in the past |

### `ChangePasswordRequest`
| Field | Type | Required | Validation |
|---|---|---|---|
| currentPassword | string | yes | must match stored hash |
| newPassword | string | yes | min 8, letter+number |

### `AddressRequest`
| Field | Type | Required | Validation | Frontend mapping |
|---|---|---|---|---|
| streetName | string | yes | non-empty | `AddressFormValue.streetName` (`auth.interface.ts:68`) |
| city | string | yes | non-empty | `AddressFormValue.city` |
| country | string (ISO 3166-1 alpha-2) | yes | supported country | `AddressFormValue.country` |
| postalCode | string | yes | format depends on `country` | `AddressFormValue.postalCode` |

### `AddressResponse`
| Field | Type | Required | Frontend mapping |
|---|---|---|---|
| id | string (uuid) | yes | `CustomerAddress.id` (`auth.interface.ts:36`) |
| streetName | string | yes | `CustomerAddress.streetName` |
| city | string | yes | `CustomerAddress.city` |
| country | string | yes | `CustomerAddress.country` |
| postalCode | string | yes | `CustomerAddress.postalCode` |

### `ProductResponse`
| Field | Type | Required | Frontend mapping |
|---|---|---|---|
| id | string | yes | `Product.id` (currently CT's `key`) — `product.interface.ts:4` |
| name | string | yes | `Product.name` |
| price | number (decimal, major units e.g. dollars) | yes | `Product.price` — already divided by 100 in the current adapter (`product.adapter.ts:16`); the new backend returns the value pre-divided so no client-side conversion is needed |
| description | string \| null | no | `Product.description` |
| categoryId | string \| null | no | `Product.categoryId` |
| image | string \| null | no | `Product.image` |
| detailedImage | string \| null | no | `Product.detailedImage` |
| createdAt | string (ISO datetime) | yes | `Product.createdAt` — used for `newArrivals` sort (`product.service.ts:21-25`) |
| lastModifiedAt | string (ISO datetime) | yes | `Product.lastModifiedAt` — present in the model but not read anywhere else in the app today |

Note: CommerceTools' `id` (internal CT id, exposed today as `Product.ctId`, `product.interface.ts:5`) is **dropped** — it is set by the adapter but never read anywhere else in the codebase (confirmed by search). Removing it is a **required, low-risk frontend change** (§11).

Note: `description` and `categoryId` are nullable, matching `docs/DATABASE_SCHEMA.md` §7 (both DB columns are nullable — a product can have no description, and `category_id` is set to `NULL` on category deletion via `ON DELETE SET NULL`). This corrects an earlier inconsistency in this table, which typed both as required non-null despite no mechanism anywhere guaranteeing that.

### `ProductListResponse`
| Field | Type | Required | Notes |
|---|---|---|---|
| items | `ProductResponse[]` | yes | |
| meta.total | number | yes | total matching count (for future pagination UI; not consumed today) |
| meta.limit | number | yes | echoes the applied limit |
| meta.offset | number | yes | echoes the applied offset |

### `CategoryResponse`
| Field | Type | Required | Frontend mapping |
|---|---|---|---|
| id | string | yes | `Product.categoryId` target; `CtCategory.id` today |
| key | string | no | parity field, not currently read by the app |
| name | string | yes | replaces `CtCategory.name['en-US']` — **flattened**, required frontend change |
| imageUrl | string \| null | no | optional; see §7 note |

---

## 10. Authentication and Authorization Rules

- **JWT usage**: a single access token issued at login/register+login, signed by the backend, containing at minimum the user's id and an expiry claim. No separate public/anonymous token type (dropped entirely, see §12).
- **Token storage expectation**: the frontend continues to store the token client-side (today: `localStorage`, via `Token.setCustomerToken()`/`getCustomerToken()`, `src/app/core/services/token.ts:67-79`); this contract does not require changing that storage mechanism, only what gets stored (a JWT instead of a CT OAuth token).
- **Protected endpoints**: everything under `/users/me*` and `POST /auth/logout`. `POST /auth/register`, `POST /auth/login`, `GET /products*`, `GET /categories` are public.
- **Password hashing**: passwords must never be stored or logged in plaintext; the backend must hash with a modern, salted algorithm (e.g. bcrypt/argon2) before persistence. (Algorithm choice is a backend implementation detail, not fixed by this contract.)
- **User ownership checks**: every address mutation must verify `address.userId === req.user.id` from the JWT before acting (see §5 note) — this replaces CommerceTools' implicit `/me`-scoping.
- **Logout behavior**: MVP logout is client-side token discard, matching current behavior (`auth.ts:367-374`); `POST /auth/logout` is a forward-compatible placeholder (see §4).
- **401 vs 403**:
  - `401` — no token, malformed token, expired token, or (for login) wrong credentials.
  - `403` — valid token, but the authenticated user is not allowed to act on the target resource (e.g. someone else's address). Where distinguishing "not yours" from "doesn't exist" is undesirable for information-leak reasons, `404` may be substituted for `403` — left as an implementation choice (§13).

---

## 11. Frontend Migration Map

| Current Angular file | Current CommerceTools call | New backend endpoint | Required frontend change |
|---|---|---|---|
| `src/app/core/services/public-token.ts` (`PublicTokenService`) | `POST {authUrl}/oauth/token` (client_credentials) | *(none — removed)* | Delete this service entirely; no public token concept in the new backend. |
| `src/app/core/services/token.ts` (`Token`) | stores public + customer tokens | *(none — customer token only)* | Remove `publicToken`/`setPublicToken`/`getPublicToken`/`isPublicTokenValid`/`clearPublicToken`; keep customer-token storage methods, rename freely. |
| `src/app/core/interceptors/auth-interceptor.ts` | detects CT API host, attaches public/customer token, refreshes public token on 401 | attach JWT if present | Simplify to: if a token exists, attach `Authorization: Bearer <jwt>`; on `401`, clear token and surface the error — remove all public-token branches (lines 33-152 need substantial rewrite). |
| `src/app/core/services/auth.ts` (`Auth.login`) | `POST {authUrl}/oauth/{projectKey}/customers/token` (form-encoded + Basic auth) | `POST /auth/login` | Send JSON `{ email, password }`; remove `getBasicAuthHeaders()`; store `response.accessToken` instead of `response.access_token`. |
| `auth.ts` (`Auth.register`) | `POST {apiUrl}/{projectKey}/customers` | `POST /auth/register` | Request/response shape mostly unchanged (see `RegisterRequest`); no structural change expected beyond the base URL. |
| `auth.ts` (`Auth.getMyProfile`) | `GET {apiUrl}/{projectKey}/me` | `GET /users/me` | No `version` field in the response; drop `customerVersion` capture at the call site. |
| `auth.ts` (`Auth.updateMyProfile`) | `POST {apiUrl}/{projectKey}/me` (actions array) | `PATCH /users/me` | Replace the `{ version, actions: [...] }` body with a flat `UpdateUserRequest` body; drop `version` param. |
| `auth.ts` (`Auth.addAddress` / `updateAddress` / `deleteAddress` / `setDefaultShippingAddress` / `setDefaultBillingAddress`) | `POST {apiUrl}/{projectKey}/me` (various actions) | `POST/PATCH/DELETE /users/me/addresses[/:id[/default-shipping\|default-billing]]` | Drop the `version` parameter from every method signature; switch from one shared "me" endpoint + action string to distinct REST verbs/paths; remove the actions-array body construction. |
| `auth.ts` (`Auth.changePassword`) | `POST {apiUrl}/{projectKey}/me/password` | `PATCH /users/me/password` | Drop `version` from the request body and from `ChangePasswordRequest`. |
| `auth.ts` (`Auth.logout`) | *(no CT call — local only)* | `POST /auth/logout` | Add an HTTP call before/alongside clearing local state (optional for MVP — current local-only behavior can be kept if the backend logout is a no-op). |
| `src/app/core/models/auth.interface.ts` | CT-shaped `TokenResponse`, `CustomerProfile`, `CustomerResponse` | `AuthResponse`, `UserResponse` (§9) | Replace/rename interfaces; drop `version` from `CustomerProfile`/related request types. |
| `src/app/features/auth/pages/profile-page/profile-page.ts` | reads/sends `profile.version` / `customerVersion` throughout | — | Remove `customerVersion` field and all references to it (`ngOnInit`, `loadProfile`, `saveProfile`, `changePassword`, `saveAddress`, `deleteAddress`, `setDefaultShipping`, `setDefaultBilling`, `applyUpdatedProfile`). |
| `src/app/shared/services/product.service.ts` (`fetchAllProducts`) | `GET {apiUrl}/{projectKey}/product-projections?limit=50` | `GET /products?limit=50` | Response is already a plain `ProductResponse[]`-shaped list (inside `items`); update to read `response.items` and drop the `adaptCtToProduct` mapping call. |
| `product.service.ts` (`fetchProductByKey`) | `GET {apiUrl}/{projectKey}/product-projections/key={key}` | `GET /products/:key` | Same URL shape change; drop adapter call. |
| `src/app/shared/adapters/product.adapter.ts` (`adaptCtToProduct`) | maps `CtProduct` → `Product` | *(none — removed)* | Delete this file; the backend already returns the internal `Product` shape. |
| `src/app/shared/interfaces/product.interface.ts` (`CtProduct`, `CtAllProducts`) | CT wire types | `ProductResponse`, `ProductListResponse` | Remove `CtProduct`/`CtAllProducts`/`Price`/`Image`; also remove `ctId` from `Product`. |
| `src/app/shared/services/category.service.ts` (`fetchCategories`) | `GET {apiUrl}/{projectKey}/categories` | `GET /categories` | Response is a flat array already (no `{ results: [...] }` wrapper) — update `.pipe(map((data) => data.results))` accordingly; unwrap `category.name['en-US']` → `category.name` at line 20. |
| `src/app/shared/interfaces/category.interface.ts` (`CtCategory`, `CtCategories`) | CT wire types | `CategoryResponse` | Remove `CtCategory`/`CtCategories`; `name` becomes `string` instead of `{ 'en-US': string }`. |
| `src/app/shared/services/search.service.ts` (`fetchFoundProducts`) | `GET {apiUrl}/{projectKey}/product-projections/search?limit=50&fuzzy=true&text.en-US=...` | `GET /products?search=...` | Simplify query string construction; drop `fuzzy`/`text.en-US` CT-specific params; drop adapter call. |
| `src/app/shared/services/filtering.service.ts` (`filterByCategory`) | matches `CtCategory.name['en-US']` | — | Update the match to use flat `category.name`. |

---

## 12. Out of Scope

The following are explicitly **not** part of this API, because they are not currently implemented against CommerceTools in this repository:

- Backend cart (cart is fully client-side today: `src/app/shared/services/cart.service.ts`, `localStorage` key `shopfrontCart`).
- Checkout.
- Orders.
- Payments.
- Admin panel.
- CommerceTools-style public/anonymous token flow (no equivalent needed — all product/category reads become public, unauthenticated endpoints instead).
- Refresh-token rotation (login issues a single access token with no refresh token; not required by any current frontend flow, which never consumes `TokenResponse.refresh_token` today).
- AWS-specific features.
- Image upload (product/category images are referenced by URL only, as they are today via CT's `masterVariant.images[].url`).
- Promo codes as a backend concept (`src/app/shared/services/promo-code-service.ts` reads a static bundled JSON file, not CommerceTools).
- Email subscription as a real integration (`src/app/shared/services/email-subscription.service.ts` is a fake `setTimeout`, not backed by CommerceTools or any other service).

---

## 13. Open Questions

- **Production domain**: `<backend-domain>` is unresolved — no production hosting target is specified anywhere in the repository.
- **Category `imageUrl`**: should the backend own category images, or should the frontend keep deriving image paths client-side from a slugified name (current behavior, `category.service.ts:18-32`)? Cannot be determined from the repository alone.
- **Server-side category filtering / pagination**: the frontend does not currently send `categoryId`/`offset` to any backend — whether to build real server-side filtering/pagination now or defer it until the catalog grows beyond ~50 items is a product decision, not something the repository answers.
- ~~**403 vs 404 for address ownership violations**~~ — **Resolved**: `404 NOT_FOUND` is used uniformly for both "address does not exist" and "address belongs to another user" (see §5). Either was compatible with current frontend error handling (`ApiError.status`), since `ProfilePage` doesn't special-case `403`/`404` beyond a generic `profileError` message; `404` was chosen as the more information-leak-safe default and to reuse the existing `NOT_FOUND` code already used elsewhere in this API.
- **`POST /auth/logout` real invalidation**: whether the backend should maintain a token denylist/short-lived tokens, or remain a stateless no-op indefinitely, cannot be determined from current frontend behavior (which never calls a logout endpoint today).
- ~~**JWT expiry duration**~~ — **Resolved**: the access token expires after `1h` by default, configurable via the `JWT_EXPIRES_IN` environment variable (`src/config/env.ts`); `jsonwebtoken` sets the standard `exp` claim from this value at sign time (`src/shared/jwt.ts`).
- ~~**Uniqueness/case-sensitivity of email**~~ — **Resolved**: email is normalized via `trim().toLowerCase()` before every write and lookup (registration, login, profile update — see `CLAUDE.md`'s Database Rules and the `service.ts` files under `src/modules/*`), so uniqueness and login matching are effectively case-insensitive at the application layer. The underlying `users.email` column remains a plain, case-sensitive `text` `UNIQUE` constraint — sufficient because every code path that writes or queries it goes through the normalization step first.
