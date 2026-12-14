import { defineConfig } from "@playwright/test";
import baseConfig from './playwright.config';

const SHOP_URL = 'http://localhost:3100';

// Separate config: only THIS suite starts the demo shop and needs Docker.
// UI/API suites keep running without them.
export default defineConfig ({
    ...baseConfig,
    testDir: './tests/fullstack',
    workers: 1, // tests share stock levels: one at a time
    projects: [
        {
            name: 'fullstack',
            testDir: './tests/fullstack',
            use: { baseURL: SHOP_URL }, // page.goto('/') and request.post('/api/...') hit the shop
        },
    ],
    webServer:  {
        command: 'node demo-shop/server.cjs',
        url: `${SHOP_URL}/health`,              // Playwright waits until this returns 200 (DB reachable)
        reuseExistingServer: !process.env.CI,   // locally, reuse it if you already started it
        timeout: 30_000,
    },
});
