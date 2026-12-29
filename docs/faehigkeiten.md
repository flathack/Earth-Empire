# Kontrolliertes Gefecht mit Helden, Priestern und Propheten

Das [Rust-Modell](../crates/earth-sim/src/abilities.rs) in Version 2 simuliert zwei Seiten mit zehn Schritten pro Sekunde. Es ist ein eigenständiger Versuch zu #76. Die [Live-Partie](tempel.md) ergänzt Priester, Propheten und Tempelforschung. Helden bleiben auf diesen Versuch beschränkt. Das Browserbeispiel verwendet ein separat gebautes WASM-Modul.

Die [Einheitenübersicht](recherche/einheiten.md) nennt die beiden Heldenrollen ab Epoche 3, Priester und Propheten ab Epoche 1 sowie den Schutz der Universität ab Epoche 3. Die [Forschungsübersicht](recherche/forschung.md) belegt die Stufen der Universität in 4, 6, 8, 10 und 13. Die Radien von 8 bis 13 m sind im [Universitätsabgleich](epochen.md#bekehrungsschutz) belegt. Alle weiteren numerischen Wirkungen, Zeitpunkte, Einschränkungen und die konkrete Auswahl der Katastrophen sind vorläufige Szenariowerte. Messungen aus Originalpartien fehlen.

## Entscheidungen pro Schritt

- Jede aktive Einheit besitzt eine dauerhafte Kennung. Ein Ziel muss beim Start und in jedem weiteren Schritt noch leben, in Reichweite bleiben und die passende Seite und Rolle haben. Bewegung des Ausführenden, Stoppen oder Tod beenden die Vorbereitung. Ausgegebene Energie und Erholung bleiben verbraucht.
- Ein Krieger gibt in 8 m Umkreis zwei Moralstufen bis zum Maximum von zehn. Mehrere Krieger summieren sich nicht. Der Schlachtruf des Strategen unterdrückt nach fünf Schritten für 50 Schritte die Moral gegnerischer Einheiten innerhalb von 8 m. Die Heilung stellt nach zehn Schritten bis zu 25 Lebenspunkte eines anderen verbündeten Kämpfers in 6 m Entfernung wieder her. Die anschließende Erholung dauert beim Schlachtruf 100, bei der Heilung 20 Schritte.
- Der Priester bekehrt nach 30 Schritten gegnerische Infanterie in höchstens 8 m Entfernung und erholt sich 60 Schritte. Helden, Spezialisten und Gebäude sind im Versuch immun. Eine Universität der Zielseite schützt zunächst bis einschließlich 8 m, dann je Forschungsstufe 1 m weiter. Auch bestehende Universitäten verwenden die aktuelle Stufe. Die Zerstörung beendet den Schutz sofort. Eine unterbrochene Bekehrung beginnt danach nicht von selbst neu.
- Die Zielseite wechselt nur bei freiem Platz einschließlich reservierter Aufträge. Bei gleichzeitigem Abschluss entscheidet die aufsteigende Kennung der Priester. Die Einheit behält Kennung und Lebenspunkte. Jede mobile Einheit belegt im Versuch einen Platz.
- Ein Prophet startet mit 100 Energie und regeneriert alle zehn Schritte zwei Punkte bis 100. Der Zielpunkt darf höchstens 16 m entfernt sein. Der erste Impuls folgt nach zehn Schritten, weitere alle zehn Schritte. Nach dem Auslösen bleibt das Gebiet auch ohne den Propheten aktiv. Seine Erholung dauert 30 Schritte. Jeder Impuls prüft die aktuellen Positionen. Ein eigener Tempel schützt im Radius von 8 m. Gleichzeitig fällige Effekte berücksichtigen denselben Gebäudebestand. Verbündete erleiden keinen Schaden.

## Ergebnisse auf nativem Rust und in Chromium

Am 29.12.2026 mit Chromium 161.0.8219.4 verglich der [Test](../tools/check-abilities.mjs) für EE in Epoche 14 und AoC in Epoche 15 jeweils Sturm und Beben. Alle 484 Zeilen des [Beispiels](../crates/earth-sim/examples/abilities.rs) mit Schritt, Lebenspunkten, Moral, Besitzer, Energie und Katastrophenschaden stimmten zwischen beiden Ausführungen überein. Beide Profile verwenden dieselben Versuchswerte.

| Katastrophe | Energiepreis | Radius | Impulse | Schaden je Impuls | Energie nach 120 Schritten | Rest-LP mit Schutz nur beim ersten Impuls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sturm | 40 | 5 m | 4 | 6 | 84 | 82 von 100 |
| Beben | 70 | 7 m | 3 | 12 | 54 | 76 von 100 |

Ein Treffer mit Grundschaden 20 zog bei einer Grundstufe und zwei Stufen Kriegermoral 14 LP ab. Unter dem Schlachtruf waren es 20. Die Heilung erhöhte 66 auf 91 LP. Die Universität verhinderte durch die erste Radiusstufe in Schritt 29 die für Schritt 30 vorgesehene Bekehrung. Nach ihrer Zerstörung und einem neuen Auftrag in Schritt 90 wechselte das Ziel in Schritt 120 die Seite.

```sh
cargo test --locked -p earth-sim --test abilities
cargo run --locked --release -p earth-sim --example abilities
npm ci
npx playwright install chromium
node tools/check-abilities.mjs
```

[Weitere Grenzfälle](../crates/earth-sim/tests/abilities.rs) prüfen alle fünf Schutzstufen, zwei konkurrierende Bekehrungen, Abbruch, Überheilung, volle Bevölkerung, Immunität, Energieknappheit und Reichweitengrenzen. Der Vergleich prüft die Reproduzierbarkeit der Regeln. Offen sind der Abgleich der Zahlen mit beiden Ausgaben, weitere Katastrophen, religiöse Forschung, Sichtprüfung im Netzspiel und die dauerhafte Speicherung laufender Fähigkeiten.
