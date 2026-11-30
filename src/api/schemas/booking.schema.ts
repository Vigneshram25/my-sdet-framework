import type { JSONSchemaType} from 'ajv';
import type { Booking, BookingDates, BookingId, CreatedBooking } from '../models/booking';

// WHY JSONSchemaType<T>: TypeScript checks this schema against the interface.
// Remove 'lastname' from `required` → compile error. Model and schema stay in sync.

export const bookingDatesSchema: JSONSchemaType<BookingDates> = {
    type: 'object',
    properties: {
        checkin: { type: 'string', format: 'date' },                         // must be YYYY-MM-DD and a real date
        checkout: { type: 'string', format: 'date' },
    },
    required: ['checkin', 'checkout'],
    additionalProperties: false,
};

export const bookingSchema: JSONSchemaType<Booking> = {
    type: 'object',
    properties: {
        firstname: { type: 'string', minLength: 1},
        lastname: { type: 'string', minLength: 1},
        totalprice: { type: 'integer', minimum: 0},
        depositpaid: { type: 'boolean'},
        bookingdates: bookingDatesSchema,
        additionalneeds: { type: 'string' },
    },
    required: ['firstname', 'lastname', 'totalprice', 'depositpaid', 'bookingdates', 'additionalneeds'],
    additionalProperties: false,                                // extra field = contract change → fail loudly
};

// POST /booking → { bookingid, booking }
export const createdBookingSchema: JSONSchemaType<CreatedBooking> = {
    type: 'object',
    properties: {
        bookingid: { type: 'integer', minimum: 1 },
        booking: bookingSchema,
    },
    required: ['bookingid', 'booking'],
    additionalProperties: false,
};

// GET /booking → [{ bookingid }, ...]
export const bookingIdListSchema: JSONSchemaType<BookingId[]> = {
    type: 'array',
    items: {
        type: 'object',
        properties: { bookingid: { type: 'integer', minimum: 1 } },
        required: ['bookingid'],
        additionalProperties: false,
    },
};

// POST /auth → { token }
export interface AuthToken {
    token: string;
}
export const authTokenSchema: JSONSchemaType<AuthToken> = {
    type: 'object',
    properties: { token: { type: 'string', minLength: 1 } },
    required: ['token'],
    additionalProperties: false,
};
