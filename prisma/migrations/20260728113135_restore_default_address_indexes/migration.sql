-- Restores the two partial unique indexes from the init migration, which
-- Postgres silently cascade-dropped when 20260728112552_convert_ids_to_uuid
-- dropped and recreated addresses.user_id. Not expressible in schema.prisma
-- (see docs/DATABASE_SCHEMA.md §9-§10) so Prisma's diff can't regenerate them.

-- CreateIndex
CREATE UNIQUE INDEX "addresses_one_default_shipping_per_user" ON "addresses" ("user_id") WHERE "is_default_shipping";

-- CreateIndex
CREATE UNIQUE INDEX "addresses_one_default_billing_per_user" ON "addresses" ("user_id") WHERE "is_default_billing";
