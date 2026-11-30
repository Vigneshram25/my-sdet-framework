import { test as base } from '@playwright/test';
import { LoginPage } from '@pages/LoginPage';
import { InventoryPage } from '@pages/InventoryPage';
import { CartPage } from '@pages/CartPage';
import { CheckoutPage } from '@pages/CheckoutPage';
import { BookingApi } from '@api/BookingApi';

// 1) Describe what each fixture gives a test
type Fixtures = {
    loginPage: LoginPage;
    inventoryPage: InventoryPage;
    cartPage: CartPage;
    checkoutPage: CheckoutPage;
    bookingApi: BookingApi;                     //API client with auto-login and auto-cleanup
};

// 2) Teach Playwright how to build each one
//      code BEFORE use() = setup, code after use() = teardown
//      A fixture is only created if the tests ask for it by name

export const test = base.extend<Fixtures> ({
    loginPage: async ({ page }, use ) => {await use (new LoginPage(page)); },
    inventoryPage: async ({ page }, use) => {await use (new InventoryPage(page)); },
    cartPage: async ({ page }, use) => {await use (new CartPage(page)); },
    checkoutPage: async({ page }, use) => {await use (new CheckoutPage(page)); },

    bookingApi: async ({ request }, use) => {
        const api = new BookingApi(request);                // setup: uses the project's baseURL + headers
        await use(api);                                     // the test runs here
        await api.cleanup();                                // teardown: delete EVERYTHING this test created, pass or fail
    }
});

// 3) Re-export expect so specs import BOTH from '@Fixtures'
export {expect} from '../utils/matchers';
