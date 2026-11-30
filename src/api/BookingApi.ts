import { APIRequestContext } from "@playwright/test";
import { ApiClient, ApiResult, RequestOptions } from "./ApiClient";
import { Booking, BookingId, CreatedBooking } from "./models/booking";
import { env } from '@config/env';

// =====================================================================
// BookingApi: one class per API area. Tests call METHODS, never raw URLs.
// It also remembers what it created, so the fixture can clean up afterwards.
// =====================================================================
export class BookingApi extends ApiClient {
    private token?: string;                                                 // cached after the first login
    private readonly createdIds = new Set<number>();

    constructor(request: APIRequestContext) {
        super(request);
    }

    // ---------- auth (lazy: logs in only when a protected call needs it) ----------
    async login(username = env.bookerUser, password = env.bookerPassword): Promise<string> {
        const res = await this.post<{ token?: string; reason?: string }>('/auth', {
            data: { username, password },
            expectedStatus: 200,
        });
        if(!res.body.token) throw new Error(`Login failed: ${res.body.reason ?? 'no token returned'}`);
        this.token = res.body.token;
        return this.token;
    }

    private async authHeaders(): Promise<Record<string, string>> {
        if (!this.token) await this.login();
        return { Cookie: `token=${this.token}` };
    }

    // ---------- endpoints: "happy path" methods (fail fast on unexpected status) ----------
    async list (params?: RequestOptions['params']): Promise<BookingId[]> {
        return(await this.get<BookingId[]>('/booking', { params, expectedStatus:200 })).body;
    }

    async create (booking: Booking): Promise<CreatedBooking> {
        const res = await this.post<CreatedBooking>('/booking', { data: booking, expectedStatus: 200 });
        this.createdIds.add(res.body.bookingid);                //remember it for cleanup
        return res.body;
    }

    async getById(id: number): Promise<Booking> {
        return (await this.get<Booking>(`/booking/${id}`, { expectedStatus: 200 })).body;
    }

    async update(id: number, booking: Booking): Promise<Booking> {
        return (await this.put<Booking>(`/booking/${id}`, {
            data: booking, headers: await this.authHeaders(), expectedStatus: 200
        })).body;
    }

    async partialUpdate(id: number, changes: Partial<Booking>): Promise<Booking> {
        return (await this.patch<Booking>(`/booking/${id}`, {
            data: changes, headers: await this.authHeaders(), expectedStatus: 200,
        })).body;
    }

    async remove(id: number): Promise<void> {
        await this.delete(`/booking/${id}`, { headers: await this.authHeaders(), expectedStatus: 201 });
        this.createdIds.delete(id);
    }

    // ---------- "raw" methods for NEGATIVE tests: return status + body, never throw ----------
    async getRaw(id: number): Promise<ApiResult<unknown>> {
        return this.get(`/booking/${id}`);
    }

    async updateRaw(id: number, booking: unknown, headers: Record<string, string> = {}): Promise<ApiResult<unknown>> {
        return this.put(`/booking/${id}`, { data: booking, headers });
    }

    async createRaw(body: unknown): Promise<ApiResult<unknown>> {
        return this.post('/booking', { data: body});
    }

    // ---------- cleanup: called by the fixture after EVERY test ----------
    async cleanup(): Promise<void> {
        for (const id of [...this.createdIds]) {
            try {
                await this.remove(id);
            } catch (err) {
                console.warn(`[cleanup] could not delete booking ${id}: ${(err as Error).message}`);
            }
        }
    }
}