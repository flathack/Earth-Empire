# Direkte Treffer in Rust

Die [Serveranbindung](../src/damage.js) wählt die Einträge beider Objekte für das aktuelle Profil. Sie übergibt die Waffenklassen, den Prozentwert der Zielfamilie, Angriff, Rüstung und Moral an [earth-sim](../crates/earth-sim/src/damage.rs). Die [isolierten Messungen](recherche/laufzeit.md) sind die Grundlage der Rechenfolge.

1. Unbekannte oder nicht angreifbare Ziele, unzulässige Kombinationen und fehlender Angriff ergeben null.
2. Angriff mit Waffenfaktor und Familienprozent multiplizieren. Der ungeklärte AoC-Status ist nur über den lokalen Prüfaufruf zugänglich. Ein Spielbefehl kann ihn nicht setzen.
3. Rüstung abziehen. Im Höhenversuch der Objektklasse 5 gilt ab +0,82 der Faktor 1,5 und bis einschließlich −0,41 der Faktor 0,8. Eine Zuordnung zur sichtbaren Landschaft ist offen.
4. Im AoC-Szenario bei Computergegnern die Schwierigkeitsstufe berücksichtigen. Den direkten Treffer runden und mindestens einen Punkt anrechnen.
5. Die Moral auf die erlaubte Stufe von 0 bis 10 begrenzen und den separat gerundeten Abzug von 10 Prozent je Stufe anwenden. Dadurch kann der Endwert null sein.

Bei Gleichstand wird zur geraden Zahl gerundet. Ein Speerträger trifft den Keulenkämpfer mit 15 × 1,5 × 1 − 0 = 22,5 und zieht 22 Lebenspunkte ab. Die Rundung in einer vollständigen Gold-Edition-Partie bleibt offen.

## Reproduzieren

```sh
npm ci
npm test
cargo test --locked -p earth-sim damage
npx playwright install chromium
docker compose up --build --wait -d
node tests/spear.mjs
```

[Vergleich mit 79149e2](../tests/damage-parity.test.js) prüft 18.232 Kombinationen im Grundspiel und 19.008 in der Erweiterung. Die Prüfsummen umfassen je acht Varianten pro Paar. Simulation und Replay prüfen den ersten Treffer getrennt. Das sind Vergleiche mit dem bisherigen Projektstand.

Der [Chromium-Test](../tests/spear.mjs) öffnet zwei WebSockets pro Profil. Die zweite Seite bildet einen Keulenkämpfer aus, beide Kämpfer marschieren zur Brücke. Erst bei Sichtkontakt greift der Speerträger an. In beiden Durchläufen verlor der Keulenkämpfer bei Tick 92 genau 22 Lebenspunkte. Der Test prüft den Verlust, da der Zeitpunkt der Netzwerkeingaben schwanken kann.
