# Autoritative Produktionsbefehle mit 10 Hz

[Protokoll](../crates/earth-protocol/src/order.rs) · [Simulation](../crates/earth-sim/src/simulation.rs) · [Nativer Prozess](../crates/earth-server/src/main.rs) · [Browservergleich](../tests/command-stream.mjs)

`earth-server` führt pro Prozess einen Raum mit zwei bis acht Plätzen. Ein vertrauenswürdiger Host übergibt auf der Standardeingabe für jeden Tick einen Block. Das erste Byte zählt die Aufträge, auch null ist zulässig. Pro Auftrag folgt der vom Host authentifizierte Platz als Byte und dann der 16-Byte-Befehl. Der Host muss die Platznummer aus der Verbindung bestimmen. Ein Browser darf diesen äußeren Wert nicht vorgeben. Die Anbindung an die WebSocket-Lobby folgt in [#63](https://github.com/flathack/Dawn-to-Orbit/issues/63).

| Byte | Bedeutung |
| --- | --- |
| 0 | Protokollversion 1 |
| 1 | Regelversion 1 |
| 2 | Spielerplatz ab 0 |
| 3 | 1 für Ausbildung, 2 für Abbruch des ersten Auftrags |
| 4–7 | Nächste Sequenznummer des Platzes ab 1 |
| 8–11 | Exakter aktueller Tick ab 0 |
| 12–15 | Gebäude-ID der Startkarte |

Mehrbytezahlen sind vorzeichenlose 32-Bit-Werte in Little Endian. Die Reihenfolge im Block ist verbindlich. Ein abgelehnter Auftrag ändert weder Sequenz noch Spielzustand. Der Prozess protokolliert Tick, Index und Grund auf dem Fehlerkanal. Er verarbeitet vollständige Blöcke im Abstand von 100 ms. Bei fehlenden Blöcken wartet er, bei Verspätung holt er Schritte ohne Auslassen nach. `--fast` entfernt die Wartezeit für Wiederholungen. Pro Schritt gibt er Tick und FNV-1a-Prüfsumme der kanonisch angeordneten Zustandsfelder aus.

## Reproduktion

Nach der [Rust-Einrichtung](rust.md) im Projektstamm ausführen.

```sh
npm ci
npm test
cargo test --locked --workspace
npx playwright install chromium
docker compose up --build --wait -d
REALTIME=1 node tests/command-stream.mjs
```

Der Test prüft denselben Strom über 140 Ticks in drei nativen Prozessen, in Chromium mit zwei Zeitplänen und gegen die spielbare Simulation für EE und AoC. Mit `REALTIME=1` läuft der erste Prozess in Echtzeit. Der zweite Browserzeitplan kombiniert 16-ms-Schritte mit Pause, halbem und vierfachem Tempo und langen Bildabständen. Bei Abweichung meldet der Vergleich den ersten Tick. Die Endprüfsumme bei der Messung auf Basis von 79149e2 war `dd163f3cc269ab5e`. Sechs ungültige Pakete wurden abgewiesen.

Der Vergleich umfasst die Startbestände der Flusskarte in der Kupferzeit, die Ausbildung von Bürgern und Speerträgern an freien Ausgängen, Abbruch, Erstattung, Warteschlangen, Sequenzen und Einheitenzahlen. Positionen nach der Ausbildung, blockierte Ausgänge, weitere Befehlsarten und laufende Gefechte sind noch außerhalb dieses Ausschnitts. Die bestehende Netzwerkpartie verwendet weiter den Node-Host. Die Prüfsumme dient dem Vergleich von Läufen. Für vollständige Partien der Gold Edition fehlen Messwerte.
