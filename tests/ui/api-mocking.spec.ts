import { test, expect } from '@fixtures';
import type { Page } from '@playwright/test';
import { 
    FRUITS_API,
    FRUITS_PAGE,
    mockDelay,
    mockError,
    mockJson,
    mockNetworkFailure,
    patchJson,
} from '@mocks/routes';
import { mockFruits, type Fruit } from '@mocks/fruits.data';

const fruit = (page: Page, name: string) => page.getByText(name, { exact: true });

test.describe('API mocking with page.route @ui @mock', () => {
    test('full mock: UI renders exactly the data we return', async ({ page }) => {
        await mockJson(page, FRUITS_API, mockFruits);                   // Before goto
        await page.goto(FRUITS_PAGE);

        for (const f of mockFruits) {
            await expect(fruit(page, f.name)).toBeVisible(); 
        }
        await expect(fruit(page, 'Strawberry')).toHaveCount(0);                     // real data never reached the UI
    });

    test('empty list: nothing is rendered', async ({ page }) => {
        await mockJson(page, FRUITS_API, []);
        await page.goto(FRUITS_PAGE);

        await expect(fruit(page, 'Strawberry')).toHaveCount(0);
        // Real app: assert the empty state, e.g. getByText('No fruits found')
    });

    test('patch real response: add one fruit, keep real ones', async ({ page }) => {
        await patchJson<Fruit[]>(page, FRUITS_API, (body) => [...body, { name: 'Loquat', id: 100 }]);
        await page.goto(FRUITS_PAGE);

        await expect(fruit(page, 'Loquat')).toBeVisible();                  // our addition
        await expect(fruit(page, 'Strawberry')).toBeVisible();                // real data still there
    });

    test('server error 500: request fails and no data renders', async ({ page }) => {
        await mockError(page, FRUITS_API, 500);
        const requestPromise = page.waitForRequest((r) => r.url().includes('/api/v1/fruits'));    // start waiting BEFORE goto
        await page.goto(FRUITS_PAGE);

        const req = await requestPromise;                           // proof the UI really called the API
        expect(req.method()).toBe('GET');                           
        await expect(fruit(page, 'Strawberry')).toHaveCount(0);     // UI shows no data on error
        // Real app: assert the error banner, e.g. getByRole('alert')
    });

    test('network failure: request is aborted', async ({ page }) => {
        await mockNetworkFailure(page, FRUITS_API);
        const failedPromise = page.waitForEvent('requestfailed', (r) => r.url().includes('/api/v1/fruits'));
        await page.goto(FRUITS_PAGE);

        const req = await failedPromise;
        console.log('network failure:', req.failure()?.errorText);
        expect(req.failure()).not.toBeNull();
        await expect(fruit(page, 'Strawberry')).toHaveCount(0);
    });

    test('slow API: data appears only after the delay', async ({ page }) => {
        await mockDelay(page, FRUITS_API, 2000, mockFruits);
        await page.goto(FRUITS_PAGE);

        await expect(fruit(page, 'Mock Mango')).toHaveCount(0);                         // not yet...
        await expect(fruit(page, 'Mock Mango')).toBeVisible({ timeout: 5000 });         // ...then it arrives
    });

    test('spy: UI calls the API with GET, real response passes through', async ({ page }) => {
        const calls: string[] = [];
        await page.route(FRUITS_API, async (route) => {
            calls.push(`${route.request().method()} ${route.request().url()}`);
            await route.continue();                                                     // don't change anything, just observe
        });
        await page.goto(FRUITS_PAGE);

        await expect(fruit(page, 'Strawberry')).toBeVisible();
        console.log(calls);
        expect(calls).toHaveLength(1);
        expect(calls[0]).toMatch(/^GET .*\/api\/v1\/fruits$/);
    });
});

