use serde::Deserialize;
use std::collections::BTreeMap;
use std::fmt::Write;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Run {
    profile: String,
    image: String,
    map_type: String,
    seed: u32,
    start_epoch: u8,
    stock: String,
    soldiers: usize,
    ai: bool,
    ai_orders: u64,
    clients: usize,
    frames: usize,
    bytes: u64,
    decoded: u64,
    memory: Vec<u64>,
    gaps: Vec<f64>,
    tick_ms: Vec<f64>,
    sim_ms: Vec<f64>,
    graphics: Option<Graphics>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Graphics {
    chromium: String,
    gpu: String,
    width: u32,
    height: u32,
    cap: u32,
    intervals: Vec<f64>,
    binary_frames: usize,
}

fn positive(v: &[f64]) -> bool {
    v.iter().all(|x| x.is_finite() && *x > 0.)
}

fn p95(values: &[f64]) -> f64 {
    let mut sorted = values.to_vec();
    sorted.sort_unstable_by(f64::total_cmp);
    sorted[(sorted.len() * 95).div_ceil(100) - 1]
}

impl Run {
    fn mode(&self) -> Result<&'static str, String> {
        if !matches!(self.profile.as_str(), "EE" | "AoC")
            || self.map_type != "plains"
            || self.seed != 42
            || self.stock != "deathmatch"
            || self.start_epoch != 10
            || self.soldiers != 2048
            || self.image.is_empty()
        {
            return Err("Unerwartetes Profil oder Testszenario".into());
        }
        let mode = match (self.clients, self.ai, &self.graphics) {
            (8, false, None) => "8 Clients",
            (7, true, None) if self.ai_orders > 0 => "7 Clients + KI",
            (7, false, Some(g))
                if g.width == 1280
                    && g.height == 800
                    && g.binary_frames >= 100
                    && !g.chromium.is_empty()
                    && !g.gpu.is_empty()
                    && g.cap == 0
                    && positive(&g.intervals)
                    && g.intervals.iter().sum::<f64>() >= 5000. =>
            {
                "7 Clients + Chromium"
            }
            _ => {
                return Err(format!(
                    "{} unvollständige oder begrenzte Besetzung bzw. Bildmessung",
                    self.profile
                ));
            }
        };
        if self.frames != 100 * self.clients
            || self.gaps.len() != 99 * self.clients
            || self.tick_ms.len() != 100
            || self.sim_ms.len() != 100
            || self.memory.len() != 5
            || self.memory.contains(&0)
            || self.bytes == 0
            || self.decoded == 0
            || !positive(&self.tick_ms)
            || !positive(&self.sim_ms)
            || self.gaps.iter().any(|x| !x.is_finite() || *x < 0.)
            || self.sim_ms.iter().zip(&self.tick_ms).any(|(s, t)| s > t)
        {
            return Err(format!("{} {mode} unvollständige Messreihe", self.profile));
        }
        Ok(mode)
    }
}

pub fn matrix(runs: &[Run]) -> Result<String, String> {
    let Some(first) = runs.first() else {
        return Err("Keine Messdaten".into());
    };
    let mut cases = BTreeMap::new();
    for run in runs {
        let mode = run.mode()?;
        if run.image != first.image {
            return Err("Unterschiedliche Docker-Images".into());
        }
        if cases.insert((run.profile.as_str(), mode), run).is_some() {
            return Err(format!("Doppelter Fall {} {mode}", run.profile));
        }
    }
    let mut report = String::from(
        "## Lasttest mit 2.048 Soldaten\n\nEbene, Seed 42, Epoche X, Deathmatch, 100 Schritte. Zeitangaben in ms. Netzvolumen nur für die gemessenen WebSocket-Clients ohne Chromium.\n\n",
    );
    report.push_str("| Profil | Plätze | Sim p95 | Gesamt p95 | >100 ms | Empfang p95 | MB | MiB bei 0/25/50/75/100 | FPS | Bild p95 |\n|---|---|---:|---:|---:|---:|---:|---|---:|---:|\n");
    let mut missing = 0;
    let mut overruns = 0;
    let mut below60 = 0;
    let mut below30 = 0;
    let mut devices = Vec::new();
    for profile in ["EE", "AoC"] {
        for mode in ["8 Clients", "7 Clients + KI", "7 Clients + Chromium"] {
            let Some(r) = cases.get(&(profile, mode)) else {
                if mode != "7 Clients + Chromium" {
                    return Err(format!("Fehlender Serverlauf {profile} {mode}"));
                }
                missing += 1;
                writeln!(
                    report,
                    "| {profile} | {mode} | fehlt | — | — | — | — | — | — | — |"
                )
                .unwrap();
                continue;
            };
            let frames = if let Some(g) = &r.graphics {
                let fps = 1000. * g.intervals.len() as f64 / g.intervals.iter().sum::<f64>();
                below60 += usize::from(fps < 60.);
                below30 += usize::from(fps < 30.);
                devices.push(format!(
                    "{profile} Chromium {}, {} × {}, {}",
                    g.chromium, g.width, g.height, g.gpu
                ));
                format!("{fps:.2} | {:.2}", p95(&g.intervals))
            } else {
                "— | —".to_string()
            };
            let late = r.tick_ms.iter().filter(|&&t| t > 100.).count();
            overruns += late;
            let mem = r
                .memory
                .iter()
                .map(|&m| format!("{:.1}", m as f64 / 1048576.))
                .collect::<Vec<_>>()
                .join(" / ");
            writeln!(report,"| {profile} | {mode} | {:.2} | {:.2} | {late} | {:.2} | {:.2} | {mem} | {frames} |",
                p95(&r.sim_ms),p95(&r.tick_ms),p95(&r.gaps),r.bytes as f64/1e6).unwrap();
        }
    }
    writeln!(report,"\nFehlende Browserläufe {missing} · Schritte über 100 ms {overruns} · gemessene Läufe unter 60 FPS {below60} · davon unter 30 FPS {below30}.").unwrap();
    for device in devices {
        writeln!(report, "\n{device}").unwrap()
    }
    report.push_str("\nDie Bildrate zählt WebGL-Renderaufrufe. Die Prüfung deckt ein Landszenario ab. Mittelklasse-Hardware, Dauerlast, Luft- und Seekampf sowie weitere Browser bleiben offen.\n");
    Ok(report)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rows() -> Vec<Run> {
        let mut rows = Vec::new();
        for profile in ["EE", "AoC"] {
            for ai in [false, true] {
                let clients = if ai { 7 } else { 8 };
                rows.push(Run {
                    profile: profile.into(),
                    image: "same".into(),
                    map_type: "plains".into(),
                    seed: 42,
                    start_epoch: 10,
                    stock: "deathmatch".into(),
                    soldiers: 2048,
                    ai,
                    ai_orders: u64::from(ai),
                    clients,
                    frames: clients * 100,
                    bytes: 100,
                    decoded: 200,
                    memory: vec![100; 5],
                    gaps: vec![100.; 99 * clients],
                    tick_ms: vec![20.; 100],
                    sim_ms: vec![7.; 100],
                    graphics: None,
                });
            }
        }
        rows
    }

    #[test]
    fn distinguishes_missing_measurements_from_missed_targets() {
        let mut data = rows();
        data[0].tick_ms[25] = 100.1;
        let s = matrix(&data).unwrap();
        assert!(s.contains("Fehlende Browserläufe 2 · Schritte über 100 ms 1"));
        let mut browser = rows().remove(1);
        browser.ai = false;
        browser.ai_orders = 0;
        browser.graphics = Some(Graphics {
            chromium: "151".into(),
            gpu: "test".into(),
            width: 1280,
            height: 800,
            cap: 0,
            intervals: vec![40.; 200],
            binary_frames: 100,
        });
        data.push(browser);
        let s = matrix(&data).unwrap();
        assert!(s.contains("25.00 | 40.00"));
        assert!(s.contains("Fehlende Browserläufe 1"));
        assert!(s.contains("unter 60 FPS 1 · davon unter 30 FPS 1"));
        data.last_mut().unwrap().graphics.as_mut().unwrap().cap = 25;
        assert!(matrix(&data).is_err());
    }

    #[test]
    fn rejects_incomplete_mixed_and_duplicate_series() {
        assert!(matrix(&[]).is_err());
        assert!(matrix(&rows()[..3]).is_err());
        let mut duplicate = rows();
        duplicate.push(rows().remove(0));
        assert!(matrix(&duplicate).is_err());
        let mut mixed = rows();
        mixed[2].image = "old".into();
        assert!(matrix(&mixed).is_err());
        let mut partial = rows();
        partial[1].gaps.pop();
        assert!(matrix(&partial).is_err());
        let mut silent = rows();
        silent[1].ai_orders = 0;
        assert!(matrix(&silent).is_err());
        assert_eq!(
            p95(&(1..=100).rev().map(f64::from).collect::<Vec<_>>()),
            95.
        );
    }
}
