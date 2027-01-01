//! Choose among current hostile contacts in entity order. The host can
//! exclude an immune winner and repeat without rebuilding the contact list.
use super::{AGGRESSIVE, behaviour_action, march_rank};
use crate::{ballistics::weapon_reach, vision::vision_covers};
use earth_protocol::vision::SIDE;

pub struct Observer {
    pub position: [f64; 2],
    pub post: [f64; 2],
    pub range: f64,
    pub sight: u32,
    pub precise: bool,
    pub width: u32,
    pub guard: bool,
    /// None means an explicit attack-move, patrol or guard order.
    pub automatic: Option<u32>,
}

#[derive(Debug, PartialEq)]
pub struct Choice {
    pub index: usize,
    pub intercept: bool,
}

impl Observer {
    /// Each row contains x, z, footprint radius and prior target flag.
    /// A negative radius marks a contact that the weapon cannot damage.
    pub fn choose(&self, rows: &[[f64; 4]]) -> Option<Choice> {
        self.choose_from(rows.iter().copied().enumerate().map(|(i, row)| (i, row, 0)))
    }

    fn choose_from(&self, rows: impl Iterator<Item = (usize, [f64; 4], u32)>) -> Option<Choice> {
        let [x, z] = self.position;
        let mut nearest = f64::INFINITY;
        let mut winner: Option<Choice> = None;
        for (index, [tx, tz, radius, prior], housing) in rows {
            if radius < 0. || !radius.is_finite() {
                continue;
            }
            let locked = self.automatic == Some(AGGRESSIVE) && prior == 1.;
            let d = (tx - x).powi(2) + (tz - z).powi(2);
            // Bucket order can change when a contact moves. Ties still use
            // the original order in the simulation's entity array.
            if !locked
                && (d > nearest || d == nearest && winner.as_ref().is_some_and(|c| c.index < index))
            {
                continue;
            }
            let home = if self.guard {
                (tx - self.post[0]).powi(2) + (tz - self.post[1]).powi(2)
            } else {
                0.
            };
            let reach = weapon_reach(self.range, radius);
            let intercept = if let Some(mode) = self.automatic {
                match behaviour_action(mode, true, d, home, reach) {
                    1 => false,
                    2 => true,
                    _ => continue,
                }
            } else {
                if !march_rank(self.guard, d, home, reach).is_finite() {
                    continue;
                }
                self.guard && d > (reach + 1e-8).powi(2)
            };
            let seen = if self.precise {
                let extension = if self.width == 2048
                    && (radius == crate::terrain::arena_radius()
                        || radius == f64::from(crate::terrain::housing_edge(housing)))
                {
                    radius as u32
                } else {
                    0
                };
                crate::vision::contacts::vision_distance(
                    x,
                    z,
                    tx,
                    tz,
                    self.sight.saturating_add(extension),
                )
            } else {
                vision_covers(x, z, tx, tz, self.sight, self.width)
            };
            if !seen {
                continue;
            }
            nearest = d;
            winner = Some(Choice { index, intercept });
            if locked {
                break;
            }
        }
        winner
    }
}

/// Group visibility cells for a conservative broad phase. Exact distances
/// and personal vision are still evaluated on every candidate.
const BLOCK: usize = 5;
const SIDE_BLOCKS: usize = SIDE.div_ceil(BLOCK);

struct Contact {
    position: [f64; 2],
    radius: f64,
    owner: u32,
    id: f64,
    bucket: usize,
    ignored: bool,
    hidden_from: u8,
    housing: u32,
}

#[derive(Default)]
pub struct ContactIndex {
    width: u32,
    buckets: Vec<Vec<usize>>,
    contacts: Vec<Contact>,
    rejected: Vec<usize>,
    has_hidden: bool,
}

impl ContactIndex {
    pub fn reset(&mut self, width: u32) {
        self.width = width;
        self.contacts.clear();
        self.has_hidden = false;
        self.rejected.clear();
        self.buckets
            .resize_with(SIDE_BLOCKS * SIDE_BLOCKS, Vec::new);
        for bucket in &mut self.buckets {
            bucket.clear();
        }
    }

    fn cell(&self, [x, z]: [f64; 2]) -> [usize; 2] {
        let i = crate::vision::vision_index(x, z, self.width).min(SIDE * SIDE - 1);
        [i % SIDE, i / SIDE]
    }

    fn bucket(&self, point: [f64; 2]) -> usize {
        let [x, z] = self.cell(point);
        (z / BLOCK) * SIDE_BLOCKS + x / BLOCK
    }

    pub fn insert(&mut self, position: [f64; 2], radius: f64, owner: u32, id: f64) {
        self.insert_site(position, radius, owner, id, 0)
    }

    fn insert_site(&mut self, position: [f64; 2], radius: f64, owner: u32, id: f64, housing: u32) {
        if self.width == 0 {
            return;
        }
        self.detector_arrived(position);
        let bucket = self.bucket(position);
        self.buckets[bucket].push(self.contacts.len());
        self.contacts.push(Contact {
            position,
            radius,
            owner,
            id,
            bucket,
            ignored: false,
            hidden_from: 0,
            housing,
        });
    }

    pub fn relocate(&mut self, index: usize, position: [f64; 2]) {
        if index >= self.contacts.len() {
            return;
        }
        self.detector_arrived(position);
        let next = self.bucket(position);
        let contact = &mut self.contacts[index];
        contact.hidden_from = 0;
        contact.position = position;
        if contact.bucket != next {
            let old = &mut self.buckets[contact.bucket];
            let slot = old.iter().position(|&i| i == index).unwrap();
            old.swap_remove(slot);
            self.buckets[next].push(index);
            contact.bucket = next;
        }
    }

    /// Only negative visibility is shared, and only by actors of one seat
    /// in this tick. Losing a detector can never expose a hidden target.
    pub fn conceal(&mut self, slot: usize, viewer: u32) {
        if viewer < 8
            && let Some(c) = self.contacts.get_mut(slot)
        {
            c.hidden_from |= 1 << viewer;
            self.has_hidden = true;
        }
    }

    fn detector_arrived(&mut self, [x, z]: [f64; 2]) {
        if !self.has_hidden {
            return;
        }
        let r = f64::from(crate::emissaries::CLOSE_RANGE) + 0.001;
        let [left, top] = self.cell([x - r, z - r]);
        let [right, bottom] = self.cell([x + r, z + r]);
        for row in top / BLOCK..=bottom / BLOCK {
            for col in left / BLOCK..=right / BLOCK {
                for &slot in &self.buckets[row * SIDE_BLOCKS + col] {
                    let c = &mut self.contacts[slot];
                    let [tx, tz] = c.position;
                    if c.hidden_from != 0 && (tx - x).abs() <= r && (tz - z).abs() <= r {
                        c.hidden_from = 0;
                    }
                }
            }
        }
    }

    /// Reject a dead, planned or immune contact only for this observer.
    pub fn reject(&mut self, index: usize) {
        let Some(contact) = self.contacts.get_mut(index) else {
            return;
        };
        contact.ignored = true;
        self.rejected.push(index);
    }

    pub fn new_search(&mut self) {
        for i in self.rejected.drain(..) {
            self.contacts[i].ignored = false;
        }
    }

    /// Adjacent units are tested from the attacker, independent of the
    /// acquisition filter. An ally has a different owner. The primary target
    /// was registered before the area scan and gets its direct hit separately.
    pub fn trample(
        &self,
        revision: u32,
        position: [f64; 2],
        owner: u32,
        primary: f64,
        out: &mut Vec<u32>,
    ) {
        out.clear();
        let [x, z] = position;
        let r = crate::stable::trample_radius(revision);
        if r == 0. || self.width == 0 || owner >= 8 {
            return;
        }
        let [left, top] = self.cell([x - r - 0.001, z - r - 0.001]);
        let [right, bottom] = self.cell([x + r + 0.001, z + r + 0.001]);
        for row in top / BLOCK..=bottom / BLOCK {
            for col in left / BLOCK..=right / BLOCK {
                for &i in &self.buckets[row * SIDE_BLOCKS + col] {
                    let c = &self.contacts[i];
                    if c.owner == owner || c.id == primary {
                        continue;
                    }
                    let [tx, tz] = c.position;
                    if crate::stable::trample_reaches(revision, x, z, tx, tz) {
                        out.push(i as u32);
                    }
                }
            }
        }
        out.sort_unstable();
    }

    pub fn find(&self, observer: &Observer, enemies: u32, prior: f64) -> Option<Choice> {
        self.find_for(observer, enemies, prior, 8)
    }

    pub fn find_for(
        &self,
        observer: &Observer,
        enemies: u32,
        prior: f64,
        viewer: u32,
    ) -> Option<Choice> {
        let mask = 1u8.checked_shl(viewer).unwrap_or(0);
        if self.width == 0 || self.width != observer.width {
            return None;
        }
        let [x, z] = self.cell(observer.position);
        let pad = if self.width == 2048 && observer.precise {
            crate::terrain::arena_radius() as u64
        } else {
            0
        };
        let range = ((u64::from(observer.sight) + pad) * SIDE as u64)
            .div_ceil(u64::from(self.width))
            .min(SIDE as u64) as usize;
        let blocks =
            |axis: usize| axis.saturating_sub(range) / BLOCK..=(axis + range).min(SIDE - 1) / BLOCK;
        let rows = blocks(z)
            .flat_map(|row| blocks(x).flat_map(move |col| &self.buckets[row * SIDE_BLOCKS + col]))
            .filter_map(|&i| {
                let c = &self.contacts[i];
                if c.ignored
                    || c.hidden_from & mask != 0
                    || c.owner >= 8
                    || enemies & (1 << c.owner) == 0
                {
                    return None;
                }
                Some((
                    i,
                    [
                        c.position[0],
                        c.position[1],
                        c.radius,
                        if c.id == prior { 1. } else { 0. },
                    ],
                    c.housing,
                ))
            });
        observer.choose_from(rows)
    }
}

#[cfg(target_arch = "wasm32")]
mod adapter {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static INDEX: RefCell<ContactIndex> = RefCell::default();
        static TRAMPLED: RefCell<Vec<u32>> = const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_reset(width: u32) {
        INDEX.with_borrow_mut(|index| index.reset(width))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_insert(x: f64, z: f64, radius: f64, owner: u32, id: f64, housing: u32) {
        INDEX.with_borrow_mut(|index| index.insert_site([x, z], radius, owner, id, housing))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_relocate(slot: usize, x: f64, z: f64) {
        INDEX.with_borrow_mut(|index| index.relocate(slot, [x, z]))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn march_trample(
        revision: u32,
        x: f64,
        z: f64,
        owner: u32,
        primary: f64,
    ) -> *const u32 {
        TRAMPLED.with_borrow_mut(|out| {
            INDEX.with_borrow(|index| index.trample(revision, [x, z], owner, primary, out));
            out.push(u32::MAX);
            out.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn march_conceal(slot: usize, viewer: u32) {
        INDEX.with_borrow_mut(|index| index.conceal(slot, viewer))
    }

    // Zero starts a fresh search. Otherwise exclude the rejected one-based
    // slot. Return a negative slot for interception, or zero for no contact.
    #[unsafe(no_mangle)]
    pub extern "C" fn march_choose(
        rejected: usize,
        x: f64,
        z: f64,
        px: f64,
        pz: f64,
        range: f64,
        sight: u32,
        guard: bool,
        mode: u32,
        enemies: u32,
        prior: f64,
        precise: bool,
        viewer: u32,
    ) -> i32 {
        INDEX.with_borrow_mut(|index| {
            if rejected == 0 {
                index.new_search()
            } else {
                index.reject(rejected - 1)
            }
            let observer = Observer {
                position: [x, z],
                post: [px, pz],
                range,
                sight,
                precise,
                width: index.width,
                guard,
                automatic: (mode != 0).then_some(mode),
            };
            let Some(chosen) = index.find_for(&observer, enemies, prior, viewer) else {
                return 0;
            };
            let slot = chosen.index as i32 + 1;
            if chosen.intercept { -slot } else { slot }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::march::{GUARD, STAND};
    #[test]
    fn trample_crosses_buckets_and_preserves_simulation_order() {
        let mut index = ContactIndex::default();
        let mut out = Vec::new();
        for width in [64, 100, 256, 512] {
            index.reset(width);
            let edge = (5. / SIDE as f64 - 0.5) * f64::from(width);
            for (i, (dx, owner)) in [(0., 0), (0.5, 1), (0.3, 1), (-0.5, 0), (-0.8, 2), (1.5, 2)]
                .into_iter()
                .enumerate()
            {
                index.insert([edge + dx, edge], 2., owner, i as f64);
            }
            index.reject(2);
            index.trample(3, [edge, edge], 0, 1., &mut out);
            assert_eq!(out, [2, 4]);
            index.relocate(5, [edge - 0.2, edge]);
            index.relocate(2, [edge + 2., edge]);
            index.trample(3, [edge, edge], 0, 1., &mut out);
            assert_eq!(out, [4, 5]);
            index.trample(2, [edge, edge], 0, 1., &mut out);
            assert!(out.is_empty());
        }
    }

    fn observer() -> Observer {
        Observer {
            position: [0., 0.],
            post: [0., 0.],
            range: 2.,
            sight: 12,
            precise: false,
            width: 100,
            guard: false,
            automatic: None,
        }
    }

    #[test]
    fn continental_barracks_march_uses_edge_only_on_tagged_contacts() {
        let o = Observer {
            range: 20.,
            width: 2048,
            precise: true,
            ..observer()
        };
        for (tag, range, seen) in [
            (0, 18., false),
            (1, 18., false),
            (2, 18., true),
            (2, 18.001, false),
        ] {
            let mut index = ContactIndex::default();
            index.reset(2048);
            index.insert_site([range, 0.], crate::terrain::barracks_radius(), 1, 7., tag);
            assert_eq!(index.find(&o, 2, f64::NAN).is_some(), seen);
        }
    }

    #[test]
    fn concealment_is_per_seat_until_a_detector_arrives() {
        let mut i = ContactIndex::default();
        let o = observer();
        i.reset(100);
        i.insert([1., 0.], 0.35, 1, 7.);
        i.insert([8., 0.], 0.35, 0, 9.);
        i.conceal(0, 0);
        i.new_search();
        assert!(i.find_for(&o, 2, 7., 0).is_none());
        assert!(i.find_for(&o, 2, 7., 2).is_some());
        i.relocate(1, [3., 0.]);
        assert!(i.find_for(&o, 2, 7., 0).is_some());
        i.conceal(0, 0);
        i.insert([-1., 0.], 0.35, 0, 11.);
        assert!(i.find_for(&o, 2, 7., 0).is_some());
        i.conceal(0, 0);
        i.relocate(0, [1.5, 0.]);
        assert!(i.find_for(&o, 2, 7., 0).is_some());
    }

    #[test]
    fn exact_sight_crosses_two_cells_into_the_next_block() {
        let mut o = observer();
        o.width = 1024;
        o.position = [-10.25, 0.];
        o.range = 15.;
        o.precise = true;
        let mut index = ContactIndex::default();
        index.reset(o.width);
        index.insert([1.75, 0.], 0.35, 1, 7.);
        assert_eq!(index.find(&o, 2, 0.).unwrap().index, 0);
        o.precise = false;
        assert!(index.find(&o, 2, 0.).is_none());
        o.precise = true;
        o.position[0] -= 0.001;
        assert!(index.find(&o, 2, 0.).is_none());
    }

    #[test]
    fn lock_requires_personal_sight_and_a_valid_target() {
        let mut o = observer();
        let mut rows = [[1., 0., 0.35, 0.], [-1., 0., 0.35, 0.], [8., 0., 0.35, 1.]];
        assert_eq!(
            o.choose(&rows),
            Some(Choice {
                index: 0,
                intercept: false
            })
        );
        o.automatic = Some(AGGRESSIVE);
        assert_eq!(
            o.choose(&rows),
            Some(Choice {
                index: 2,
                intercept: true
            })
        );
        rows[2][0] = 13.;
        assert_eq!(o.choose(&rows).unwrap().index, 0);
        rows[2][0] = 8.;
        rows[2][2] = -1.;
        rows[0][2] = -1.;
        assert_eq!(o.choose(&rows).unwrap().index, 1);
    }

    #[test]
    fn explicit_guard_and_automatic_guard_use_the_post() {
        let mut o = observer();
        let row = [[11., 0., 0.35, 0.]];
        for mode in [None, Some(GUARD)] {
            o.guard = true;
            o.automatic = mode;
            o.post = [-1., 0.];
            assert!(o.choose(&row).unwrap().intercept);
            o.post = [-1.001, 0.];
            assert_eq!(o.choose(&row), None);
        }
        o.guard = false;
        o.automatic = Some(STAND);
        assert_eq!(o.choose(&row), None);
    }

    #[test]
    fn coarse_map_cells_keep_visible_targets_past_nominal_radius() {
        let mut o = observer();
        o.width = 400;
        o.range = 20.;

        assert_eq!(o.choose(&[[15.9, 0., 0.35, 0.]]).unwrap().index, 0);
        assert_eq!(o.choose(&[[16., 0., 0.35, 0.]]), None);
    }

    #[test]
    fn bucket_order_never_breaks_entity_ties_or_leaks_rejections() {
        let mut o = observer();
        o.position = [5., 5.];
        let mut index = ContactIndex::default();
        index.reset(100);
        index.insert([6., 5.], 0.35, 1, 7.);
        index.insert([4., 5.], 0.35, 1, 8.);
        let pick = |i: &ContactIndex| i.find(&o, 2, f64::NAN).map(|c| c.index);
        assert_eq!(pick(&index), Some(0));
        index.reject(0);
        assert_eq!(pick(&index), Some(1));
        index.new_search();
        assert_eq!(pick(&index), Some(0));
        index.relocate(0, [40., 5.]);
        assert_eq!(pick(&index), Some(1));
        index.relocate(0, [4., 5.]);
        assert_eq!(pick(&index), Some(0));
        index.reject(1);
        index.reset(100);
        index.new_search();
        assert_eq!(pick(&index), None);
    }
}
