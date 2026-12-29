//! Offline validation of the 2,048-soldier Docker runs. No match data required.
#[cfg(unix)]
#[path = "../load_report.rs"]
mod report;

#[cfg(unix)]
fn main() -> Result<(), String> {
    let mut runs = Vec::new();
    for path in std::env::args().skip(1) {
        let bytes = std::fs::read(&path).map_err(|e| format!("{path} {e}"))?;
        let rows: Vec<report::Run> =
            serde_json::from_slice(&bytes).map_err(|e| format!("{path} {e}"))?;
        runs.extend(rows);
    }
    print!("{}", report::matrix(&runs)?);
    Ok(())
}

#[cfg(not(unix))]
fn main() {
    panic!("Run the load report on the Unix Docker host")
}
