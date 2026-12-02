import type { JSONSchemaType } from "ajv";
import type { Fruit } from "@mocks/fruits.data";

// Third-party demo API → loose (additionalProperties: true), as decided in 4.5
export const fruitSchema: JSONSchemaType<Fruit> = {
    type: 'object',
    properties: {
        name: { type: 'string', minLength: 1 },
        id: { type: 'integer', minimum: 1},
    },
    required: ['name', 'id'],
    additionalProperties: true,
};

export const fruitListSchema: JSONSchemaType<Fruit[]> = {
    type: 'array',
    items: fruitSchema,
    minItems: 1,
};
