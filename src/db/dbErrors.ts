import { errors } from "@playwright/test";
import { error } from "node:console";

/** Postgres SQLSTATE codes we assert on (the same ones you saw in DBeaver). */
export const PgError = {
    UNIQUE_VIOLATION: '23505',
    FOREIGN_KEY_VIOLATION: '23503',
    CHECK_VIOLATION: '23514',
    NOT_NULL_VIOLATION: '23502',
} as const;

/** The fields Postgres sends back with an error (subset). */
export interface PgDbError extends Error {
    code: string;           // SQLSTATE, e.g. '23505' (or 'ECONNREFUSED' if the DB is down)
    constraint?: string;    // e.g. 'customers_email_key'
    table?: string;
    column?: string;        // filled for NOT NULL violations
    detail?: string;
}

function isPgError(error: unknown): error is PgDbError {
    return error instanceof Error && typeof (error as { code?: unknown }).code === 'string';
}

/**
 * Awaits a statement that MUST fail and returns the database error.
 * If the statement succeeds, that's a bug: the DB accepted bad data.
 */
export async function captureDbError (action: Promise<unknown>): Promise<PgDbError> {
    try {
        await action;
    } catch(error) {
        if (isPgError(error)) return error;
        throw error;
    }
    throw new Error('Expected the database to REJECT this statement, but it succeded');
}
