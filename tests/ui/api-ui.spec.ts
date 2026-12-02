import { test, expect } from '@fixtures';
import { env, SITES } from '@config/env';
import { fruitListSchema } from '@api/schemas/fruit.schema';
import { checkSchema, validateSchema } from '@utils/schemaValidator';
import { FRUITS_PAGE } from '@mocks/routes';
import { mockFruits } from '@mocks/fruits.data';

const FRUITS_API_URL = `${FRUITS_PAGE}/api/v1/fruits`;

test.describe('Hybrid API + UI @ui @hybrid', () => {
    test('UI ↔ API consistency: every fruit from the API is on screen', async ({ page, request }) => {
        // 1) Ask the API directly (no browser)
        const result = await request.get(FRUITS_API_URL);
        expect(result.status()).toBe(200);
        const apiFruits = validateSchema(fruitListSchema, await result.json(), 'GET /api/v1/fruits');
        console.log(`API  returned ${apiFruits.length} fruits`);

        // 2) Load the real UI and compare
        await page.goto(FRUITS_PAGE);
        for (const f of apiFruits) {
            await expect(page.getByText(f.name, { exact: true }), `"${f.name}" from API is missing in UI`).toBeVisible();
        }
    });

    test('mock data follows the real API contract', async () => {
        // The 4.6 mocks must pass the SAME schema as the real API, or they're lying
        expect(checkSchema(fruitListSchema, mockFruits)).toEqual([]);
    });

    test('page.request shares cookies with the browser; request fixture does not', async ({ page, request }) => {
        // Login through the BROWSER's request context (not the UI form)
        const login = await page.request.post(`${SITES.dummyJson}/auth/login`, {
            data: { username: env.dummyUser, password: env.dummyPassword },
        });
        expect(login.status()).toBe(200);

        const cookies = await page.context().cookies(SITES.dummyJson);
        console.log('cookies now in the browser:', cookies.map((c) => c.name));
        expect(cookies.length).toBeGreaterThan(0);

        // Separate context → no cookie → rejected
        const isolated = await request.get(`${SITES.dummyJson}/auth/me`);
        expect(isolated.status()).toBe(401);
    });
});
