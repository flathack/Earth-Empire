//! One decision tick, after construction and fleet orders have been paid.
//! The host resolves unlocked catalogue offers from the player's own view.
use crate::defence::{defend_first, guard_ready, reserve_covers, reserve_epoch, warrior_plan};
use crate::workforce::Stock;
use serde::{Deserialize, Serialize};

// Missing components must not trigger the epoch reserve for unrelated goods.
type Price = [Option<f64>; 5];

#[derive(Deserialize, Default)]
pub struct Market {
    funds: Stock,
    free: u32,
    rider_places: u32,
    epoch: u32,
    workers: u32,
    strength: u32,
    limit: u32,
    raid: bool,
    visible: bool,
    town: bool,
    idle: bool,
    advancing: bool,
    sites: u32,
    ready: u32,
    slots: u32,
    required: u32,
    advance: Option<Price>,
    research: Option<Price>,
    citizen: Price,
    hero: Option<Price>,
    promotion: bool,
    stable_upgrade: Option<Price>,
    rider: Option<Price>,
    fallback: Price,
    counters: Vec<(f64, Price)>,
    upgrades: Vec<Price>,
}

#[derive(Serialize, Debug, PartialEq)]
pub enum Purchase {
    Research,
    Hero,
    Advance,
    Citizen,
    StableUpgrade,
    Rider,
    Upgrade(usize),
    Soldier,
}

#[derive(Serialize, Debug)]
pub struct Plan {
    funds: Stock,
    #[serde(skip)]
    free: u32,
    #[serde(skip)]
    rider_places: u32,
    #[serde(skip)]
    promotion: bool,
    counter: Option<usize>,
    orders: Vec<Purchase>,
}

fn affordable(stock: Stock, price: Price, reserve: Price) -> bool {
    price.iter().enumerate().all(|(i, cost)| {
        cost.is_none_or(|n| n >= 0. && reserve_covers(stock[i], n, reserve[i].unwrap_or_default()))
    })
}

const NONE: Price = [None; 5];

impl Plan {
    fn buy(&mut self, order: Purchase, price: Price, reserve: Price) -> bool {
        let places = match order {
            Purchase::Soldier | Purchase::Citizen => 1,
            Purchase::Rider => self.rider_places,
            Purchase::Hero if !self.promotion => 1,
            _ => 0,
        };
        if places > self.free || !affordable(self.funds, price, reserve) {
            return false;
        }
        for (stock, cost) in self.funds.iter_mut().zip(price) {
            *stock -= cost.unwrap_or_default();
        }
        self.free -= places;
        self.orders.push(order);
        true
    }

    fn civic(&mut self, m: &Market, strength: &mut u32) {
        if !m.town || !m.idle {
            return;
        }
        if m.epoch >= 3
            && let Some(price) = m.research
            && self.buy(Purchase::Research, price, NONE)
        {
            return;
        }
        if let Some(price) = m.hero {
            let action = warrior_plan(
                m.epoch,
                m.raid,
                m.workers,
                *strength,
                m.limit,
                m.promotion,
                !m.promotion,
            );
            if action != 0 && self.buy(Purchase::Hero, price, m.advance.unwrap_or(NONE)) {
                *strength += u32::from(action == 1);
                return;
            }
        }
        if let Some(price) = m.advance
            && m.ready >= m.required
            && self.buy(Purchase::Advance, price, NONE)
        {
            return;
        }
        if m.workers < 6 && (m.workers < 3 || m.epoch >= 4) {
            self.buy(Purchase::Citizen, m.citizen, NONE);
        }
    }
}

impl Market {
    pub fn plan(&self) -> Plan {
        let mut out = Plan {
            funds: self.funds,
            free: self.free,
            rider_places: self.rider_places,
            promotion: self.promotion,
            counter: None,
            orders: Vec::new(),
        };
        let mut strength = self.strength;
        let defend = defend_first(self.raid, strength, self.limit, self.slots > 0);
        if !defend {
            out.civic(self, &mut strength);
        }
        let savings = self
            .advance
            .filter(|price| {
                self.town
                    && !self.advancing
                    && !out.orders.contains(&Purchase::Advance)
                    && reserve_epoch(
                        self.raid,
                        self.sites,
                        self.required,
                        out.funds[3],
                        out.funds[4],
                        price[3].unwrap_or_default(),
                        price[4].unwrap_or_default(),
                    )
            })
            .unwrap_or(NONE);
        let protect = |n| {
            if guard_ready(n, self.limit) {
                savings
            } else {
                NONE
            }
        };

        // Counter choice is made once, before the stable buys. Preserve
        // catalogue order for equal scores, even across several barracks.
        let mut best = 0.;
        let mut troop = self.fallback;
        for (i, &(score, price)) in self.counters.iter().enumerate() {
            if score > best && affordable(out.funds, price, NONE) {
                out.counter = Some(i);
                best = score;
                troop = price;
            }
        }
        let upgraded = self
            .stable_upgrade
            .is_some_and(|price| out.buy(Purchase::StableUpgrade, price, protect(strength)));
        if !upgraded
            && strength < self.limit
            && let Some(price) = self.rider
            && out.buy(Purchase::Rider, price, protect(strength))
        {
            strength += 1;
        }

        let mut upgrade = 0;
        for _ in 0..self.slots {
            if strength >= self.limit
                || (self.town
                    && self.advance.is_some()
                    && self.epoch <= 3
                    && !self.advancing
                    && strength >= 5
                    && !self.visible)
            {
                break;
            }
            if (!defend || guard_ready(strength, self.limit))
                && let Some(&price) = self.upgrades.get(upgrade)
                && out.buy(Purchase::Upgrade(upgrade), price, protect(strength))
            {
                upgrade += 1;
            } else if out.buy(Purchase::Soldier, troop, protect(strength)) {
                strength += 1;
            } else {
                break;
            }
        }
        if defend {
            out.civic(self, &mut strength);
        }
        out
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static DATA: RefCell<Vec<u8>> = const {RefCell::new(Vec::new())};
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn purchase_buffer(size: u32) -> *mut u8 {
        DATA.with_borrow_mut(|bytes| {
            if size > 0 {
                bytes.resize(size as usize, 0);
            }
            bytes.as_mut_ptr()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn purchase_plan() -> u32 {
        DATA.with_borrow_mut(|bytes| {
            let Ok(market) = serde_json::from_slice::<Market>(bytes) else {
                return 0;
            };
            bytes.clear();
            if serde_json::to_writer(&mut *bytes, &market.plan()).is_err() {
                return 0;
            }
            bytes.len() as u32
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn food(n: f64) -> Price {
        [Some(n), None, None, None, None]
    }
    fn market() -> Market {
        Market {
            epoch: 4,
            free: 50,
            rider_places: 2,
            workers: 6,
            limit: 10,
            town: true,
            idle: true,
            slots: 2,
            ready: 2,
            sites: 2,
            required: 2,
            funds: [100., 0., 0., 0., 0.],
            fallback: food(50.),
            research: Some(food(100.)),
            citizen: food(50.),
            ..Default::default()
        }
    }

    #[test]
    fn only_accepted_recruits_consume_places_and_stock() {
        let mut m = market();
        m.research = None;
        m.rider = Some(food(30.));
        m.free = 1;
        let one = m.plan();
        assert_eq!(one.orders, [Purchase::Soldier]);
        assert_eq!(one.funds[0], 50.);
        m.free = 2;
        let two = m.plan();
        assert_eq!(two.orders, [Purchase::Rider]);
        assert_eq!(two.funds[0], 70.);
        m.free = 0;
        m.strength = 6;
        m.promotion = true;
        m.hero = Some(food(40.));
        m.upgrades = vec![food(20.)];
        let full = m.plan();
        assert_eq!(full.orders, [Purchase::Hero, Purchase::Upgrade(0)]);
        assert_eq!(full.funds[0], 40.);
    }

    #[test]
    fn emergency_reverses_the_payment_order_only_for_available_barracks() {
        let mut m = market();
        assert_eq!(m.plan().orders, [Purchase::Research]);
        m.raid = true;
        assert_eq!(m.plan().orders, [Purchase::Soldier, Purchase::Soldier]);
        m.slots = 0;
        assert_eq!(m.plan().orders, [Purchase::Research]);
    }

    #[test]
    fn stable_and_barracks_use_one_budget_and_no_partial_debits() {
        let mut m = market();
        m.research = None;
        m.stable_upgrade = Some([Some(5.), Some(1.), None, None, None]);
        m.rider = Some(food(30.));
        m.upgrades = vec![food(20.), food(60.)];
        m.counters = vec![(2., food(49.)), (2., food(45.)), (3., food(101.))];
        let plan = m.plan();
        assert_eq!(plan.counter, Some(0));
        assert_eq!(
            plan.orders,
            [Purchase::Rider, Purchase::Upgrade(0), Purchase::Soldier]
        );
        assert_eq!(plan.funds, [1., 0., 0., 0., 0.]);
    }

    #[test]
    fn guard_restores_reserve_mid_turn_and_hero_cannot_spend_it() {
        let mut m = market();
        m.strength = 5;
        m.research = None;
        m.advance = Some(food(90.));
        m.ready = 1;
        m.hero = Some(food(40.));
        assert_eq!(m.plan().orders, [Purchase::Soldier]);
        m.strength = 6;
        assert!(m.plan().orders.is_empty());
        m.ready = 2;
        assert_eq!(m.plan().orders, [Purchase::Advance]);
        m.funds[0] = 130.;
        assert_eq!(m.plan().orders, [Purchase::Hero]);
    }
}
