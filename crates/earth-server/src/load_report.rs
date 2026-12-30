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
    phases: Option<Phases>,
    graphics: Option<Graphics>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Phases {
    view_ms: Vec<f64>,
    json_ms: Vec<f64>,
    handoff_ms: Vec<f64>,
    check_us: Vec<u64>,
    encode_us: Vec<u64>,
    send_us: Vec<u64>,
}

impl Phases {
    fn valid(&self, run: &Run) -> bool {
        let frames = 100 * (run.clients + usize::from(run.graphics.is_some()));
        [&self.check_us, &self.encode_us, &self.send_us]
            .iter()
            .all(|v| v.len() == frames)
            && [&self.view_ms, &self.json_ms, &self.handoff_ms]
                .iter()
                .all(|v| v.len() == 100 && v.iter().all(|ms| ms.is_finite() && *ms >= 0.))
            && (0..100).all(|i| {
                self.view_ms[i] + self.json_ms[i] + self.handoff_ms[i]
                    <= run.tick_ms[i] - run.sim_ms[i] + 1e-6
            })
    }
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
    #[serde(default)]
    text_frames: Option<usize>,
}

impl Graphics {
    fn complete_stream(&self) -> bool {
        match self.text_frames {
            // Legacy captures counted binary packets outside the sample too.
            None => self.binary_frames >= 100,
            Some(text) => {
                self.binary_frames > 0 && self.binary_frames.checked_add(text) == Some(100)
            }
        }
    }
}

fn positive(v: &[f64]) -> bool {
    v.iter().all(|x| x.is_finite() && *x > 0.)
}

fn p95(values: &[f64]) -> f64 {
    percentiles(values, [95])[0]
}

fn percentiles<const N: usize>(values: &[f64], ranks: [usize; N]) -> [f64; N] {
    let mut sorted = values.to_vec();
    sorted.sort_unstable_by(f64::total_cmp);
    ranks.map(|rank| sorted[(sorted.len() * rank).div_ceil(100) - 1])
}

const BROWSER_800: &str = "7 Clients + Chromium 1280 × 800";
const BROWSER_HD: &str = "7 Clients + Chromium 1920 × 1080";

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
                if g.complete_stream()
                    && !g.chromium.is_empty()
                    && !g.gpu.is_empty()
                    && g.cap == 0
                    && positive(&g.intervals)
                    && g.intervals.iter().sum::<f64>() >= 5000. =>
            {
                match (g.width, g.height) {
                    (1280, 800) => BROWSER_800,
                    (1920, 1080) => BROWSER_HD,
                    _ => return Err(format!("Unbekannte Auflösung {} × {}", g.width, g.height)),
                }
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
            || self.phases.as_ref().is_some_and(|p| !p.valid(self))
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
    report.push_str("| Profil | Plätze | Sim p95 | Gesamt p95 | >100 ms | Empfang p95 | MB | MiB bei 0/25/50/75/100 | FPS | Bild p50 / p95 / p99 | >50 ms / Intervalle |\n|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|\n");
    let mut missing = 0;
    let mut overruns = 0;
    let mut below60 = 0;
    let mut below30 = 0;
    let mut devices = Vec::new();
    let mut peaks = String::new();
    let mut breakdown = String::new();
    for profile in ["EE", "AoC"] {
        for mode in ["8 Clients", "7 Clients + KI", BROWSER_800, BROWSER_HD] {
            let Some(r) = cases.get(&(profile, mode)) else {
                if !matches!(mode, BROWSER_800 | BROWSER_HD) {
                    return Err(format!("Fehlender Serverlauf {profile} {mode}"));
                }
                missing += 1;
                writeln!(
                    report,
                    "| {profile} | {mode} | fehlt | — | — | — | — | — | — | — | — |"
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
                let slow = g.intervals.iter().filter(|&&ms| ms > 50.).count();
                let [median, high, tail] = percentiles(&g.intervals, [50, 95, 99]);
                format!(
                    "{fps:.2} | {median:.2} / {high:.2} / {tail:.2} | {slow} / {}",
                    g.intervals.len()
                )
            } else {
                "— | — | —".to_string()
            };
            let late = r.tick_ms.iter().filter(|&&t| t > 100.).count();
            overruns += late;
            if let Some((i, &total)) = r
                .tick_ms
                .iter()
                .enumerate()
                .filter(|&(_, &ms)| ms > 100.)
                .max_by(|a, b| a.1.total_cmp(b.1))
            {
                let sim = r.sim_ms[i];
                writeln!(peaks, "\n{profile} {mode}, längster Schritt {} mit {total:.2} ms gesamt, {sim:.2} ms Simulation und {:.2} ms Broadcast.", i+1, total-sim).unwrap();
                if let Some(p) = &r.phases {
                    writeln!(
                        peaks,
                        "Davon Sicht {:.2} ms, JSON {:.2} ms und Übergabe {:.2} ms.",
                        p.view_ms[i], p.json_ms[i], p.handoff_ms[i]
                    )
                    .unwrap();
                }
            }
            if let Some(p) = &r.phases {
                let us =
                    |samples: &[u64]| p95(&samples.iter().map(|&v| v as f64).collect::<Vec<_>>());
                writeln!(
                    breakdown,
                    "| {profile} | {mode} | {:.2} | {:.2} | {:.2} | {} | {} | {} |",
                    p95(&p.view_ms),
                    p95(&p.json_ms),
                    p95(&p.handoff_ms),
                    us(&p.check_us),
                    us(&p.encode_us),
                    us(&p.send_us)
                )
                .unwrap();
            }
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
    report.push_str(&peaks);
    if !breakdown.is_empty() {
        report.push_str("\n### Zustandsversand p95\n\nSpielprozess in ms pro Schritt, Rust in µs pro Nachricht. Der Versand läuft parallel.\n\n| Profil | Plätze | Sicht | JSON | Übergabe | Prüfung | Kodierung | WebSocket |\n|---|---|---:|---:|---:|---:|---:|---:|\n");
        report.push_str(&breakdown);
    }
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
                    phases: None,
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
        assert!(s.contains("Fehlende Browserläufe 4 · Schritte über 100 ms 1"));
        assert!(s.contains(
            "längster Schritt 26 mit 100.10 ms gesamt, 7.00 ms Simulation und 93.10 ms Broadcast"
        ));
        data[0].tick_ms[99] = 110.;
        data[0].sim_ms[99] = 25.;
        let s = matrix(&data).unwrap();
        assert_eq!(s.matches("längster Schritt").count(), 1);
        assert!(s.contains(
            "Schritt 100 mit 110.00 ms gesamt, 25.00 ms Simulation und 85.00 ms Broadcast"
        ));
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
            text_frames: None,
        });
        let g = browser.graphics.as_mut().unwrap();
        assert!(g.complete_stream());
        g.binary_frames = 51;
        assert!(!g.complete_stream());
        for text in [0, 48, 50, usize::MAX] {
            g.text_frames = Some(text);
            assert!(!g.complete_stream());
        }
        g.text_frames = Some(49);
        data.push(browser);
        let s = matrix(&data).unwrap();
        assert!(s.contains("25.00 | 40.00"));
        assert!(s.contains("Fehlende Browserläufe 3"));
        assert!(s.contains("unter 60 FPS 1 · davon unter 30 FPS 1"));
        data.last_mut().unwrap().graphics.as_mut().unwrap().cap = 25;
        assert!(matrix(&data).is_err());
    }

    #[test]
    fn verifies_phases_without_charging_parallel_sends_to_the_tick() {
        let mut data = rows();
        data[0].phases = Some(Phases {
            view_ms: vec![3.; 100],
            json_ms: vec![4.; 100],
            handoff_ms: vec![1.; 100],
            check_us: vec![200; 800],
            encode_us: vec![350; 800],
            send_us: vec![30000; 800],
        });
        assert!(
            matrix(&data)
                .unwrap()
                .contains("| 3.00 | 4.00 | 1.00 | 200 | 350 | 30000 |")
        );
        data[0].phases.as_mut().unwrap().view_ms[12] = 10.;
        assert!(matrix(&data).is_err());
        data[0].tick_ms[12] = 105.;
        assert!(matrix(&data).unwrap().contains("Davon Sicht 10.00 ms"));
        data[0].phases.as_mut().unwrap().check_us.pop();
        assert!(matrix(&data).is_err());
    }

    #[test]
    fn distinguishes_resolutions_and_counts_slow_frames() {
        let mut data = rows();
        for (width, height) in [(1280, 800), (1920, 1080)] {
            let mut run = rows().remove(1);
            run.ai = false;
            run.ai_orders = 0;
            let mut intervals = vec![16.; 400];
            intervals[..24].fill(50.);
            intervals[..5].fill(80.);
            run.graphics = Some(Graphics {
                chromium: "151".into(),
                gpu: "test".into(),
                width,
                height,
                cap: 0,
                intervals,
                binary_frames: 100,
                text_frames: None,
            });
            data.push(run);
        }
        let report = matrix(&data).unwrap();
        assert_eq!(report.matches("16.00 / 50.00 / 80.00 | 5 / 400").count(), 2);
        assert!(report.contains("Fehlende Browserläufe 2"));
        let g = data.last_mut().unwrap().graphics.as_mut().unwrap();
        g.width = 1280;
        assert!(matrix(&data).is_err());
        data.last_mut().unwrap().graphics.as_mut().unwrap().height = 800;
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
