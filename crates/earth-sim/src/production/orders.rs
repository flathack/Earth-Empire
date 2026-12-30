//! Settle the affordable prefix of a recruitment batch. The catalogue
//! cost stays immutable and each entry records its own metal substitution.
use super::{cancel_slot, metallurgy_shift, pay, production_batch};

pub type Stock = [f64; 5];
pub struct Request {
    pub length: u32,
    pub batch: bool,
    pub unique: bool,
    pub places: u32,
    pub free: i32,
    pub metallurgy: bool,
}

#[derive(Debug, Default)]
pub struct Receipt {
    pub count: usize,
    pub shifts: [f64; 5],
}

fn shifted(mut price: Stock, shift: f64) -> Stock {
    price[3] += shift;
    price[4] -= shift;
    price
}

pub fn purchase(stock: &mut Stock, price: Stock, request: Request) -> Receipt {
    let mut limit = production_batch(request.length);
    if !request.batch || request.unique {
        limit = limit.min(1);
    }
    if let Some(room) = (request.free.max(0) as u32).checked_div(request.places) {
        limit = limit.min(room);
    }
    let mut receipt = Receipt::default();
    for _ in 0..limit {
        let shift = if request.metallurgy {
            metallurgy_shift(stock[3], stock[4], price[3], price[4])
        } else {
            0.
        };
        let Some(next) = pay(*stock, shifted(price, shift)) else {
            break;
        };
        *stock = next;
        receipt.shifts[receipt.count] = shift;
        receipt.count += 1;
    }
    receipt
}

/// Refund the actual purchase, regardless of research or stock changes
/// since then. A stale selection must never credit an unrelated job.
pub fn refund(
    stock: &mut Stock,
    price: Stock,
    shift: f64,
    len: u32,
    seen: u32,
    index: u32,
    matches: bool,
) -> i32 {
    let slot = cancel_slot(len, seen, index, matches);
    if slot < 0 {
        return -1;
    }
    let paid = shifted(price, shift);
    let next: Stock = std::array::from_fn(|i| stock[i] + paid[i]);
    if paid.iter().any(|&v| v < 0.) || next.iter().any(|v| !v.is_finite()) {
        return -2;
    }
    *stock = next;
    slot
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;
    // Before: five balances, five prices. After: balances, five shifts.
    thread_local! {static DATA:Cell<[f64;10]>=const{Cell::new([0.;10])};}
    #[unsafe(no_mangle)]
    pub extern "C" fn order_buffer() -> *mut f64 {
        DATA.with(|v| v.as_ptr().cast())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn order_purchase(
        length: u32,
        batch: bool,
        unique: bool,
        places: u32,
        free: i32,
        metallurgy: bool,
    ) -> usize {
        let mut data = DATA.with(Cell::get);
        let [stock, price] = data.as_chunks_mut::<5>().0 else {
            unreachable!()
        };
        let result = purchase(
            stock,
            *price,
            Request {
                length,
                batch,
                unique,
                places,
                free,
                metallurgy,
            },
        );
        *price = result.shifts;
        DATA.with(|v| v.set(data));
        result.count
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn order_refund(
        shift: f64,
        len: u32,
        seen: u32,
        index: u32,
        matches: bool,
    ) -> i32 {
        let mut data = DATA.with(Cell::get);
        let [stock, price] = data.as_chunks_mut::<5>().0 else {
            unreachable!()
        };
        let slot = refund(stock, *price, shift, len, seen, index, matches);
        if slot >= 0 {
            DATA.with(|v| v.set(data))
        }
        slot
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn batch() -> Request {
        Request {
            length: 0,
            batch: true,
            unique: false,
            places: 1,
            free: 8,
            metallurgy: true,
        }
    }
    #[test]
    fn reservations_respect_each_limit() {
        for (request, count) in [
            (batch(), 5),
            (
                Request {
                    length: 6,
                    ..batch()
                },
                2,
            ),
            (
                Request {
                    unique: true,
                    ..batch()
                },
                1,
            ),
            (
                Request {
                    places: 2,
                    free: 7,
                    ..batch()
                },
                3,
            ),
            (
                Request {
                    free: -1,
                    ..batch()
                },
                0,
            ),
            (
                Request {
                    places: 0,
                    free: -1,
                    batch: false,
                    ..batch()
                },
                1,
            ),
        ] {
            let mut stock = [100.; 5];
            let bill = purchase(&mut stock, [1.; 5], request);
            assert_eq!(bill.count, count);
            assert_eq!(stock, [100. - count as f64; 5]);
        }
    }

    #[test]
    fn each_refund_uses_its_original_mix() {
        let mut stock = [0., 0., 0., 55., 5.];
        let price = [0., 0., 0., 10., 10.];
        let bill = purchase(&mut stock, price, batch());
        assert_eq!(bill.count, 3);
        assert_eq!(bill.shifts, [5., 10., 10., 0., 0.]);
        assert_eq!(stock, [0.; 5]);
        assert_eq!(refund(&mut stock, price, 10., 3, 2, 1, true), -1);
        assert_eq!(refund(&mut stock, price, 10., 3, 3, 1, false), -1);
        assert_eq!(refund(&mut stock, price, 11., 3, 3, 1, true), -2);
        assert_eq!(stock, [0.; 5]);
        assert_eq!(refund(&mut stock, price, bill.shifts[1], 3, 3, 1, true), 1);
        assert_eq!(stock, [0., 0., 0., 20., 0.]);
        assert_eq!(refund(&mut stock, price, bill.shifts[0], 2, 2, 0, true), 0);
        assert_eq!(stock, [0., 0., 0., 35., 5.]);
    }
}
