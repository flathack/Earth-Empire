//! Commands that change a player directly, without selecting a map object.
use crate::{
    diplomacy::diplomacy_set,
    tribute::{self, Gift, Stock},
    victory::participants::can_resign,
};

#[derive(Clone, Copy)]
pub enum Order {
    Tribute,
    Diplomacy(u8),
    Resign,
}

#[derive(Debug, PartialEq, Eq)]
#[repr(i32)]
pub enum Refusal {
    Tribute = -1,
    Resources = -2,
    Diplomacy = -3,
    Finished = -4,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Players {
    pub count: u8,
    pub active: u8,
    pub teams: u32,
    pub stances: Option<[u8; 8]>,
    pub locked: bool,
    pub stocks: [Stock; 8],
}

impl Players {
    /// Check the stance before the bill. A rejected payment must leave the
    /// entire previous alliance in force, including shared vision.
    pub fn apply(
        &mut self,
        owner: u8,
        order: Order,
        gifts: &[Gift],
        law: bool,
    ) -> Result<(), Refusal> {
        if self.count > 8 || owner >= self.count || self.active as u32 >> self.count != 0 {
            return Err(Refusal::Finished);
        }
        let seat = owner as usize;
        let active = u32::from(self.active);
        let from = u32::from(owner);
        match order {
            Order::Diplomacy(next) => {
                let rows = self.stances.as_mut().ok_or(Refusal::Diplomacy)?;
                let prev = rows[seat];
                if prev == next
                    || diplomacy_set(
                        self.count.into(),
                        active,
                        from,
                        prev.into(),
                        next.into(),
                        self.locked,
                    ) < 0
                {
                    return Err(Refusal::Diplomacy);
                }
                if !gifts.is_empty() {
                    pay(&mut self.stocks, self.active, owner, gifts, law)?;
                }
                rows[seat] = next;
            }
            Order::Tribute => {
                if active & (1 << from) == 0 {
                    return Err(Refusal::Finished);
                }
                pay(&mut self.stocks, self.active, owner, gifts, law)?;
            }
            Order::Resign => {
                let sides = self
                    .stances
                    .map(u64::from_le_bytes)
                    .unwrap_or(self.teams.into());
                if !can_resign(
                    active,
                    from,
                    self.stances.is_some(),
                    sides as u32,
                    (sides >> 32) as u32,
                ) {
                    return Err(Refusal::Finished);
                }
                self.active &= !(1 << owner);
            }
        }
        Ok(())
    }
}

fn pay(
    stocks: &mut [Stock; 8],
    active: u8,
    owner: u8,
    gifts: &[Gift],
    law: bool,
) -> Result<(), Refusal> {
    tribute::transfer(stocks, active, owner, gifts, law).map_err(|error| match error {
        tribute::Error::Invalid => Refusal::Tribute,
        tribute::Error::Funds => Refusal::Resources,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn players() -> Players {
        Players {
            count: 8,
            active: 255,
            teams: 0x76543210,
            stances: Some([0; 8]),
            locked: false,
            stocks: [[250; 5]; 8],
        }
    }
    const GIFTS: [Gift; 2] = [
        Gift {
            to: 0,
            amounts: [100, 0, 0, 0, 0],
        },
        Gift {
            to: 6,
            amounts: [100, 0, 0, 0, 0],
        },
    ];

    #[test]
    fn only_a_paid_change_replaces_the_row() {
        let mut p = players();
        let initial = p.clone();
        assert_eq!(
            p.apply(7, Order::Diplomacy(128), &GIFTS, false),
            Err(Refusal::Diplomacy)
        );
        assert_eq!(
            p.apply(7, Order::Diplomacy(65), &GIFTS, false),
            Err(Refusal::Resources)
        );
        assert_eq!(p, initial);
        p.apply(7, Order::Diplomacy(65), &GIFTS, true).unwrap();
        assert_eq!(p.stances.unwrap()[7], 65);
        assert_eq!(
            (p.stocks[7][0], p.stocks[0][0], p.stocks[6][0]),
            (0, 350, 350)
        );
    }
    #[test]
    fn departure_blocks_late_credit_without_changing_allies() {
        let mut p = players();
        p.apply(6, Order::Resign, &[], false).unwrap();
        let before = p.clone();
        for order in [Order::Tribute, Order::Diplomacy(1)] {
            assert_eq!(p.apply(7, order, &GIFTS, true), Err(Refusal::Tribute));
            assert_eq!(p, before);
        }
        p.apply(7, Order::Diplomacy(1), &[], false).unwrap();
        assert_eq!(p.stocks, before.stocks);
    }
}
