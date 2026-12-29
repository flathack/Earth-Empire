# Startoptionen der Flusswacht

Der [Rust-Kern](../crates/earth-sim/src/settings.rs) prüft beim Anlegen eines Raums die Kombination der Einstellungen. Der [Server](../src/server.js) entscheidet anhand des tatsächlichen Raumtyps, welche Optionen erlaubt sind. Der Ersteller legt die Einstellungen einmal fest. Ein Beitritt oder eine Wiederverbindung ändert sie nicht. Die Startwerte liegen im Spielstand und im Anfangszustand der Wiederholung.

- Das Grundspiel erlaubt Epoche 1 bis 14, AoC 1 bis 15. Die Endepoche darf der Startepoche entsprechen. Die Startvorräte sind Flusswacht oder Deathmatch. Das Weltlimit beträgt 100, 200, 400, 800, 1200 oder 1600. Ohne Weltlimit hat jeder aktive Spieler 200 Plätze.
- Im Einzelspieler sind 0,5×, 1× und 2× möglich. Pro Spielsekunde bleiben es zehn Schritte. Pro realer Sekunde führt der Server nominell fünf, zehn oder zwanzig Schritte aus. Die Reihenfolge von KI, Simulation, Sicht, Replay-Prüfpunkt und Speicherung bleibt pro Schritt gleich. Mehrspieler läuft mit 1×.
- Die KI-Schwierigkeit gilt im Einzelspieler und in Teamräumen, die Computerplätze erlauben. Ein neuer direkter Mehrspielerraum ohne Lobby nimmt keine KI-Einstellung an. Ältere Spielstände mit gespeicherter KI-Voreinstellung bleiben lesbar.
- Im Teamraum bindet „Jeden Platz als eigenes Team festlegen“ die Teamnummer an die Platznummer, auch für den Gastgeber und Computerplätze. „Beobachter sperren“ verhindert den Beobachterbeitritt und den Rollenwechsel im Warteraum. Beide Sperren gelten ab Raumerstellung und bleiben bei einem Neustart erhalten.

## Kontrollmessung

[Server- und Regeltests](../tests/start-options.test.js) auf Basis von 60bf71e. Ein Bürger sammelt ab Tick 0 am ersten Baum auf der Flusskarte, zwei Plätze, Kupferzeit, unveränderte Anfangsvorräte. Die Sammelrate ist der verbuchte Holzzuwachs über 600 Schritte einschließlich Fußwegen. Die Kosten gelten für den Wechsel in die Bronzezeit in der Reihenfolge Nahrung, Gold und Eisen.

| Profil und Modus | Holz in 60 Spielsekunden | Aufstieg | TP Zentrum / Kaserne | Moralgrenze Zentrum / Hauptstadt |
| --- | ---: | --- | --- | --- |
| EE Standard | 100 | 1000 / 500 / 500 | 4000 / 1500 | 4 / 6 |
| EE Turnier | 100 | 1000 / 500 / 500 | 4000 / 1500 | 2 / 4 |
| AoC Standard | 100 | 1000 / 500 / 500 | 4000 / 1500 | 4 / 6 |
| AoC Turnier | 100 | 1000 / 500 / 500 | 4000 / 1500 | 2 / 4 |

Nur die [Moralgrenzen](moral.md) unterscheiden sich im aktuellen Szenario. Die [Recherche](recherche/spielumfang.md#regeln-für-kontrollierte-vergleichspartien) nennt weitere Unterschiede. Verifizierte Faktoren für die anderen drei Werte fehlen. Insbesondere der beschriebene Turnierrabatt ist noch offen.

```sh
npm ci
npm test
cargo test --locked --workspace
npx playwright install chromium
docker compose up --wait --build -d
node tests/start-options.mjs
```
