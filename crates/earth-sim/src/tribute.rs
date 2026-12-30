//! Atomic tribute across the five resources, in protocol order.
pub type Stock = [u64; 5];
const MAX: u64 = (1 << 53) - 1; // Largest exact JS integer.

#[derive(Clone, Copy, Debug)]
pub struct Gift {
    pub to: u8,
    pub amounts: Stock,
}
#[derive(Debug, PartialEq, Eq)]
pub struct Quote {
    pub fee: Stock,
    pub total: Stock,
}
#[derive(Debug, PartialEq, Eq)]
pub enum Error {
    Invalid,
    Funds,
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn tribute_fee(law: bool) -> u32 {
    if law { 25 } else { 40 }
}

pub fn quote(gifts: &[Gift], law: bool) -> Result<Quote, Error> {
    if !(1..=7).contains(&gifts.len()) {
        return Err(Error::Invalid);
    }
    let mut result = Quote {
        fee: [0; 5],
        total: [0; 5],
    };
    let mut seen = 0u8;
    for gift in gifts {
        if gift.to >= 8 || seen & (1 << gift.to) != 0 || gift.amounts == [0; 5] {
            return Err(Error::Invalid);
        }
        seen |= 1 << gift.to;
        for (i, &amount) in gift.amounts.iter().enumerate() {
            if amount > MAX || !amount.is_multiple_of(100) {
                return Err(Error::Invalid);
            }
            let fee = amount / 100 * u64::from(tribute_fee(law));
            result.fee[i] += fee;
            result.total[i] += amount + fee;
            if result.total[i] > MAX {
                return Err(Error::Invalid);
            }
        }
    }
    Ok(result)
}

/// Compute on a private copy. Any bad recipient, overflow or shortfall
/// discards the entire order including all earlier credits.
pub fn transfer(
    stocks: &mut [Stock; 8],
    active: u8,
    from: u8,
    gifts: &[Gift],
    law: bool,
) -> Result<(), Error> {
    let bill = quote(gifts, law)?;
    if from >= 8 || active & (1 << from) == 0 {
        return Err(Error::Invalid);
    }
    let mut next = *stocks;
    for gift in gifts {
        if gift.to == from || active & (1 << gift.to) == 0 {
            return Err(Error::Invalid);
        }
        for (balance, amount) in next[gift.to as usize].iter_mut().zip(gift.amounts) {
            if *balance > MAX - amount {
                return Err(Error::Invalid);
            }
            *balance += amount;
        }
    }
    for (balance, price) in next[from as usize].iter_mut().zip(bill.total) {
        if *balance > MAX {
            return Err(Error::Invalid);
        }
        *balance = balance.checked_sub(price).ok_or(Error::Funds)?;
    }
    *stocks = next;
    Ok(())
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;

    // 7 rows of [seat, five amounts], followed by 8 rows of five balances.
    // The host fills and consumes this scratch space synchronously.
    const OFFSET: usize = 7 * 6;
    thread_local! {
        static BUFFER: Cell<[f64; OFFSET + 40]> = const { Cell::new([0.; OFFSET + 40]) };
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn tribute_buffer() -> *mut f64 {
        BUFFER.with(|buf| buf.as_ptr().cast())
    }

    fn amount(value: f64) -> Result<u64, Error> {
        if !(0.0..=MAX as f64).contains(&value) || value.fract() != 0. {
            return Err(Error::Invalid);
        }
        Ok(value as u64)
    }
    fn read_gifts(count: usize, data: &[f64]) -> Result<[Gift; 7], Error> {
        if count > 7 {
            return Err(Error::Invalid);
        }
        let mut gifts = [Gift {
            to: 0,
            amounts: [0; 5],
        }; 7];
        for (gift, row) in gifts[..count]
            .iter_mut()
            .zip(data[..OFFSET].as_chunks::<6>().0)
        {
            gift.to = u8::try_from(amount(row[0])?).map_err(|_| Error::Invalid)?;
            for (dst, &n) in gift.amounts.iter_mut().zip(&row[1..]) {
                *dst = amount(n)?;
            }
        }
        Ok(gifts)
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn tribute_quote(count: usize, law: bool) -> bool {
        let mut data = BUFFER.with(Cell::get);
        let Ok(bill) = read_gifts(count, &data).and_then(|gifts| quote(&gifts[..count], law))
        else {
            return false;
        };
        for (dst, value) in data.iter_mut().zip(bill.fee.into_iter().chain(bill.total)) {
            *dst = value as f64;
        }
        BUFFER.with(|buf| buf.set(data));
        true
    }

    // Negative results are Refusal codes. Successful results carry the
    // issuing seat's new stance in the low byte, or bit 8 for departure.
    #[unsafe(no_mangle)]
    pub extern "C" fn player_order(
        count: u32,
        active: u32,
        from: u32,
        directed: bool,
        low: u32,
        high: u32,
        locked: bool,
        action: i32,
        rows: usize,
        law: bool,
    ) -> i32 {
        use crate::player_orders::{Order, Players, Refusal};
        if count > 8 || active > 255 || from >= count {
            return Refusal::Finished as i32;
        }
        let order = match action {
            -2 => Order::Resign,
            -1 => Order::Tribute,
            0..=255 => Order::Diplomacy(action as u8),
            _ => return Refusal::Diplomacy as i32,
        };
        let mut data = BUFFER.with(Cell::get);
        let mut players = Players {
            count: count as u8,
            active: active as u8,
            teams: low,
            locked,
            stances: directed.then(|| (u64::from(low) | (u64::from(high) << 32)).to_le_bytes()),
            stocks: [[0; 5]; 8],
        };
        let mut decoded = read_gifts(rows, &data);
        for (dst, &n) in players.stocks.iter_mut().flatten().zip(&data[OFFSET..]) {
            if let Ok(value) = amount(n) {
                *dst = value
            } else {
                decoded = Err(Error::Invalid);
                break;
            }
        }
        // Keep malformed payments invalid until after the stance check.
        let invalid = [Gift {
            to: 8,
            amounts: [0; 5],
        }];
        let gifts = match &decoded {
            Ok(gifts) => &gifts[..rows],
            Err(_) => &invalid[..],
        };
        if let Err(reason) = players.apply(from as u8, order, gifts, law) {
            return reason as i32;
        }
        for (dst, value) in data[OFFSET..]
            .iter_mut()
            .zip(players.stocks.into_iter().flatten())
        {
            *dst = value as f64;
        }
        BUFFER.with(|buf| buf.set(data));
        if players.active as u32 != active {
            256
        } else {
            players
                .stances
                .map_or(0, |stances| i32::from(stances[from as usize]))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_fees_per_resource_before_and_after_law() {
        for law in [false, true] {
            for n in [100, 200, 300, 500, 1000, 10000] {
                let b = quote(
                    &[Gift {
                        to: 7,
                        amounts: [n; 5],
                    }],
                    law,
                )
                .unwrap();
                let fee = if law { 25 } else { 40 } * (n / 100);
                assert_eq!(b.fee, [fee; 5]);
                assert_eq!(b.total, [n + fee; 5]);
            }
        }
    }

    #[test]
    fn late_errors_cannot_credit_an_earlier_seat() {
        let a = Gift {
            to: 1,
            amounts: [100; 5],
        };
        let b = Gift { to: 2, ..a };
        let mut stock = [[280; 5]; 8];
        stock[2][4] = MAX;
        for (active, gift) in [
            (7, b),
            (3, b),
            (7, a),
            (7, Gift { to: 0, ..a }),
            (7, Gift { to: 8, ..a }),
            (
                7,
                Gift {
                    to: 2,
                    amounts: [99; 5],
                },
            ),
            (
                7,
                Gift {
                    to: 2,
                    amounts: [u64::MAX; 5],
                },
            ),
        ] {
            let before = stock;
            assert_eq!(
                transfer(&mut stock, active, 0, &[a, gift], false),
                Err(Error::Invalid)
            );
            assert_eq!(stock, before);
        }
        stock[2][4] = 280;
        transfer(&mut stock, 7, 0, &[a, b], false).unwrap();
        assert_eq!(stock[..3], [[0; 5], [380; 5], [380; 5]]);
        let before = stock;
        assert_eq!(
            transfer(&mut stock, 7, 0, &[a, b], false),
            Err(Error::Funds)
        );
        assert_eq!(stock, before);
    }
}
