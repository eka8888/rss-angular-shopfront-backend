# Database Schema

## 1. Purpose

This schema supports only the frontend flows in `rss-angular-shopfront-frontend` that are currently powered by CommerceTools: customer accounts, customer addresses, product catalog, and categories. It deliberately excludes cart, checkout, orders, and payments, because those are not backed by CommerceTools today (cart is `localStorage`-only, promo codes are a static bundled JSON file, and no checkout/order flow exists anywhere in the repository — see the prior repository analysis).

This is a planning document only. No `prisma/schema.prisma` file is created and no migrations are run.

---

## 2. Database Choice

- **PostgreSQL** — a relational store fits the data well: a small, fixed set of related entities (users, addresses, categories, products) with clear foreign keys and no need for CommerceTools-style flexible/localized document structures, which this migration is explicitly moving away from.
- **Prisma ORM** — gives type-safe query building and a declarative schema that doubles as living documentation, matching the frontend's existing preference for typed models (`Product`, `CustomerProfile`, etc.).
- **UUID primary keys** — avoids exposing sequential ids, and matches the `string` id types already used throughout the frontend's TypeScript interfaces (`CustomerProfile.id: string`, `CustomerAddress.id?: string`).
- **`timestamptz` timestamps** — CommerceTools' `createdAt`/`lastModifiedAt` are UTC ISO datetimes consumed directly by `new Date(...)` in the frontend (`src/app/shared/services/product.service.ts:23`); `timestamptz` preserves that unambiguous UTC behavior.

---

## 3. Required Tables

Only four tables are required by current frontend usage:

- `users`
- `addresses`
- `categories`
- `products`

No additional table is added. Specifically **not** added, per repository evidence: `carts`, `cart_items`, `orders`, `order_items`, `payments`, `refresh_tokens`, or any admin/role table — none of these are backed by CommerceTools calls in the current codebase (cart/promo state lives only in `localStorage` and a static JSON file; no order or checkout code exists; the API contract's JWT design has no refresh token; no admin UI exists anywhere in the routes).

---

## 4. `users` Table

| Column | Type | Nullable | Notes |
|---|---|---|---|
| `id` | `uuid` | no | Primary key, default `gen_random_uuid()`. Maps to `CustomerProfile.id`. |
| `email` | `text` | no | **Unique.** Maps to `CustomerProfile.email` / `LoginRequest.email`. |
| `password_hash` | `text` | no | Never stores plaintext (§14). Replaces CommerceTools' server-managed credential. |
| `first_name` | `text` | yes | `CustomerProfile.firstName` is optional in the current frontend type (`src/app/core/models/auth.interface.ts:47`), but is always required on registration (`RegisterRequest.firstName`, required). Nullable to match the read model; enforced as required at the application layer on write. |
| `last_name` | `text` | yes | Same reasoning as `first_name`. |
| `date_of_birth` | `date` | yes | `CustomerProfile.dateOfBirth` is optional in the read type but required on registration; validated in the app layer as "a real date in the past" to mirror `dateOfBirthValidator` (`src/app/shared/utils/profile.validator.ts:7-26`). |
| `created_at` | `timestamptz` | no | default `now()`. |
| `updated_at` | `timestamptz` | no | updated on every write. |

**Constraints/indexes:**
- Unique index on `email` (case-sensitivity is an open question, §16).
- No index needed beyond the primary key and the email unique index for current query patterns (lookup by id via JWT subject, lookup by email at login).

**Validation notes (enforced in the API layer, not the database):** password strength (min 8 chars, letter+number — `src/app/shared/utils/password.validator.ts`), email format, date-of-birth-in-the-past. The database only enforces `NOT NULL`/`UNIQUE`.

---

## 5. `addresses` Table

The frontend's actual address forms (`AddressFormValue`, `src/app/core/models/auth.interface.ts:67-72`, and the registration form's shipping/billing fields, `src/app/features/auth/pages/register-page/register-page.ts:81-92`) capture only: **street, city, country, postal code.** There is no first name/last name/phone/label field on an address anywhere in the frontend — the customer's own name is stored once, on the user, not per-address. The table below follows that evidence rather than a generic address template.

| Column | Type | Nullable | Notes |
|---|---|---|---|
| `id` | `uuid` | no | Primary key, default `gen_random_uuid()`. Maps to `CustomerAddress.id`. |
| `user_id` | `uuid` | no | Foreign key → `users.id`. |
| `street_name` | `text` | no | Maps to `AddressFormValue.streetName` / `CustomerAddress.streetName`. |
| `city` | `text` | no | Maps to `AddressFormValue.city` / `CustomerAddress.city`. |
| `postal_code` | `text` | no | Maps to `AddressFormValue.postalCode` / `CustomerAddress.postalCode`; format validated in the app layer against `country_code` (Georgia: 4 digits, USA: 5 or ZIP+4, Germany: 5 digits — `src/app/shared/utils/profile.validator.ts:40-44`). |
| `country_code` | `char(2)` | no | ISO 3166-1 alpha-2, maps to `AddressFormValue.country` / `CustomerAddress.country`; the frontend already converts its 3 supported country labels (`georgia`/`usa`/`germany`) to `GE`/`US`/`DE` before sending (`Auth.mapCountryCode()`, `src/app/core/services/auth.ts:389-403`). |
| `is_default_shipping` | `boolean` | no | default `false`. Backs `CustomerProfile.defaultShippingAddressId` (computed at read time — see §12). |
| `is_default_billing` | `boolean` | no | default `false`. Backs `CustomerProfile.defaultBillingAddressId`. |
| `created_at` | `timestamptz` | no | default `now()`. |
| `updated_at` | `timestamptz` | no | updated on every write. |

**Fields deliberately excluded** (present in generic address templates but with no frontend evidence): `title`/`label`, `first_name`, `last_name`, `phone`. None of these appear in `AddressFormValue`, `CustomerAddress`, or any registration/profile form field in the repository.

**Foreign keys and delete behavior:**
- `addresses.user_id → users.id`, `ON DELETE CASCADE` — deleting a user removes their addresses; there is no cross-user address sharing anywhere in the frontend model, so cascading is safe and matches the 1:N ownership model.

---

## 6. `categories` Table

| Column | Type | Nullable | Notes |
|---|---|---|---|
| `id` | `uuid` | no | Primary key, default `gen_random_uuid()`. Referenced by `products.category_id` and `Product.categoryId`. |
| `key` | `text` | yes | **Unique** when present. Mirrors `CtCategory.key` (`src/app/shared/interfaces/category.interface.ts:17`) — kept for parity even though nothing in the current app reads it. |
| `name` | `text` | no | Maps to the new flat `CategoryResponse.name` (replacing CT's `{ 'en-US': string }` wrapper read at `src/app/shared/services/category.service.ts:20` and `src/app/shared/services/filtering.service.ts:46`). |
| `slug` | `text` | yes | Not currently a server concept — the frontend derives a slug client-side from `name` (`category.service.ts:20-23`). Included as an optional, backend-computable convenience field; whether the backend or the frontend should own this is an open question (§16). |
| `image_url` | `text` | yes | Not currently sourced from CommerceTools at all — the frontend builds `images/categories-section/${slug}.jpg` itself (`category.service.ts:26-28`). Included as optional/nullable so the field can be populated later without a schema change; not required for MVP parity. |
| `created_at` | `timestamptz` | no | default `now()`. |
| `updated_at` | `timestamptz` | no | updated on every write. |

Every field above is either directly read by the frontend (`id`, `name`) or a low-risk parity/placeholder field (`key`, `slug`, `image_url`) explicitly called out as not currently required — confirmed by grepping all `CtCategory`/`allCategories`/`homePageCategories` usages in `src/app/shared/services/category.service.ts` and `src/app/shared/services/filtering.service.ts`.

---

## 7. `products` Table

| Column | Type | Nullable | Notes |
|---|---|---|---|
| `id` | `uuid` | no | Internal primary key. **Not** the value exposed to the frontend as `Product.id` — see `key` below. |
| `key` | `text` | no | **Unique.** This is the value exposed as `Product.id` / `ProductResponse.id` and used in the route `src/app/features/shop/shop.routes.ts:8-11` (`GET /products/:key`). Mirrors CommerceTools' `CtProduct.key` (`src/app/shared/interfaces/product.interface.ts:18`), which is exactly what the current adapter maps to `Product.id` (`src/app/shared/adapters/product.adapter.ts:13`). |
| `name` | `text` | no | Maps to `Product.name` (flattened from CT's `{ 'en-US': string }`, `product.adapter.ts:15`). |
| `description` | `text` | yes | Maps to `Product.description` (flattened from CT's localized wrapper, `product.adapter.ts:7,17`; CT allowed this to be absent, hence nullable). |
| `price` | `numeric(10,2)` | no | See monetary representation note below. Maps to `Product.price`. |
| `category_id` | `uuid` | yes | Foreign key → `categories.id`. Nullable because the current adapter tolerates a product with no category (`ctProduct.categories?.[0].id ?? ''`, `product.adapter.ts:10`) — modeled here as a true `NULL` rather than an empty-string sentinel. |
| `image_url` | `text` | yes | Maps to `Product.image` (CT's `masterVariant.images[0].url`, optional today — `product.adapter.ts:8`). |
| `detailed_image_url` | `text` | yes | Maps to `Product.detailedImage` (CT's `masterVariant.images[1].url`, optional today — `product.adapter.ts:9`). |
| `created_at` | `timestamptz` | no | default `now()`. Maps to `Product.createdAt`, actively used to compute `newArrivals` (`src/app/shared/services/product.service.ts:21-25`, sorted descending, top 4). |
| `updated_at` | `timestamptz` | no | Maps to `Product.lastModifiedAt`. Present in the model but not read anywhere else in the app besides the type declaration — kept for DTO parity, not because a UI feature needs it. |

**Monetary representation:** `numeric(10,2)` storing the price in major currency units (e.g. `24.99`), because the frontend's internal `Product.price` is already a divided, decimal dollar amount by the time it reaches any component (`product.adapter.ts:16`: `price: price / 100`) — the new backend should do that division once, at write/seed time, so the API and database agree on "dollars," and the CommerceTools `centAmount` integer convention is not carried forward at all.

**No fake discount field.** The current "old price" shown in the UI (`ProductService.getOldPrice()`, `product.service.ts:40-44`, and `ProductCard.discountPrice`, `src/app/shared/components/product-card/product-card.ts:20`) is a hardcoded `+20` computed client-side on every render — it is not real product data, has no CommerceTools-backed source, and is not stored anywhere. No `old_price`/`discount` column is added, per the explicit instruction not to persist fake discount values.

---

## 8. Relationships

- **`users` 1:N `addresses`** — `addresses.user_id → users.id`, `ON DELETE CASCADE` (deleting a user deletes their addresses; no other entity references addresses).
- **`categories` 1:N `products`** — `products.category_id → categories.id`, `ON DELETE SET NULL` (deleting a category should not delete its products — there is no cascading-delete precedent for this relationship in the current app, and losing product data because a category was removed would be a worse outcome than the product briefly having no category).

---

## 9. Constraints and Indexes

- `UNIQUE (users.email)` — required for login lookup and to prevent duplicate accounts (`EMAIL_ALREADY_EXISTS` in the API contract).
- `UNIQUE (products.key)` — required because `GET /products/:key` looks up by this value exactly like the current `product-projections/key={key}` call.
- `UNIQUE (categories.key)` — parity with CT's own unique `key` field, `NULL`s excluded from the uniqueness check (standard partial/unique-nulls-distinct behavior).
- `INDEX (products.category_id)` — supports category-filtered lookups (today done client-side, but the column and its index cost nothing and de-risk future server-side filtering, §13 of the API contract).
- `INDEX (addresses.user_id)` — every address query is scoped to a user (`GET /users/me`, all address mutations); this is the single most important index in the schema after the primary keys.
- **Search-related index**: a `GIN` trigram or `to_tsvector` index on `products.name` (and optionally `products.description`) to support `GET /products?search=...` without a full table scan, once the catalog grows past a trivial size. Exact indexing strategy (trigram vs. full-text) is left as an implementation choice — both satisfy the current "fuzzy-ish" search behavior inherited from CommerceTools' `fuzzy=true` search flag (`src/app/shared/services/search.service.ts:54`) reasonably well; a precise choice is an open question (§16).
- **Default-address consistency**: `is_default_shipping`/`is_default_billing` are plain booleans, not a foreign key from `users` to a specific address row, to avoid a circular reference between `users` and `addresses`. To guarantee at most one default-shipping and one default-billing address per user, add a **partial unique index**:
  ```
  CREATE UNIQUE INDEX addresses_one_default_shipping_per_user
    ON addresses (user_id) WHERE is_default_shipping;

  CREATE UNIQUE INDEX addresses_one_default_billing_per_user
    ON addresses (user_id) WHERE is_default_billing;
  ```
  This directly enforces the invariant the frontend already assumes (`CustomerProfile.defaultShippingAddressId`/`defaultBillingAddressId` are singular, not arrays).

---

## 10. Prisma Model Draft

Planning-level only — not written to `prisma/schema.prisma`, and no migration is run.

```prisma
// Planning draft — not an active schema file.

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id            String    @id @default(uuid())
  email         String    @unique
  passwordHash  String    @map("password_hash")
  firstName     String?   @map("first_name")
  lastName      String?   @map("last_name")
  dateOfBirth   DateTime? @map("date_of_birth") @db.Date
  addresses     Address[]
  createdAt     DateTime  @default(now()) @map("created_at") @db.Timestamptz
  updatedAt     DateTime  @updatedAt @map("updated_at") @db.Timestamptz

  @@map("users")
}

model Address {
  id                 String   @id @default(uuid())
  userId             String   @map("user_id")
  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  streetName         String   @map("street_name")
  city               String
  postalCode         String   @map("postal_code")
  countryCode        String   @map("country_code") @db.Char(2)
  isDefaultShipping  Boolean  @default(false) @map("is_default_shipping")
  isDefaultBilling   Boolean  @default(false) @map("is_default_billing")
  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz
  updatedAt          DateTime @updatedAt @map("updated_at") @db.Timestamptz

  @@index([userId])
  @@map("addresses")
}

model Category {
  id        String    @id @default(uuid())
  key       String?   @unique
  name      String
  slug      String?
  imageUrl  String?   @map("image_url")
  products  Product[]
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz
  updatedAt DateTime  @updatedAt @map("updated_at") @db.Timestamptz

  @@map("categories")
}

model Product {
  id                String    @id @default(uuid())
  key               String    @unique
  name              String
  description       String?
  price             Decimal   @db.Decimal(10, 2)
  categoryId        String?   @map("category_id")
  category          Category? @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  imageUrl          String?   @map("image_url")
  detailedImageUrl  String?   @map("detailed_image_url")
  createdAt         DateTime  @default(now()) @map("created_at") @db.Timestamptz
  updatedAt         DateTime  @updatedAt @map("updated_at") @db.Timestamptz

  @@index([categoryId])
  @@map("products")
}
```

(Partial unique indexes for default-address consistency, §9, are not expressible directly in Prisma's schema syntax as of current stable Prisma versions and would be added via a raw SQL migration step alongside the generated one — a planning note, not something implemented here.)

---

## 11. Seed Data Requirements

- **Existing products**: every product currently reachable via `ProductService.fetchAllProducts()` must be exported from the live CommerceTools project (via the CT Merchant Center export or the Products API) and re-inserted with the **same `key`** values, because `key` is the identifier baked into existing frontend routes (`/shop/:key`) and any bookmarked/shared product URLs.
- **Existing categories**: same requirement — export from CommerceTools and preserve `key`/`id` mapping so `products.category_id` can be re-linked correctly during import.
- **Image URLs**: the current `image`/`detailedImage` values are CommerceTools-hosted asset URLs (`masterVariant.images[].url`). These URLs must either continue to resolve (if CT's asset storage remains reachable after the API migration) or be re-hosted and the URLs rewritten during seeding — this repository does not indicate which approach is intended (§16).
- **Product keys used by frontend routes**: any product `key` currently linked to from static content (e.g. home page "new arrivals" links, if hardcoded anywhere) must be preserved exactly; the repository analysis found all such links to be dynamic (built from fetched product data), so no hardcoded keys were identified as needing special handling.
- This document does **not** invent placeholder product/category data — actual content must come from exporting the real CommerceTools project (`projectKey: 'shopfrontrss'`, `src/environments/environment.ts:4`), not from fabricated seed values.

---

## 12. Frontend-to-Database Field Mapping

| Frontend field | API DTO field | Database column | Notes |
|---|---|---|---|
| `Product.id` | `ProductResponse.id` | `products.key` | Slug/routable id, not the internal UUID PK. |
| `Product.ctId` | *(removed)* | *(none)* | CT-only field, unused elsewhere in the app; dropped. |
| `Product.name` | `ProductResponse.name` | `products.name` | |
| `Product.price` | `ProductResponse.price` | `products.price` | Already-divided decimal dollars, not CT cent amounts. |
| `Product.description` | `ProductResponse.description` | `products.description` | |
| `Product.categoryId` | `ProductResponse.categoryId` | `products.category_id` | Foreign key to `categories.id`. |
| `Product.image` | `ProductResponse.image` | `products.image_url` | |
| `Product.detailedImage` | `ProductResponse.detailedImage` | `products.detailed_image_url` | |
| `Product.createdAt` | `ProductResponse.createdAt` | `products.created_at` | Used for `newArrivals` sort. |
| `Product.lastModifiedAt` | `ProductResponse.lastModifiedAt` | `products.updated_at` | |
| `CtCategory.id` | `CategoryResponse.id` | `categories.id` | |
| `CtCategory.key` | `CategoryResponse.key` | `categories.key` | Parity field, unread by current app. |
| `CtCategory.name['en-US']` | `CategoryResponse.name` | `categories.name` | Flattened from localized wrapper — required frontend change. |
| *(client-derived slug)* | `CategoryResponse.slug` (optional) | `categories.slug` | Currently computed client-side; backend field is optional/forward-compatible. |
| *(none — client-derived path)* | `CategoryResponse.imageUrl` (optional) | `categories.image_url` | Currently a client-side convention, not CT/backend data. |
| `CustomerProfile.id` | `UserResponse.id` | `users.id` | |
| `CustomerProfile.email` | `UserResponse.email` | `users.email` | |
| `CustomerProfile.firstName` | `UserResponse.firstName` | `users.first_name` | |
| `CustomerProfile.lastName` | `UserResponse.lastName` | `users.last_name` | |
| `CustomerProfile.dateOfBirth` | `UserResponse.dateOfBirth` | `users.date_of_birth` | |
| `CustomerProfile.version` | *(removed)* | *(none)* | Optimistic concurrency dropped for MVP — see API contract §4 design note. |
| `CustomerAddress.id` | `AddressResponse.id` | `addresses.id` | |
| `CustomerAddress.streetName` | `AddressResponse.streetName` | `addresses.street_name` | |
| `CustomerAddress.city` | `AddressResponse.city` | `addresses.city` | |
| `CustomerAddress.country` | `AddressResponse.country` | `addresses.country_code` | |
| `CustomerAddress.postalCode` | `AddressResponse.postalCode` | `addresses.postal_code` | |
| `CustomerProfile.defaultShippingAddressId` | `UserResponse.defaultShippingAddressId` | derived: `addresses.id` where `is_default_shipping = true` for that user | Computed at read time via join, not a direct column-to-column mapping. |
| `CustomerProfile.defaultBillingAddressId` | `UserResponse.defaultBillingAddressId` | derived: `addresses.id` where `is_default_billing = true` for that user | Same as above. |

---

## 13. Data Migration Notes

**Can reasonably be migrated:**
- Product catalog (`name`, `description`, `price`, `image`/`detailedImage` URLs, `key`, category linkage, `createdAt`) — exportable from CommerceTools' Products/Product-Projections API and mapped directly onto the `products` table using the mapping in §12.
- Categories (`id`/`key`, `name`) — exportable from CommerceTools' Categories API.
- Customer profile fields that are not secrets: `email`, `firstName`, `lastName`, `dateOfBirth`, and addresses (`streetName`, `city`, `country`, `postalCode`, and which address is currently marked default shipping/billing) — exportable from CommerceTools' Customers API.

**Should not be migrated as-is:**
- CommerceTools' internal `version` numbers (optimistic-concurrency counters) — meaningless in the new schema, which does not implement optimistic concurrency (API contract §4).
- CommerceTools' internal product `id` (as distinct from `key`) — not used anywhere in the frontend beyond the now-removed `Product.ctId` field.
- Any CommerceTools-specific metadata not exposed through the frontend's existing DTOs (the frontend only ever reads the fields enumerated in §12 — there is no evidence in this repository of any other CT customer/product field being consumed).

**Cannot be migrated at all — passwords:**
- CommerceTools stores and manages customer password hashes internally, using its own (undocumented, inaccessible) hashing scheme; this repository has no access to those hashes, and even if it did, they would not be compatible with whatever hashing algorithm the new backend adopts (§14).
- **Existing CommerceTools customer passwords cannot be migrated as plaintext or reused directly.** Unless CommerceTools exposes a supported password-hash export/verification mechanism (not evidenced anywhere in this repository), every migrated user must either:
  1. go through a forced password-reset flow on first login to the new backend, or
  2. be required to re-register.
- This repository does not contain a password-reset flow today (no "forgot password" UI/route was found in the analyzed frontend), so **implementing one is a prerequisite for a smooth customer migration**, tracked as an open question (§16), even though "password reset" itself is not a currently-implemented frontend feature and is therefore outside this schema's MVP table list.

---

## 14. Security Considerations

- **Password hashing**: `users.password_hash` must be a salted hash (e.g. bcrypt/argon2), generated by the backend at register/reset time — never derived from or equal to any CommerceTools-exported value (see §13).
- **No plaintext passwords**: never logged, never stored, never returned in any API response (`UserResponse` has no password field at all — §9 of the API contract).
- **No secrets in source control**: database connection strings/credentials must live in environment variables, not committed files — the current repository already has one clear negative example to avoid repeating (`src/environments/environment.ts` commits a CommerceTools `clientId`/`clientSecret` in plaintext); the new backend's `DATABASE_URL` and JWT signing secret must not repeat that pattern.
- **Ownership checks for addresses**: every address read/write must be scoped to `req.user.id` from the verified JWT, enforced in application code (the database's foreign key alone does not prevent a user from requesting another user's `addressId` in a URL — see API contract §5).
- **Parameterized access through Prisma**: all queries go through Prisma's generated client, which parameterizes inputs and avoids raw string-concatenated SQL by default; any raw SQL (e.g. for the partial unique indexes in §9) must use Prisma's parameterized `$queryRaw`/migration mechanisms, never string interpolation of user input.
- **Input validation**: all request bodies validated at the API boundary (email format, password strength, postal code format per country, date-of-birth-in-past) before touching the database — mirrors the validators already present in the frontend (`src/app/shared/utils/password.validator.ts`, `src/app/shared/utils/profile.validator.ts`) so client and server reject the same invalid input.
- **Production database credentials in environment variables**: `DATABASE_URL` (and any JWT secret) must be supplied via the deployment environment, not committed to the repository — this is the one explicit lesson to carry over from the current CommerceTools credential-handling mistake.

---

## 15. Out of Scope

- Carts / cart items.
- Orders / order items.
- Payments.
- Admin roles / permissions.
- Audit logs.
- Inventory management (stock counts, availability).
- Product variants (CommerceTools' `masterVariant` concept collapses to a single flat product row — no size/color/SKU variant modeling, since the frontend never reads more than `masterVariant` today).
- Multilingual product/category content (the frontend only ever reads the `'en-US'` locale — `product.adapter.ts:7,15`, `category.service.ts:20` — so `name`/`description` are plain single-language strings, not localized maps).
- Advanced discount engine (the current "old price" is a hardcoded client-side `+20`, not real data — see §7; promo codes are a static bundled JSON file, not a backend concept).

---

## 16. Open Questions

- **Password migration mechanism**: does CommerceTools offer any supported way to export/verify existing customer password hashes, or must every existing customer go through reset/re-registration? Cannot be determined from this repository.
- **Category `slug`/`image_url` ownership**: should the backend compute and own these going forward, or should the frontend keep deriving them client-side as it does today? Not resolved by any file in the repository.
- **Product/category asset hosting**: will CommerceTools-hosted image URLs remain reachable after the API cutover, or must images be re-hosted and URLs rewritten during seeding? Not stated anywhere in the repository.
- **Search indexing strategy**: trigram (`pg_trgm`) vs. `tsvector` full-text index for `products.name`/`description` — either satisfies today's fuzzy-search behavior; the choice depends on catalog size and query patterns not evidenced in this repository.
- **Email case-sensitivity**: should `users.email` uniqueness/lookup be case-insensitive (e.g. via a `citext` column or a lowercased functional unique index)? No frontend validation resolves this either way.
- **Category `key` and product `key` stability across migration**: whether the CommerceTools export process guarantees stable `key` values that exactly match what's already baked into any existing bookmarked/shared frontend URLs is a data-export question, not a schema question — flagged here because §11 depends on it.
