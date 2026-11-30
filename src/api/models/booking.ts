// =====================================================================
// MODELS: the shape of Restful Booker data, written ONCE and reused everywhere.
// Typed bodies mean typos like "checkoout" become red squiggles in VS Code.
// =====================================================================

export interface BookingDates {
    checkin: string;                                                    // 'YYYY-MM-DD'
    checkout: string;
}

export interface Booking {
    firstname: string;
    lastname: string;
    totalprice: number;
    depositpaid: boolean;
    bookingdates: BookingDates;
    additionalneeds: string;                                            // required by this API (missing it returns 500)
}

// What POST /booking returns
export interface CreatedBooking {
    bookingid: number;
    booking: Booking;
}

// What GET /booking returns (a list of ids)
export interface BookingId {
    bookingid: number;
}

// TEST DATA BUILDER: valid by default, override only what a test cares about
export function buildBooking(overrides: Partial<Booking> = {}): Booking {
    return {
        firstname: 'Vignesh',
        lastname: `QA-${Date.now()}`,
        totalprice: 1500,
        depositpaid: true,
        bookingdates: { checkin: '2026-12-01', checkout: '2026-12-05'},
        additionalneeds: 'Breakfast',
        ...overrides,
    };
}