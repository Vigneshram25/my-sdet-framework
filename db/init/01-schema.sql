-- Shop schema: 4 tables, each with constraints that protect the data.
-- Constraints are what DB tests verify: the database must REJECT bad data.

CREATE TABLE customers (
    id                  SERIAL PRIMARY KEY,
    first_name          VARCHAR(50) NOT NULL,
    last_name           VARCHAR(50) NOT NULL,
    email               VARCHAR(120) NOT NULL UNIQUE,                   -- no duplicate accounts
    postal_code         VARCHAR(10),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE products (
    id                  SERIAL PRIMARY KEY,
    name                VARCHAR(100) NOT NULL UNIQUE,
    price               NUMERIC(10, 2) NOT NULL CHECK (price > 0),       -- money: NUMERIC, never FLOAT
    stock               INT NOT NULL DEFAULT 0 CHECK (stock >= 0)
);

CREATE TABLE orders (
    id                  SERIAL PRIMARY KEY,
    customer_id         INT NOT NULL REFERENCES customers(id),          -- foreign key: customer must exist
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING',
                        CHECK (status IN ('PENDING', 'PAID', 'SHIPPED', 'CANCELLED')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
    id                  SERIAL PRIMARY KEY,
    order_id            INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,   -- delete order → delete its items
    product_id          INT NOT NULL REFERENCES productS(id),
    quantity            INT NOT NULL CHECK (quantity > 0),
    unit_price          NUMERIC(10, 2) NOT NULL CHECK (unit_price > 0)      -- price at time of purchase
);
