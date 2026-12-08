import { test, expect } from '@fixtures';
import { captureDbError, PgError } from '@db/dbErrors';
import { after } from 'node:test';

interface ProductRow {
    id: number;
    name: string;
    price: string;                          // NUMERIC comes back as a STRING from pg
    stock: number;
}

test.describe('Shop Database @db', () => {
    test('Connected to Docker Postgres 16, not a local install', async ({ db }) => {
        const { version } = await db.one<{ version: string }>('SELECT version()');
        console.log(version);
        expect(version).toContain('PostgreSQL 16');
        expect(version).toContain('musl');      // Alpine container build (your Windows installs are 13 and 17)
    });

    test('seed: 6 products matching the Sauce Demo catalogue', async ({ db }) => {
        const rows = await db.query<ProductRow>('SELECT id, name, price, stock FROM products ORDER by id');
        expect(rows).toHaveLength(6);
        expect(rows.map((r) => r.name)).toEqual([
            'Sauce Labs Backpack',
            'Sauce Labs Bike Light',
            'Sauce Labs Bolt T-Shirt',
            'Sauce Labs Fleece Jacket',
            'Sauce Labs Onesie',
            'Test.allTheThings() T-Shirt (Red)',
        ]);
    });

    test('NUMERIC comes back as a string: compare money exactly', async ({ db }) => {
        const backpack = await db.one<ProductRow>(
            'SELECT id, name, price, stock FROM products WHERE name = $1',
            ['Sauce Labs Backpack'],
        );
        console.log(backpack);
        expect(typeof backpack.price).toBe('string');                   // '29.99', exact, no float rounding
        expect(backpack.price).toBe('29.99');
        expect(typeof backpack.stock).toBe('number');                   // INT → number
    });

    test('COUNT(*) is a bigint string unless you cast it', async ({ db }) => {
        const raw = await db.one<{ count: string }>('SELECT COUNT(*) FROM customers');
        const cast = await db.one<{ count: number }>('SELECT COUNT(*)::int as count FROM customers');
        expect(raw.count).toBe('5');
        expect(cast.count).toBe(5);
    });

    test('order totals: JOIN + GROUP BY', async ({ db }) => {
        const rows = await db.query<{ order_id: number, total: string }>(`
            SELECT o.id AS order_id, SUM(oi.quantity * oi.unit_price) AS total
            FROM orders o
            JOIN order_items oi ON oi.order_id = o.id
            GROUP BY o.id
            ORDER BY o.id`);
        const totals = Object.fromEntries(rows.map((r) => [r.order_id, r.total]));
        expect(totals).toEqual({ 1: '39.98', 2: '99.98', 3: '47.97', 4: '7.99'});
    });

    test('edge case: exactly one out-of-stock product', async ({ db }) => {
        const rows = await db.query<{ name: string }>('SELECT name FROM products WHERE stock = 0');
        expect(rows.map((r) => r.name)).toEqual(['Test.allTheThings() T-Shirt (Red)']);
    });

    // Data-driven: every constraint must REJECT bad data with the right code
    const rejectCases = [
        {
            name: 'duplicate email',
            sql: `INSERT INTO customers (first_name, last_name, email) VALUES ('Dup', 'User', 'asha.kumar@example.com')`,
            code: PgError.UNIQUE_VIOLATION,
            constraint: 'customers_email_key',
        },
        {
            name: 'order for a customer that does not exist',
            sql: 'INSERT INTO orders (customer_id) VALUES (999)',
            code: PgError.FOREIGN_KEY_VIOLATION,
            constraint: 'orders_customer_id_fkey',
        },
        {
            name: 'zero price',
            sql: `INSERT INTO products (name, price) VALUES ('Free thing', 0)`,
            code: PgError.CHECK_VIOLATION,
            constraint: 'products_price_check',
        },
        {
            name: 'invalid order status',
            sql: `UPDATE orders SET status ='LOST' WHERE id = 1`,
            code: PgError.CHECK_VIOLATION,
            constraint: 'orders_status_check',
        },
        {
            name: 'missing last name',
            sql: `INSERT INTO customers (first_name, email) VALUES ('NoLast', 'nolast@example.com')`,
            code: PgError.NOT_NULL_VIOLATION,
            column: 'last_name',
        },
    ];

    for (const c of rejectCases) {
        test(`rejects ${c.name} (${c.code})`, async ({ db }) => {
            const err = await captureDbError(db.query(c.sql));
            console.log(`${c.name} -> ${err.code} ${err.constraint ?? err.column ?? ''}`);
            expect(err.code, `wrong error: ${err.message}`).toBe(c.code);
            if (c.constraint) expect(err.constraint).toBe(c.constraint);
            if (c.column) expect(err.column).toBe(c.column);
        });
    }

    test('transaction rollback leaves no trace', async ({ db }) => {
        const email = `qa.${Date.now()}@example.com`;

        await db.inTransactionThenRollback(async (tx) => {
            await tx.query('INSERT into customers (first_name, last_name, email) VALUES ($1, $2, $3)', ['Temp', 'Tester', email]);
            const inside = await tx.query('SELECT email from customers WHERE email = $1', [email]);
            expect(inside.rowCount).toBe(1);                    // visible INSIDE the transaction
        });

        const after = await db.query('SELECT 1 from customers WHERE email =$1', [email]);
        expect(after).toHaveLength(0);                              // gone after ROLLBACK
    });

    test('parameterised queries block SQL injection', async({ db }) => {
        const attack = `' OR '1'='1`;

        // ❌ NEVER do this in real code: input glued into SQL
        const unsafe = await db.query(`SELECT email from customers WHERE email = '${attack}'`);
        // ✅ value sent separately as $1: treated as plain text
        const safe = await db.query('SELECT email FROM customers where email = $1', [attack]);

        expect(unsafe).toHaveLength(5);                 // the attack returned EVERY customer
        expect(safe).toHaveLength(0);                  // no customer has that literal email
    });
});
