import { test, expect } from '@fixtures';
import type { DbClient } from '@db/DbClient';

const CUSTOMER = 'meena.i@example.com';     // seeded customer with no orders
const BACKPACK = 1;                         // 29.99
const BIKE_LIGHT = 2;                       // 9.99
const BOLT_SHIRT = 3;                       // 15.99
const OUT_OF_STOCK = 6;                    // stock 0

async function stockOf(db: DbClient, productId: number): Promise<number> {
    const row = await db.one<{ stock: number }>('SELECT stock FROM products WHERE id = $1', [productId]);
    return row.stock;
}

async function orderCount(db: DbClient): Promise<number> {
    return(await db.one<{ n: number }>('SELECT COUNT(*)::int AS n FROM orders')).n;
}

test.describe('Full stack: UI/API -> database @fullstack', () => {
    test.describe.configure({ mode: 'serial' });            // shared stock levels → no parallel runs

    const createdOrders: number[] = [];

    // Put the database back exactly as the seed left it
    test.afterEach(async ({ db }) => {
        for(const id of createdOrders.splice(0)) {
            await db.query(
                `UPDATE products p SET stock = p.stock + oi.quantity
                FROM order_items oi JOIN orders o ON o.id = oi.order_id
                WHERE oi.order_id = $1 AND p.id = oi.product_id And o.status <> 'CANCELLED'`,
                [id],
            );
            await db.query('DELETE FROM orders WHERE id = $1', [id]);       // ON DELETE CASCADE removes its items
        }
    });

    test('API order is saved correctly in the database', async ({ request, db }) => {
        const stockBefore = await stockOf(db, BACKPACK);

        const res = await request.post('/api/orders', {
            data: { email: CUSTOMER, items: [{ productId: BACKPACK, quantity: 2 }] },
        });
        expect(res.status()).toBe(201);
        const body = (await res.json()) as { id: number; total: string; status: string };
        createdOrders.push(body.id);

        // VERIFY in the DB: customer, status, items, price, stock
        const order = await db.one<{ email: string; status: string }>(
            `SELECT c.email, o.status FROM orders o join customers c ON c.id = o.customer_id WHERE o.id = $1`,
            [body.id],
        );
        expect(order).toEqual({ email: CUSTOMER, status: 'PENDING' });

        const items = await db.query<{ product_id: number; quantity: number; unit_price: string }>(
            'SELECT product_id, quantity, unit_price FROM order_items WHERE order_id = $1',
            [body.id],
        );
        expect(items).toEqual([{ product_id: BACKPACK, quantity: 2, unit_price: '29.99' }]);

        expect(body.total).toBe('59.98');
        expect(await stockOf(db, BACKPACK)).toBe(stockBefore - 2);
    });

    test('order placed in the UI lands in the database with the same total', async ({ page, db }) => {
        await page.goto('/');
        await page.getByTestId('customer-email').fill(CUSTOMER);
        await page.getByTestId(`qty-${BACKPACK}`).fill('1');
        await page.getByTestId(`qty-${BIKE_LIGHT}`).fill('1');
        await page.getByTestId('place-order').click();

        await expect(page.getByTestId('order-confirmation')).toBeVisible();
        const orderId = Number(await page.getByTestId('order-id').textContent());
        createdOrders.push(orderId);
        const uiTotal = await page.getByTestId('order-total').textContent();

        const { total } = await db.one<{ total: string }>(
            'SELECT SUM(quantity * unit_price) AS total FROM order_items WHERE order_id = $1',
            [orderId],
        );
        expect(uiTotal).toBe('39.98');              // same basket as your Sauce Demo checkout test
        expect(total).toBe(uiTotal);                // UI and DB agree
    });

    test('receipt opens in a new tab and matches the database', async ({ page, context, db }) => {
        await page.goto('/');
        await page.getByTestId('customer-email').fill(CUSTOMER);
        await page.getByTestId(`qty-${BOLT_SHIRT}`).fill('3');
        await page.getByTestId('place-order').click();
        const orderId = Number(await page.getByTestId('order-id').textContent());
        createdOrders.push(orderId);

        const[receipt] = await Promise.all([
            context.waitForEvent('page'),                       // start waiting BEFORE the click
            page.getByTestId('receipt-link').click(),
        ]);
        await receipt.waitForLoadState();

        const dbOrder = await db.one<{ status: string; total: string}>(
            `SELECT o.status, SUM(oi.quantity * oi.unit_price)::text AS total
            FROM orders o JOIN order_items oi ON oi.order_id = o.id
            WHERE o.id = $1 GROUP BY o.status`,
            [orderId],
        );
        await expect(receipt.getByTestId('receipt-order-id')).toHaveText(String(orderId));
        await expect(receipt.getByTestId('receipt-total')).toHaveText(dbOrder.total);               // '47.97'
        await expect(receipt.getByTestId('receipt-status')).toHaveText(dbOrder.status);
        await receipt.close();
    });

    test('out-of-stock order shows an error in the UI and writes nothing', async ({ page, db }) => {
        const before = await orderCount(db);

        await page.goto('/');
        await page.getByTestId('customer-email').fill(CUSTOMER);
        await page.getByTestId(`qty-${OUT_OF_STOCK}`).fill('1');
        await page.getByTestId('place-order').click();

        await expect(page.getByRole('alert')).toContainText('not enough stock');
        expect(await orderCount(db)).toBe(before);                                  // rollback: no half-written order
    });

    test('cancelling an order restores stock and updates the status', async ({ request, db }) => {
        const stockBefore = await stockOf(db, BIKE_LIGHT);

        const created = (await (await request.post('/api/orders', {
            data: { email: CUSTOMER, items: [{ productId: BIKE_LIGHT, quantity: 3 }] },
        })).json()) as { id: number };
        createdOrders.push(created.id);
        expect(await stockOf(db, BIKE_LIGHT)).toBe(stockBefore - 3);

        const cancel = await request.post(`/api/orders/${created.id}/cancel`);
        expect(cancel.status()).toBe(200);

        const { status } = await db.one<{ status: string }>('SELECT status FROM orders WHERE id = $1', [created.id]);
        expect(status).toBe('CANCELLED');
        expect(await stockOf(db, BIKE_LIGHT)).toBe(stockBefore);            // stock is back
    });

    test('invalid quantity is rejected with 400 and nothing is written', async ({ request, db }) => {
        const before = await orderCount(db);
        const res = await request.post('/api/orders', {
            data: { email: CUSTOMER, items: [{ productId: BACKPACK, quantity: 0 }] },
        });
        expect(res.status()).toBe(400);
        expect(await orderCount(db)).toBe(before);
    });
});
