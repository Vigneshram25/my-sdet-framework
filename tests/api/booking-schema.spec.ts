import { test, expect } from '@fixtures';
import { buildBooking } from '../../src/api/models/booking';
import {
    authTokenSchema,
    bookingIdListSchema,
    bookingSchema,
    createdBookingSchema,
} from '../../src/api/schemas/booking.schema';
import { checkSchema, validateSchema, SchemaError } from '../../src/utils/schemaValidator';
import { env } from '../../src/config/env';

test.describe('Booking API schema @api @schema', () => {
    const createdIds: number[] = [];
    const basic = `Basic ${Buffer.from(`${env.bookerUser}:${env.bookerPassword}`).toString('base64')}`;

    test.afterEach(async ({ request }) => {
        while (createdIds.length) {
            const id = createdIds.pop()!;
            await request.delete(`/booking/${id}`, { headers: { Authorization: basic } });
        }
    });

    test('GET /booking list matches schema', async ({ request }) => {
        const res =  await request.get('/booking');
        expect(res.status()).toBe(200);

        const body: unknown = await res.json();                 // unknown, not any → custom matchers available
        expect(body).toMatchSchema(bookingIdListSchema);
    });

    test('POST /booking response matches schema and is typed', async ({ request }) => {
        const payload = buildBooking({ firstname: 'Schema' });
        const res = await request.post('/booking', { data: payload });
        expect(res.status(), `POST failed: ${await res.text()}`).toBe(200);

        // unknown → CreatedBooking. Autocomplete works from here on.
        const body = validateSchema(createdBookingSchema, await res.json(), 'POST /booking');
        createdIds.push(body.bookingid);

        expect(body.booking.firstname).toBe('Schema');
        expect(body.booking.bookingdates).toEqual(payload.bookingdates);
    });

    test('GET /booking/:id matches booking schema', async ({ request }) => {
        const created = await request.post('/booking', { data: buildBooking() });
        const { bookingid } = validateSchema(createdBookingSchema, await created.json());
        createdIds.push(bookingid);

        const res = await request.get(`/booking/${bookingid}`);
        expect(res.status()).toBe(200);

        const body: unknown = await res.json();
        expect(body).toMatchSchema(bookingSchema);
    });

    test('POST /auth token matches schema', async ({ request }) => {
        const res = await request.post('/auth', {
            data: { username: env.bookerUser, password: env.bookerPassword },
        });
        const body: unknown = await res.json();
        expect(body).toMatchSchema(authTokenSchema);
    });

    // "Test your test": prove the validator actually catches contract drift
    test('validator reports every broken field', async () => {
        const broken = {
            firstname: 'Jim',
            //lastname missing
            totalprice: '111',  //string instead of integer
            depositpaid: true,
            bookingdates: { checkin: '2026-13-45', checkout: '2026-12-05' },    // impossible date
            additionalneeds: 'Breakfast',
            hacked: true,                           // unexpected extra field
        };

        const errors = checkSchema(bookingSchema, broken);
        console.log(errors);
        const report = errors.join('\n');

        expect(errors).toHaveLength(4);
        expect(report).toContain("must have required property 'lastname'");
        expect(report).toContain('/totalprice must be integer');
        expect(report).toContain('/bookingdates/checkin must match format "date"');
        expect(report).toContain("must NOT have additional properties -> 'hacked'");

        expect(broken).not.toMatchSchema(bookingSchema);
    });

    test('validateSchema throws SchemaError with details', async () => {
        expect(() => validateSchema(bookingSchema, { firstname: 'Only' }, 'fake')).toThrow(SchemaError);
        expect(() => validateSchema(bookingSchema, { firstname: 'Only' }, 'fake')).toThrow(
            /fake failed schema validation/,
        );
    });

});
