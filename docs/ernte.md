# Sammeln, Abliefern und Quellenwechsel

Neue Partien verwenden `harvest: 1`. Wer zehn Einheiten trägt, liefert vor der nächsten Entnahme ab. Das gilt auch bei erneutem Rechtsklick. Bei einem Wechsel auf eine andere Rohstoffart geht die bisherige Teilladung zuerst ins Lager. Ist das nächste Lager vollständig umbaut, prüft der Bürger weitere fertige eigene Lager. Ohne erreichbares Ziel stoppt er und behält die Ladung.

Das Grundspielhandbuch beschreibt auf S. 71 und 81 die automatische Fortsetzung an nahen Quellen. Nach Erschöpfung wählt der Bürger ein erreichbares Vorkommen desselben Typs in eigener Sicht. Die Entfernung zur alten Quelle entscheidet, bei Gleichstand die kleinere Objekt-ID. Volle Minen werden übersprungen. Die Suchweite von zwölf Karteneinheiten, die Kapazität von zehn Einheiten und die Auswahl bei Gleichstand sind Szenarioentscheidungen. Die Sichtprüfung verwendet den aktuellen Sichtbereich des Bürgers, auch bei aufgedeckter Karte.

Der [Rust-Kern](../crates/earth-sim/src/harvest.rs) berechnet Arbeitsaufwand, Forschungsabschläge, Ladung, Entnahme, Rückkehr und Minenlimit. Die [Anbindung](../src/harvest.js) verknüpft Arbeiter mit sichtbaren Quellen. [Rust](../crates/earth-sim/src/haul.rs) sortiert sichtbare Ersatzquellen im Suchradius und bestimmt das nächste Lager. Bei gleichem Abstand gewinnt beim Lager die Reihenfolge der Weltliste. Die Positionen bleiben ungerundet. Der JavaScript-Host sucht Wege und wendet die Ergebnisse auf die Welt an.

## Vergleichsmessung

Der [Versuch zur Weglänge](transportwege.md) variiert ausschließlich den Abstand vom Lager zur Goldmine. Er trennt Laufzeit und Abbau in beiden Profilen.

Nach `npm run build:kernel` im Projektordner ausführen.

```sh
node tools/bench-harvest.mjs build/ernte.json
node tools/bench-harvest.mjs build/ernte-alt.json --legacy
node --test tests/harvest.test.js
```

Der Versuch umfasst 24 Einzelläufe mit je einem Bürger in der Kupferzeit, sechs Quellen, zwei Karten und den Profilen EE und AoC. Startwert der Ebene ist 42. Für Feldarbeit beginnt die Messung nach Bau von Kornspeicher und Feld. Die JSON-Datei enthält Anfangspositionen, Hin- und Rückwege, Arbeit, Abgaben, Leerlauf, Bestände und Ladung. 10 Schritte entsprechen einer Spielsekunde.

| Quelle | Gutschrift nach 60 s | Gutschrift nach 300 s | Restladung nach 300 s | Hin- und Rückweg zusammen nach 300 s |
| --- | ---: | ---: | ---: | ---: |
| Beeren | 170 | 900 | 7 | 109,5 s |
| Feld | 190 | 960 | 10 | 96,4 s |
| Baum | 100 | 530 | 10 | 186,7 s |
| Gold | 110 | 580 | 1 | 177,9 s am Fluss, 178,0 s auf der Ebene |
| Eisen | 130 | 690 | 0 | 155,1 s |
| Stein | 140 | 740 | 7 | 165,6 s |

Die Gutschriften sind bei diesen Startbedingungen auf beiden Karten und in beiden Profilen gleich. Die erste Goldlieferung erreicht das Lager nach 75 bzw. 76 Schritten. Die alte Regel liefert nur 500 Holz, weil der Bürger nach dem ersten Baum stehen bleibt. Der Messlauf mit `--legacy` stimmt bytegenau mit der vor dem Port gemessenen Ausgabe aus 73cfae0 überein.

Die Werte stammen aus Dawn to Orbit. Die [Jagd](jagd.md) hat eigene Messreihen. Vergleichsläufe der installierten Gold Edition bleiben unter [#67](https://github.com/flathack/Dawn-to-Orbit/issues/67) und [#628](https://github.com/flathack/Dawn-to-Orbit/issues/628) offen. Die Tests sichern zusätzlich Teilladungen, sechs konkurrierende Bergleute, blockierte Lager, Save/Load und Replay. Alte Spielstände ohne Ernteversion verwenden weiterhin den alten Ablauf. Bei abweichenden Versionen in Spielstand und Replay lehnt der Server das Laden ab.

## Messung ohne Boni auf beiden Kartenformen (#628)

Die Tabelle oben startet in der Kupferzeit. Dort ist die Steinverbesserung **Werkzeugschäfte** bereits enthalten, deshalb liegt Stein über Eisen. Für den Vergleich ohne Boni startet `--plain` in Epoche I. `--reference` setzt zusätzlich den Takt neuer Referenzpartien: drei Arbeitsschritte je Einheit statt zwei, und die längere Schrittweite aus #639.

```sh
node tools/bench-harvest.mjs build/ernte-plain.json --plain
node tools/bench-harvest.mjs build/ernte-referenz.json --plain --reference
cargo run --locked -p earth-sim --example gather
```

Ein Bürger ohne Forschung und Zivilisationsbonus. 10 Schritte entsprechen einer Spielsekunde. Die Kugelpartie nutzt Startwert 42, Radius 2.048 m und Landschaft 1. Anmarsch, Arbeit, Rückweg und Gutschrift stehen getrennt in der JSON-Ausgabe.

Reine Arbeit für zehn Einheiten: 20 Schritte im bisherigen Takt, 30 Schritte in neuen Referenzpartien. Bei 1× und `EARTH_PACE=reference` sind das 10 s bzw. 15 s. Der schnellere Fußweg kann den Gesamtertrag trotzdem erhöhen.

| Quelle | Rechteck 60 s / 300 s, bisher | Rechteck 60 s / 300 s, Referenz | Kugel 60 s / 300 s, bisher | Kugel 60 s / 300 s, Referenz |
| --- | ---: | ---: | ---: | ---: |
| Beeren | 170 / 900 | 170 / 850 | 250 / 1.290 | 180 / 900 |
| Baum | 100 / 530 | 130 / 650 | 220 / 1.090 | 170 / 900 |
| Gold | 110 / 580 | 130 / 690 | 80 / 420 | 110 / 580 |
| Eisen | 130 / 690 | 150 / 760 | 140 / 690 | 150 / 760 |
| Stein | 130 / 690 | 150 / 760 | 230 / 1.190 | 170 / 900 |

Auf dem Rechteck sind die Gutschriften in EE und AoC sowie auf Fluss- und Ebenenkarte gleich. Die Kugelwerte gelten für denselben Startplatz und dieselben nächsten Vorkommen. Abweichende Wege erklären die unterschiedlichen Summen. `tests/harvest.test.js` und `crates/earth-sim/tests/globe_gather.rs` sichern die Arbeitstakte.

Die acht Arbeitswerte der Bürger in den lokalen Gold-Datenbanken und ihre Zuordnung zu Tätigkeit, Zyklus, Entnahme und Turniertempo sind auf diesem Stand weiter unverifiziert. Ohne die privaten Tabellen unter `local/recherche` und eine laufende Originalpartie bleibt der Regelabgleich offen. Der gemeinsame Rust-Kern ändert die Sammelrate deshalb nicht.

## Fischfang

Der [Rust-Katalog](../crates/earth-sim/src/fishing.rs) prüft Epoche und Anzahl der abgeschlossenen Verbesserungen. Eine spätere Epoche allein löst keinen Typwechsel aus. Welche Verbesserungen bei einem späten Spielstart bereits abgeschlossen sind, muss noch gemessen werden. Bis dahin beginnt jede Flotte mit der ersten Stufe. Die vier Verbesserungen wirken auf bestehende und neu ausgebildete Boote. Bereits geladene Nahrung und der relative Zustand des Rumpfs bleiben erhalten.

Grundspielhandbuch S. 83 und lokaler Vergleich der Gold Edition mit der Erweiterung am 29.12.2026. Ab der Steinzeit kostet der Hafen 175 Holz und hat 2000 TP. Der Rohwert der Bauzeit beträgt 45 000 ms. Alle fünf Boote kosten je 50 Holz und benötigen 30 000 ms. Eine Verbesserung dauert laut Daten 45 000 ms. Die Flusskarte rechnet 500 ms Rohzeit in einen Schritt um. Bei 10 Hz dauern Bau, Ausbildung und Aufwertung damit 9, 6 und 9 Spielsekunden.

| Ab Epoche | Objekt | TP | Tempo roh | Verbesserung in Nahrung und Holz |
| ---: | ---: | ---: | ---: | ---: |
| 2 | 108 | 120 | 0,65 | entfällt |
| 4 | 109 | 280 | 0,70 | je 50 |
| 8 | 365 | 420 | 0,75 | je 105 |
| 11 | 211 | 700 | 0,80 | je 150 |
| 13 | 332 | 900 | 0,80 | je 130 |

Für beide Profile wurden die lokalen Tabellen Bauten, Objekte und Upgrades über die Kennungen mit Techniklinks und Typwechsel sowie die Zielobjekte mit Kampf verglichen. Die Ereignisnamen nennen zum Teil frühere Epochen als die tatsächlichen Verknüpfungen. Maßgeblich sind die Freischaltung und die Abfolge der Voraussetzungen. Beim Fischbestand (Objekt 315) unterscheiden sich der eine Trefferpunkt und die 450 Nahrung im Ressourcenfeld. Die genauen Laufzeitwerte für Fangzeit, Traglast und das Verhalten bei Verlust des Hafens sind in der Gold Edition noch zu prüfen.

### Vom Ufer zum Lager

Auf der Flusskarte Bürger markieren, **Hafen** wählen und auf ein freies Stück Ufer klicken. Der Server übernimmt die angeklickten Koordinaten ohne Rundung. Der Bauplatz braucht einen freien Landzugang und Platz für die Ausfahrt. Ein belegter Stapellauf wartet, bis das vorige Boot abgelegt hat. Nach dem Bau den Hafen anklicken und **Fischerboot** bestellen. Das Boot auswählen, **Fischgrund zeigen** drücken und den Schwarm rechts anklicken. P hält das Boot an. Ein Rechtsklick auf einen eigenen Hafen liefert auch eine Teilladung ab.

[Anleger und Boot](bilder/fischfang/launch.jpg) · [Fang im Fluss](bilder/fischfang/catch.jpg)

Die Brücke trennt zwei Fahrbereiche. Ein Boot fährt zum nächsten fertigen eigenen Hafen im selben Bereich. Bei Verlust aller erreichbaren Häfen wartet es mit seiner Ladung auf einen Ersatz. Die vier Fischgründe liegen bei x ±18 und ±35 in der Flussmitte. Derzeit gelten 20 Nahrung pro Fahrt, ein Fang pro zwei Schritte und eine direkte Fahrt ohne Ausweichmanöver zwischen Booten. Diese Einstellungen sind vorläufig. Die fünf [Bootsstufen](modelle.md#bootsrefits) unterscheiden sich im Aufbau.

### Schiffsnavigation in Rust

Fischerboote, Fähren, Fregatten und Jagd-U-Boote nutzen für ihre Fahrt dieselbe [Navigation](../crates/earth-sim/src/fishing/voyage.rs). Auf dem Fluss bleibt jedes Schiff auf seiner Seite der Brücke. An generierten Küsten übergibt der [Serveradapter](../src/fishing.js) dem Kern das gespeicherte Ziel und den nächsten Wegpunkt. Bei einem Zielwechsel liefert Rust die neue Route. Scheitert die Suche, bleiben Position und bisherige Route unverändert.

Zwischenpunkte müssen exakt erreicht werden. Auch der letzte verbraucht einen eigenen Takt. Erst auf dem letzten Abschnitt zum Ziel berücksichtigt Rust den Abstand zum Fischen, Abladen oder Schießen. Die Blickrichtung wird für bestehende Replays weiterhin mit `Math.atan2` gespeichert.

`node --test tests/voyage.test.js tests/naval-tick.test.js tests/fishing-tick.test.js` prüft Fahrt und Ankunft. Die Referenzfähre aus `33df95e` startet auf der Küstenkarte mit Seed 42 mit 13 Wegpunkten und erreicht nach einem fehlgeschlagenen und einem erfolgreichen Zielwechsel im 39. Takt die neue Anlegestelle.

### Eigene Gebäude an der Küste

Neue freie Partien auf erzeugten Wasserkarten speichern `shoreSites: 7`. Version 1 berücksichtigt eigene Gebäude, Version 2 zusätzlich eigene Schiffe beim Stapellauf. Version 3 berücksichtigt sie auch bei manueller Fahrt. Version 4 erweitert die Prüfung auf Computerflotten und gibt ablegenden Fähren Vorfahrt. Version 5 berücksichtigt eigene Schiffe bei Angriff und automatischer Landung. Version 6 ergänzt [sichtbare fremde Gebäude](#sichtbare-fremde-gebäude). Version 7 berücksichtigt [sichtbare fremde Schiffe](#sichtbare-fremde-schiffe). Das gilt in beiden Profilen. Ohne diesen Eintrag bleiben die früheren Hindernisregeln für Spielstände und Wiederholungen erhalten. Die Version muss im Replay-Start und im aktuellen Zustand übereinstimmen.

- [Server und Vorschau](../web/shore-sites.js) übergeben eigene Bauaufträge ab der Reservierung. Rust erweitert den Baukreis um den Wenderadius. Für Fischerboote sind das 1,66 m, für Fähren und Kriegsschiffe 2,85 m, für Jagd-U-Boote 2 m oder 6,65 m auf Kontinentalkarten. Spielstände bis Fischfangversion 5 behalten für die ersten drei Stufen die einfache Wasserroute.
- Häfen und Werften behalten ihre ausgerichteten Stegflächen. Am Flugplatz decken zusätzliche Kreise die gedrehte Startbahn einschließlich der Enden ab. Die Prüfung verwendet die [Bauflächen](../web/construction.js) und kann an Ecken mehr Platz reservieren als das sichtbare Modell. Sie ersetzt keine Kollisionsprüfung einzelner Dreiecke.
- Die Route prüft vor der Weiterfahrt den nächsten Abschnitt. Ein neuer Bauplatz kann einen Umweg auslösen oder das Ziel sperren. Die freie Platzierung bleibt erhalten. Bis Version 5 bleiben fremde Gebäude unberücksichtigt. Für Begegnungen mit eigenen Schiffen gilt [Ausweichen auf See](#ausweichen-auf-see).

**Nachweis.** Auf Küstenkarte 1, Größe 2, Seed 42 liegt das Ziel (−47,68 / −7,10) nur 3,12 m vom neuen Haus (−50,70 / −7,90) entfernt. Erforderlich sind 3,31 m. Der [Spielstandstest](../tests/generated-match.test.js) prüft in EE und AoC die alte Fahrt bis zum Ziel sowie den Abbruch mit neuer Regel. Entfernte und verdeckte fremde Häuser bleiben ohne Einfluss. Der [Browserlauf](../tests/fishing-coast.mjs) mit gesetzter `EARTH_URL`, `GPU=1` und `MOTOR_PROFILE=EE` bzw. `AoC` lieferte in jedem Profil vier Nahrung manuell und 20 automatisch, stoppte vor dem reservierten Haus und erreichte nach Wiederverbindung das nächste Ziel um einen schrägen Steg herum.

**Aufwand.** `node tests/motor-route.mjs` vergleicht Host und Chromium 161 auf der 2.048-m-Turnierinsel mit Seed 42. Beide berechneten dieselben 363 Wegpunkte für die Fähre. Auf dem Ryzen 7 7800X3D betrug der Median von zehn Folgesuchen im Browser 3,50 ms ohne Gebäude und 3,65 ms mit 256 Hausfundamenten einschließlich Übergabe der vorbereiteten Daten an WASM. Die erste Suche ohne Gebäude dauerte 29,6 ms. Der Lauf mit Häusern verwendete bereits den warmen Geländecache. Diese Einzelmessung umfasst keine gleichzeitig fahrenden Flotten. Bis 4.096 Hinderniskreise mit höchstens 19 m Radius nutzt die Suche den räumlichen Index, darüber prüft sie die vollständige Liste.

### Sichtbare fremde Gebäude

Ab `shoreSites: 6` umfährt ein Schiff auch sichtbare fremde Gebäude und angefangene Baustellen. Der Server prüft beim Planen und vor der Weiterfahrt die aktuelle Sicht. Er verwendet dafür [dieselben Beobachter](../web/sight-sources.js) wie die Spielansicht, einschließlich verbündeter Einheiten und fliegender Jäger, sowie Sicht durch Weltwunder. Der [Rust-Kern](../crates/earth-sim/src/vision.rs) hält die Berechnung getrennt von der Erkundungskarte und der U-Boot-Ortung. Im Browser reicht die gefilterte Ansicht. Verdeckte oder bloß erinnerte Gebäude und fremde Baupläne beeinflussen weder die Zielprüfung noch die Suche. Ein bereits begonnener Umweg kann bestehen bleiben, wenn der Kontakt wieder verloren geht.

**Vergleichsfahrt.** Auf Küstenkarte 1, Größe 2, Seed 42 fährt das Fischerboot zunächst zum Punkt (36 / −5). Bei der Abfahrt ist der fremde Hafen bei (40 / 4,78) unsichtbar. Der [Vergleichstest](../tests/generated-match.test.js) prüft einen gesperrten Zielpunkt zunächst mit und ohne Hafen und später nach Sichtkontakt. Bei der anschließenden Fahrt nach (37 / 10) steigt der kleinste Abstand zur Hafenmitte von 3,34 m in Version 5 auf 4,80 m in Version 6. Beide Versionen erreichen in EE und AoC nach Laden und Replay denselben Zustand wie beim Durchspielen. Mit gesetzter `EARTH_URL` testen `ACTION=pier PROFILE=EE node tests/tactical-coast.mjs` und derselbe Lauf mit `PROFILE=AoC` zwei Browser und Wiederbeitritt. Beide erreichten 4,80 m.

**Kosten.** `node tests/shore-visibility.mjs` verteilt auf 2.048 m Kantenlänge 2.048 Einheiten und 256 fremde Häuser auf acht Spieler. Von den Häusern sind 128 sichtbar. Auf dem Ryzen 7 7800X3D kostete die Hindernisübergabe pro Aufruf in Version 5 im Median 0,057 ms und mit Sichtprüfung 0,157 ms. Das 95. Perzentil der Mittelwerte aus je zehn Aufrufen lag bei 0,100 und 0,279 ms. Die synthetische Messung umfasst weder die anschließende Wegsuche noch einen vollständigen Spieltick. Die Kosten fallen bei mehreren Schiffen wiederholt an.

### Freie Ausfahrt beim Stapellauf

Wenn der Hafen [Ausfahrt freihalten](bilder/hafen-ausfahrt.jpg) oder [Keep the berth clear](bilder/hafen-ausfahrt-en.jpg) anzeigt, bewege das eigene Schiff aus dem Liegeplatz. Der Auftrag bleibt beim letzten Produktionstakt stehen und behält seinen Platz in der Warteschlange. Sobald die Ausfahrt frei ist, läuft das Schiff ohne neue Bestellung oder weitere Kosten vom Stapel. Das gilt auch für die Marinewerft.

Der [Rust-Kern](../crates/earth-sim/src/production/completion.rs) prüft in Version 2 die Summe der beiden Wenderadien. Ein Fischerboot und eine Fähre benötigen 1,66 + 2,85 = 4,51 m Abstand zwischen den Mittelpunkten. Zwei große Jagd-U-Boote benötigen 13,30 m. Ein später im selben Takt fertiggestelltes Schiff berücksichtigt die bereits gestarteten Schiffe. Die Prüfung umfasst weder die anschließende Fahrt noch ein automatisches Räumen des Liegeplatzes.

Bis Version 6 gilt bei fremden Schiffen ein Mindestabstand von einem Meter. Die Kontinentalwerft reserviert in diesen Versionen 6,65 m plus 6,65 m für ein fremdes großes U-Boot oder plus 2,85 m für ein anderes fremdes Schiff. Damit konnte ein unentdecktes U-Boot den Stapellauf verzögern. Ab Version 7 kommen nur sichtbare Kontakte in die Prüfung.

- [Grenztests](../tests/production-exit.test.js) prüfen 25 Rumpfkombinationen jeweils einen Millimeter vor und hinter der Grenze. Die [Partietests](../tests/generated-match.test.js) vergleichen Version 1 und 2 einschließlich Speichern und Wiederholen mit belegtem Liegeplatz.
- Der [Browsertest](../tests/launch-coast.mjs) nutzt den Docker-Server mit gesetzter `EARTH_URL`, `GPU=1` und `PROFILE=EE` oder `PROFILE=AoC`. Nach Wiederbeitritt blieb die Fähre in der Warteschlange. Nach der Abfahrt des Fischerboots erschien genau eine Fähre. Chromium 161 mit Vulkan auf einer RTX 5070 Ti und Ryzen 7 7800X3D bei 1920 × 1080 erreichte in den parallel laufenden Tests über je 60 Bildintervalle 49 FPS in EE und 43 FPS in AoC.
- Auf den [KI-Inselkarten](../tests/island-ai.test.js) mit Startwerten 17 und 211 endeten beide Partien mit Sieg und identischer Prüfsumme beim erneuten Abspielen. Die historischen Abläufe verwenden ihre frühere Abstandsregel.

### Sichtbare fremde Schiffe

Ab Küstenbauversion 7 berücksichtigt der Server beim Stapellauf, auf Fahrt und bei der Suche nach einem freien Anleger die aktuelle Position fremder Schiffe. Der [Sichtfilter](../src/ship-contact.js) prüft die Sicht des jeweiligen Spielers und bei feindlichen U-Booten zusätzlich die Ortung. Der Filter gilt jeweils für eine einzelne Berechnung. Ändert sich die Ortung zwischen zwei Schiffen im selben Takt, gilt für das zweite Schiff bereits der neue Stand. Unentdeckte Rümpfe können sich deshalb mit anderen überschneiden.

Fremde Fahrziele und Ladezeiten bleiben privat. Die Vorfahrt anhand der geplanten Ausfahrt gilt weiterhin nur für eigene Schiffe. Ein Schiff, das ausdrücklich angegriffen wird, ist für seinen Verfolger ein Ziel und kein Hindernis. Zwei Kriegsflöße benötigen zum Wenden zusammen 5,70 m, haben aber nur 3 m Reichweite. Im [Vergleichsgefecht](../tests/fleet-visibility.mjs) trafen sich beide in EE und AoC bei 2,875 m. Die Regel garantiert beim Angriff keinen Abstand der sichtbaren Rumpfmodelle.

**Prüfung.** Auf Küstenkarte 1, Größe 2, Seed 42 hatten zwei entgegenkommende Fischerboote in Version 6 minimal 1,80 m Abstand. In Version 7 blieben beide Wenderadien frei. Der [Speicherstandstest](../tests/generated-match.test.js) vergleicht beide Versionen und ihre Replays. Ein verdecktes U-Boot ergab dieselben Positionen und Wegpunkte wie eine leere Strecke. Bei Ortung oder Bündnis wich das Fischerboot aus. Der [Stapellauftest](../tests/production-exit.test.js) prüft Hafen und Kontinentalwerft mit und ohne Wachturm.

Mit gesetzter `EARTH_URL` liefen `ACTION=cross PROFILE=EE node tests/tactical-coast.mjs` und der entsprechende Test mit `PROFILE=AoC` in zwei Browsern. Der kleinste beobachtete Abstand betrug jeweils 4,26 m. Ein fremdes Fischerboot bei (−46,4 / 4,78) hielt die Warteschlange über den Wiederbeitritt hinweg einen Takt vor dem Stapellauf an. Nach seiner Abfahrt lief das zweite Boot aus.

**Kontinentalkarte.** `node tests/fleet-visibility.mjs` vergleicht die Sichtfilter aller acht Spieler für 1.792 Schiffe und 256 Beobachter auf 2.048 m Kantenlänge. Alle Kontaktlisten entsprachen der jeweiligen Spielansicht. Ein vollständiger Filterdurchlauf dauerte auf dem Ryzen 7 7800X3D im Median 0,90 ms und im 95. Perzentil 1,44 ms. Das ist eine synthetische Messung der Sichtprüfung ohne Fahrwege, Netzwerk oder Rendering.

### Ausweichen auf See

Bei einem Fahrbefehl prüft [Rust](../crates/earth-sim/src/terrain/travel/passing.rs) die nächste Strecke gegen eigene und ab Version 7 gegen sichtbare fremde Schiffe. Für zwei Fischerboote beträgt der Abstand der Mittelpunkte mindestens 3,32 m. Droht ein Konflikt, prüft die Simulation beide Seiten und bis zu 16 Wegpunkte zum Wiedereinscheren. Der Umweg muss auch zu Tiefgang, Ufer und eigenen Bauwerken passen. Bei belegtem Ziel wartet das Schiff vor dem anderen Rumpf. Das Ziel bleibt erhalten. Der Zwischenpunkt wird wie die übrige Route gespeichert.

Die [Simulationstests](../tests/generated-match.test.js) prüfen Gegenkurs, Kreuzung, einen geräumten Zielpunkt sowie Spielstand und Replay mit den Versionen 2 und 3. Für die Wiederverbindung auf dem Testserver jeweils `EARTH_URL` setzen und `PROFILE=EE node tests/passing-coast.mjs` sowie `PROFILE=AoC node tests/passing-coast.mjs` ausführen.

**Fähren am Anleger (#470)**

Ab Version 4 gibt die ankommende Fähre der ablegenden Vorfahrt. Liegt ein eigenes Transportschiff weniger als 5,70 m vom Ziel entfernt und beträgt der Abstand zwischen beiden Schiffen weniger als 14 m, wartet die ankommende Fähre. Bei Gegenverkehr sucht sie seitlich Platz neben dem geplanten Ausfahrtskurs. Beide Strecken müssen für ihren Rumpf frei von Land und eigenen Gebäuden sein. Sobald die Ausfahrt frei ist, fährt sie zum ursprünglichen Ziel. Bei einem Sammelbefehl bleibt der Platz für die nächste Fähre gesperrt, bis der Spieler das erste Schiff fortschickt.

Die [Insel-KI](../crates/earth-sim/src/terrain/fleet.rs) wartet mit der Abfahrt einer beladenen Fähre höchstens bis zur Ankunft einer leeren Fähre im Umkreis von 14 m um die Rampe. Eine frühere Abfahrt nach den bisherigen Konvoiregeln bleibt möglich. Die Abstände sind auf die eigenen Rümpfe abgestimmt.

[Inselpartien](../tests/island-ai.test.js) auf den Karten 4 und 5 mit den Startwerten 17, 211 und 42 prüfen den Abstand aller Fähren in jedem Takt, den Sieg und die Replay-Prüfsumme. Der Test für Version 3 behält die bisherigen Zeitgrenzen. Für die aktuelle Version gilt die Grenze von 36.000 Takten der Inseltests. Für den Sammelbefehl mit Wiederbeitritt den obigen Browsertest zusätzlich mit `FERRY=1` starten.

Ab Version 7 wartet eine Fähre auch vor einer sichtbaren fremden Fähre am Ziel. Wenn sich zwei Konvois im Kanal den Weg versperren, kann eine Fähre zunächst seitlich Platz schaffen und die Weiterfahrt danach neu prüfen. Dafür müssen Hinweg und Wiedereinfahrt frei von festen Hindernissen sein. Dieses zusätzliche Manöver ist auf den letzten Abschnitt mit weniger als 16 verbleibenden Wegpunkten einschließlich Ziel beschränkt. An blockierten Stränden prüft die [Insel-KI](../crates/earth-sim/src/terrain/fleet.rs) nach den bisherigen Ausstiegen zusätzliche Punkte im Abstand von 3 bis 5,95 m vom Schiff. Der Landweg zum vorgesehenen Strand muss frei sein.

In drei Vergleichspartien auf Karte 5 blieben die Fähren vor der Korrektur bis zum Testende bei 36.000 Takten stehen. Mit dem zusätzlichen Manöver und den weiteren Ausstiegen endeten die Partien nach 7.691 Takten (42, leicht), 20.060 Takten (42, mittel) und 19.932 Takten (211, leicht, getauschte Seiten).

**Schusspositionen und Landungen**

In Version 5 reserviert Rust beim Anfahren eigener Schusspositionen und Landestellen die Wenderadien beider beteiligten Rümpfe. Eigene Schiffe ohne Auftrag und angreifende Schiffe während der Nachladezeit gelten für die Kursplanung als Hindernisse. Andere eigene Schiffe berücksichtigt das lokale Ausweichen. Bis Version 6 bleiben fremde Schiffe von dieser Prüfung ausgenommen.

Ein belegter Haltepunkt löst die Suche nach einer anderen Schussposition in Reichweite oder einer geeigneten Anfahrt zum gewählten Strand aus. Der Zielpunkt an Land bleibt unverändert. Findet die Suche bei belegter Zufahrt keinen Weg, wartet das Schiff zehn Simulationstakte bis zum nächsten Versuch. Die gespeicherte Frist `retryAt` bleibt beim Laden erhalten. Bei dauerhaft blockiertem Zugang kann ein neuer Befehl erforderlich sein.

Die [Partietests](../tests/generated-match.test.js) vergleichen die Versionen 4 und 5 auf der Küstenkarte mit Seed 42. Das vorher überfahrene Fischerboot blieb beim Angriff mindestens 4,69 m, bei der alternativen Landung mindestens 5,84 m entfernt. Erforderlich sind 4,51 m. In Version 7 liegt das Fischerboot bei x = −21,5 m, damit der Gegner das Ziel bei −18 m mit ausreichendem Abstand erreicht. In beiden Browserpartien betrug der kleinste Abstand zwischen Angreifer und eigenem Fischerboot dort 4,52 m. Im Engpass blieb der Bürger bis zur Freigabe an Bord. Für die [Browsertests](../tests/tactical-coast.mjs) `EARTH_URL` setzen und mit `PROFILE=EE` und `PROFILE=AoC` jeweils `ACTION=attack`, `ACTION=land` und `ACTION=wait` ausführen. Beim Angriff spielen zwei Browser über denselben Server. Alle drei Fälle laden die Seite während des Auftrags neu.

### Fang und Rückfahrt in Rust

Der [Fischereitakt](../crates/earth-sim/src/fishing/trip.rs) verarbeitet die Boote in der Reihenfolge der Spielobjekte. Nimmt das erste Boot den letzten Fisch, sieht das nächste bereits den leeren Schwarm. Ein leeres Boot beendet dann den Auftrag. Ein beladenes fährt zurück. Der Fang beginnt bei höchstens 0,8 m Abstand zum Schwarm, die Übergabe bei höchstens 0,4 m Abstand zur Hafenausfahrt. Motorboote ab Fischfangversion 3 verwenden dafür die unten beschriebenen Haltepunkte.

Beim manuellen Abladen hat der gewählte Hafen Vorrang. Fällt er aus, prüft Rust die Ausfahrten der fertigen eigenen Häfen. Die geringste Luftlinienentfernung unter den erreichbaren Ausfahrten entscheidet. Bei gleichem Abstand gewinnt der erste Hafen in der Objektliste. Gibt es keinen, wartet das Boot. Bei automatischer Rückkehr bleibt bereits geleistete Bonusarbeit für den nächsten Fang erhalten.

Die Ladung wird erst beim Abladen dem Nahrungsvorrat gutgeschrieben.

`node --test tests/fishing*.test.js` prüft unter anderem die Verläufe aus `7144940` über 350 Küsten- und 34 Flusstakte. Mit `EARTH_URL` auf dem Testserver prüft `node tests/fishing.mjs` die Bedienung am Fluss. `node tests/fishing-coast.mjs` prüft eine Teilladung nach Wiederbeitritt, die manuelle Abgabe und die nächste automatische Lieferung.

### Gemeinsame Fangplätze

Ab `fishing: 7` prüfen Fischerboote beim Fang, auf dem Rückweg und beim Abladen die nächste Strecke gegen eigene und ab Version 7 gegen sichtbare fremde Schiffe. Besetzt ein anderes Fischerboot den Fangplatz, wartet das nächste Boot oder weicht der Abfahrt aus. Erst wenn die Bewegung möglich ist, verbucht der Server den Fang oder die Lieferung. Ältere Spielstände behalten ihre Abläufe. Der Abstand von 3,32 m ergibt sich aus den beiden Wenderadien. Diese Verkehrsregel ist eine Anpassung an die neuen Modelle.

Bei der Rückfahrt berücksichtigt Rust eigene Schiffe ohne Auftrag als feste Hindernisse. Ist der gewöhnliche Liegeplatz besetzt, prüft Rust vier zusätzliche seitliche Positionen im bisherigen Umkreis von 3,40 m um die Hafenausfahrt. Sind alle Plätze blockiert, bleibt die Ladung an Bord. In dem Fall kann der Spieler ein wartendes Schiff wegschicken. Ein neuer Abladebefehl ist unnötig.

- [Partietests](../tests/generated-match.test.js) auf der Küstenkarte mit Seed 42 prüfen in EE und AoC bei jedem Takt die Summe aus Restbestand, Ladung und abgelieferter Nahrung. Zwei Boote lieferten die gesamten 450 Nahrung. Die Tests laden während der Fahrt und vergleichen die Wiederholung. Ein weiterer Test belegt beide Liegeplätze und räumt danach einen für das dritte Boot.
- [Browserprüfung](../tests/passing-coast.mjs) mit gesetzter `EARTH_URL`, `FISHING=1` und `PROFILE=EE` oder `PROFILE=AoC`. Nach Wiederbeitritt während des Ausweichens prüft der Test die Bilanz nach mindestens zwei Volllieferungen.

**Kontinentalkarte mit acht Spielern.** Nach dem Kernel-Build erst `node tools/bench-fishing.mjs --legacy`, dann `node tools/bench-fishing.mjs` starten. Der [Lasttest](../tools/bench-fishing.mjs) setzt acht Häfen und 16 Boote ohne Bauzeit auf einer 2.048 × 2.048 m großen Karte mit 11.914 Objekten ein. Gemessen wurden 500 Simulationstakte nach 50 Aufwärmtakten unter Node 26.8.1 auf einem Ryzen 7 7800X3D. Sichtfilter, Netzwerk und Rendering sind ausgeklammert.

| Fischfangversion | Median | 95. Perzentil | Kleinster Abstand | Nahrung nach 550 Takten |
| --- | ---: | ---: | ---: | ---: |
| 6 | 9,52 ms | 13,22 ms | 0 m | 1.040 |
| 7 | 10,92 ms | 15,04 ms | 3,416 m | 700 |

Die Boote teilen sich je Spieler einen Schwarm. Wartezeiten und Umwege senken deshalb die Ausbeute bei gleicher Taktzahl. Die Stichprobe erlaubt keine Aussage über große Kriegsflotten oder das Balancing auf anderen Karten.

### Liegeplätze für Motorboote

Auf erzeugten Wasserkarten verwenden neue freie Partien `fishing: 7`. Alle fünf Fischerbootstufen brauchen den gleichen Platz zum Fahren und Wenden. Der [Geometrietest](../tests/vessel-models.test.js) vermisst die sichtbaren Modellpunkte in 32 Schaukelpositionen. Die frühen Rümpfe reichen vom Drehpunkt bis rund 1,49 m nach außen und seitlich bis 0,59 m. Die [gemeinsame Fahrspur](kartengenerator.md#küstenfahrt-der-motorboote) reserviert 1,66 m zum Wenden und 0,67 m auf beiden Seiten.

Die [gelbe Hafenvorschau](bilder/hafen-fischerboote.jpg) kennzeichnet einen bebaubaren Standort ohne Liegeplatz für Fischerboote. Der Hafen bleibt frei platzierbar. Der Server lehnt Einzel- und Fünferbestellungen vor der Bezahlung ab. Das Aufwerten der Flotte bleibt möglich. Beim Wechsel zum Motorboot bleiben laufende Routen erhalten, weil die bisherigen Wegpunkte bereits genügend Abstand bieten. Für Fähren und Kriegsschiffe gelten eigene Prüfungen.

Spielstände und Replays der Versionen 1 bis 5 behalten ihre frühere Ausfahrt für die ersten drei Stufen. Seit Version 3 prüfen die Stufen 3 und 4 den Platz auch beim Fang, manuellen Abladen und bei der automatischen Rückfahrt. In den Versionen 3 bis 5 berechnet die erste Motorisierung laufende Routen neu. Seit Version 4 kann eine Warteschlange an einem anderen flachen Hafen die Motorisierung blockieren. Diese Einschränkung entfällt in Version 6.

Der [Browsertest](../tests/berth.mjs) vergleicht zwei Standorte auf der Inselkarte mit Startwert 44 und Größe 0. Mit gesetzter `EARTH_URL` und `GPU=1` prüft `node tests/berth.mjs` die deutsche und `PROFILE=AoC node tests/berth.mjs` die englische Anzeige. In der Vorschau erreichte Chromium 161 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 jeweils 60,5 FPS über 90 Bilder.

Mit `BOAT_LEVEL=0 MOTOR_PROFILE=EE node tests/fishing-coast.mjs` und entsprechend `MOTOR_PROFILE=AoC` lieferte das erste Fischerboot in beiden Profilen vier Nahrung manuell und 20 automatisch ab. Nach dem Wiederbeitritt blieb die Ladung erhalten. Ein neu reserviertes Haus sperrte das Ziel, einen schrägen Steg umfuhr das Boot. Der [Spielstandstest](../tests/generated-match.test.js) prüft in Partien bis Epoche VII die alte und neue Ausfahrt samt Wiederholung.

- Am Fischgrund prüft Rust zuerst die Mitte und dann bis zu 16 Positionen innerhalb der Fangreichweite von 0,8 m. Das Boot fährt genau zur gewählten Position.
- Der Liegeplatz liegt zunächst 1,66 m vor der bisherigen Hafenausfahrt. Bei Platzmangel prüft Rust weitere Positionen bis zu 3,4 m seitlich davon (bis Version 4 maximal 2,6 m). Die Lieferung erfolgt beim Erreichen des Liegeplatzes. Auch neu gebaute Motorboote starten dort. Bei vorübergehend belegtem Liegeplatz wartet die Produktion. In Version 3 wartet sie auch dann, wenn das Gelände dauerhaft zu eng ist. Diese Abstände sind eine Anpassung an die neuen Modelle.
- Der [Hafentest](../tests/harbor.test.js) prüft 600 Routenpaare mit je acht Plätzen auf fünf Wasserlandschaften, Größen 0, 2 und 8 und Startwerten 40 bis 44. Jeder Vorschlag wird einmal mit und einmal ohne das Hafenfundament geprüft.
- [Partietests](../tests/generated-match.test.js) prüfen beide Profile mit Motorbootbau, Speichern auf der Rückfahrt, automatischer Lieferung, manuellem Abladen und Wiederholung. Für den Browsertest mit Docker `EARTH_URL` setzen und `MOTOR_PROFILE=EE node tests/fishing-coast.mjs` sowie `MOTOR_PROFILE=AoC node tests/fishing-coast.mjs` ausführen. In Chromium 151 blieb die Teilladung von vier Einheiten nach dem ersten Wiederbeitritt erhalten. Auf der automatischen Rückfahrt mit 20 Einheiten gelang der zweite Wiederbeitritt in EE von Takt 548 bis 555 und in AoC von 549 bis 556. Beide Profile schrieben beide Ladungen jeweils einmal gut.

### Abstand zu eigenen Anlegern

Seit Fischfangversion 5 gelten eigene Häfen und Marinewerften ab Baubeginn als Hindernisse für Motorboote. Die [Rust-Wegsuche](../crates/earth-sim/src/terrain/travel.rs) deckt das 2,88 × 4,25 m große Fundament entlang der Ausfahrtrichtung mit sieben überlappenden Kreisen ab. Für das Boot kommen 1,66 m Abstand hinzu. Diese konservative Näherung kann an engen Stellen mehr Platz als die sichtbare Geometrie verlangen. Nach einer Motorisierung innerhalb dieses Bereichs darf das Boot ausfahren, solange es sich von den betroffenen Kreismittelpunkten entfernt.

Der nächste Streckenabschnitt wird vor der Fahrt erneut geprüft. Baut ein Bürger dort einen Anleger, sucht das Boot einen Umweg. Ist der Kurs gesperrt, endet ein manueller Fahrbefehl. Beim Fischfang bleibt das Boot mit seiner Ladung stehen, bis wieder eine Route verfügbar ist. Ab Küstenbauversion 6 zählen auch aktuell sichtbare fremde Anleger. Weitere eigene Bauflächen berücksichtigt die [Küstenprüfung](#eigene-gebäude-an-der-küste).

Auf der Mittelmeerkarte (Größe 2, Startwert 42) führt die Fahrt von (−47,49 | 4,78) nach (−46,5 | −9) zunächst geradeaus. Ein zweiter Hafen bei (−51,5 | −1,5) erzwingt fünf Wegpunkte. Der Test vergleicht den Abstand zur schrägen Fundamentkante in jedem Takt. Ein Spielstand mit Version 4 behält seinen direkten Kurs. Auf der Inselkarte (Größe 0, Startwert 44) blockiert der Hafen bei (−7,95 | −58,24) den seitlichen Motorliegeplatz seines Nachbarn bei (−3,5 | −58,5). Ein neuer Auftrag wird vor der Bezahlung abgelehnt.

Im [Docker-Browsertest](../tests/fishing-coast.mjs) hat Chromium 161 nach einer Teillieferung von vier und einer Volllieferung von 20 Nahrung den Umweg um die Baustelle in beiden Profilen geprüft. Der Browser hat während der Fahrt neu verbunden. In EE erreichte das Boot das Ziel in Takt 588, in AoC in Takt 589. Die separate Hafenvorschau erreichte bei 1920 × 1080 mit Vulkan auf einer RTX 5070 Ti 60,5 und 60,6 FPS. Diese Werte betreffen die kleine Startinsel.

### Messung für beide Profile

Ein Bürger baut bei (−12,12345 | 4,23891). Nach 120 Schritten wird das Boot beauftragt. Die Messung beginnt nach weiteren 60 Schritten mit dem Fangauftrag für den Fischgrund bei (−18 | 0). Anfangsbestand 450. Beide Profile ergeben bei gleicher Strecke dieselben Zahlen.

| Spielzeit ab Auftrag | Im Lager verbucht | Im Boot | Am Fischgrund |
| --- | ---: | ---: | ---: |
| 60 s | 160 | 16 | 274 |
| 300 s | 450 | 0 | 0 |

Die [Simulationstests](../tests/fishing.test.js) vergleichen Prüfsummen nach durchgehendem Spiel, Laden auf der Rückfahrt und Replay. Sie prüfen außerdem zwei Boote am letzten Fang, gesperrte Ausfahrt, Verlust und Neubau des Hafens, Teilmengen und Verbesserungen. Flusspartien setzen `fishing: 1`. Bestehende Spielstände ohne diese Version erhalten keine nachträglichen Fischgründe.

Die [Browserprüfung](../tests/fishing.mjs) verwendet vier Bürger. Chromium mit Vulkan auf einer RTX 5070 Ti bei 1280 × 800 zeigte 1220 Nahrung nach der ersten Lieferung und rund 60 Animationsaufrufe pro Sekunde während 1,5 Sekunden. Die Messung beschreibt eine kleine Siedlung.

## Transport am Hafen

In neuen Partien ab Epoche II einen Hafen errichten und **Transportboot** wählen. Das größere Boot trägt eine zusätzliche Bahn in Teamfarbe mitten im Segel und hat Sitzbänke statt Fischkörben.

1. Das Boot am Ufer anhalten. Eigene Bürger und Soldaten am Ufer markieren und das Boot rechts anklicken. Die ganze Gruppe muss sich innerhalb von 6 m befinden und an Bord passen.
2. Das Transportboot wählen. Ein Rechtsklick auf schiffbares Wasser bewegt es. Die Brücke trennt weiterhin die beiden Flussabschnitte. Für die automatische Überfahrt kann das Boot direkt nach dem Einschiffen am Ausgangsufer bleiben.
3. Nach dem Anhalten **Ausladen** wählen und mit Links- oder Rechtsklick auf der Welt oder Minikarte ein freies, erreichbares Ufer bestimmen. Esc bricht die Zielwahl ab. Nach der Abfahrt hebt **Anhalten** oder ein neuer Fahrbefehl den Landungsauftrag auf. Ein direkter Rechtsklick auf das freie Ufer funktioniert ebenfalls. Der Server prüft zuerst alle Plätze. Wenn der Platz für die Gruppe fehlt, bleiben alle an Bord. Auf erzeugten Landschaften gelten die tatsächlichen Wasser- und Landflächen.

![Ausgewählter Transporter mit einem Passagier nach der Wiederverbindung](bilder/transport/an-bord.jpg)

### Transportboote auf Zufallskarten

Neue freie Partien auf erzeugten Wasserkarten verwenden `transport: 6`. Frühere Spielstände, Wiederholungen, Flusspartien und Szenarien behalten ihre bisherigen Regeln. Der [Modelltest](../tests/ferry-model.test.js) prüft alle sechs animierten Stufen aus zwei Entfernungen. In der Nahansicht wurden bis zu 1,37 m seitlicher Abstand zur Mitte und bis zu 2,62 m vom Drehpunkt bis zum äußersten Modellteil gemessen. Die Reserven sind eine Entscheidung für die neuen Modelle.

- Alle Stufen nutzen dieselbe Fahrspur. So kann eine Aufwertung während der Überfahrt den Rumpf wechseln, ohne die Route zu verengen. Rust prüft die Mittellinie und 1,50 m Abstand auf beiden Seiten in Schritten bis 50 cm. Am Liegeplatz, an Wegpunkten und am Ziel kommen Wasserproben auf zwei Ringen mit 1,50 und 2,85 m Radius hinzu. Das sind Stichproben, keine exakte Kollision mit jedem Dreieck.
- Eigene Hafen- und Werftfundamente zählen ab Baubeginn als Hindernisse. Eine neue Baustelle kann einen Umweg erzwingen. Ist die Weiterfahrt versperrt, endet der Fahrbefehl und die Ladung bleibt an Bord. Weitere eigene Gebäude sind ab [Küstenbauversion 1](#eigene-gebäude-an-der-küste) berücksichtigt. Ab Küstenbauversion 6 zählen auch sichtbare fremde Anleger. Ab Version 7 berücksichtigt die Fahrt sichtbare fremde Schiffe.
- Fehlt der Platz zum Wenden, sperrt das Hafenmenü die Ausbildung. Der Server lehnt die Bestellung vor dem Bezahlen ab. Von 600 untersuchten Atlasstandorten boten 594 genug Platz, darunter alle 200 auf 2.048-m-Karten. Die sechs übrigen lagen auf der kleinsten Karte mit großen Inseln. Ein geeigneter Standort garantiert keine Verbindung zu jedem Strand.
- Liegt das Schiff genau am gewählten Liegeplatz eines eigenen fertigen Hafens, gilt der 6-m-Abstand zum Ein- und Aussteigen ab der Hafenausfahrt. Sonst zählt der Schiffsmittelpunkt. Die Landungsvorschau zeigt die möglichen Plätze. Die Insel-KI prüft auch seitlich versetzte Landestellen am selben Strand, wenn ein Gebäude den direkten Zugang versperrt.

**Prüfung.** [Partietests](../tests/generated-match.test.js) vergleichen die Versionen 5 und 6 mit beladener Hin- und Rückfahrt, Laden und Replay. Bei laufendem Docker-Server die Testadresse in `EARTH_URL` setzen. Mit `PROFILE=EE MAP_LANDING=1 node tests/coastal-landing.mjs` über die Minikarte und `PROFILE=AoC node tests/coastal-landing.mjs` über die Weltansicht testen. Chromium 161 hatte bei der Aufnahme vor dem erneuten Laden jeweils 14 Wegpunkte übrig und setzte den Bürger anschließend bei (−31,442 | 39,907) ab.

Der [Routenvergleich](../tests/motor-route.mjs) prüft die 2.048-m-Turnierkarte mit Startwert 42. Chromium 161 und Node lieferten dieselben 363 Wegpunkte. Die erste Suche im Browser dauerte 23,3 ms, der Median von zehn Wiederholungen 2,75 ms. Gemessen wurde eine einzelne Strecke ohne Zeichnen, Netzwerk und Flottenverkehr. Der zusätzliche Speicher für bereits geprüfte Nachbarkanten beträgt auf dieser Karte bei Bedarf 2 MiB.

### Transportboote aufwerten

Ab Epoche II kostet das Boot in neuen Partien 250 Holz und braucht 100 Takte. Mit beiden [Bauboni](zivilisationen.md#transportboote) sind es 200 Holz und 70 Takte. Die Tabelle zeigt die Grundwerte. Im [Hafen](bilder/transport/aufwertung.jpg) schaltet **Transportboot aufwerten** die jeweils nächste Stufe für alle eigenen Boote frei. Jede Stufe dauert 150 Takte. Auch bei einem späten Start beginnt die Reihe mit dem ersten Rumpf. Laufende Fahrt, Passagiere und der relative Gesundheitszustand bleiben erhalten. Die nächste Bestellung nutzt die bei Stapellauf erreichte Stufe.

| Ab Epoche | Holz für die Aufwertung | Trefferpunkte | Plätze | Tempo in m/s |
| --- | ---: | ---: | ---: | ---: |
| II | Grundmodell | 120 | 10 | 3,00 |
| III | 30 | 200 | 10 | 3,50 |
| IV | 45 | 360 | 12 | 3,25 |
| VIII | 90 | 530 | 14 | 3,50 |
| X | 110 | 750 | 14 | 3,50 |
| XIII | 155 | 920 | 14 | 3,50 |

Die [Rust-Regeln](../crates/earth-sim/src/transport.rs) folgen den lokalen Objekt- und Aufwertungstabellen beider Profile. Die Zeitskala von 500 Tabelleneinheiten pro Takt entspricht der Annahme für Fischerboote. Der Abgleich in einer laufenden Originalpartie steht aus. Das separate AoC-Landungsboot LST ab XI ist in dieser Reihe nicht enthalten. Verfügbarkeit und Zuordnung sind offen. Der [Regelkatalog](regelkatalog.md) führt sechs Objekt-IDs der Zielfamilie 9. Der Hafen zeigt die aktuelle Stufe und das Ziel der nächsten Aufwertung. Jede Stufe hat ein eigenes Porträt und einen [eigenen Rumpf samt Wrack](modelle.md#transportstufen).

Seit Transportrevision 5 verwendet das Spiel für Fahrt und automatische Uferanfahrt das Tempo des fertigen Rumpfs. Das Hafenmenü zeigt die Geschwindigkeit für Bau und Aufwertung an. Der [lokale Abgleich](../tools/rules/src/gold.rs) prüft in beiden Profilen das Fließkommafeld bei Offset 148 für alle fünf Fischerboote und sechs Transporter. Die Rohwerte 0,60 / 0,70 / 0,65 / 0,70 / 0,70 / 0,70 ergeben mit der Fischerboot-Zeitskala die Werte oben. Auch die langsamere Fahrt nach der zweiten Aufwertung steht so in beiden Tabellen. Bis Revision 4 bleibt es bei 3,25 m/s für alle Transporter.

Im Browser wurden nach dem Neuladen die Flussfahrt und die automatische Uferanfahrt geprüft. Auf einer erzeugten AoC-Küste waren beim Neuladen noch 13 Wegpunkte offen. Die Landung über die Minikarte erreichte den gewählten Punkt (−31,442 / 39,907).

Die [Tests](../tests/ferry-refit.test.js) prüfen Kosten, Epochengrenzen, Abbruch, Doppeltaufträge, Spielstände und Replay. Im Docker-Browser wurde während der ersten Aufwertung mit einem Bürger an Bord neu verbunden. Der Test mit `FULL_HULL=1` in [cargo.mjs](../tests/cargo.mjs) lädt ein vorbereitetes Boot aus Epoche VIII, blättert über vier Seiten und entlädt alle 14 Personen. Beide Profile liefen in Chromium 151 bei 1280 × 800 auf einer RTX 5070 Ti.

![Vierzehn Positionen am Zielufer](bilder/transport/voll.jpg)


Das [Einschiffen](../src/transport.js) löscht den laufenden Befehl. Gesundheit, laufende Abklingzeit, bereits getragene Rohstoffe und Kennung bleiben erhalten. Nur der Eigentümer sieht die Ladung. Passagiere zählen zur Bevölkerung und erhalten abgeschlossene Typwechsel. Sie können weder sehen noch kämpfen. Beim Untergang gehen sie verloren. Spielstände ohne Transportkomponente behalten den reinen Fischerhafen.

### Frachtplätze

Neue Partien verwenden `transport:5`. Ein Boot hat je nach Stufe zehn bis vierzehn Plätze. Bürger und Fußsoldaten benötigen je einen, Bogenschützen auf Pferd, Streitwagen und Elefant je zwei. Die Porträts lassen sich zu viert durchblättern. Bei Überladung bleibt die gesamte Gruppe an Land. Beim Ausladen benötigt jede Einheit genau eine freie Position. Die Insel-KI schickt weiterhin Gruppen von bis zu vier Soldaten pro Fahrt.

[Sieben Passagiere auf zehn Plätzen](bilder/transport/fracht.jpg) · [Sieben Landepositionen](bilder/transport/gruppe.jpg)

Das lokale Grundspielhandbuch beschreibt auf S. 111 den erhöhten Platzbedarf der Kavallerie. Der [lokale Prüfer](../tools/rules/src/gold.rs) vergleicht Feld 428 der Objektdatensätze für Bürger sowie alle im Projekt spielbaren Kasernen- und Bogenschießplatztypen mit der Rust-Regel. In EE sind das 42 Typen, in AoC 43. Feld 432 stimmt in beiden Profilen für alle sechs Rümpfe mit der Tabelle überein.

Bis Revision 3 bleiben 100 Holz, 60 Takte und 240 Trefferpunkte erhalten. Revision 3 hat zehn Plätze. Revisionen 1 und 2 zählen weiter vier einzelne Personen unabhängig vom Typ. [Speichertests](../tests/cargo.test.js) prüfen beide alten Regeln, Überladung, Sichtschutz und Replay. Der [Browsertest](../tests/cargo.mjs) lädt eine vorbereitete gemischte Gruppe aus einem Wegwerfvolume, blättert zur zweiten Seite und setzt alle sieben Personen gemeinsam an Land. Geprüft mit Docker, Chromium 151 und RTX 5070 Ti bei 1280 × 800. Beim separaten EE-Einzeltransport wurden nach dem Ausladen 60 FPS über 30 Bildintervalle gemessen.

### Passagiergruppen in Rust

Der [Rust-Kern](../crates/earth-sim/src/transport/passengers.rs) entscheidet für die gesamte Auswahl. Bei Fähren zählen die bereits belegten und die neu benötigten Plätze nach der Transportversion der Partie. Bei Türmen prüft der Kern die Gruppe gegen dieselbe Liste von Hindernissen. Schon eine Mauer zwischen dem letzten Bürger und der Einstiegsluke verhindert den Einstieg aller. Ein beladener Turm kann selbst keine Fähre besteigen.

Beim Aussteigen prüft Rust zuerst, ob genau ein geeigneter Transport mit Passagieren stillsteht. Erst wenn der Platzplaner für alle einen Ausstieg findet, setzt der [Serveradapter](../src/transport.js) die Einheiten in der Reihenfolge des Einstiegs zurück auf die Karte. Er verwaltet weiterhin die Spielobjekte und liest die für Türme zulässigen Einheitenklassen aus dem Katalog. Ladung, Lebenspunkte und verbleibende Nachladezeit bleiben erhalten.

`node --test tests/passengers.test.js tests/transport.test.js tests/tower-cargo.test.js tests/war-raft.test.js tests/hunter-vision.test.js tests/naval-tick.test.js` prüft Gruppen, beide Ufer, Sichtverlust und Versenkung. Die Vergleichsfälle in `passengers.test.js` wurden zuerst gegen `74074b6` ausgeführt. Mit `EARTH_URL` auf dem Testserver prüfen `node tests/coastal-landing.mjs` und `node tests/ram-live.mjs --towers` Küstenlandungen und das Überwinden von Mauern im Browser.

### Vorschau der Landeplätze

Wähle **Ausladen** und bewege den Zeiger über die Spielwelt. Pro Passagier erscheint ein Ring. Die Vorschau reserviert keine Plätze. Auf der Minikarte kannst du das Ziel weiterhin direkt wählen.

| Anzeige | Bedeutung |
| --- | --- |
| [Türkise Ringe](bilder/transport/sofort.jpg) | Das Boot kann hier nach aktuellem Kenntnisstand sofort ausladen. |
| [Goldene Ringe](bilder/transport/zielufer.jpg) | Das Boot muss erst zum Ufer fahren. Die Positionen sind vorläufig. |
| [Rotes Kreuz](bilder/transport/kein-ufer.jpg) | Die Meldung unterscheidet ein unerreichbares Ufer von fehlendem Platz für die Gruppe. |

Der [Rust-Kern](../crates/earth-sim/src/transport.rs) prüft zuerst den Klickpunkt und dann abwechselnd beide Seiten in 0,85-m-Schritten quer zur Anfahrt. Die erste Reihe hat 13 mögliche Positionen. Bei mehr als zehn Passagieren folgen bei Bedarf fünf weitere Reihen im selben Abstand, abwechselnd vor und hinter dem Zielpunkt. Nur eine vollständige Gruppe geht von Bord. Der Client verwendet das gefilterte Sichtbild. Bei der Ankunft bewertet der Server alle aktuellen Hindernisse erneut. Die Anzeige allein löst keinen Befehl aus.

Die [Tests](../tests/landing-preview.test.js) vergleichen die vier Ringe mit der tatsächlichen Landung um ein besetztes Zentrum, prüfen Änderungen ohne Mausbewegung sowie 10.000 Berührungen genau am Kollisionsrand. Bei 14.000 lokalen Vergleichen mit `04241ef` auf dem Fluss und sechs generierten Karten stimmten die 4.783 erfolgreichen Landungen einschließlich der Koordinaten und alle Ablehnungen überein.

Im [Browsertest](../tests/transport.mjs) mit Chromium 151 und Docker auf der RTX 5070 Ti bei 1280 × 800 bestätigte EE die Vorschau über Wasser und Land, Esc und das Ausladen. Nach der Landung wurden über 30 Bildintervalle 58 FPS gemessen. In AoC erreichte der Bürger nach der automatischen Fahrt und Wiederverbindung das Ziel (−36,0465 / −5,2326). Beide Profile liefen parallel.

### Automatische Uferanfahrt

![Transportboot bei der Anfahrt zur gewählten Küste](bilder/transport/anfahrt.jpg)

Die automatische Anfahrt gilt ab `transport:2`. Der Befehl `land` enthält die Bootskennung und den ungerundeten Landpunkt. Wie im lokalen Handbuch im Abschnitt zum Entladen von Transportern beschrieben, fährt das Boot selbständig zum Ziel und setzt die gesamte Gruppe an Land. Fehlt bei Ankunft Platz, bleibt die Gruppe an Bord und das Boot hält an. In Version 1 muss der Spieler zuerst selbst bis auf 6 m heranfahren. Der bisherige Befehl `disembark` bleibt in allen Versionen auf die unmittelbare Landung beschränkt.

Auf der Flusskarte führt die Fahrt zum gewählten Ufer auf derselben Seite der Brücke. Auf generierten Karten prüft der Rust-Kern bis zu 64 Wasserpunkte in höchstens 6 m Entfernung zum Landziel. Eine gemeinsame Wegsuche berücksichtigt nur das Gelände. Die Belegung am Ziel wird erst bei Ankunft geprüft. Das schützt die Positionen von Einheiten im Kriegsnebel. Sehr schmale Nischen zwischen den geprüften Punkten können unentdeckt bleiben. Die Radien und die Suchmethode sind eigene Festlegungen. Ein direkter Vergleich der Fahrtzeiten und der Wahl des Haltepunkts mit der laufenden Gold Edition steht aus.

Spielstände speichern das Uferziel, den Haltepunkt und die noch ausstehenden Wegpunkte. Beim Laden prüft der Server die Transportversion und die Wasserstrecken. Replays rekonstruieren die Route aus dem Auftrag.

### Überfahrt prüfen

- Für den Fluss prüfen `PROFILE=EE AUTO_LANDING=1 node tests/transport.mjs` und `AUTO_LANDING=1 MAP_LANDING=1 node tests/transport.mjs` Welt- und Minikartenklick. Nach dem Wiederverbinden landete Bürger 3 in beiden Profilen bei ungefähr (−36,047 / −5,233).
- Auf der Mittelmeerkarte (Größe 2, Seed 42) prüfen `PROFILE=EE MAP_LANDING=1 node tests/coastal-landing.mjs` und `node tests/coastal-landing.mjs` eine Route mit 13 Zwischenpunkten. Beide Läufe im Docker-Browser erreichten den jeweils angeklickten freien Weltpunkt bei ungefähr (−31,442 / 39,907). Die Simulationstests vergleichen in beiden Profilen zusätzlich Spielstand und Replay.

- `node tests/transport.mjs` prüft Passagierporträt, Esc und Ausladen per Linksklick. `MAP_LANDING=1 node tests/transport.mjs` verwendet den Rechtsklick auf die Minikarte. `DIRECT_LANDING=1 node tests/transport.mjs` prüft den direkten Rechtsklick. Nach Wiederverbindung erreichte Bürger 3 in allen drei Durchläufen das Nordufer. Chromium 151 mit Vulkan auf einer RTX 5070 Ti und Ryzen 7 7800X3D erreichte bei 1280 × 800 jeweils rund 60 Bilder/s über 30 Bildintervalle.

- `npm test` prüft mit [EE und AoC](../tests/transport.test.js) das Speichern während der Fahrt, Landung und Replay, außerdem Eigentümerwechsel in manipulierten Daten, Sichtschutz, Überladung und das freie Gelände auf einer erzeugten Karte. Beim Beschuss durch einen Handkanonier sinkt die Gesundheit des letzten beladenen Schiffs von 120 über 55 auf 0. Erst dann gewinnt die Gegenseite.
- Nach dem Start in Docker prüfen `node tests/transport.mjs` und `node tests/fishing.mjs` die Bedienung und den Fischfang. In Chromium 161 mit Vulkan auf einer RTX 4090, Ryzen 9 9900X3D, 1280 × 800 erreichten beide Versuche 60 Bilder/s. Nach Wiederverbindung während der Fahrt kam Bürger 3 in AoC am Nordufer bei ungefähr (−21,395 / −4,718) an. Die Aufnahmen von Hafen, Stapellauf, beladenem Boot und Landung liegen in `build/transport/`.
- Raketen-U-Boote, Flugzeuge, Träger, Luftabwehr und strategische Angriffe bleiben offen.

## Marinewerft

Wähle in einer neuen freien Partie auf einer Wasserkarte ab Epoche X einen Bürger und **Marinewerft**. Klicke einen freien Uferpunkt mit Zugang zu Land und schiffbarem Wasser an. Vorschau, Auftrag und Wiederholung verwenden den exakten Punkt. Die Werft kostet vor Boni 225 Holz und benötigt 90 Arbeitstakte. Wie der Hafen entscheidet sie allein keine Partie.

Die Werft hat 10.000 Trefferpunkte und Sichtweite 3. In beiden privaten Gebäudetabellen gehört Objekt 65 zur Forschungskette 50, aber nicht zur Gruppe 8. Nur die Bauvorschriften erhöhen ihre Trefferpunkte auf 15.000. Die früheren Sicht- und Gebäudeverbesserungen wirken hier nicht. `node tools/check-research.mjs` prüft die Tabellenzuordnung. Eine Laufzeitmessung im Referenzspiel fehlt.

Die [Industrieausführung](modelle/live/navalYard-s2.webp) wechselt in Epoche XII zur [modernen Werft](modelle/live/navalYard-s3.webp). Beide haben eine Slipanlage, einen Gittermastkran und Normalmaps. Diese Modelle sind ein Zwischenstand. Die Werft übernimmt weder Fischlieferungen noch Hafenreparaturen.

Neue freie Wasserpartien mit Endepoche X oder später verwenden auf dem Fluss `submarines: 2`, auf kleineren Zufallskarten Version 3 und auf Kontinentalkarten Version 4. Bestehende Partien behalten ihre Version. Version 1 bleibt beim reinen Werftbau. Ältere Spielstände ohne diese Komponente behalten ihre bisherigen Regeln. `node --test tests/naval-yard.test.js` prüft Bau, Abbruch, Speicherstand und Replay am Fluss und auf einer erzeugten Mittelmeerkarte. `node tests/naval-yard.mjs` prüft mit Docker und Chromium beide Sprachen, Auswahl und Wiederanmeldung. Im Test mit Chromium 151, Vulkan und RTX 5070 Ti bei 1280 × 800 erreichten beide Varianten über jeweils 60 Renderintervalle rund 60 Bilder/s. Die Messung gilt für die einzelne Werft im Flussszenario.

## Jagd-U-Boote

Auf [Kontinentalkarten](bauen.md#marinewerft-auf-kontinentalkarten) zeigt der äußere Kreis in der Bauvorschau den Wendeplatz. In Version 4 starten Torpedospuren am Bug. Bei Reichweite und Sicht addiert der Kern zum bisherigen Grundwert den Abstand von der Mitte zum Bug. Er beträgt je nach Stufe 4,72 m, 4,52 m oder 6 m. Die Entfernung zum Ziel wird weiterhin zwischen den Mittelpunkten gemessen. Damit kann ein Boot ein Ziel verfolgen, ohne dafür seinen eigenen Bug über den Zielpunkt zu schieben. Diese Spielregel weicht bewusst von den bisherigen Entfernungen ab. Schaden, Nachladezeit und Voraussetzungen der Ortung bleiben gleich.

Auf generierten Karten prüft Version 3 vor der Bezahlung, ob an der Werft ein geeigneter Liegeplatz frei von Ufer und eigenen Stegen ist. Das gilt auch für Sammelbestellungen. Die Wegsuche berücksichtigt an jedem Wendepunkt und an der Schussposition einen Radius von 2 m. Auf der Fahrt prüft sie beidseits 60 cm Abstand zur Mittellinie. So kann ein U-Boot schmalere Passagen nutzen als eine Fregatte. Für alle drei Ausbaustufen gelten dieselben Abstände. Ein laufender Auftrag bleibt bei der Aufwertung erhalten.

Der [Modelltest](../tests/warship-scale.test.js) misst über je 24 Animationsphasen maximal 1,801 m Abstand zur Drehachse und 0,489 m seitlichen Überstand. Die sichtbaren Modelle sind im Stand rund 2,94 m, 3,26 m und 3,58 m lang. Der [Vergleich mit Menschen am Kai](bilder/werft-uboote-massstab.jpg) zeigt den noch zu kleinen Maßstab. [#469](https://github.com/flathack/Dawn-to-Orbit/issues/469) behandelt größere Modelle samt Werft und Hafenbecken.

Zum Nachstellen auf dem Docker-Server `EARTH_URL` setzen und `HUNTER=1 PROFILE=EE node tests/coastal-landing.mjs` sowie denselben Test mit `PROFILE=AoC` starten. Beide Boote erreichten nach Wiederverbindung das Ziel bei (−28, 34) über 13 Wegpunkte. Auf der 2.048-m-Turnierinsel mit Startwert 42 verglich `node tests/motor-route.mjs` alle 362 Wegpunkte zwischen Node und Chromium 161. Die erste Suche in Chromium dauerte 24,6 ms. Der Median der zehn Wiederholungen lag bei 3,05 ms. Das misst einen einzelnen langen Kurs ohne Verkehr.

Der [Rust-Kern](../crates/earth-sim/src/submarine.rs) und der [WASM-Adapter](../web/submarine.js) unterstützen drei Jagd-U-Boote. Wähle die fertige Werft und bestelle ein Küsten-U-Boot. Umschalt + Klick bestellt bis zu fünf Boote. Jeder Auftrag reserviert einen Bevölkerungsplatz. Über das Kreuz am Auftrag erhältst du beim Abbruch die bezahlten Rohstoffe zurück. Ab Epoche XII und XIV kannst du die gesamte eigene U-Boot-Flotte aufwerten. Beschädigte Boote behalten ihren relativen Schaden. Die nächste Auslieferung erhält die beim Stapellauf aktuelle Stufe.

| Epoche | Trefferpunkte | Angriff | Reichweite | Sicht | Aufrüstung je Holz und Eisen |
| --- | ---: | ---: | ---: | ---: | ---: |
| X | 1.000 | 130 | 7 | 8 | – |
| XII | 1.350 | 200 | 8 | 9 | 75 |
| XIV | 1.900 | 250 | 8 | 9 | 80 |

Die Ausbildung kostet vor Boni je 190 Holz und Eisen und dauert 160 Simulationstakte. Aufrüstungen dauern 180 Takte und überspringen keine Stufe. Die vier vorhandenen Gruppenboni für Ausbildung, Kosten, Tempo und Trefferpunkte gelten im Kern auch hier. Die Wiederaufladezeit beträgt zwölf Takte.

Das lokale Handbuch `Manual.pdf`, Seiten 111–112, unterscheidet Jagd- und Raketenboote. Es nennt Fregatten, Wachtürme und Jagdhubschrauber als Gegenmittel. In der freien Partie orten eigene und verbündete Jagd-U-Boote, geeignete Fregatten und fertige Wachtürme getauchte Gegner innerhalb ihrer Sichtweite. Die genaue Ortungsdistanz, die Flugzeit der Torpedos und die gleichzeitige Trefferauflösung sind noch nicht im Referenzspiel vermessen. Die Simulation rechnet vorläufig mit direkten Treffern. Der Angreifer bricht bei Kontaktverlust ab. Die Furt bleibt für beide Seiten gesperrt.

Nach dem WASM-Build vergleicht `node tools/check-submarine.mjs` die privaten Tabellen beider Profile unter `local/recherche`. Der Abgleich umfasst die drei Kampf- und Ausbildungseinträge, zwei Typwechsel samt Kosten, alle 68 eingehenden Angriffsklassen und 55 beziehungsweise 60 Zielfamilien. Klasse 64 trifft U-Boote nur in AoC.

`node tests/submarine.mjs` lädt nach dem Docker-Start den ausgelieferten Kern in Chromium. Bei acht Metern Startabstand besiegt eine Fregatte aus Epoche X die erste Stufe nach 19 Schüssen. Gegen Stufe XII und XIV sinkt sie nach sieben beziehungsweise sechs Torpedotreffern. Der Test prüft die isolierten Kampfschritte in beiden Profilen. `node --test tests/hunter*.test.js` prüft die Anbindung an die freie Partie, die Modelle und den Sichtverlust. Mit laufendem Server prüft `node tests/hunter-hud.mjs` die Werftsteuerung und `node tests/hunter-live.mjs` ein Duell in zwei Browserfenstern. Setze dafür `EARTH_URL` auf die Adresse des Testservers.

Im [Duell mit zwei Browserplätzen](bilder/marine/hunter-duel.jpg) bei 1920 × 1080 wurde der isolierte Docker-Server während der Ausbildung beider Boote neu gestartet. Beide Plätze verbanden sich erneut. Nach Kontaktverlust in Takt 298, erneuter Ortung und Gegenfeuer sank ein Boot in Takt 398. Die Wiederholung der acht Befehle ergab denselben Endzustand. Beim separaten Werfttest mit Aufrüstung bei 1280 × 800 erreichten EE und AoC in Chromium 151 über Vulkan auf einer RTX 5070 Ti je 60 Bilder/s über 60 Renderintervalle. Das ist keine Messung einer großen Schlacht.

## Kriegsfloß

In einer neuen freien Partie mit Wasser ab Epoche II den **Hafen** wählen und **Kriegsfloß** beauftragen. Ein Rechtsklick auf Wasser bewegt das Floß. Ein Rechtsklick auf ein sichtbares feindliches Boot im selben Fahrbereich startet die Verfolgung. Beim Verlust des Sichtkontakts oder Wechsel zu einem Bündnis endet der Angriff. Das Floß kann weder fischen noch Truppen befördern. Die Aufwertung für Fischerboote ändert es nicht.

### Wendekreis und Schussposition

Neue freie Zufallskarten mit Wasser verwenden `navy: 3`. Der [Modelltest](../tests/warship-scale.test.js) misst das Floß und zehn Aufwertungen über je 24 Animationsphasen. Die Ruder reichen bis zu 1,243 m seitlich heraus. Der größte Abstand zur Drehachse beträgt 2,719 m. Deshalb nutzen alle Stufen die Fahrwege der Transportboote mit 1,50 m Abstand je Seite und 2,85 m Wenderadius. Das hält eine begonnene Fahrt auch nach einer Aufwertung gültig.

Fehlt ein geeigneter Liegeplatz, sperrt der Hafen den Bau vor der Bezahlung. Die [Rust-Wegsuche](../crates/earth-sim/src/terrain/travel.rs) prüft beim Verfolgen zuerst die direkte Schussposition und danach bis zu 48 Alternativen innerhalb der Waffenreichweite. Ein flaches Ziel muss selbst keinen Wendekreis bieten. Gerät es außer Reichweite der gewählten Position oder blockiert ein neuer eigener Steg die nächste Teilstrecke, wird der Kurs neu berechnet. Gibt es keine Route, endet der Auftrag. Die Abstände sind Messwerte der eigenen Modelle. Alte Partien und die Flusskarte behalten ihre bisherigen Regeln.

Mit laufendem Server und gesetzter `EARTH_URL` prüft `WARSHIP=1 node tests/coastal-landing.mjs` das Auslaufen und die Weiterfahrt nach erneuter Verbindung. Für das Grundspiel zusätzlich `PROFILE=EE` setzen.

[Englisches Hafenmenü](bilder/marine/training-1.jpg) · [Deutsche Auswahl](bilder/marine/selected.jpg) · [Gefecht](bilder/marine/fight.jpg) · [Nach der Versenkung](bilder/marine/victory.jpg)

### Regeln und Messung

Der [Archivabgleich](../tools/rules/src/gold.rs) prüft in beiden lokal bereitgestellten Profilen den Hafen 36, den Technikschlüssel 2001 und das Kampfobjekt 242. Die Produktionskennung 457 bezeichnet den Bauauftrag. Die [Rust-Regeln](../crates/earth-sim/src/navy.rs) verwenden 125 Holz, 125 Eisen, 220 LP, Angriff 12, Reichweite 3 m, Sicht 5 m und je 4 Rüstung gegen Pfeile und Stichwaffen. Die Zeitumrechnung folgt den Fischerbooten. 72.000 Tabelleneinheiten entsprechen 144 Schritten. Die Fahrt beträgt 0,375 m pro Schritt. Nach sechs Schritten ist der nächste Schuss möglich.

Die erste Marineversion `navy: 1` wird im Spielstand und im Replay geprüft. Ältere Spielstände und Szenarien behalten ihren bisherigen Umfang. Der Server prüft Eigentümer und Sicht, Rust entscheidet über Verfolgung, Nachladen und Treffer. Übertragen werden bei Gegnern nur der öffentliche Bootstyp samt Rumpfstufe und sichtbare Schüsse. Die eigene Warteschlange und das Angriffsziel bleiben privat.

`node --test tests/war-raft.test.js tests/war-raft-model.test.js` prüft unter anderem Bau, Rückzahlung, Sichtverlust, Bündnis, Untergang eines beladenen Transporters, Laden während des Gefechts und Replay. Bei laufendem Docker-Server nutzt `PROFILE=EE node tests/war-raft-live.mjs` zwei getrennte Browserkontexte mit deutschem und englischem Menü. Für die Erweiterung `PROFILE=AoC` wählen. Der Test baut die Häfen bei (−12,12345 | 4,23891) und (−16,6 | −4,24) und gibt den Angriff per Rechtsklick.

In beiden Profilen wurde das gegnerische Floß versenkt. Der zusätzliche Wiederbeitritt während des Gefechts wurde im EE-Lauf geprüft. Im Vordergrundfenster bei 1920 × 1080 erreichte Chromium 151 über ANGLE/Vulkan auf RTX 5070 Ti und Ryzen 7 7800X3D über drei Sekunden 59,2 FPS. Das ist eine einzelne Begegnung mit zwei Flößen.

Offen bleiben der Vergleich im laufenden Original, der vorläufige Verbrauch von einem Bevölkerungsplatz, die Zeitskala und der direkte Treffer ohne simulierte Geschossflugzeit. Gegen alle Bootstypen gilt vorläufig derselbe Grundschaden. Alle elf Schiffsstufen haben [eigene Wracks](modelle.md#wracks-der-kriegsschiffe) (#267). Automatischer Seeangriff, weitere Schiffsklassen und Luftkampf gehören zu #75.

### Fregatten

Die [sechs Zivilisationsboni](zivilisationen.md#fregatten) gelten für die gesamte Reihe ab dem Kriegsfloß. Der Hafen zeigt Baukosten und Werte mit Boni an. Die Tabelle enthält die Grundwerte.

In freien Partien ab `navy: 2` bietet der Hafen ab Epoche III **Aufwerten** an. Je Spieler kann nur ein solcher Auftrag gleichzeitig laufen, auch bei mehreren Häfen. Die Aufwertung belegt keinen Bevölkerungsplatz. Nach 180 Simulationsschritten wechseln alle eigenen Kriegsflöße und Fregatten zur nächsten Stufe. Der Anteil der verbleibenden Lebenspunkte, der Fahr- oder Angriffsbefehl und die restliche Nachladezeit bleiben erhalten. Ab dem nächsten Schuss dauert das Nachladen vier Schritte. Ein neuer Rumpf kostet weiterhin 125 Holz und 125 Eisen und braucht 144 Schritte. Für laufende Bauaufträge zählt die Stufe beim Stapellauf. Der Hafenausgang muss frei sein.

[Auftrag im englischen Hafen](bilder/marine/refit-en.jpg) · [Gefecht nach der Aufwertung](bilder/marine/refit-battle.jpg)

| Ab Epoche | Schiff | Je Holz und Eisen für Wechsel | LP | Angriff | Reichweite / Sicht in m |
|---|---|---:|---:|---:|---:|
| III | Verstärktes Kriegsfloß | 20 | 240 | 15 | 5 / 8 |
| IV | Pentekontere | 25 | 310 | 18 | 5 / 8 |
| V | [Schwere Pentekontere](bilder/marine/hull-3.jpg) | 35 | 400 | 21 | 6 / 9 |
| VI | Dekere | 40 | 540 | 25 | 7 / 10 |
| VII | [Galeone](bilder/marine/hull-5.jpg) | 45 | 625 | 33 | 7 / 9 |
| VIII | [Henri-Fregatte](bilder/marine/hull-6.jpg) | 55 | 750 | 38 | 7 / 9 |
| IX | [Königsfregatte](bilder/marine/hull-7.jpg) | 60 | 1060 | 51 | 8 / 10 |
| X | [Good Hope](bilder/marine/hull-8.jpg) | 65 | 1350 | 55 | 8 / 11 |
| XI | [Warrington](bilder/marine/hull-9.jpg) | 75 | 1600 | 68 | 8 / 10 |
| XIII | [Juggernaut](bilder/marine/hull-10.jpg) | 85 | 2100 | 100 | 8 / 11 |

Der Archivtest prüft je Profil elf Bau- und Kampfeinträge sowie zehn Aufwertungen mit Voraussetzungen und Effektketten. Die Sicht sinkt in VII und XI. In XII gibt es keinen Wechsel. Die Projektilkennung wechselt von 256 in II über 716 in III–VI, 84 in VII–IX und 289 in X–XI zu einem leeren Eintrag in XIII. Daraus lässt sich keine Flugzeit ableiten. Das Grundspielhandbuch S. 88 beschreibt den allgemeinen Bevölkerungsverbrauch mit Ausnahmen, ohne den Wert für Fregatten festzulegen. Die Messung im Original einschließlich Treffern auf Transporter bleibt in #266 offen.

`node --test tests/frigate*.test.js tests/portraits.test.js` prüft unter anderem die gesamte Stufenfolge, Abbruch, Speicherstände, Replay, Sicht, Rumpfwechsel und die deutsche und englische Anzeige. Mit laufendem Server rendert `node tests/frigate-gallery.mjs` dieselbe Einheit in allen elf Stufen in einer kontrollierten Szene. Ab der Galeone erscheinen in der Nahansicht [Deckausrüstung und Besatzung](modelle.md#deckausrüstung).

`REFIT=1 PROFILE=EE node tests/war-raft-live.mjs` und der entsprechende Lauf mit `PROFILE=AoC` haben mit je zwei Browsern auf einem Docker-Server Bau, Aufwertung in III, Auswahl, Angriff, Wiederbeitritt und Versenkung geprüft. Nach einem Timeout vor dem ersten Spielschritt lief EE mit zusätzlicher Startdiagnose durch. Auf Ryzen 7 7800X3D und RTX 5070 Ti mit Chromium 151 über ANGLE/Vulkan bei 1920 × 1080 erreichte das Vordergrundfenster während drei Sekunden 58,0 FPS in EE und 60,0 FPS in AoC. Gemessen wurde ein Duell zweier verstärkter Kriegsflöße.

## Ruhiges Spieltempo

`EARTH_PACE=relaxed` setzt den Abstand zwischen zwei normalen Spielschritten von 100 auf 250 ms. Die Spieluhr zeigt 0.4×. Ein Bürger ohne Boni legt damit 1,44 statt 3,6 Welteinheiten pro realer Sekunde zurück. Im [Versuch mit sechs Einheiten Abstand](transportwege.md) entsprechen die 27 Schritte bis zur ersten Lieferung jetzt 6,75 statt 2,7 Sekunden. Das ist eine Abstimmung zum Spielen. Eine Vergleichsmessung in der Gold Edition steht noch aus.

Die Einstellung gilt serverweit, auch nach Wiederbeitritt. Bau, Ausbildung, Forschung, Kämpfe und Sieguhren laufen im selben Verhältnis langsamer. Solo-Tempo multipliziert diesen Wert. Kamera, Netzwerküberwachung und Eingaben bleiben davon unabhängig. Die Speicherstände enthalten weiterhin die bisherigen Spielschritte. Für das bisherige Tempo genügt ein Neustart mit `EARTH_PACE=standard`.

### Flussklang

Bereits mit der normalen Compose-Datei lädt der Browser nach der ersten Eingabe [Flussklang](../web/effects/index.json). Das Paket enthält 36 Effekte, 33 deutsche Antworten und die Instrumentalstücke „Horizont“, „Flussbogen“, „Hügelland“ und „Belagerung“. Bürger, Soldaten, Schiffe, Priester und Propheten behalten ihre jeweilige Stimme über alle Epochen. Schiffe und Propheten bestätigen Angriffe mit der allgemeinen Befehlsantwort. Die Atmosphäre und nicht ersetzte Effekte kommen aus dem Basisspiel.

Alle Aufnahmen des Pakets wurden mit Sound aus eigenen Textvorgaben generiert, geschnitten und in der Lautstärke angepasst. Die fünf Stimmen sind eigenständige synthetische Stimmen. Das Paket enthält keine Aufnahmen aus der Gold Edition. Wer nur das Tempo ändern möchte, verwendet `EARTH_PACE=relaxed` mit der normalen Compose-Datei.

### Eigenes Paket

Mit `EARTH_AUDIO_DIR=./local/effects` vor dem folgenden Compose-Befehl ersetzt ein eigenes Paket Flussklang. Nur freigegebene WAV- und MP3-Dateien in `local/effects/` ablegen. Das ganze Verzeichnis wird lokal über HTTP lesbar. Keine weiteren Dateien darin speichern. Die Datei `local/effects/index.json` enthält die gewünschten Namen, etwa `["wood","mine","food","work","ui"]` für Holzfällen, Bergbau, Nahrung, Bau und Bedienung. Dazu passen `wood.wav`, `mine.wav` usw. Die übrigen Effektnamen entsprechen den [eigenen Aufnahmen](../web/audio/README.md). Fehlende oder defekte Aufnahmen verwenden den eingebauten Ton. Bei einer einfachen Liste bleiben Musik und Atmosphäre unverändert.

```sh
docker compose -f compose.yaml -f compose.relaxed.yaml up -d --build --wait
EARTH_URL=http://127.0.0.1:8080 CHECK_EFFECTS=1 node tests/relaxed.mjs
```

Der Browserlauf prüft den Arbeitsauftrag, die Zeit zwischen Meldungen und mit `CHECK_EFFECTS=1` die Wiedergabe von `wood.wav`. Ohne eigenes Paket die Variable weglassen. Der Standardbuild enthält keine externen Aufnahmen.

### Einheitenstimmen und Musik

Für die erweiterte Variante enthält `index.json` ein Objekt. Alle Dateinamen sind relativ zum Paketordner und werden ohne Endung angegeben.

```json
{
  "effects": ["wood", "mine", "building", "town"],
  "voices": {
    "villager-1-select": ["citizen_a", "citizen_b"],
    "villager-1-order": ["citizen_ok"],
    "soldier-3-attack": ["advance"]
  },
  "tracks": ["opening", "journey"]
}
```

Stimmen und Effekte sind WAV-Dateien. Die erste eigene Einheit einer Gruppe antwortet beim Auswählen oder Befehlen. Die Rollen heißen `villager`, `soldier`, `boat`, `priest` und `prophet`. Die Gruppen 1, 2 und 3 entsprechen den Epochen I–VI, VII–IX und X–XV. Diese Einteilung ist eine Projektentscheidung. Varianten wechseln reihum. Bei fehlender Angriffsantwort gilt die normale Befehlsantwort. Die Sprachauswahl der Oberfläche ändert die Sprache der lokalen Clips nicht.

Der Browser spielt die MP3-Dateien in Listenreihenfolge und beginnt dann von vorn. Die Musik startet nach der ersten Eingabe. Über die Audioeinstellungen lassen sich Musik, Einheitenstimmen und Sprachmeldungen getrennt regeln. Bei leerer oder vollständig unlesbarer Liste läuft die mitgelieferte Musik. Das Standardpaket enthält keine externen Medien. Für ein lokales Paket mit Bürgerstimmen der Stufe 1 und Musik prüft `node tests/local-audio.mjs` die Wiedergabe in Chromium.
