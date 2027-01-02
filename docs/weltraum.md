# Erweiterung in `earth-sim`: 15. Epoche, Weltraum und Zivilisationskräfte

Das [Rust-Modell](../crates/earth-sim/src/orbit.rs) in Version 3 (`orbit_version() == 3`) kapselt die Regeln von *The Art of Conquest* (AoC) für Epoche XV, Weltraumgefechte, den Spionagesatelliten ab Epoche XIII sowie alle 23 Zivilisationskräfte in einem deterministischen 10-Hz-Sektor. Wie beim [kontrollierten Gefecht zu #76](faehigkeiten.md) bleibt der Weltraumsektor von den laufenden Spielständen und der Live-WebSocket-Simulation getrennt, bis Weltraumkarten, 3D-Modelle und Referenzmessungen aus der Gold Edition vorliegen. Die [Hospitalforschung zur Weltraumreparatur](hospital.md#weltraumhafen-reparatur-in-aoc) ist dagegen im AoC-Live-Katalog ab Epoche XV als Forschungsauftrag freigeschaltet und wird in Spielständen und Wiederholungen gespeichert; ihre Wirkung auf Live-Raumfahrzeuge wartet auf die Raumhafen-Integration.

Die manuelle Metallurgie in der folgenden Tabelle gilt nur im isolierten Rust-Szenario. In neuen Browserpartien greift [Metallurgie](voelker.md#metallurgie) in allen Epochen automatisch beim Bezahlen (#330).

## Profilisolation und Profilwechsel

- Im Grundprofil (`expansion = false`, EE) sind Epoche XV, alle 23 Zivilisationskräfte (`civ_power_id(false, 1..=23) == 0`), der Spionagesatellit, der Weltraumhafen, alle Raumschiffe, Roboterfarm, Orbitalstation, Meteorsturm sowie die Hospitalforschung zur Weltraumreparatur gesperrt (`Error::Profile`).
- Solange AoC-exklusive Einheiten oder Gebäude leben, lehnt Rust den Wechsel zu EE vor jeder Änderung ab. So bleiben auch Passagiere und angedockte Jäger erhalten. Beim Einsteigen endet eine laufende Bekehrung für beide Beteiligten. An Bord kann sie nicht neu beginnen.
- Ein Profilwechsel von AoC zurück auf EE (`switch_profile(false)`) begrenzt die Epoche auf höchstens 14, entfernt alle Zivilisationszuweisungen, laufenden Kräfte, Tarnungen, Brände, Logikbomben, fliegenden Raketen, Fallschirmjäger-Abwürfe, Meteorstürme, Abklingzeiten und die Weltraumreparatur-Forschung. Keine AoC-Kraft wird ins Grundspiel übertragen.

## Befehle während des Transports

Seit Revision 2 kann eine Einheit an Bord eines Raumtransporters, ein angedockter Jäger oder ein Priester im Turm weder selbstständig den Ort wechseln noch einen Angriff oder eine neue Kraft auslösen. Ein abgelehnter Befehl verändert weder Vorräte noch Energie oder Abklingzeit. Eine laufende Turmbekehrung bleibt möglich. Nach Ablauf der 80 Takte oder nach Zerstörung des Turms ist der Priester wieder frei.

Das Einsteigen eines Bürgers beendet seine laufende Stadtgründung sofort. Auch eine Landung im selben Takt nimmt den Auftrag nicht wieder auf. Die Abklingzeit für das Gründen bleibt erhalten. Ein fehlgeschlagener Einstieg lässt den Auftrag bestehen. Diese Regeln gelten im isolierten Sektor. Die Speicherformate und Regeln der freien Partien bleiben unverändert.

## Alle 23 Zivilisationskräfte

Die 23 Kräfte in [powers.rs](../crates/earth-sim/src/orbit/powers.rs) sind den ersten 23 AoC-Vorgaben aus [civilization.rs](../crates/earth-sim/src/civilization.rs) 1:1 zugeordnet (`1..=23`). Die Konzepte orientieren sich am [Erweiterungshandbuch und der Projekt-Recherche](recherche/README.md#erweiterung-abgrenzen); alle Epochengrenzen, Dauern, Abklingzeiten und Zahlenwerte sind vorläufige Szenariowerte.

| Nr. | Kraft | Epochen | Dauer | Abklingzeit | Geprüfte Wirkung und Gegenmaßnahme |
| ---: | --- | --- | ---: | ---: | --- |
| 1 | `FlamingArrows` | III–IX | 60 | 120 | Brandschaden auf Gebäude (3 TP/s); Löschen (`extinguish`) beendet Brand. |
| 2 | `SpoilsOfWar` | I–XV | 0 | 80 | Nach 3 Abschüssen freier Bürger am Zentrum; volles Bevölkerungslimit blockiert. |
| 3 | `Adaptation` | I–XV | 100 | 150 | Bekehrung eines feindlichen Zentrums gibt Vorräte und +2 Moral; Universität blockiert. |
| 4 | `PriestTower` | III–XV | 80 | 40 | Priester im Turm bekehrt bis 12 m; Turmzerstörung oder Universität bricht ab. |
| 5 | `Insurance` | V–XV | 120 | 180 | Erstattung bei Verlusten im Zeitfenster; Bekehrung oder Ablauf löst keine Zahlung aus. |
| 6 | `Pathfinding` | I–XV | 80 | 100 | +25 % Tempo für 80 Takte; Kampfschaden bricht den Schub sofort ab. |
| 7 | `JustInTime` | IX–XV | 0 | 90 | Sofortausbildung in Kaserne gegen Aufpreis (150 Nahrung); Vorratsmangel blockiert. |
| 8 | `Exploration` | I–XV | 100 | 150 | Zentrumssicht steigt von 12 auf 20 m; getarnte Feinde bleiben verborgen. |
| 9 | `Camouflage` | IV–XV | 60 | 60 | Tarnt ruhende Einheit ab 20 Ruhetakten; Spionagesatellit deckt auf, Bewegung bricht Tarnung. |
| 10 | `Crusaders` | V–X | 30 | 80 | Kavallerie bekehrt Infanterie in 30 Takten; Universitätsschutz blockiert. |
| 11 | `MilitiaCall` | IX–XV | 90 | 140 | Bürger erhalten +8 Angriff für 90 Takte; fällt exakt nach 90 Takten zurück. |
| 12 | `Palisades` | I–VI | 120 | 100 | +4 Rüstung für Turm/Zentrum; Belagerungs-/Feuerschaden umgeht den Bonus. |
| 13 | `Paratroopers` | X–XV | 20 | 160 | Flugplatz wirft 2 Soldaten auf Land ab; Flugabwehr (`AntiAir`) fängt im Flug ab. |
| 14 | `CyberNinja` | XIII–XV | 70 | 140 | Getarnter Infiltrator legt Zielgebäude 70 Takte lahm; Spionagesatellit deckt auf. |
| 15 | `Emissaries` | II–XV | 30 | 90 | Priester bleibt beim Bekehren getarnt; Spionagesatellit deckt auf, Universität blockiert. |
| 16 | `Metallurgy` | IV–XV | 0 | 50 | Tauscht bis zu 200 Gold/Eisen 1:1 am Zentrum; zerstörtes Zentrum blockiert. |
| 17 | `Fanaticism` | I–XV | 60 | 120 | Opfert 25 % aktuelle TP für +50 % Angriff; Fokusfeuer nutzt die geringeren TP aus. |
| 18 | `MissileBase` | XII–XV | 30 | 240 | Strategische Rakete auf Land oder Weltraum; Raketenabwehr (`AntiMissileBattery`) fängt ab. |
| 19 | `Expansionism` | II–XV | 40 | 180 | Bürger gründet direkt ein Zentrum auf freiem Land; Tod des Bürgers bricht ab. |
| 20 | `TownCloak` | XIII–XV | 80 | 160 | Zentrum tarnt Umgebung (10 m) gegen Energie; Spionagesatellit durchdringt Tarnung. |
| 21 | `DeepMining` | II–XV | 120 | 80 | Erhöht Bergbaugrenze von 6 auf 7 Arbeiter; nach 120 Takten Rückstellung auf 6. |
| 22 | `Conquistadors` | VII–XI | 100 | 120 | Kavalleriesicht steigt auf 16 m samt Tarnerkennung (10 m); Tod beendet Aufklärung. |
| 23 | `FreeMarket` | VIII–XV | 0 | 40 | Handel mit 95 % Ertrag am Zentrum; zerstörtes oder lahmgelegtes Zentrum blockiert. |

## Kontinuierliche Planetenkarte, Weltraumhafen und Flotte

[space.rs](../crates/earth-sim/src/orbit/space.rs) modelliert einen kontinuierlichen Sektor (`±80 m × ±60 m`, kein Bauraster) mit zwei Planeten (`Planet Alpha` bei `(-40, 0)`, `Planet Beta` bei `(+40, 0)`, jeweils Radius `24 m`), einem Binnensee auf Alpha (`Domain::Water`, Radius `6 m` bei `(-48, 0)`) und umgebendem Weltraum (`Domain::Space`).

- **Weltraumhafen (`SpaceDock`)**: Frei auf kontinuierlichen Weltkoordinaten platzierbar (`space_dock_valid`), jedoch ausschließlich in AoC ab Epoche XV und streng an der **Land-Weltraum-Grenze** (Abstand zum Planetenrand `≤ 1,25 m`, Land- und Weltraumanteil am Baukreis `2,5 m`, kein Wasser, keine Gebäudeüberlappung). Binnenland, offener Weltraum und das Land-Wasser-Ufer des Binnensees werden abgelehnt (`Error::Border`).
- **Weltraumreparatur & Hospitalforschung**: Fertige Weltraumhäfen reparieren jede Sekunde eigene beschädigte Raumfahrzeuge (Basis: 4 TP/s in 8 m). Landtruppen und feindliche Schiffe bleiben ausgeschlossen. Die Hospitalforschung `research_space_dock_repair` (nur AoC, Epoche XV, aktives Hospital, 50 Takte) steigert die Reparatur auf 8 TP/s in 11 m. Im Live-Katalog heißt derselbe Auftrag `spaceDockRepair`, kostet 250 Gold und 250 Eisen und ist nur in AoC ab Epoche XV an einem fertigen Hospital verfügbar; `space_dock_repair_*` exportiert Epoche, Preis, Dauer, Freigabe und Modellwerte an den Browser.
- **Träger und Jäger (`SpaceCarrier`, `SpaceFighter`)**: Ein Träger fasst bis zu 6 Jäger, baut sie im Hangar, startet sie in den Weltraum und ruft sie bis 6 m Abstand zurück. Angedockte Jäger bleiben für den Gegner verborgen, werden im Hangar repariert (3 TP/s) und gehen bei Zerstörung des Trägers verloren; gestartete Jäger überleben.
- **Raumtransporter (`SpaceTransport`)**: Bewegt sich ausschließlich im Weltraum, nimmt bis zu 6 Landeinheiten an der Land-Weltraum-Grenze (Abstand `≤ 6 m`) auf, hält die Passagierliste privat (`visible_to == false`), überquert den Weltraum und setzt Truppen atomar auf freiem Land des Zielplaneten ab (Hin- und Rückflug geprüft). Landungen im Weltraum, im Wasser oder auf Gebäudeflächen werden abgewiesen.
- **Verteidigung**: `SpaceTurret` (Epoche XV, Land, 14 m Reichweite) bekämpft sichtbare feindliche Raumfahrzeuge und Spionagesatelliten (18 Schaden/s) und ignoriert Landtruppen. `AntiMissileBattery` (Epoche XV, Land, 16 m Schutzschirm) fängt strategische Raketen im Flug schadensfrei ab.

## Digitalzeitalter bis Weltraumzeitalter

- **Spionagesatellit (`SpySatellite`)**: In AoC bereits ab **Epoche XIII (Digitalzeitalter)** verfügbar (in Epoche XII und in EE gesperrt). Überfliegt Land, Wasser und Weltraum, bietet 18 m Sicht und deckt getarnte Ziele (`Camouflage`, `CyberNinja`, `Emissaries`, `TownCloak`) auf. Private Laderäume und Trägerhangars bleiben geschützt.
- **Roboterfarm (`RoboticFarm`)**: In AoC ab Epoche XV auf Land platzierbar oder als Aufwertung einer normalen Farm. Erzeugt jede Sekunde 15 Nahrung ohne zugewiesene Bürger (normale Farm ohne Bürger: 0 Nahrung). Eine Logikbombe des Cyber-Ninjas pausiert die Produktion bis zum Ablauf der Störung.
- **Orbitalstation (`OrbitalStation`)**: In AoC ab Epoche XV ausschließlich im Weltraum platzierbar. Gewährt eigenen Raumfahrzeugen innerhalb von exakt `24,0 m` nicht stapelbar `+3` Moral (begrenzt auf 10), geprüft über reale Trefferberechnung mit `earth_sim::damage::Hit`. Landtruppen und Feinde erhalten keinen Bonus; bei Zerstörung entfällt die Aura sofort.
- **Meteorsturm (`MeteorStorm`)**: Prophetenkatastrophe in AoC ab Epoche XV mit Ziel im Weltraum (Reichweite 24 m, 80 Energie, Landziele abgelehnt). Verursacht vier Impulse zu je 25 Schaden im exakten Wirkungsradius von `9,0 m` auf Raumfahrzeuge (Schiffe bei `9,01 m` und Landtruppen bleiben unversehrt) und läuft auch nach dem Tod des Propheten weiter.

## Reproduzierbare Tests und Messergebnisse

Am 29.12.2026 wurden alle nativen Rust-Tests sowie der Schritt-für-Schritt-Vergleich zwischen nativem Rust und WebAssembly in Chromium 161.0.8219.4 geprüft:

```sh
cargo test --locked -p earth-sim --test orbit
cargo run --locked --release -p earth-sim --example orbit
node tools/check-orbit.mjs
node --test tests/civilizations.test.js
```

- **Native Rust-Suite** (`crates/earth-sim/tests/orbit.rs`): 18 Tests decken alle 23 Zivilisationskräfte (Aktivierung, Epochengrenzen, Dauer, Abklingzeit, Gegenmaßnahme, Profilwechsel), Weltraumhafen-Platzierung und Hospitalreparatur, Träger/Jäger/Transporter/Verteidigung, Spionagesatellit ab Epoche XIII, Roboterfarm, Orbitalstation, Meteorsturm sowie Determinismus nach Zustandsklon ab.
- **Native-vs-WASM-Vergleich** (`tools/check-orbit.mjs`, Chromium 161.0.8219.4). Vier Szenarien prüfen den Profilwechsel im Digitalzeitalter, Raumfahrt in Epoche XV, Transportbefehle und die Unterbrechung der Hospitalforschung. Jedes Szenario vergleicht die acht Messwerte aller 121 Zustände mit dem nativen Rust-Lauf. Zusätzlich prüfte Chromium die exportierten Kernel-Funktionen `orbit_version`, `civ_power_id`, Epochen-/Dauerwerte aller 23 Kräfte sowie `space_dock_valid` und die neuen Funktionen `space_dock_repair_epoch`, `space_dock_repair_cost`, `space_dock_repair_ticks`, `space_dock_repair_enabled`, `space_dock_repair_rate` und `space_dock_repair_radius` in `web/earth_sim.wasm`.
- **Live-Katalog** (`tests/medicine.test.js`, `tests/ward-restart.mjs`, `tests/space-hospital.mjs`): Der Kauf von `spaceDockRepair` in AoC Epoche XV, die Ablehnung in EE und vor Epoche XV, gefälschte Spielstände, Laden/Replay, ein Serverneustart während der Forschung und die Browserbedienung auf Deutsch und Englisch sind geprüft. Der Browsertest prüft 50 Takte, 250 Gold und 250 Eisen sowie die Anzeige „+8 TP/s · 11 m“ nach dem Neuladen.

### Profilwechsel während laufender Aktionen

Am 30.12.2026 ergänzt der [native Test](../crates/earth-sim/tests/orbit.rs) zwei Fälle. Die Suite umfasst damit elf Tests. Ein Kontrolllauf ohne Profilwechsel führt die Aktionen jeweils im folgenden Schritt aus.

- Bei Schritt 39 stehen Stadtgründung und Fallschirmabwurf verschiedener Spieler unmittelbar vor dem Abschluss. Der Wechsel zu EE stellt denselben Zustand wie im Vergleichslauf ohne beide Aufträge her. Nach der Rückkehr zu AoC erfordern beide Aufträge eine erneute Zivilisationswahl und können dann sofort beginnen.
- Bei Schritt 29 unterbricht der Wechsel die getarnte Bekehrung. Nach sofortiger Rückkehr zu AoC bleibt der Soldat weitere 120 Takte beim ursprünglichen Besitzer. Die Tarnung endet und die Bergleute werden von sieben auf sechs begrenzt.
- Ein lebender Träger mit angedocktem Jäger verhindert den Wechsel. Der gesamte Sektor einschließlich der sieben Bergleute und der laufenden Kraft bleibt bei Ablehnung unverändert.

Der [Chromium-Test](../tools/check-orbit.mjs) prüft für alle 23 Vorgaben das genaue Epochenfenster, die Dauer und die Abklingzeit aus der obigen Tabelle für Szenarioversion 1. Im EE-Profil müssen alle fünf Ausgaben einschließlich der Kraft-ID null sein. Dieser Test prüft den isolierten Rust-Kern und seine WASM-Schnittstelle.

## Quellen und offene Abweichungen zur Referenz

Die [berittene Aufklärung im Freispiel](voelker.md#berittene-aufklärung) nutzt die vier belegten Reitertypen der Epochen VII–IX. Die Szenariowerte aus Zeile 22 der Tabelle gelten nur im isolierten Versuch.

- **Quellen**: [Erweiterungshandbuch Spiegel (`A`)](https://manualmachine.com/gamespc/empireearththeartofconquest/1118660-user-manual/), [MobyGames (`M`)](https://www.mobygames.com/game/8037/empire-earth-the-art-of-conquest/), [Projekt-Recherche](recherche/README.md#erweiterung-abgrenzen), [Spielumfang und Prüfplan](recherche/spielumfang.md) sowie der lokale Abgleich aus [#83](https://github.com/flathack/Dawn-to-Orbit/issues/83) und [#162](https://github.com/flathack/Dawn-to-Orbit/issues/162).
- **Vorläufige Zahlenwerte**: Alle Rohstoffpreise, Trefferpunkte, Wirkungsradien, Dauern, Abklingzeiten, Moralboni (`+3`), Schadenswerte und die 1:1-Zuordnung der 23 Kräfte zu den eigenen AoC-Vorgaben sind vorläufige Szenariowerte. Kontrollierte Vergleichspartien mit der lokalen Gold Edition stehen aus.
- **Hospitalforschung „Space Dock Repair“**: Der lokale Abgleich bestätigt in AoC Epoche XV einen zusätzlichen Hospital-Eintrag mit Zielgebiet `Space Dock Repair`. Im Live-Katalog ist die Stufe mit den Kosten des lokalen Eintrags 1383 freigeschaltet (250 Gold, 250 Eisen, 50 Takte; Wirkung 8 TP/s in 11 m statt 4 TP/s in 8 m). Die tatsächliche Dauer und die Wirkung auf Raumfahrzeuge sind noch gegen die Gold Edition zu messen.
- **Live-Integration**: 3D-Weltraumkarten, Modelle, Netzwerkprotokoll, Raumhäfen und Raumflotten für Epoche XV bleiben offen. In freien Partien sind [Metallurgie](voelker.md#metallurgie), [Fortgeschrittener Bergbau](voelker.md#fortgeschrittener-bergbau), [Expansionismus](voelker.md#expansionismus), [Erkundung](voelker.md#erkundung) und [Versicherung](voelker.md#versicherung) verfügbar.


### Vergleich der Transportbefehle in Revision 2

Am 30.12.2026 bestanden 15 native Sektortests. Der [Chromium-Vergleich](../tools/check-orbit.mjs) prüfte die acht Messwerte je Takt für drei Szenarien mit jeweils 121 Zuständen in nativem Rust und WebAssembly (Chromium 161.0.8219.4). Alle Werte stimmten überein.

Im dritten Szenario steigen Bürger und Prophet in Takt 39 ein. Der Gegner verliert die Sicht auf beide. Trotz eines Befehls zum Meteorsturm bleiben die 100 Energie erhalten. In Takt 40 entsteht kein Stadtzentrum. Nach der Landung in Takt 45 sind beide wieder sichtbar und der Prophet kann für 80 Energie den Sturm auslösen. Die Zielkorvette verliert in den Takten 55, 65, 75 und 85 jeweils 25 TP. Die Abklingzeit endet in Takt 85. Das sind Projektwerte ohne Messung in der Gold Edition.

### Hospitalforschung in Revision 3

Die Forschung zur Weltraumreparatur ist im isolierten Sektor an ein bestimmtes Hospital gebunden. Der Auftrag nennt nur den Spieler. Deshalb wählt der Kern das erste aktive eigene Hospital in der Reihenfolge der Einheiten. Die Logikbombe des Cyber-Ninjas pausiert den Fortschritt dort. Ein zweites Hospital übernimmt den Auftrag nicht. Die Zerstörung des beauftragten Gebäudes beendet das Projekt sofort. Ein Neubau am gleichen Ort benötigt einen neuen Auftrag für 250 Gold und 250 Eisen. Ein Wechsel zu EE verwirft den Fortschritt ebenfalls.

Das [vierte Szenario](../crates/earth-sim/examples/orbit.rs) startet beide Forschungsaufträge in Takt 0. Die beschädigten Korvetten stehen je 9,5 m vom eigenen Hafen entfernt. Dort wirkt erst die erforschte Reichweite von 11 m.

| Eingriff nach Takt 49 | Abschluss | Erste Reparatur | Verbleibendes Gold |
|---|---:|---:|---:|
| Erstes Hospital bis einschließlich Takt 118 gesperrt, zweites Hospital aktiv | 119 | 120 | 1.750 |
| Hospital zerstört, sofort neu gebaut und Forschung erneut bezahlt | 99 | 100 | 1.500 |

Am 30.12.2026 stimmten alle 484 Zustände der vier Szenarien in Chromium 161.0.8219.4 und nativem Rust überein. Diese Regeln gelten für das Sektormodell. Die Messung im Original und die Anbindung der Raumflotten an freie Partien stehen aus.
