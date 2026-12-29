# Tempel, Priester und Propheten

Ab der Vorzeit können Bürger in beiden Profilen einen Tempel frei bauen. Das achteckige Gebäude mit Säulen, glasiertem Dach und Teambannern belegt einen Baukreis von 2 m. Ein ausgewählter Tempel zeigt seinen Schutzradius, eine ausgewählte Einheit ihre Reichweite. Priester tragen hellen Stoff, Propheten Violett.

![Tempel mit Schutzkreis und den ersten beiden Forschungen](bilder/tempel.jpg)

- **Priester** auswählen und einen sichtbaren Gegner in Reichweite rechts anklicken. Nach drei Sekunden wechselt ein geeigneter Soldat die Seite. Verlust von Sicht oder Reichweite, Universitätsschutz, Tod, Bewegung, Stopp oder fehlende freie Plätze unterbrechen die Bekehrung. Der neue Besitzer braucht Platz einschließlich aller reservierten Einheiten.
- **Propheten** auswählen, Sturm oder Erdbeben anklicken und einen Punkt in Reichweite wählen. Sturm kostet 40 Energie und trifft viermal für je 6 TP in 5 m. Erdbeben kostet 70 Energie und trifft dreimal für je 12 TP in 7 m. Der erste Impuls folgt nach einer Sekunde. Eine Unterbrechung davor verbraucht die reservierte Energie. Ein ausgelöstes Gebiet bleibt nach dem Tod des Propheten bestehen. Eigene und verbündete Ziele bleiben verschont. Jedes fertige eigene Tempelgebäude schützt gegen beide Katastrophen.

![Prophet nach dem ersten Impuls mit Reichweite, Energievorrat und Erholung](bilder/sturm.jpg)

## Ziele und Wartezeit

Der goldene Kreis um einen ausgewählten Propheten zeigt die Reichweite bis zum Mittelpunkt des Ziels. Wähle **Sturm** oder **Erdbeben**. Der zweite Kreis folgt dem Mauszeiger und zeigt den Wirkungsradius. Türkis bedeutet, dass der Mittelpunkt erreichbar ist. Orange markiert ein ungültiges Ziel. Die Farbe berücksichtigt ausschließlich Entfernung und Kartengrenze. Sie verrät keine verdeckten Einheiten oder Schutzgebiete. Ein ungültiger Klick lässt die Zielwahl offen. Mit **Esc** kannst du sie vor dem Auslösen ohne Energieverlust abbrechen.

Die Befehlshilfe nennt fehlende Energie und die Zeit bis zur nächsten möglichen Aktivierung in Spielsekunden. Erholung und Regeneration laufen gleichzeitig. Der Rust-Kern berücksichtigt den nächsten vollen Sekundenwechsel der Partie sowie die aktuelle Forschungsstufe. Bei einer neuen Forschung oder einem anderen Auftrag aktualisiert sich die Prognose. Der Server prüft beim Auslösen Reichweite, Erholung und Energie erneut.

![Erdbeben vor der Auslösung mit Reichweite und Wirkungsradius](bilder/steuerung/erdbeben.jpg)

![Restzeit bis zum nächsten Sturm und fehlende Energie nach dem Erdbeben](bilder/steuerung/energie.jpg)

## Stand der Spielregeln

Die lokalen Tabellen beider Profile bestätigen die Bauwerte und die Ausbildung im Tempel. Ein Simulationstakt entspricht bei diesen Aufträgen 500 Rohzeiteinheiten. Die [Rust-Preise](../crates/earth-sim/src/faith.rs) der 28 gemeinsamen Forschungsstufen verwenden Nahrung und Gold. Jede Stufe benötigt 30 Takte. Für die Steigerungen von TP, Tempo und Reichweite der Einheiten sowie das [kontrollierte Gefecht](faehigkeiten.md) fehlen Vergleichspartien.

| Auftrag | Kosten | Takte | Grund-TP |
|---|---|---:|---:|
| Tempel | 225 Holz, 50 Stein | 200 | 1.000 |
| Priester | 50 Nahrung, 125 Gold | 90 | 100 |
| Prophet | 200 Nahrung, 200 Gold | 100 | 150 |

| Wirkung | Epochen | Startwert und Änderung |
|---|---|---|
| Propheten-TP | I, V, VIII, XV (AoC) | 150, je +15 |
| Prophetentempo | I, IV, VII | 3 m/s, je +0,2 m/s |
| Aktionsradius | II, V, VII | 16 m, je +2 m |
| Tempelschutz | II, IV, VI, IX | 8 m, je +1 m |
| Priester-TP | II, VI, IX, XII, XV (AoC) | 100, je +10 |
| Priestertempo | III, VI, X, XIII | 3,2 m/s, je +0,2 m/s |
| Bekehrungsreichweite | III, V, VIII, XI | 8 m, je +1 m |
| Priester als Ziel | VII | Unabhängige Freigabe |
| Gebäude als Ziel | VIII | Unabhängige Freigabe |
| Erholung des Priesters | XIV | 6 auf 4 Sekunden |

Alle Stufen aus früheren Epochen gelten bei spätem Start. Aktuelle und neue Einheiten verwenden die gleichen Verbesserungen. Bei geänderten maximalen TP bleibt die Lebensfraktion aufgerundet erhalten. Propheten regenerieren alle zehn Takte zwei Energie bis 100. Mit Standhaftigkeit 4 steigt die Rate auf drei. Eine Universität der Zielseite schützt vor Bekehrung. Die Gebäudefreigabe gilt im Szenario für fertige Kasernen, Bogenschießplätze, Wohnhäuser, Universitäten, Hospitäler und Tempel. Laufende Aufträge und Sammelpunkte des alten Besitzers werden entfernt. Zentren, Baustellen, Wirtschaftsgebäude und Schiffe bleiben ausgenommen. Priester und Propheten können derzeit keine Transportboote nutzen.

[Der Rust-Kern](../crates/earth-sim/src/faith.rs) prüft Stufen, Berechtigungen, Reichweiten, Erholung, Energie und Schadensimpulse. Der Host löst Bekehrungen in stabiler Einheitenreihenfolge nach Bewegung und Produktion auf. Neue Spiele tragen in EE `faith: 1` und in AoC `faith: 2`. Bestehende Spiele ohne das Feld behalten ihren bisherigen Forschungsstand. Der Server prüft Ziele gegen die Sicht und gibt Energie, Aufträge und Abklingzeit nur an den Besitzer aus.

## Reproduktion

- `npm run build:kernel` und `node --test tests/faith.test.js` prüfen alle 58 Käufe über beide Profile jeweils mit Laden kurz vor Abschluss und Replay. Weitere Fälle decken beide unabhängigen Freigaben, laufende Aufträge, Unterbrechungen, Schutz und Spätstarts ab.
- `cargo build --locked -p earth-server --bin earth-web` und `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` prüfen das Speichern und Wiederaufnehmen einer laufenden Forschung samt Replay nach einem Prozessneustart.
- Nach `docker compose up --wait --build -d` prüft `GPU=1 node tests/temple.mjs` die Bedienung auf Deutsch und Englisch. Am 29.12.2026 bestätigten beide Profile die Ausbildung, den Anstieg von 150 auf 165 TP, die erneute Verbindung, das Abweisen eines zu weit entfernten Ziels, Esc, Sturm und das anschließende Erdbeben. Auf Linux mit Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151 und Vulkan zeigte der Spielzähler bei 1280 × 800 während des Erdbebens 27 FPS in EE und 54 FPS in AoC. Das sind Momentaufnahmen. Die zusätzlich protokollierten Browser-Bildcallbacks messen die Taktung des Browsers.
- Der Rust-Test `invocation_wait_matches_tick_by_tick_regeneration` vergleicht 12.120 Kombinationen aus Energie, Regeneration, Zeitpunkt, Erholungsdauer und Fähigkeit mit der schrittweisen Simulation. In beiden Profilen prüft `tests/faith.test.js` zusätzlich den tatsächlichen Serverbefehl in jedem Takt bis zur Freigabe.
- `GPU=1 node tests/conversion.mjs` führt pro Profil zwei getrennte Browserplätze über den Docker-Server zusammen. Ein Späher hält die Sicht nach der Bekehrung. Beide Clients meldeten den Besitzerwechsel in EE in Takt 336 und in AoC in Takt 337. Der Soldat behielt seine 85 TP. Die Prüfung vergleicht den Wechsel auf beiden Clients mit dem erwarteten Abschlusstakt und kontrolliert Kennung, Besitzer, Lebenspunkte und private Befehle.
- `node tools/check-progression.mjs --local` und `node tools/check-research.mjs` prüfen mit privaten Exporten 28 gemeinsame Stufen, 18 direkte Freischaltungen, vier Schutzradien, Preise, Zeiten, Bau und Ausbildung. Die Freigaben zur Bekehrung von Priestern und Gebäuden sind voneinander unabhängig.

## Erweiterung und offene Abweichungen

Neue AoC-Partien verwenden Tempelversion 2. Epoche XV ergänzt zwei Stufen mit jeweils 30 Takten. Die lokalen Tabellen bestätigen Kosten, Dauer, Vorgänger und Wirkungsziele. Der Prüfer zählt in AoC 30 Stufen und 20 direkte Freischaltungen. EE und ältere AoC-Spielstände mit Version 1 behalten 28 Tempelstufen. Auch in Warteschlangen und Wiederholungen sind die beiden Erweiterungen dort unzulässig.

| Vorgänger | Forschung | Gold | Vorläufige Wirkung |
| --- | --- | ---: | --- |
| Priester-TP IV | Priester-TP V | 125 | 140 → 150 TP |
| Propheten-TP III | Propheten-TP IV | 100 | 195 → 210 TP, 3 statt 2 Energie pro Sekunde |

Verletzte behalten ihren relativen Gesundheitszustand. Neue Einheiten übernehmen die maximale Gesundheit. Die TP setzen die bisherigen Schritte fort. Der zusätzliche Aufladungswert wird einmal pro zehn Takte angewendet. Kontrollierte Vergleichspartien zur Berechnung und zum Zeitintervall sowie die Integration von Gesandten und Priestertürmen bleiben unter [#162](https://github.com/flathack/Earth-Empire/issues/162) offen.

`GPU=1 node tests/space-temple.mjs` prüft beide Käufe und die Wiederverbindung auf Deutsch und Englisch gegen Docker. `tests/ward-restart.mjs` unterbricht jeden Auftrag mit einem Serverneustart.
