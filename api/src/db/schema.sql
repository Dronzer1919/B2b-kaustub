CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS suppliers (
  id text PRIMARY KEY,
  category text NOT NULL,
  country text NOT NULL,
  verified boolean NOT NULL,
  rating double precision NOT NULL,
  ships_to text[] NOT NULL,
  doc jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text NOT NULL,
  password_hash text NOT NULL,
  name text NOT NULL,
  company text NOT NULL,
  role text NOT NULL CHECK (role IN ('buyer', 'supplier', 'admin')),
  supplier_id text REFERENCES suppliers
);
-- Added after the first release, so databases that already exist get the column too.
ALTER TABLE users ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
  CHECK (status IN ('active', 'suspended'));
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (lower(email));

CREATE SEQUENCE IF NOT EXISTS ids;

CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  position bigint NOT NULL,
  supplier_id text NOT NULL REFERENCES suppliers,
  owner_id text REFERENCES users,
  name text NOT NULL,
  headline text,
  category text NOT NULL,
  subcategory text,
  art text,
  unit text NOT NULL,
  currency text NOT NULL,
  price numeric(14, 2) NOT NULL,
  moq integer NOT NULL,
  lead_time_days integer NOT NULL,
  units_sold integer NOT NULL DEFAULT 0,
  reviews integer NOT NULL DEFAULT 0,
  discount_percent integer NOT NULL DEFAULT 0,
  sample_price numeric(14, 2) NOT NULL,
  tiers jsonb NOT NULL,
  attributes jsonb NOT NULL DEFAULT '[]',
  description text NOT NULL,
  photo text
);
CREATE UNIQUE INDEX IF NOT EXISTS products_name ON products (name);
CREATE INDEX IF NOT EXISTS products_position ON products (position);
CREATE INDEX IF NOT EXISTS products_category ON products (category, position);
CREATE INDEX IF NOT EXISTS products_subcategory ON products (subcategory, position);
CREATE INDEX IF NOT EXISTS products_supplier ON products (supplier_id, position);
CREATE INDEX IF NOT EXISTS products_price ON products (price, position);
CREATE INDEX IF NOT EXISTS products_sold ON products (units_sold DESC, position);
CREATE INDEX IF NOT EXISTS products_search
  ON products USING gin (name gin_trgm_ops, headline gin_trgm_ops);

CREATE TABLE IF NOT EXISTS reviews (
  id bigserial PRIMARY KEY,
  product_id text REFERENCES products,
  author text NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL
);
CREATE INDEX IF NOT EXISTS reviews_product ON reviews (product_id);

CREATE TABLE IF NOT EXISTS rfqs (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES users,
  product_id text REFERENCES products,
  supplier_ids text[] NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL,
  quotes jsonb NOT NULL DEFAULT '[]',
  doc jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS rfqs_buyer ON rfqs (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS rfqs_suppliers ON rfqs USING gin (supplier_ids);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES users,
  supplier_id text NOT NULL REFERENCES suppliers,
  status text NOT NULL,
  created_at timestamptz NOT NULL,
  doc jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_buyer ON orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_supplier ON orders (supplier_id, created_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id text PRIMARY KEY,
  buyer_id text NOT NULL REFERENCES users,
  supplier_id text NOT NULL REFERENCES suppliers,
  product_id text,
  product_name text,
  updated_at timestamptz NOT NULL,
  UNIQUE (buyer_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id bigserial PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES conversations,
  sender text NOT NULL,
  body text NOT NULL,
  at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation_id, id);

CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL);

-- Private to the manufacturer and administrators.
CREATE TABLE IF NOT EXISTS supplier_documents (
  id text PRIMARY KEY,
  supplier_id text NOT NULL REFERENCES suppliers,
  name text NOT NULL,
  size integer NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  content text NOT NULL
);
CREATE INDEX IF NOT EXISTS supplier_documents_supplier ON supplier_documents (supplier_id);

-- Pictures the supplier uploaded, main one first. `photo` repeats the first.
ALTER TABLE products ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]';

-- Self-registered manufacturers stay 'pending' until an administrator approves them.
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved'
  CHECK (status IN ('pending', 'approved'));
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS registration jsonb;

-- Threads between administrators and a manufacturer. There is one per manufacturer.
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS support boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS conversations_support ON conversations (supplier_id) WHERE support;
