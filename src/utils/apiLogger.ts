import type { APIResponse } from '@playwright/test';

/**
 * Safe API logging for tests.
 *
 * WHY: console output ends up in CI logs AND in the HTML report artifact.
 * On a public repo both can be read by anyone, so we never print raw
 * tokens, passwords or personal data.
 *
 * - Locally: logs are ON (handy while writing tests), but always redacted.
 * - On CI:   logs are OFF unless you set API_LOGS=true (less noise, less risk).
 */

// Any JSON key whose name matches this is replaced with '***'
// (credentials + personal data: DummyJSON's fake users have ssn, card, iban, email, phone...)
const SENSITIVE_KEY =
    /token|password|secret|authorization|cookie|ssn|card|iban|wallet|^ein$|^ip$|macaddress|email|phone|birthdate|address/i;

const LOGS_ON = !process.env.CI || process.env.API_LOGS === 'true';

/** Recursively copy a value, masking sensitive keys. The original is not changed. */
export function redact(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(redact);
    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value as Record<string, unknown>).map(([key, v]) => [
                key,
                SENSITIVE_KEY.test(key) ? '***' : redact(v),
            ]),
        );
    }
    return value;
}

/** Show only the first 4 characters of a secret, e.g. 'b0ee***' */
export function mask(secret: string | undefined | null): string {
    if (!secret) return '(empty)';
    return secret.length <= 4 ? '***' : `${secret.slice(0, 4)}***`;
}

/** Log status + redacted body of an API response. */
export async function logResponse(label: string, response: APIResponse): Promise<void> {
    if (!LOGS_ON) return;

    const text = await response.text();                 // raw body (works for JSON and plain text)
    let body: unknown = text.length > 200 ? `${text.slice(0, 200)}…` : text;
    try { body = redact(JSON.parse(text)); } catch { /* not JSON, e.g. "Created" from DELETE */ }

    console.log(`\n===== ${label} =====`);
    console.log(`URL    : ${response.url()}`);
    console.log(`STATUS : ${response.status()} ${response.statusText()}`);
    console.log('BODY   :', body);
}

/** Log a secret value safely (masked). Use instead of console.log(token). */
export function logSecret(label: string, secret: string | undefined | null): void {
    if (!LOGS_ON) return;
    console.log(`${label} ${mask(secret)}`);
}

/** Log any object/value safely (redacted). Use instead of console.log(obj). */
export function logValue(label: string, value: unknown): void {
    if (!LOGS_ON) return;
    console.log(label, redact(value));
}
