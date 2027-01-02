//! Standard barracks and archery lines. Inclusive epochs, raw range and
//! interval, production ticks at the river scenario's fivefold clock.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Price {
    FoodGold(u32, u32),
    FoodIron(u32, u32),
    WoodGold(u32, u32),
    WoodIron(u32, u32),
}
use Price::*;

#[derive(Clone, Copy, Debug)]
pub struct Troop {
    pub from: u32,
    pub to: u32,
    pub price: Price,
    pub ticks: u32,
    pub hp: u32,
    pub attack: u32,
    pub range: f64,
    pub interval: f64,
    pub population: u32,
    /// Previous combat object, price and duration.
    pub upgrade: Option<(u32, Price, u32)>,
}

#[rustfmt::skip]
pub fn troop(object:u32, expansion:bool)->Option<Troop>{
    let ([from,to],price,ticks,[hp,attack],[range,interval],population,upgrade)=match object{
        170 => ([1, 1], FoodGold(30, 30), 76, [75, 5], [2.0, 2.0], 1, None),
        20 => ([1, 6], FoodIron(30, 30), 64, [135, 8], [0.5, 2.0], 1, None),
        262 => ([2, 2], WoodGold(65, 65), 80, [105, 60], [1.3, 4.0], 1, None),
        24 => ([2, 8], FoodIron(30, 30), 64, [85, 15], [0.5, 2.0], 1, None),
        21 => ([3, 6], FoodIron(30, 30), 64, [150, 13], [0.5, 2.0], 1, Some((20, FoodIron(40, 40), 80))),
        22 => ([4, 6], FoodIron(30, 30), 64, [215, 15], [0.5, 2.0], 1, Some((21, FoodIron(55, 55), 80))),
        25 => ([4, 8], FoodIron(30, 30), 64, [155, 24], [0.5, 2.0], 1, Some((24, FoodIron(55, 55), 80))),
        677 => ([5, 5], FoodIron(35, 35), 80, [160, 10], [0.5, 2.0], 1, None),
        // Installed editions and patch notes supersede the printed 250 HP.
        678 => ([5, 5], FoodIron(35, 35), 80, [325, 16], [0.5, 2.0], 1, None),
        23 => ([6, 6], FoodIron(30, 30), 64, [400, 29], [0.5, 2.0], 1, Some((22, FoodIron(80, 80), 80))),
        26 => ([6, 8], FoodIron(30, 30), 64, [240, 40], [0.5, 2.0], 1, Some((25, FoodIron(80, 80), 80))),
        28 => ([7, 15], FoodIron(40, 40), 80, [270, 44], [5.0, 5.0], 1, None),
        29 => ([8, 15], FoodIron(40, 40), 80, [325, 44], [5.0, 4.0], 1, Some((28, FoodIron(70, 70), 120))),
        368 => ([8, 8], FoodIron(30, 30), 50, [350, 40], [0.5, 2.0], 1, Some((26, FoodIron(105, 105), 80))),
        676 => ([8, 15], FoodGold(50, 40), 80, [350, 65], [8.0, 8.0], 1, None),
        673 => ([8, 11], FoodGold(150, 150), 200, [315, 50], [8.0, 12.0], 1, None),
        // Both tech trees assign VIII despite the manual’s IX.
        512 => ([8, 8], FoodIron(85, 80), 110, [350, 35], [5.0, 1.5], 1, None),
        30 => ([9, 15], FoodIron(40, 40), 80, [390, 44], [6.0, 3.0], 1, Some((29, FoodIron(80, 80), 120))),
        679 => ([9, 9], FoodIron(40, 40), 80, [325, 20], [6.0, 3.0], 1, None),
        152 => ([10, 15], FoodGold(45, 35), 80, [375, 90], [10.0, 8.0], 1, Some((676, FoodGold(85, 85), 120))),
        657 => ([10, 12], FoodGold(55, 40), 50, [525, 16], [6.0, 4.0], 1, None),
        121 => ([10, 11], FoodGold(95, 85), 116, [400, 16], [6.0, 1.0], 1, None),
        204 => ([10, 15], FoodIron(40, 40), 80, [370, 44], [6.0, 2.0], 1, Some((30, FoodIron(80, 80), 120))),
        674 => ([10, 11], FoodGold(150, 150), 200, [405, 60], [9.0, 12.0], 1, Some((673, FoodGold(110, 110), 200))),
        31 => ([11, 15], FoodIron(40, 40), 80, [470, 52], [6.0, 2.0], 1, Some((204, FoodIron(95, 95), 120))),
        149 => ([11, 11], FoodGold(80, 65), 80, [430, 25], [3.0, 2.0], 1, None),
        92 => ([11, 11], FoodGold(55, 40), 50, [625, 20], [7.0, 4.0], 1, Some((657, FoodGold(90, 90), 140))),
        219 => ([12, 15], FoodGold(45, 35), 80, [425, 120], [11.0, 8.0], 1, Some((152, FoodGold(100, 100), 120))),
        19 => ([12, 15], FoodGold(60, 50), 64, [265, 55], [6.0, 4.0], 1, None),
        150 => ([13, 15], FoodIron(40, 40), 80, [600, 62], [6.0, 2.0], 1, Some((31, FoodIron(170, 170), 120))),
        151 => ([14, 15], FoodIron(40, 40), 80, [800, 74], [6.0, 2.0], 1, Some((150, FoodIron(125, 125), 120))),
        788 => ([15, 15], FoodIron(50, 50), 80, [1200, 85], [7.0, 2.0], 1, Some((151, FoodIron(80, 80), 120))),
        // Mounted and chariot archers cost two population (manual p. 272).
        207 => ([2, 6], WoodGold(30, 30), 76, [70, 9], [3.0, 2.0], 1, None),
        10 => ([3, 6], WoodGold(40, 30), 76, [95, 9], [4.0, 2.0], 1, Some((207, WoodGold(25, 25), 100))),
        // Both editions place the javelin in IV despite the printed III.
        296 => ([4, 5], WoodGold(40, 30), 76, [130, 11], [3.0, 2.0], 1, None),
        277 => ([4, 4], FoodGold(120, 80), 80, [600, 25], [4.0, 2.0], 2, None),
        12 => ([4, 6], WoodGold(60, 45), 76, [180, 17], [4.0, 2.0], 2, None),
        15 => ([5, 6], WoodGold(40, 30), 76, [145, 13], [5.0, 2.0], 1, Some((10, WoodGold(65, 65), 100))),
        96 => ([5, 5], WoodGold(40, 30), 76, [155, 13], [4.0, 2.0], 1, Some((296, WoodGold(45, 45), 100))),
        16 => ([5, 6], WoodGold(100, 100), 200, [125, 40], [7.0, 10.0], 1, None),
        17 => ([6, 6], WoodGold(40, 30), 76, [190, 17], [6.0, 2.0], 1, Some((15, WoodGold(55, 55), 100))),
        11 => ([6, 6], WoodGold(60, 45), 76, [275, 23], [5.0, 2.0], 2, Some((12, WoodGold(80, 80), 116))),

        _=>return None,
    };
    let to=to.min(if expansion {15} else {14});
    (from<=to).then_some(Troop{from,to,price,ticks,hp,attack,range,interval,population,upgrade})
}

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn troop_field(object: u32, expansion: bool, field: u32) -> f64 {
    let Some(t) = troop(object, expansion) else {
        return 0.;
    };
    let (previous, cost, duration) = t.upgrade.unwrap_or((0, FoodGold(0, 0), 0));
    let value = match field {
        0 => t.from,
        1 => t.to,
        2 => t.ticks,
        3 => t.hp,
        4 => t.attack,
        5 => return t.range,
        6 => return t.interval,
        7 => t.population,
        8 => previous,
        9 => duration,
        10..=17 => {
            let price = if field < 14 { t.price } else { cost };
            let amounts = match price {
                FoodGold(f, g) => [f, 0, g, 0],
                FoodIron(f, i) => [f, 0, 0, i],
                WoodGold(w, g) => [0, w, g, 0],
                WoodIron(w, i) => [0, w, 0, i],
            };
            amounts[(field as usize - 10) % 4]
        }
        _ => 0,
    };
    f64::from(value)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn expansion_and_upgrade_boundaries() {
        assert!(troop(788, false).is_none());
        assert_eq!(troop(151, false).unwrap().to, 14);
        assert_eq!(troop(151, true).unwrap().to, 15);
        assert_eq!(
            troop(788, true).unwrap().upgrade,
            Some((151, FoodIron(80, 80), 120))
        );
        assert_eq!(troop(11, false).unwrap().population, 2);
        assert_eq!(troop(512, false).unwrap().interval, 1.5);
        assert!(troop(0, true).is_none());
    }
}
