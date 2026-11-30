import { expect as baseExpect } from '@playwright/test';
import type { AnySchema } from 'ajv';
import { checkSchema } from './schemaValidator';

// WHY: tests read like English → expect(body).toMatchSchema(bookingSchema)
// and the failure message lists every broken field.

export const expect = baseExpect.extend({
    toMatchSchema(received: unknown, schema: AnySchema) {
        const errors = checkSchema(schema, received);
        const pass = errors.length === 0;
        return {
            pass,
            name: 'toMatchSchema',
            message: () =>
                pass
            ? 'Expected value NOT to match the schema, but it did.'
            : `Schema validation faied:\n - ${errors.join('\n - ')}\n\nReceived:\n${JSON.stringify(received, null, 2)}` ,
        };
    },
});