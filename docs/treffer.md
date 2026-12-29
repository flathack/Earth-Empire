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

## Geschossflug

Neue Partien verwenden `ballistics:1`. Für Handkanonier, Grabenmörser, schweren Mörser, Granatwerfer und Bazooka gelten die Objekt-IDs, Reichweiten und Nachladeintervalle aus dem [Infanteriekatalog](../web/infantry.js). Der Server prüft das Ziel und hält den Einschlagpunkt beim Abschuss fest. [Rust](../crates/earth-sim/src/ballistics.rs) berechnet die Flugzeit und den Schaden. Die Darstellung verwendet den vom Server bestätigten Abschuss, solange beide Kontakte sichtbar bleiben. Die Liste fliegender Geschosse bleibt auf dem Server. Ältere Spielstände ohne diese Revision, Wild und andere Waffen behalten die direkten Treffer.

Die Geschwindigkeit von 2 m je Tick und der Streuradius von 1,5 m sind **vorläufige Szenariowerte**. Die Flugzeit wird auf ganze Ticks aufgerundet und beträgt mindestens einen Tick. Am Einschlagpunkt gilt für das ursprüngliche Ziel innerhalb seiner Grundfläche der volle Treffer. Andere Gegner und ausgewichene Ziele innerhalb des Streuradius ab dem Rand ihrer Grundfläche erhalten nach Rüstung und Moral den halben Schaden, aufgerundet. Verbündete, eigene Truppen und noch unbegonnene Baupläne bleiben verschont. Gleichzeitige Einschläge werden in Abschussreihenfolge vor Bewegung und Reparatur verarbeitet. Stirbt der Schütze, fliegt das Geschoss weiter. Bei Aufgabe werden seine Geschosse verworfen.

### Vergleich im Projekt

`npm test` führt [die Versuche](../tests/ballistics.test.js) auf beiden Profilen aus. Ein Grabenmörser steht 10 m von der Mitte einer Kaserne mit noch 90 Lebenspunkten entfernt. Abschüsse erfolgen bei Tick 1 und 17. Mit der alten Regel wird die Kaserne bei Tick 17 zerstört. Mit Geschossflug treffen jeweils 45 Schaden bei Tick 6 und 22. Ein einzelner Bürger in Reparaturreichweite hält die Kaserne bis Tick 22 bei 330 Lebenspunkten. Ein gespeicherter Flug setzt sich nach dem Laden mit derselben Prüfsumme fort wie im Replay.

Nach dem Docker-Start misst `node tests/ballistics.mjs` die Zustände zweier unabhängiger Browserplätze. Der Test legt Bilder vor, während und nach dem Flug in `build/ballistics/` ab. Unter Linux mit Chromium 161, Vulkan, RTX 4090, Ryzen 9 9900X3D und 1280 × 800 erreichten beide Profile 60 Bilder/s über 30 Bildintervalle. Über die Brücke sank die Gesundheit des Frontsoldaten nach fünf Ticks von 370 auf 280. Die Spur war nur auf dem mittleren Bild sichtbar.

Eine Gold-Edition-Messung für Flugzeit, Schadensradius, Eigenbeschuss und Zerstörungszeit fehlt. Der Kaserneversuch deckt die Belagerung mit Mauer, Tor und Turm noch nicht ab. Auch berittene Truppen, Fahrzeuge und Roboter fehlen im spielbaren Katalog.
