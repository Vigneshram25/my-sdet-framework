INSERT INTO customers (first_name, last_name, email, postal_code) VALUES
('Vignesh', 'QA',       'vignesh.qa@example.com',   '600001'),
('Asha',    'Kumar',    'asha.kumar@example.com',   '560001'),
('Ravi',    'Shankar',  'ravi.s@example.com',       '500001'),
('Meena',   'Iyer',     'meena.i@example.com',      '400001'),
('John',    'Doe',      'john.doe@example.com',     '110001');

INSERT INTO products (name, price, stock) VALUES
('Sauce Labs Backpack',                 29.99,  50),
('Sauce Labs Bike Light',               9.99,   120),
('Sauce Labs Bolt T-Shirt',             15.99,  80),
('Sauce Labs Fleece Jacket',            49.99,  30),
('Sauce Labs Onesie',                   7.99,   60),
('Test.allTheThings() T-Shirt (Red)',   15.99,  0);             -- out of stock: a useful edge case

INSERT INTO orders (customer_id, status) VALUES
(1, 'PAID'), (1, 'SHIPPED'), (2, 'PENDING'), (3, 'CANCELLED');

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
(1, 1, 1, 29.99), (1, 2, 1, 9.99),                              -- order 1: backpack + bike light = 39.98
(2, 4, 2, 49.99),                                               -- order 2: 2 fleece jackets = 99.98
(3, 3, 3, 15.99),                                               -- order 3: 3 t-shirts = 47.97
(4, 5, 1, 7.99);                                                -- order 4: cancelled onesie
