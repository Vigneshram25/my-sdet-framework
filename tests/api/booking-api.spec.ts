import { test, expect } from '@fixtures';
import { buildBooking } from '@api/models/booking';
import { APIError } from '@utils/errors';


// Same coverage as booking-crud.spec.ts, but through the API LAYER:
// no URLs, no tokens, no logging code, no afterEach cleanup in the test file.

test.describe('BookingApi (framework style)', () => {
    
    test('create returns exactly what we sent @smoke @api', async ({ bookingApi }) => {
        const newBooking = buildBooking();
        const created = await bookingApi.create(newBooking);

        expect(created.bookingid).toBeGreaterThan(0);
        expect(created.booking).toEqual(newBooking);
    });

    test('full CRUD lifecycle @regression @api', async ({ bookingApi }) => {
        const { bookingid: id } = await bookingApi.create(buildBooking());

        expect((await bookingApi.getById(id)).firstname).toBe('Vignesh');

        const updated = await bookingApi.update(id, buildBooking({ firstname: 'Ram', totalprice: 2000}));
        expect(updated.firstname).toBe('Ram');
        expect(updated.totalprice).toBe(2000);

        const patched = await bookingApi.partialUpdate(id, {additionalneeds: 'Late Checkout' });
        expect(patched.additionalneeds).toBe('Late Checkout');
        expect(patched.firstname).toBe('Ram');                                                      // untouched by PATCH

        await bookingApi.remove(id);
        expect((await bookingApi.getRaw(id)).status).toBe(404);
    });

    test('list can filter by firstname @api', async ({ bookingApi }) => {
        const unique = `Filter${Date.now()}`;
        const { bookingid } = await bookingApi.create(buildBooking({ firstname: unique }));

        const results = await bookingApi.list({ firstname: unique });
        expect(results.map((r) => r.bookingid)).toContain(bookingid);
    });

    // ---------- negative tests use the "raw" methods ----------
    test('update without a token is forbidden @api @security', async ({ bookingApi}) => {
        const { bookingid } = await bookingApi.create(buildBooking());                              // 1) create a VALID booking
        const res = await bookingApi.updateRaw(bookingid, buildBooking({ firstname: 'Hacker' }));   // 2) update with NO headers
        expect(res.status).toBe(403);                                                               // 3) must be forbidden                                   
    });

    test('create with missing fields is rejected @api @regression', async ({ bookingApi }) => {
        const res = await bookingApi.createRaw({ firstname: 'OnlyName:'});
        expect(res.status).toBeGreaterThanOrEqual(400);                                       // today 500: see known bug in Lesson 4.2
    });

    test('happy-path methods FAIL FAST with a typed Error @Api', async ({ bookingApi}) => {
        // getById expects 200; a missing id gives 404, so it throws APIError with the status
        await expect(bookingApi.getById(999999999)).rejects.toThrow(APIError);
        await expect(bookingApi.getById(999999999)).rejects.toMatchObject( { status: 404 });
    });

    test('wrong credentials make login throw @api @security', async ({ bookingApi }) => {
        await expect(bookingApi.login('admin', 'wrong')).rejects.toThrow('Login failed: Bad credentials');
    });

});

