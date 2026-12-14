// Demo shop = "the app under test". Express API + receipt page, backed by your Docker Postgres.
// Plain CommonJS JavaScript so Node runs it directly: node demo-shop/server.cjs
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const express = require('express');
const { Pool } = require('pg');

const PORT = Number(process.env.SHOP_PORT || 3100);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));    // serves index.html at "/"

const escapeHtml = (s) => 
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** One order with its items and total (total as exact text, e.g. '39.98'). */
async function getOrder(id) {
    const { rows } = await pool.query(
        `SELECT o.id, o.status, c.email, 
        COALESCE(SUM(oi.quantity * oi.unit_price), 0)::numeric(10, 2)::text AS total
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE o.id = $1
        GROUP BY o.id, c.email`,
        [id],
    );
    if (rows.length === 0) return null;
    const items = await pool.query(
        `SELECT oi.product_id AS "productId", p.name, oi.quantity, oi.unit_price::text AS "unitPrice" 
        FROM order_items oi JOIN products p ON p.id = oi.Product_id
        WHERE oi.order_id = $1 ORDER BY oi.id`,
        [id],
    );
    return { ...rows[0], items: items.rows };
}

app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1');   // fails (500) if the database is down
    res.json({ ok: true });
});

app.get('/api/products', async (_req, res) => {
    const { rows } = await pool.query('SELECT id, name, price, stock FROM products ORDER BY id');
    res.json(rows);
});

app.post('/api/orders', async(req, res) => {
    const { email, items } = req.body ?? {};
    if (typeof email !== 'string' || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'email and at least one item are required' });
    }
    for (const it of items) {
        if (!Number.isInteger(it.productId) || !Number.isInteger(it.quantity) || it.quantity <= 0) {
            return res.status(400).json({ error: 'each item needs a product id and a positive whole quantity' });
        }
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');        // all-or-nothing: no half-written orders
        const customer = await client.query('SELECT id FROM customers WHERE email = $1', [email]);
        if (customer.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: `no customer with email ${email}` });
        }

        const order = await client.query(
            'INSERT INTO orders (customer_id, status) VALUES ($1, $2) RETURNING id',
            [customer.rows[0].id, 'PENDING'],
        );
        const orderId = order.rows[0].id;

        for (const it of items) {
            // FOR UPDATE locks the product row so two orders can't both take the last item
            const product = await client.query('SELECT id, name, price, stock FROM products WHERE id = $1 FOR UPDATE', [it.productId]);
            if (product.rowCount === 0) {
                await client.query('ROLLBACK');
                return res.status(404).json({ error: `no product with id ${it.productId}` });
            }
            const p = product.rows[0];
            if (p.stock < it.quantity) {
                await client.query('ROLLBACK');
                return res.status(409).json({ error: `not enough stock for ${p.name}` });
            }
            await client.query(
                'INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
                [orderId, p.id, it.quantity, p.price],
            );
            await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [it.quantity, p.id]);
        }

        await client.query('COMMIT');
        res.status(201).json(await getOrder(orderId));
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
});

app.get('/api/orders/:id', async(req, res) => {
    const id = Number(req.params.id);
    const order = Number.isInteger(id) ? await getOrder(id): null;
    if (!order) return res.status(404).json({ error: 'order not found' });
    res.json(order);
});

app.post('/api/orders/:id/cancel', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(404).json({ error: 'order not found' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const current = await client.query('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id]);
        if (current.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'order not found' });
        }
        if (['CANCELLED', 'SHIPPED'].includes(current.rows[0].status)) {
            await client.query('ROLLBACK');
            return res.status(409).json({ error: `cannot cancel a ${current.rows[0].status} order` });
        }
        // put the stock back
        await client.query(
            `UPDATE products p SET stock = p.stock + oi.quantity
            FROM order_items oi WHERE oi.order_id = $1 AND p.id = oi.product_id`,
            [id],
        );
        await client.query(`UPDATE orders SET status = 'CANCELLED' WHERE id = $1`, [id]);
        await client.query('COMMIT');
        res.json(await getOrder(id));
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
});

// Receipt page, opened in a NEW TAB from the shop (good multi-window practice)
app.get('/receipt/:id', async (req, res) => {
    const id = Number(req.params.id);
    const order = Number.isInteger(id) ? await getOrder(id): null;
    if (!order) return res.status(404).send('<h1> Order not found</h1>');

    const rows = order.items
        .map((i) => `<tr><td>${escapeHtml(i.name)}</td><td>${i.quantity}</td><td>${i.unitPrice}</td></tr>`)
        .join('');
    res.send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt #${order.id}</title></head>
<body>
  <h1>Receipt for order #<span data-test="receipt-order-id">${order.id}</span></h1>
  <p>Customer: <span data-test="receipt-email">${escapeHtml(order.email)}</span></p>
  <p>Status: <span data-test="receipt-status">${order.status}</span></p>
  <table border="1" cellpadding="6">
    <thead><tr><th>Product</th><th>Qty</th><th>Unit price</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p>Total: <span data-test="receipt-total">${order.total}</span></p>
</body></html>`);
});

// Express 5 forwards errors from async handlers here
app.use((err, _req, res, _next) => {
    console.error('[shop] error:', err.message);
    res.status(500).json({ error: 'internal error' });
});

app.listen(PORT, () => console.log(`[shop] running on http://localhost:${PORT}`));
