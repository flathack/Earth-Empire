//! One decision tick, after construction and fleet orders have been paid.
//! The host resolves unlocked catalogue offers from the player's own view.
use crate::defence::{defend_first, guard_ready, reserve_covers, reserve_epoch, warrior_plan};
use crate::workforce::Stock;
use serde::{Deserialize, Serialize};

// Missing components must not trigger the epoch reserve for unrelated goods.
type Price = [Option<f64>; 5];

#[derive(Deserialize, Default)]
pub struct Market {
    #[serde(default)]
    metallurgy: bool,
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
    #[serde(skip)]
    metallurgy: bool,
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

// Use the same split as the server for each order. Only the reserve is
// fungible: the next order must see the real remaining balances.
fn balance(stock: Stock, price: Price, reserve: Price, metallurgy: bool) -> Option<Stock> {
    let mut debit = price.map(Option::unwrap_or_default);
    let held = reserve.map(Option::unwrap_or_default);
    if metallurgy {
        let shift = crate::production::metallurgy_shift(stock[3], stock[4], debit[3], debit[4]);
        debit[3] += shift;
        debit[4] -= shift;
        if debit[3] + debit[4] > 0.
            && !reserve_covers(stock[3] + stock[4], debit[3] + debit[4], held[3] + held[4])
        {
            return None;
        }
    }
    let separate = if metallurgy { 3 } else { 5 };
    for i in 0..separate {
        if price[i].is_some() && !reserve_covers(stock[i], debit[i], held[i]) {
            return None;
        }
    }
    crate::production::pay(stock, debit)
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
        if places > self.free {
            return false;
        }
        let Some(remaining) = balance(self.funds, price, reserve, self.metallurgy) else {
            return false;
        };
        self.funds = remaining;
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
            metallurgy: self.metallurgy,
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
                let gold = price[3].unwrap_or_default();
                let iron = price[4].unwrap_or_default();
                self.town
                    && !self.advancing
                    && !out.orders.contains(&Purchase::Advance)
                    && if self.metallurgy {
                        !self.raid
                            && self.sites >= self.required
                            && out.funds[3] + out.funds[4] >= gold + iron * 0.25
                    } else {
                        reserve_epoch(
                            self.raid,
                            self.sites,
                            self.required,
                            out.funds[3],
                            out.funds[4],
                            gold,
                            iron,
                        )
                    }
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
            if score > best && balance(out.funds, price, NONE, self.metallurgy).is_some() {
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
    fn mixed_counter_and_stable_cannot_spend_the_same_iron_twice() {
        let mut m = market();
        m.research = None;
        m.metallurgy = true;
        m.funds = [100., 0., 0., 15., 70.];
        let gold = [None, None, None, Some(40.), None];
        m.counters = vec![(2., gold)];
        m.rider = Some([None, None, None, None, Some(45.)]);
        let plan = m.plan();
        assert_eq!(plan.counter, Some(0));
        assert_eq!(plan.orders, [Purchase::Rider, Purchase::Soldier]);
        assert_eq!(plan.funds, [100., 0., 0., 0., 0.]);
        m.metallurgy = false;
        assert_eq!(m.plan().counter, None);
    }

    #[test]
    fn pooled_reserve_protects_the_whole_age_after_the_guard_is_ready() {
        let mut m = market();
        m.research = None;
        m.idle = false;
        m.strength = 6;
        m.metallurgy = true;
        m.advance = Some([None, None, None, Some(100.), Some(100.)]);
        m.fallback = [None, None, None, Some(25.), None];
        for (iron, n) in [(124., 2), (125., 0), (224., 0), (225., 1), (250., 2)] {
            m.funds[4] = iron;
            let plan = m.plan();
            assert_eq!(plan.orders.len(), n);
            assert_eq!(plan.funds[4], iron - 25. * n as f64);
        }
        m.funds[4] = 200.;
        m.idle = true;
        assert_eq!(m.plan().orders, [Purchase::Advance]);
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
