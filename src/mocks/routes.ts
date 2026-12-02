import type { Page } from '@playwright/test';
import { resolve } from 'node:dns';

export const FRUITS_PAGE = 'https://demo.playwright.dev/api-mocking';
export const FRUITS_API =  '*/**/api/v1/fruits';                            // glob: any host, any path ending in /api/v1/fruits

/** Replace the response completely with our JSON (happy path, empty list, edge cases) */
export async function mockJson(page: Page, url: string, json: unknown, status = 200): Promise<void> {
    await page.route(url, (route) => route.fulfill({ status, json }));
}

/** Server error: 500, 503, 404... */
export async function mockError(page: Page, url: string, status = 500, body = 'Internal Server Error'): Promise<void> {
    await page.route(url, (route) => route.abort('failed'));
}

/** Slow API: wait, then respond (loading spinners, timeouts) */
export async function mockDelay(page: Page, url: string, ms: number, json: unknown): Promise<void> {
    await page.route(url, async (route) => { 
        await new Promise((resolve) => setTimeout(resolve, ms));
        await route.fulfill({ json });
    });
}

/** Network failure: the request never gets a response (offline, DNS, CORS) */
export async function mockNetworkFailure(page: Page, url: string): Promise<void> {
    await page.route(url, (route) => route.abort('failed'));
}

/** Call the REAL API, then edit its response (add/remove/change one field) */
export async function patchJson<T>(page: Page, url: string, patch: (body: T) => T): Promise<void> {
    await page.route(url, async (route) => {
        const response = await route.fetch();                                               // real network call
        const body = (await response.json()) as T;
        await route.fulfill({ response, json: patch(body) });                               // keep real status/headers, swap the body
    });
}
