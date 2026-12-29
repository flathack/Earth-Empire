mod gold;
use std::io;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    match std::env::args().skip(1).collect::<Vec<_>>().as_slice() {
        [] => (),
        [flag] if flag == "--audit-gold" => return gold::audit().map_err(Into::into),
        _ => return Err("unknown audit option".into()),
    }
    let rows: Vec<earth_rules::Catalogue> = serde_json::from_reader(io::stdin().lock())?;
    earth_rules::validate(&rows)?;
    for row in rows {
        println!(
            "{:?}: {} buildings, {} units, {} technologies, {} ages",
            row.profile,
            row.buildings.len(),
            row.units.len(),
            row.research.len(),
            row.ages.len()
        );
    }
    Ok(())
}
