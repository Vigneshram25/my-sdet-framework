import Ajv, { type AnySchema, type ErrorObject, type JSONSchemaType } from 'ajv';
import addFormats from 'ajv-formats';


// ONE shared instance: ajv compiles each schema once and caches it (fast).
// allErrors: report EVERY problem, not just the first one.

const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);

export class SchemaError extends Error {
    constructor(
        public readonly label: string,
        public readonly errors: string[],
    ) {
        super(`${label} failed schema validation:\n - ${errors.join('\n - ')}`);
        this.name = 'SchemaError';
    }
}

// "/totalprice must be integer"
function describe(e: ErrorObject): string {
    const where = e.instancePath || '(root)';
    const extra = 
        e.keyword === 'additionalProperties'
        ? ` -> '${(e.params as { additionalProperty: string }).additionalProperty}'`
        : '';
    return `${where} ${e.message}${extra}`;
}

/** Returns a list of problems. An empty array means valid. Never throws. */
export function checkSchema(schema: AnySchema, data: unknown): string[] {
    const validate = ajv.compile(schema);
    return validate(data) ? [] : (validate.errors ?? []).map(describe);
}

/**
 * Validates AND narrows the type: unknown in, Booking out.
 * Throws SchemaError with every problem listed.
 */

export function validateSchema<T>(schema: JSONSchemaType<T>, data: unknown, label = 'response'): T {
    const errors = checkSchema(schema, data);
    if (errors.length) throw new SchemaError(label, errors); 
    return data as T;
}
