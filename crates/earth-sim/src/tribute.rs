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
    fn execute(count: usize, law: bool, from: u32, active: u32) -> Result<(), Error> {
        if !(1..=7).contains(&count) {
            return Err(Error::Invalid);
        }
        let mut data = BUFFER.with(Cell::get);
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
        let gifts = &gifts[..count];
        if from == 8 {
            let bill = quote(gifts, law)?;
            for (dst, value) in data.iter_mut().zip(bill.fee.into_iter().chain(bill.total)) {
                *dst = value as f64;
            }
        } else {
            let mut stocks = [[0; 5]; 8];
            for (dst, &n) in stocks.iter_mut().flatten().zip(&data[OFFSET..]) {
                *dst = amount(n)?;
            }
            transfer(
                &mut stocks,
                u8::try_from(active).map_err(|_| Error::Invalid)?,
                u8::try_from(from).map_err(|_| Error::Invalid)?,
                gifts,
                law,
            )?;
            for (dst, value) in data[OFFSET..].iter_mut().zip(stocks.into_iter().flatten()) {
                *dst = value as f64;
            }
        }
        BUFFER.with(|buf| buf.set(data));
        Ok(())
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn tribute(count: usize, law: bool, from: u32, active: u32) -> u32 {
        match execute(count, law, from, active) {
            Ok(()) => 0,
            Err(Error::Invalid) => 1,
            Err(Error::Funds) => 2,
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
