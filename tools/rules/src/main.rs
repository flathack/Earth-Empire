use std::io;

fn main() -> Result<(), Box<dyn std::error::Error>> {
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
