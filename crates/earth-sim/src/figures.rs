//! Visual proportions only. Selection, collision and all orders keep their
//! simulation coordinates. Columns are stature, hips, waist, chest, depth,
//! sleeve and shoulder joint span. Factors relative to the reference rig.
const FIT: [[f64; 7]; 6] = [
    [1.035, 1.02, 1.04, 1.04, 1.03, 1.06, 1.04],
    [1.01, 0.94, 0.91, 0.94, 0.92, 0.89, 0.95],
    [0.98, 1.04, 1.09, 1.02, 1.08, 1.05, 1.03],
    [0.945, 1.02, 0.89, 0.88, 0.93, 0.86, 0.90],
    [0.985, 0.99, 0.93, 0.91, 0.96, 0.91, 0.92],
    [1.06, 0.98, 0.97, 0.98, 0.94, 0.95, 0.98],
];
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_fit(variant: u32, part: u32) -> f64 {
    FIT.get(variant as usize)
        .and_then(|row| row.get(part as usize))
        .copied()
        .unwrap_or(1.)
}

// Keep twelve cached citizens per wardrobe. Rotate the assignment of
// profiles, pigments and hairstyles independently of the six rig sizes.
// Each rotation is a permutation, so no palette is restricted to a nation.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_feature(heritage: u32, citizen: u32, feature: u32) -> u32 {
    let n = if (1..=45).contains(&heritage) {
        heritage - 1
    } else {
        0
    };
    let slot = citizen % 12;
    match feature {
        0 => (slot + n * 5) % 12,         // face
        1 => (slot + n * 7 + n / 6) % 12, // pigment
        2 => (slot + n * 5 + n / 12) % 6, // hair and beard
        _ => 0,
    }
}

// Preset IDs follow the original project catalogue. Only apply the cut in
// its period. In particular do not dress a copper-age start in Inca regalia.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_textile(heritage: u32, epoch: u32) -> u32 {
    match (heritage, epoch) {
        (1, 3..=4) => 1,
        (6, 4..=5) => 2,
        (2, 6..=7) => 3,
        (3, 4..=5) => 4,   // Roman
        (18, 5..=6) => 5,  // Norse
        (16, 6) => 6,      // Mongol
        (17, 7..=8) => 7,  // Japanese
        (23, 7..=8) => 8,  // Korean (AoC 2)
        (28, 7..=8) => 9,  // Chinese (AoC 7)
        (7, 5..=7) => 10,  // Maya
        (30, 6..=7) => 11, // Aztecs
        (29, 5..=7) => 12, // Zapotecs
        (19, 8) => 13,     // Akan
        (22, 7..=8) => 14, // Ethiopians
        (20, 4..=5) => 15, // Kushites
        (9, 4) => 16,      // Persians
        (37, 4) => 17,     // Scythians
        (21, 3..=4) => 18, // Sumerians
        (31, 4) => 19,     // Minoans
        (24, 4) => 20,     // Phoenicians
        (36, 4) => 21,     // Babylonians
        (4, 4) => 22,      // Celts
        (8, 6) => 23,      // Finns
        (11, 6) => 24,     // Old Prussians
        (25, 6) => 25,     // Swedes
        (27, 5) => 26,     // Franks
        (33, 6) => 27,     // Slavs
        (34, 4) => 28,     // Britons
        (35, 5) => 29,     // Saxons
        (5, 4) => 30,      // Hittites
        (10, 6) => 31,     // Khmer
        (12, 4) => 32,     // Nabataeans
        (15, 4) => 33,     // Etruscans
        (32, 4) => 34,     // Carthaginians
        (13, 6) => 35,     // Armenians
        (26, 6) => 36,     // Georgians
        (43, 8) => 37,     // Tibetans
        (14, 8) => 38,     // Haudenosaunee
        (38, 7) => 39,     // Muisca
        (39, 7) => 40,     // Polynesians
        (40, 8) => 41,     // Swahili
        (41, 6) => 42,     // Malians
        (44, 8) => 43,     // Bengalis
        (42, 7) => 44,     // Portuguese
        (45, 7..=8) => 45, // Spanish
        _ => 0,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wardrobes_mix_every_feature_without_changing_population_or_cache_size() {
        let mut lineups = std::collections::BTreeSet::new();
        for n in 1..=45 {
            let mut lineup = Vec::new();
            for (feature, count) in [12, 12, 6].into_iter().enumerate() {
                let mut frequencies = vec![0; count];
                for id in 0..12 {
                    let value = figure_feature(n, id, feature as u32);
                    assert_eq!(value, figure_feature(n, id + 12, feature as u32));
                    frequencies[value as usize] += 1;
                    lineup.push(value);
                }
                assert_eq!(frequencies, vec![12 / count; count]);
            }
            assert!(lineups.insert(lineup));
        }
    }
    #[test]
    fn fit_is_bounded_and_textiles_do_not_cross_periods() {
        for i in 0..6 {
            for j in 0..7 {
                assert!((0.85..=1.1).contains(&figure_fit(i, j)));
            }
        }
        assert_eq!(figure_fit(6, 0), 1.);
        assert_eq!(figure_fit(1, 7), 1.);
        for (nation, first, last, cloth) in [
            (1, 3, 4, 1),
            (6, 4, 5, 2),
            (2, 6, 7, 3),
            (3, 4, 5, 4),
            (18, 5, 6, 5),
            (16, 6, 6, 6),
            (17, 7, 8, 7),
            (23, 7, 8, 8),
            (28, 7, 8, 9),
            (7, 5, 7, 10),
            (30, 6, 7, 11),
            (29, 5, 7, 12),
            (19, 8, 8, 13),
            (22, 7, 8, 14),
            (20, 4, 5, 15),
            (9, 4, 4, 16),
            (37, 4, 4, 17),
            (21, 3, 4, 18),
            (31, 4, 4, 19),
            (24, 4, 4, 20),
            (36, 4, 4, 21),
            (4, 4, 4, 22),
            (8, 6, 6, 23),
            (11, 6, 6, 24),
            (25, 6, 6, 25),
            (27, 5, 5, 26),
            (33, 6, 6, 27),
            (34, 4, 4, 28),
            (35, 5, 5, 29),
            (5, 4, 4, 30),
            (10, 6, 6, 31),
            (12, 4, 4, 32),
            (15, 4, 4, 33),
            (32, 4, 4, 34),
            (13, 6, 6, 35),
            (26, 6, 6, 36),
            (43, 8, 8, 37),
            (14, 8, 8, 38),
            (38, 7, 7, 39),
            (39, 7, 7, 40),
            (40, 8, 8, 41),
            (41, 6, 6, 42),
            (44, 8, 8, 43),
            (42, 7, 7, 44),
            (45, 7, 8, 45),
        ] {
            for age in 1..=15 {
                assert_eq!(
                    figure_textile(nation, age),
                    if (first..=last).contains(&age) {
                        cloth
                    } else {
                        0
                    }
                );
            }
        }
        assert_eq!(figure_textile(0, 4), 0);
        let mut catalog = std::collections::BTreeSet::new();
        for h in 1..=45 {
            let cuts = (1..=15)
                .map(|age| figure_textile(h, age))
                .filter(|&cut| cut != 0)
                .collect::<std::collections::BTreeSet<_>>();
            assert_eq!(cuts.len(), 1);
            catalog.extend(cuts);
        }
        assert_eq!(catalog, (1..=45).collect());
    }
}

// Visual clock only. Keep the entire animation independent of simulation ticks.
fn ease(t: f64) -> f64 {
    let v = t.clamp(0., 1.);
    v * v * (3. - 2. * v)
}
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_blink(id: u32, ms: f64) -> f64 {
    let seed = id.wrapping_mul(2654435761);
    let period = 3100. + (seed % 1831) as f64;
    let t = (ms + (seed >> 16) as f64).rem_euclid(period);
    ease(t / 68.) * (1. - ease((t - 92.) / 123.))
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_gaze(id: u32, ms: f64) -> f64 {
    // Short, smooth shifts between fixations, in metres.
    let seed = id.wrapping_mul(2246822519);
    let t = (ms + (seed >> 16) as f64).rem_euclid(6400.);
    let mut gaze = 0.;
    for (begin, end, x) in [
        (0., 1140., 0.0021),
        (1260., 2210., 0.0007),
        (3180., 5100., -0.0024),
    ] {
        gaze += x * ease((t - begin) / 96.) * (1. - ease((t - end) / 104.));
    }
    if seed & 1 == 0 { gaze } else { -gaze }
}

#[test]
fn eyelids_close_and_reopen_between_fixations() {
    assert_eq!(figure_blink(0, 0.), 0.);
    assert_eq!(figure_blink(0, 80.), 1.);
    assert_eq!(figure_blink(0, 215.), 0.);
    assert_eq!(figure_blink(0, 3180.), 1.);
    for id in [0, 1, 2, 3, 4, 5, u32::MAX] {
        let mut closed = 0;
        for t in (0..10000).step_by(10) {
            let blink = figure_blink(id, t as f64);
            assert!((0.0..=1.).contains(&blink));
            if blink == 1. {
                closed += 1;
            }
            assert!(figure_gaze(id, t as f64).abs() <= 0.0024);
        }
        assert!((4..=12).contains(&closed));
    }
}

/// 0 close, 1 normal, 2 distant. A wider exit threshold avoids oscillation
/// when a unit moves across the camera's detail boundary.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_detail(previous: u32, distance: f64, lite: bool) -> u32 {
    let (near, far) = match (lite, previous == 2) {
        (true, true) => (0., 28.),
        (true, false) => (0., 32.),
        (false, true) => (18., 50.),
        (false, false) => (if previous == 0 { 21. } else { 18. }, 56.),
    };
    if !lite && distance < near {
        0
    } else if distance > far {
        2
    } else {
        1
    }
}

/// Bound speculative work to the close-up footprint around the camera's
/// focus. Never request detail beyond the overview or in the lite renderer.
#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn figure_prepare_radius_sq(distance: f64, lite: bool, queued: u32) -> f64 {
    if lite || !(7.0..=56.0).contains(&distance) || queued >= 32 {
        return 0.;
    }
    18. * 18.
}

#[test]
fn figure_detail_boundaries_preserve_hysteresis() {
    for old in 0..=2 {
        assert_eq!(figure_detail(old, 17.99, false), 0);
        assert_eq!(figure_detail(old, 18., false), u32::from(old != 0));
        assert_eq!(figure_detail(old, 21., false), 1);
        assert_eq!(figure_detail(old, 7., true), 1);
        for (lite, far) in [
            (true, if old == 2 { 28. } else { 32. }),
            (false, if old == 2 { 50. } else { 56. }),
        ] {
            assert_eq!(figure_detail(old, far, lite), 1);
            assert_eq!(figure_detail(old, far + 0.01, lite), 2);
        }
    }
    assert_eq!(figure_prepare_radius_sq(52., false, 31), 324.);
    assert_eq!(figure_prepare_radius_sq(52., false, 32), 0.);
    assert_eq!(figure_prepare_radius_sq(52., true, 0), 0.);
    assert_eq!(figure_prepare_radius_sq(57., false, 0), 0.);
}
