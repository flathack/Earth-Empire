use earth_sim::globe::{
    Body,
    district::{District, Plot},
};
fn main() {
    for radius in [2048., 4096., 12000.] {
        let b = Body::new(0, radius).unwrap();
        for seat in 0..8 {
            let mut d = District::new(b, 42, seat).unwrap();
            let mut attempts = Vec::new();
            let mut try_plot = |p: Plot| {
                let result = d.place(b, p);
                attempts.push((
                    p.at,
                    p.yaw,
                    p.airfield,
                    result.err().map_or(0, |e| e as u32),
                ));
                result.is_ok()
            };
            'fields: for z in [4.125, -66.5, 66.5] {
                for x in [-68.5, 68.5, -90.5, 90.5, -48.5, 48.5, -110., 110.] {
                    if try_plot(Plot {
                        at: [x, z],
                        yaw: 1.55,
                        airfield: true,
                    }) {
                        break 'fields;
                    }
                }
            }
            let mut count = 0;
            'rows: for i in 0..20 {
                for x in [
                    -7.125_f64, 7.125, -18., 18., -29., 29., -41., 41., -53., 53., -65., 65., -77.,
                    77., -89., 89., -101., 101., -113., 113.,
                ] {
                    if try_plot(Plot {
                        at: [
                            x,
                            (24.25 + 10. * f64::from(i / 2)) * if i % 2 == 0 { -1. } else { 1. },
                        ],
                        yaw: x.signum() * 1.55,
                        airfield: false,
                    }) {
                        count += 1;
                        if count == 16 {
                            break 'rows;
                        }
                    }
                }
            }
            assert_eq!(count, 16);
            assert_eq!(d.plots().len(), 17);
            assert!(
                d.plots()
                    .iter()
                    .all(|p| p.at[0].abs() >= 7. && (!p.airfield || p.at[0].abs() > 14.))
            );
            println!(
                "{}",
                serde_json::to_string(&((radius, seat), attempts)).unwrap()
            );
        }
    }
}
