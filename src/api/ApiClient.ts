import { APIRequestContext } from "@playwright/test";
import { APIError } from "@utils/errors";

//Everything a single request can carry
export interface RequestOptions {
    data?: unknown;                                                     // JSON body
    params?: Record<string, string | number | boolean>;                 // query string ?a=1&b=2
    headers?: Record<string, string>;                                   // extra headers for THIS call
    expectedStatus?: number | number[];                                 // fail fast if the status is not one of these
}

// What every call returns: status + typed body (+ headers and timing for assertions)
export interface ApiResult<T> {
    status: number;
    body: T;
    headers: Record<string, string>;
    ms: number;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
// =====================================================================
// ApiClient: the BASE class for every API in the framework (like BasePage for pages).
// - one place that sends requests, so logging/timing/error handling are written ONCE
// - child classes (BookingApi, UserApi...) only describe endpoints
// =====================================================================

export class ApiClient {
    constructor(protected readonly request: APIRequestContext) {}

    // child classes override this to add auth headers automatically
    protected async defaultHeaders(): Promise<Record<string, string>> {
        return {};
    }

    protected async send<T>(method: Method, url: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
        const headers = { ...(await this.defaultHeaders()), ...options.headers };               // per-call headers win

        const start = Date.now();
        const response = await this.request.fetch(url, {
            method,
            data: options.data,
            params: options.params,
            headers,
        });
        const ms = Date.now() - start;

        // parse JSON when possible; some endpoints answer plain text ("Created", "Not Found")
        const text = await response.text();
        let body: unknown = text;
        try { body = JSON.parse(text); } catch { /* keep palin text */ }

        console.log(`[API] ${method} ${url} -> ${response.status()} (${ms} ms)`);

        // FAIL FAST with a clear, typed error when the status is not what the caller expects
        if (options.expectedStatus !== undefined) {
            const allowed = Array.isArray(options.expectedStatus) ? options.expectedStatus : [options.expectedStatus];
            if(!allowed.includes(response.status())) {
                throw new APIError(
                    `${method} ${url} expected ${allowed.join(' or ')} but got ${response.status()}: ${text.slice(0, 300)}`,
                    response.status(),
                );
            }
        }

        return { status: response.status(), body: body as T, headers: response.headers(), ms };
    }

    // short, readable helpers used by child classes
    protected get<T>(url: string, options?: RequestOptions)     { return this.send<T>('GET', url, options); }
    protected post<T>(url: string, options?: RequestOptions)    { return this.send<T>('POST', url, options); }
    protected put<T>(url: string, options?: RequestOptions)     { return this.send<T>('PUT', url, options); }
    protected patch<T>(url: string, options?: RequestOptions)   { return this.send<T>('PATCH', url, options); }
    protected delete<T>(url: string, options?: RequestOptions)  { return this.send<T>('DELETE', url, options); }
}

