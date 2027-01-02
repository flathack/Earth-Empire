# Direkte Treffer in Rust

Die [Serveranbindung](../src/damage.js) liefert Objekt-IDs, gekaufte Stufen, Zivilisationsboni und den aktuellen Kampfzustand. Der [Rust-Katalog](../crates/earth-sim/src/damage/profile.rs) bestimmt Grundangriff, Angriffsklasse, Zielfamilie, Waffen und Rüstung für 149 Kampfobjekte. Geschütze, Reiterei, Helden und Schiffe verwenden die vorhandenen Rust-Daten ihrer jeweiligen Reihe. Angriffsklasse 0 ist gültig. Objekte ohne Angriffsklasse können nur als Ziel dienen.

[earth-sim](../crates/earth-sim/src/damage.rs) bestimmt mit `damage_percent` den Prozentwert aus Angriffsklasse, Zielfamilie, Zielobjekt und der Kennzeichnung als Feldgeschütz. Die Sonderregeln für Reiterei und Geschütze haben Vorrang. Die [isolierten Messungen](recherche/laufzeit.md) sind die Grundlage der Rechenfolge.

1. Unbekannte oder nicht angreifbare Ziele, unzulässige Kombinationen und fehlender Angriff ergeben null.
2. Angriff und Rüstung zunächst um gekaufte Stufen verbessern, dann die jeweiligen Zivilisationsboni anwenden. Rüstungsstufen gibt es nur gegen Schlag-, Pfeil- und Stichwaffen. Danach kommt zusätzlicher Schutz etwa durch Palisaden hinzu. Angriff mit Waffenfaktor und Familienprozent multiplizieren. Der ungeklärte AoC-Status ist nur über den lokalen Prüfaufruf zugänglich. Ein Spielbefehl kann ihn nicht setzen.
3. Rüstung abziehen. Im Höhenversuch der Objektklasse 5 gilt ab +0,82 der Faktor 1,5 und bis einschließlich −0,41 der Faktor 0,8. Eine Zuordnung zur sichtbaren Landschaft ist offen.
4. Im AoC-Szenario bei Computergegnern die Schwierigkeitsstufe berücksichtigen. Den direkten Treffer runden und mindestens einen Punkt anrechnen.
5. Die Moral auf die erlaubte Stufe von 0 bis 10 begrenzen und den separat gerundeten Abzug von 10 Prozent je Stufe anwenden. Dadurch kann der Endwert null sein.

Bei Gleichstand wird zur geraden Zahl gerundet. Ein Speerträger trifft den Keulenkämpfer mit 15 × 1,5 × 1 − 0 = 22,5 und zieht 22 Lebenspunkte ab. Die Rundung in einer vollständigen Gold-Edition-Partie bleibt offen.

## Grundangriffe und Ausbildung

Für 32 Einheiten der Kaserne und 10 Schützen definiert [troops](../crates/earth-sim/src/troops.rs) Epochen, Preise, Ausbildungszeiten, Aufwertungen, Bevölkerung und Kampfwerte. EE endet in Epoche XIV mit 31 Kaserneneinheiten. AoC erlaubt in XV zusätzlich den Wachmann. Die [Webanbindung](../web/troops.js) ergänzt Befehlsnamen, Übersetzungen und Ausrüstung. Der [Katalogtest](../tests/troops-port.test.js) prüft beide serialisierten Listen je Profil gegen den Stand von `291f52d`.

Ohne Vorgabe verwendet Rust den Grundangriff des Kampfobjekts. Ein expliziter Wert ersetzt ihn vor den Verbesserungen. Null unterdrückt Schaden. Nur an der WASM-Grenze steht `NaN` für eine fehlende Vorgabe. Der JavaScript-Aufrufer weist explizit übergebene nicht endliche Werte ab.

## Kampfprofile und Brandwirkung

[Vergleich mit 06fedd9](../tests/damage-parity.test.js) prüft 149 × 149 geordnete Paarungen mit jeweils sechs Einstellungen in beiden Profilen. Alle 266.412 Schadenswerte und die Zuordnungen der Zielfamilien stimmen mit dem bisherigen Stand überein. Das prüft die Portierung. Der separate Abgleich über `node tools/check-damage.mjs` mit privaten Tabellen umfasst 6.035 Paarungen in EE und 6.192 in AoC sowie 81 direkte Treffer und 224 Moralwerte.

Bei einem [Geschosseinschlag](../crates/earth-sim/src/ballistics/impact.rs) wendet Rust den Flächenschaden einmal an. Bei halbem Schaden rundet der Kern auf ganze Punkte auf. Nur ein überlebendes, brennbares und bisher nicht brennendes Ziel kann durch einen Brandpfeil einen neuen Brand erhalten. Der Zufallswert hängt von Karten-Seed, Abschusstakt, Schütze und Ziel ab. Ein weiterer Treffer verlängert einen laufenden Brand nicht. Die [Tests](../tests/flaming.test.js) prüfen auch den Abschuss vor dem Speichern und die Fortsetzung nach dem Laden.

Die [Spielanbindung](../src/salvo.js) ermittelt die Kandidaten mit dem Rust-Index, prüft aktuelle Feindschaft und Entfernung, liefert die Gebäudeklasse und führt die Reaktion aus. Die Wahrscheinlichkeit der Entzündung ist vorläufig. Weitere Vergleichspartien sind in [#359](https://github.com/flathack/Dawn-to-Orbit/issues/359) offen.

### Laufzeit nach dem Profilwechsel

[Salventest](../tools/bench-salvo.mjs) mit 2.048 Soldaten, acht Plätzen und 1.024 Einschlägen auf dem Ryzen 7 7800X3D unter Docker mit Node 24.24.0. Drei Durchläufe je Stand in wechselnder Reihenfolge. Die Werte sind die Mediane der drei p50- und p95-Zeiten eines vollständigen Simulationstakts in Millisekunden. Jeder Durchlauf nutzt fünf Aufwärmrunden und 20 Messungen.

| Profil | 06fedd9 p50 / p95 | Erster Rust-Port | Mit verkürztem Rechenweg |
| --- | ---: | ---: | ---: |
| EE | 6,73 / 8,16 | 7,67 / 8,35 | 7,11 / 7,82 |
| AoC | 6,75 / 8,80 | 8,10 / 10,04 | 7,03 / 9,11 |

Bei fehlenden Verbesserungen oder Boni überspringt Rust deren Berechnung. Für Geschosse ohne Brandwirkung liefert `after_blast` die Restlebenspunkte direkt. Der Median liegt damit noch 0,38 ms (EE) bzw. 0,28 ms (AoC) über dem Stand vor der Portierung. Die zwölf Prüfsummen je Durchlauf einschließlich gemischter Flugzeiten stimmen überein. Diese Messung erfasst weder Rendering noch Netzwerk.

## Gegenklassen je Epoche

`node tools/epoch-counters.mjs EE 3 spearman` gibt die Ziele des Speerträgers in III als CSV aus. Ohne Einheit erscheinen alle Angreifer der Epoche, ohne Epochenzahl alle Epochen des Profils. Für die Erweiterung `AoC` verwenden. Der [Test](../tests/epoch-counters.test.js) nutzt die Zeitfenster des aktuellen Katalogs einschließlich optionaler Aufwertungsstufen. Ein Eintrag bedeutet keine gleichzeitige Verfügbarkeit aller Stufen in derselben Partie.

Angreifer kommen aus Kaserne, Schießplatz, Stall und Belagerungswerkstatt. Als Ziele dienen diese Einheiten sowie Bürger, Priester, Propheten, Jäger und Stadtzentrum. `family` benennt die Zielfamilie. `neutral` zeigt den gerundeten Treffer mit Angriff 100 und Rüstung 0. `hit` nutzt die Grundwerte. Beide Abfragen verwenden den Rust-Schadenskern ohne Moral- oder Zivilisationsboni.

| Profil | Angreifertypen | Paare über alle Epochen | Treffer über 0 | Neutralwert über 100 |
| --- | ---: | ---: | ---: | ---: |
| EE | 72 | 5.169 | 4.523 | 1.078 |
| AoC | 73 | 5.928 | 5.123 | 1.169 |

In III trifft der Speerträger den Reiter mit 32 Punkten, der Reiter den Bogenschützen mit 26 und der Bogenschütze den Speerträger mit 14. Bei normiertem Angriff ergeben sich 210, 150 und 150. Die beiden Belagerungstürme haben keinen eigenen Direkttreffer. Der [Stinger im Freispiel](luftabwehr.md#stinger-im-freispiel) trifft Jäger ohne Boni mit 55 Punkten. Reichweite, Nachladen, Flächenschaden, noch fehlende Fahrzeuge und Roboter sowie der Originalabgleich sind getrennt zu prüfen.

## Seegefechte

Der [Rust-Gefechtstakt](../crates/earth-sim/src/navy/combat.rs) gilt für elf Stufen vom Kriegsfloß bis zur Fregatte und drei Jagd-U-Boote. Der Server prüft Sicht und Diplomatie. Einen verlorenen Unterwasserkontakt ersetzt er durch ein leeres Ziel. Der Kern verringert die Nachladezeit auch während der Fahrt und im Leerlauf. Er entscheidet, ob das Schiff den Auftrag abbricht, das Ziel verfolgt, nachlädt oder schießt. Ein Schuss liefert die verbleibenden Trefferpunkte und meldet eine Versenkung bei null.

Ein Schiff, das beim Aufschließen in Reichweite gelangt, feuert frühestens im nächsten Takt. Der Abstand zum Ziel bleibt um 0,00000001 m unter der Reichweite, damit Rundungsfehler bei schrägen Kursen kein weiteres Aufschließen erzwingen. Die Wegpunkte und die Reihenfolge der Schiffe bleiben unverändert.

Der [Adapter](../src/navy.js) liest das Ergebnis von `naval_tick` vor dem nächsten WASM-Aufruf aus. Er wendet den Kurs mit der bisherigen Navigation an, behält für die Ausrichtung `Math.atan2` bei und schreibt Schusszeit, Ziel-ID und Schaden in die Spielobjekte. So bleiben die Prüfsummen bestehender Aufzeichnungen vergleichbar.

In Marineversion 1 gilt weiterhin der feste Schaden des Kriegsfloßes. Version 2 berücksichtigt die Schiffsstufe und den Angriffsbonus des Spielers. Für unbewaffnete Transporter und Fischerboote gilt das gemeinsame Zielprofil 108.

Der [Vergleich des Gefechtstakts](../tests/naval-tick.test.js) lief vor und nach der Umstellung. Er deckt 840 Kombinationen ab, jeweils 14 Angreifer gegen 15 Zielprofile in EE und AoC mit und ohne Boni. Er prüft auch die Position und den ersten Schuss auf einer erzeugten Küstenkarte. Für die Ortungsweite und die Laufzeit der Torpedos stehen die [Referenzmessungen](ernte.md#jagd-u-boote) noch aus.

Der [Regressionstest](../tests/damage-parity.test.js) prüft 139 × 139 geordnete Objektpaare mit je drei Varianten in beiden Profilen. Die 115.926 Ergebnisse stammen aus dem Projektstand `55af3b5`. Der zusätzliche Schiffstest vergleicht alle elf Angreiferstufen mit jeder bewaffneten Stufe und dem zivilen Profil, jeweils mit drei Bonusmasken und drei Ausgangswerten für Trefferpunkte. Der Vergleich mit vollständigen Referenzpartien steht noch aus.

## Berittene Bogenschützen

Das HUD zeigt die effektive Waffenreichweite in Metern. Rust addiert für den Abstand der Mittelpunkte den Zielradius. Ein Bürger hat im Flussszenario einen Radius von 0,35 m. Direktangriff, automatischer Angriff, Patrouille, Wache und die Zielwahl der Insel-KI gegen Boote verwenden dieselbe Funktion `weapon_reach`.

| Schütze | Epoche im Test | Reichweite | Abstand zum Bürger beim Abschuss | TP vor und nach zwei Treffern |
| --- | --- | --- | --- | --- |
| Elefant | IV | 4 m | 4,35 m | 75 → 50 → 25 |
| Streitwagen | IV | 4 m | 4,35 m | 75 → 58 → 41 |
| Pferd | VI | 5 m | 5,35 m | 85 → 62 → 39 |

Der Server verrechnet den Treffer im Abschusstakt. Vier Takte später folgt der zweite Schuss. Der Client zeichnet den Pfeil für 135 ms vom [animierten Bogen](modelle.md#bogenauszug-und-pfeilflug) aus entlang einer Parabel. Die Zeitwerte gelten für das aktuelle Flussszenario. Der Vergleich mit vollständigen Gold-Partien steht aus.

`node --test tests/mounted-combat.test.js` prüft den Grenzfall und eine um 0,00001 m größere Distanz samt Replay. `node tests/mounted-combat.mjs` baut am laufenden Server einen Bogenschießplatz, bildet die Truppen aus und vergleicht in EE und AoC die sichtbaren Schüsse und Trefferpunkte zweier Chromium-Clients. `EARTH_URL` legt die Serveradresse fest. Ohne `GPU=1` läuft Chromium mit SwiftShader. Mit `CLOSEUP=1` entstehen Nahaufnahmen der beiden EE-Partien unter `build/mounted-combat/`.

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

## Angriff im Rust-Kern

Sobald der Angreifer sein Ziel erreicht hat und wieder bereit ist, entscheidet [Rust](../crates/earth-sim/src/ballistics.rs) über Abbruch, Nachladezeit, Fernkampfsignal, Flugzeit und verbleibende Trefferpunkte. Der [Server](../src/sim.js) übergibt die Katalogwaffe und das Ergebnis der Schadensrechnung. Bei null Schaden prüft er zusätzlich den Treffer ohne die örtliche Moralzone. Kann nur diese Zone den Schaden vollständig abfangen, bleibt der Angriff aktiv. Ein unzulässiges Ziel beendet den Auftrag.

Die Grundreichweite über 1,5 m kennzeichnet Fernwaffen. Die verbesserte Reichweite bestimmt separat, bis wohin der Angreifer heranläuft. Für Angriffe ohne Katalogwaffe gelten zehn Takte Nachladezeit. Bei einem Geschoss bleiben die Trefferpunkte bis zum Einschlag unverändert. Flugliste, Sichtfilter, Jagdbeute und Gegenangriff verwaltet weiterhin der Server in JavaScript.

## Geschossflug

Neue freie Partien verwenden `ballistics:2`. Die [persische Kavallerie](stall.md#berittene-fernkämpfer) hat in beiden Profilen das Geschoss 162. Der Speer fliegt mit vorläufigen 2 m pro Takt und trifft auf fünf Metern nach drei Takten nur das ursprüngliche Ziel, sofern es noch am Einschlagpunkt steht. Karabinier und Dragoner haben den Projektilwert −1 und treffen sofort. In den [Gefechtsprüfungen](../tests/stable-combat.test.js) verliert ein ungeschützter Bürger 36, 41 bzw. 49 LP. Diese Zahlen sind Ergebnisse der Simulation. Der Vergleich mit dem Laufzeitverhalten der Referenz steht aus.

Seit `ballistics:1` gelten die folgenden Regeln. Für Handkanonier, Grabenmörser, schweren Mörser, Granatwerfer und Bazooka gelten die Objekt-IDs, Reichweiten und Nachladeintervalle aus dem [Infanteriekatalog](../web/infantry.js). Der Server prüft das Ziel und hält den Einschlagpunkt beim Abschuss fest. [Rust](../crates/earth-sim/src/ballistics.rs) berechnet die Flugzeit und den Schaden. Die Darstellung verwendet den vom Server bestätigten Abschuss, solange beide Kontakte sichtbar bleiben. Die Liste fliegender Geschosse bleibt auf dem Server. Ältere Spielstände ohne diese Revision, Wild und andere Waffen behalten die direkten Treffer.

Die Geschwindigkeit von 2 m je Tick und der Streuradius von 1,5 m sind **vorläufige Szenariowerte**. Die Flugzeit wird auf ganze Ticks aufgerundet und beträgt mindestens einen Tick. Am Einschlagpunkt gilt für das ursprüngliche Ziel innerhalb seiner Grundfläche der volle Treffer. Andere Gegner und ausgewichene Ziele innerhalb des Streuradius ab dem Rand ihrer Grundfläche erhalten nach Rüstung und Moral den halben Schaden, aufgerundet. Verbündete, eigene Truppen und noch unbegonnene Baupläne bleiben verschont. Gleichzeitige Einschläge werden in Abschussreihenfolge vor Bewegung und Reparatur verarbeitet. Stirbt der Schütze, fliegt das Geschoss weiter. Bei Aufgabe werden seine Geschosse verworfen.

### Gleichzeitige Einschläge

Der [Rust-Kern](../crates/earth-sim/src/ballistics/salvo.rs) teilt die Flugwarteschlange pro Takt in fällige und weiterfliegende Geschosse auf. Geschosse ausgeschiedener Spieler entfallen. Ein späterer Abschuss darf einen früheren überholen. Innerhalb beider Gruppen bleibt die Abschussreihenfolge erhalten. Die Zeitwerte bleiben auch über Takt 4.294.967.295 hinaus exakt.

Beim ersten Einschlag überträgt die [Anbindung](../src/salvo.js) einmalig die Positionen und Radien. Ab 64 Einschlägen und 128 Objekten sortiert Rust die kleineren Ziele nach ihrer X-Koordinate. Für jedes Geschoss durchsucht der Kern nur einen Streifen von vier Metern links und rechts. Ziele mit mehr als 2,5 m Radius prüft er zusätzlich, damit etwa eine lange Startbahn auch am Rand getroffen werden kann. Bei kleineren Salven oder weniger Objekten prüft der Kern die Liste direkt.

Beide Wege prüfen auf beiden Achsen den Zielradius plus 1,5 m. Vor der Schadensberechnung stellt Rust die ursprüngliche Reihenfolge der Kandidaten wieder her. Die Simulation prüft bei jedem Treffer erneut die aktuellen Lebenspunkte und die Haltung des Schützen gegenüber dem Besitzer. Für die Kreisgrenze bleibt `Math.hypot` erhalten. Kein Index gehört zum Spielstand. Stehen viele Ziele auf derselben X-Koordinate oder sind sie sehr groß, kann die Suche weiterhin die gesamte Liste durchlaufen.

#### Lastvergleich der Flugwarteschlange

Der aktuelle [Lasttest](../tools/bench-salvo.mjs) nutzt die unten beschriebene Formation mit bis zu 1.024 Einschlägen. Anschließend prüft er je Profil und Reihenfolge der Einheiten zehn vollständige Spielzustände mit fünf Flugzeiten und der Aufgabe eines Spielers in Takt drei. Von 1.024 Geschossen bleiben zunächst 819, dann 461, 307 und 153 in der Luft. Ab Takt sechs ist die Warteschlange leer.

Vergleich mit 557dd8d auf dem Ryzen 7 7800X3D, Docker mit Node 24.24.0. Je Stand sechs Durchläufe in wechselnder Reihenfolge. Die Tabelle zeigt pro Spalte den Median der sechs p50- bzw. p95-Werte in Millisekunden. Jeder Durchlauf umfasst fünf Aufwärmrunden und 20 gemessene Simulationstakte pro Fall. Während der ersten drei Vergleiche liefen auch andere Tests. Für beide Images dasselbe Skript verwenden, etwa mit folgendem Aufruf im Projektverzeichnis.

```sh
docker run --rm -v "$PWD/tools:/app/tools:ro" -v "$PWD/tests:/app/tests:ro" "$IMAGE" node tools/bench-salvo.mjs
```

| Profil | Einschläge | 557dd8d p50 / p95 | Mit Flugwarteschlange und Index p50 / p95 |
| --- | ---: | ---: | ---: |
| EE | 1 | 1,38 / 2,02 | 1,37 / 2,02 |
| EE | 32 | 2,06 / 2,93 | 2,17 / 3,00 |
| EE | 256 | 4,64 / 6,12 | 4,37 / 5,50 |
| EE | 1024 | 8,73 / 10,34 | 7,01 / 8,24 |
| AoC | 1 | 1,15 / 1,73 | 1,11 / 1,46 |
| AoC | 32 | 1,74 / 2,17 | 1,69 / 2,08 |
| AoC | 256 | 4,34 / 4,88 | 3,95 / 4,59 |
| AoC | 1024 | 9,02 / 10,83 | 7,14 / 9,30 |

Bei 1.024 Einschlägen sank der Median der Taktzeiten in beiden Profilen um rund 20 Prozent. Kleine Salven zeigten keinen einheitlichen Vorteil. Bei 32 Einschlägen im EE-Profil stieg der Median um 0,11 ms. Alle acht Prüfsummen der Einschlagstakte und die vier Sammelprüfsummen der gemischten Salven stimmen mit 557dd8d überein. Die Messung erfasst weder Bildrate noch Netzwerk.

In Docker bestätigten zwei Chromium-Clients pro Profil den Mörsertreffer nach fünf Takten mit 90 Schaden (370 → 280 TP). In der Erweiterung sahen beide Clients nach dem Neuladen den Brandpfeil und den anschließenden Brand. Siehe [Mörsertest](../tests/ballistics.mjs) und [Brandpfeiltest](../tests/flaming.mjs).

#### Frühere Messung der linearen Vorauswahl

Der [Lasttest](../tools/bench-salvo.mjs) nutzt die Formation mit 2.048 Soldaten und acht Plätzen. Die Mörser schießen auf das jeweils gegenüberstehende Paarmitglied in 1,1 m Entfernung. Gemessen wird ein vollständiger Simulationstakt mit allen Einschlägen, ohne Netzwerk, Darstellung oder Prüfsummenberechnung. Nach `npm run build:kernel` mit `node tools/bench-salvo.mjs` starten. Ryzen 7 7800X3D, Node 26.8.1, fünf Aufwärmrunden und 20 Messungen pro Fall. Zeiten in Millisekunden. Für den Vergleich auf `15d077d` dasselbe Testskript verwenden.

| Profil | Einschläge | Vorher p50 / p95 | Nachher p50 / p95 |
| --- | ---: | ---: | ---: |
| EE | 1 | 1,21 / 2,01 | 1,13 / 1,91 |
| EE | 32 | 8,49 / 9,32 | 1,88 / 2,74 |
| EE | 256 | 62,71 / 64,17 | 3,52 / 5,38 |
| AoC | 1 | 0,96 / 1,09 | 1,06 / 2,72 |
| AoC | 32 | 8,38 / 8,79 | 1,34 / 1,95 |
| AoC | 256 | 62,03 / 67,93 | 3,07 / 3,64 |

In allen sechs Fällen blieben die Prüfsummen des vollständigen Spielzustands identisch. Bei einzelnen Geschossen zeigte sich kein einheitlicher Vorteil. Die [Tests](../tests/ballistics.test.js) vergleichen die Vorauswahl mit einer vollständigen Suche und prüfen auch Friedensschluss zwischen Abschuss und Treffer, Aufgabe im Einschlagstakt und unterschiedliche Ankunftszeiten.

### Vergleich im Projekt

`npm test` führt [die Versuche](../tests/ballistics.test.js) auf beiden Profilen aus. Ein Grabenmörser steht 10 m von der Mitte einer Kaserne mit noch 90 Lebenspunkten entfernt. Abschüsse erfolgen bei Tick 1 und 17. Mit der alten Regel wird die Kaserne bei Tick 17 zerstört. Mit Geschossflug treffen jeweils 45 Schaden bei Tick 6 und 22. Ein einzelner Bürger in Reparaturreichweite hält die Kaserne bis Tick 22 bei 330 Lebenspunkten. Ein gespeicherter Flug setzt sich nach dem Laden mit derselben Prüfsumme fort wie im Replay.

Nach dem Docker-Start misst `node tests/ballistics.mjs` die Zustände zweier unabhängiger Browserplätze. Der Test legt Bilder vor, während und nach dem Flug in `build/ballistics/` ab. Unter Linux mit Chromium 161, Vulkan, RTX 4090, Ryzen 9 9900X3D und 1280 × 800 erreichten beide Profile 60 Bilder/s über 30 Bildintervalle. Über die Brücke sank die Gesundheit des Frontsoldaten nach fünf Ticks von 370 auf 280. Die Spur war nur auf dem mittleren Bild sichtbar.

Eine Gold-Edition-Messung für Flugzeit, Schadensradius, Eigenbeschuss und Zerstörungszeit fehlt. Die drei berittenen Bogenschützen sind inzwischen spielbar; Nahkampfreiter, Fahrzeuge und Roboter fehlen weiterhin im spielbaren Katalog.

## Belagerung von Befestigungen

`node --test tests/siege-forts.test.js` reproduziert eine Belagerung mit freien Mauern, Toren und Türmen samt Reparatur in beiden Profilen. Ein Grabenmörser steht zehn Meter von der Mitte der fertigen Befestigung entfernt. Der erste Schuss startet im Folgeschritt nach dem Angriffsbefehl, fliegt fünf Takte und trifft sechs Takte nach dem Befehl. Weitere Schüsse treffen alle 16 Takte. Ein direkter Treffer zieht 45 TP ab; alle Befestigungen teilen die Zielfamilie 3.

| Ziel | Grund-TP | Treffer | Letzter Treffer | Zerstört nach erstem Treffer |
| --- | ---: | ---: | ---: | ---: |
| Mauerstück | 450 | 10 | 45 | 144 Takte |
| Tor | 750 | 17 | 30 | 256 Takte |
| Wachturm | 900 | 20 | 45 | 304 Takte |

Die Werte sind in EE und AoC gleich. Die Mauer kostet im Versuch 15 Stein, das Tor 60 Stein und 30 Holz, der Turm 100 Stein und 75 Holz. Ohne Reparatur ändern sich die Vorräte nach dem Bau nicht mehr.

### Weitere Geschützinfanterie gegen dieselben Bauwerke

`node --test tests/siege-forts.test.js` prüft außerdem Handkanonier, schweren Mörser, Granatwerfer und Bazooka mit ihrer jeweiligen Reichweite aus dem Infanteriekatalog. Der Schütze steht knapp innerhalb der Reichweite auf Höhe der Befestigungsmitte. Alle fünf Waffen verwenden dieselbe Zielfamilie 3 und den vollen Primärtreffer; die Treffer folgen exakt dem Nachladeintervall (16 Takte bei Handkanonier, Grabenmörser und schwerem Mörser, 8 Takte bei Granatwerfer und Bazooka).

| Waffe | Reichweite | Erster Treffer | Schaden je Treffer | Mauer zerstört | Tor zerstört | Wachturm |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Handkanonier | 8 m | 5 Takte | 32 | 229 Takte | 373 Takte | nicht zerstört: 292 TP, Schütze fällt 291 |
| Grabenmörser | 10 m | 6 Takte | 45 | 150 Takte | 262 Takte | 310 Takte |
| Schwerer Mörser | 11 m | 7 Takte | 60 | 119 Takte | 199 Takte | 231 Takte |
| Granatwerfer | 6 m | 4 Takte | 8 | 452 Takte | 748 Takte | nicht zerstört: 468 TP, Schütze fällt 431 |
| Bazooka | 7 m | 5 Takte | 10 | 357 Takte | 597 Takte | nicht zerstört: 240 TP, Schütze fällt 521 |

Die Zeitpunkte zählen ab dem Angriffsbefehl. Handkanonier, Granatwerfer und Bazooka stehen im Wirkungsbereich des Turms (9 m) und verlieren das Gefecht gegen ihn, bevor sie ihn zerstören; Geschosse, die beim Tod des Schützen schon fliegen, treffen noch ein. Graben- und schwerer Mörser schießen aus größerer Entfernung und bleiben unversehrt. Das ist die aktuelle Projektregel, keine Messung der Gold Edition.

Ein Bürger repariert nach dem ersten Treffer in Reichweite der Befestigung. Je Arbeitsintervall im Abstand von zwei Takten heilt er Mauerstücke um 5, Tore um 8 und Wachtürme um 9 TP. Die verfügbare Heilmenge entspricht `ceil(Basis-TP / 100)` je Bürger. Tor und Turm erreichen während der ersten Feuerpause wieder volle TP; ihr Reparaturauftrag endet dann. Die Mauer bleibt unter der Feuerfolge verwundet. Der Mörser trifft den Bürger im Streubereich ebenfalls für 45 TP; im Versuch mit Startepoche X (105 TP durch medizinische Verbesserungen) fällt er beim dritten Einschlag. Danach sinken die TP wieder um 45 je Treffer bis zur Zerstörung. Mit einem Bürger überlebt die Mauer zwölf statt zehn Treffer, das Tor 18 statt 17 und der Turm 21 statt 20.

Die Materialprüfung zeigt eine offene Rundungsabweichung: Mauern und Tore verbuchen im Reparaturintervall 0 verbrauchte Rohstoffe als Bedarf und Abbuchung. Beim Turm verlangt die Verfügbarkeit 1 Stein, abgebucht werden wegen der einfachen Genauigkeit aber 0. Das entspricht der bisherigen `trunc`-Regel aus [Bauen](bauen.md#beiträge-pro-bürger) und ist keine gemessene Originalregel. Eigener Mörserbeschuss im Streuradius lässt eigene Mauern unverändert. Ein gespeicherter Schuss im Flug, der Treffer und die anschließende Replay-Wiederholung ergeben für Mauer und Tor in beiden Profilen dieselbe Prüfsumme.

Für eine Referenzmessung fehlen weiterhin Treffer- und Zerstörungszeiten der Gold Edition, die genaue Reparaturkostenrundung sowie Belagerungseinheiten für Mauer, Tor und Turm. Als explosive Infanteriewaffen sind inzwischen alle fünf Katalogtypen gegen die drei Bauwerke geprüft; berittene Truppen, Fahrzeuge und Roboter fehlen im spielbaren Katalog. Die Sicht- und Schadenswerte der Befestigungen stehen in [Bauen](bauen.md#befestigungen).


### Belagerung mit Reparatur und Gegenfeuer

[Zwölf Versuche](../tests/fort-siege.test.js) im Projekt vergleichen EE und AoC in Epoche X. Ein Grabenmörser steht neun Meter vom Mittelpunkt einer fertigen, auf 90 TP beschädigten Befestigung entfernt. Ein Bürger steht 0,4 m außerhalb des Gebäuderands und damit im Streuradius. Er bleibt untätig oder beginnt sofort mit der Reparatur. Die Schüsse beginnen in Takt 1 und folgen alle 16 Takte. Jeder Einschlag zieht dem Bauwerk 45 TP ab.

| Bauwerk | Zerstörung ohne Reparatur | TP mit Reparatur nach Takt 6 / 22 / 38 | Zerstörung mit Reparatur |
| --- | ---: | ---: | ---: |
| Mauer | 22 | 60 / 55 / 45 | 54 |
| Tor | 22 | 69 / 88 / 99 | 86 |
| Wachturm | 22 | 72 / 99 / 117 | 86 |

Der dritte Einschlag tötet den reparierenden Bürger in Takt 38 vor seiner nächsten Arbeitsleistung. Der Turm schießt ab Takt 1 alle zehn Takte zurück und trifft den Mörser ohne Reparatur dreimal, mit Reparatur neunmal für je 12 TP. In allen Fällen stimmen die Prüfsummen nach dem Laden aus Takt 5 und nach dem Replay mit dem ununterbrochenen Verlauf überein.

Die Werte sind Messungen der Projektregeln mit `forts:4` und `ballistics:1`. Ein Vergleich mit dem Projektstand `9c5f824` vor dem Rust-Port ergab für alle zwölf Varianten identische Zustände in Takt 38. Der Vergleich mit den Originalpartien bleibt offen.

## Kriegselefant

Bei einem gültigen Schlag ermittelt der [Rust-Kontaktindex](../crates/earth-sim/src/march/engagement.rs) die weiteren Ziele um den Elefanten in stabiler Reihenfolge. Jedes erhält eine eigene Trefferberechnung mit seiner Rüstung und Moral. Das Hauptziel fehlt in dieser Liste, damit es auch im Radius nur einen Treffer erhält. Die [Messreihe](recherche/laufzeit.md#trampelschaden-des-kriegselefanten) beschreibt die Abstände und den Schutz eigener Einheiten. Der berittene Bogenschütze auf einem Elefanten behält seinen Fernangriff.

## Gleichzeitige Landtreffer

In neuen freien Partien gilt bis zur Endepoche XI `volley: 1` und ab Endepoche XII [`volley: 2`](luftabwehr.md). Der [Browsertest](../tests/draw-live.mjs) prüft in beiden Profilen die Endepochen XI und XII. Direkte Treffer auf Soldaten und auf Bürger mit Angriffsbefehl werden innerhalb eines Simulationsschritts gesammelt. Auch der Flächenschaden des Elefanten zählt dazu. Nach den Aktionen berechnet Rust die verbleibenden Lebenspunkte. Erst danach reagieren untätige Überlebende auf einen noch lebenden feindlichen Angreifer. Ein bereits erteilter Gegenangriff kann im selben Schritt treffen, wenn die Waffe bereit und das Ziel in Reichweite ist.

Fallen die letzten Kämpfer von mindestens zwei Seiten in dieser Phase und bleibt keine siegfähige Partei übrig, endet die Partie unentschieden. Der Server sendet `winner: -1`. Laufende Partien haben weiterhin `winner: null`. Das Spiel zeigt „Unentschieden“ oder „Draw“. Ein leeres Testfeld allein löst kein Ergebnis aus.

Die Regel ist eine Projektentscheidung. Fluggeschosse schlagen weiterhin vor der Bewegung ein. Gebäude, Schiffe, Türme, Jagd und zivile Arbeiten behalten ihre eigenen Abläufe. Bewegungen und Zielwahl sind weiterhin geordnet. Alte Spielstände, ihre Replays und die eigenständigen Szenarien behalten die ursprüngliche Trefferfolge.

### Gemeinsame Schadensberechnung in Rust

[earth-sim](../crates/earth-sim/src/ballistics/volley.rs) erhält alle Beteiligten und direkten Treffer des laufenden Takts. Wer angreift und getroffen wird, hat in dieser Liste genau einen Eintrag. Der Kern summiert den Schaden je Ziel in Trefferreihenfolge und zieht ihn einmal ab. Er meldet, welche Spieler in dieser Phase Einheiten verloren haben. Eine bereits vorher gefallene Einheit zählt dabei nicht erneut.

Erst nach dieser Berechnung wählt der Kern für jedes untätige, überlebende Ziel den ersten noch lebenden Angreifer, den das Ziel als Feind betrachtet. Das ist bei einseitigen Bündnissen wichtig. Die [Anbindung](../src/volley.js) übernimmt alle Trefferpunkte und kopiert die Antworten vor dem ersten Gegenangriff. Dadurch bleiben weitere Antworten gültig, wenn die Wegsuche den WASM-Speicher vergrößert. Die Prüfung von Tarnung, Verhalten und eigener Waffenwirkung sowie der eigentliche Befehl bleiben im Spielprozess.

Der [Vergleich mit d3a4b72](../tests/volley-port.test.js) stellt 512 Vierergruppen mit insgesamt 2.048 Speerkämpfern von acht Spielern auf. Zwei greifen einen untätigen Soldaten an. Der vierte trifft den ersten Angreifer in jeder zweiten Gruppe tödlich. 1.792 Kämpfer überleben den ersten Takt. Für EE und AoC stimmen in normaler und umgekehrter Reihenfolge alle zwölf Prüfsummen für IDs, Trefferpunkte, Nachladezeiten und Ziel-IDs über drei Takte mit dem früheren Stand überein. Das prüft die Portierung ohne Aussage zur Bildrate oder zur Übereinstimmung mit den Referenzspielen.

```sh
npm run build:kernel
node --test tests/volley.test.js tests/volley-port.test.js
```

[Regressionstests](../tests/volley.test.js) spiegeln die Kämpfer, tauschen die Befehlsfolge und drehen die Reihenfolge der Einheiten um. Die [Browserprüfung](../tests/draw-live.mjs) nutzt zwei Spieler pro Profil mit Neuladen und Replay. [KI-Vergleich](ki.md#sitznummer-und-kartenposition)
