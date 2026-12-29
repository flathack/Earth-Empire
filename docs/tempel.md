# Tempel, Priester und Propheten

Ab der Vorzeit können Bürger in beiden Profilen einen Tempel frei bauen. Das achteckige Gebäude mit Säulen, glasiertem Dach und Teambannern belegt einen Baukreis von 2 m. Ein ausgewählter Tempel zeigt seinen Schutzradius, eine ausgewählte Einheit ihre Reichweite. Priester tragen hellen Stoff, Propheten Violett.

![Tempel mit Schutzkreis und den ersten beiden Forschungen](bilder/tempel.jpg)

- **Priester** auswählen und einen sichtbaren Gegner in Reichweite rechts anklicken. Nach drei Sekunden wechselt ein geeigneter Soldat die Seite. Verlust von Sicht oder Reichweite, Universitätsschutz, Tod, Bewegung, Stopp oder fehlende freie Plätze unterbrechen die Bekehrung. Der neue Besitzer braucht Platz einschließlich aller reservierten Einheiten.
- **Propheten** auswählen, Sturm oder Erdbeben anklicken und einen Punkt in Reichweite wählen. Sturm kostet 40 Energie und trifft viermal für je 6 TP in 5 m. Erdbeben kostet 70 Energie und trifft dreimal für je 12 TP in 7 m. Der erste Impuls folgt nach einer Sekunde. Eine Unterbrechung davor verbraucht die reservierte Energie. Ein ausgelöstes Gebiet bleibt nach dem Tod des Propheten bestehen. Eigene und verbündete Ziele bleiben verschont. Jedes fertige eigene Tempelgebäude schützt gegen beide Katastrophen.

![Prophet nach dem ersten Impuls mit Reichweite, Energievorrat und Erholung](bilder/sturm.jpg)

## Stand der Spielregeln

Die [Epochen und Wirkungsziele](recherche/forschung.md) stammen aus der veröffentlichten Matrix. Das [kontrollierte Gefecht](faehigkeiten.md) liefert Ausgangswerte für Fähigkeiten. Die Preise, Zeiten, Einheitenwerte, Steigerungen und über das Grundspiel hinausgehenden Annahmen bleiben vorläufig. Der Tempel kostet 125 Holz und 75 Stein bei 90 Arbeitstakten und 850 Grund-TP. Der Priester kostet 75 Nahrung und 50 Gold bei 60 Takten, der Prophet 100 Nahrung und 100 Gold bei 80 Takten. Beide brauchen je einen Platz. Je Forschungsstufe sind 60 Takte vorgesehen, 50 Holz und 25 Gold zuzüglich je 25 Holz und Gold pro Stufennummer.

| Wirkung | Epochen | Startwert und Änderung |
|---|---|---|
| Propheten-TP | I, V, VIII | 80, je +15 |
| Prophetentempo | I, IV, VII | 3 m/s, je +0,2 m/s |
| Aktionsradius | II, V, VII | 16 m, je +2 m |
| Tempelschutz | II, IV, VI, IX | 8 m, je +1 m |
| Priester-TP | II, VI, IX, XII | 65, je +10 |
| Priestertempo | III, VI, X, XIII | 3,2 m/s, je +0,2 m/s |
| Bekehrungsreichweite | III, V, VIII, XI | 8 m, je +1 m |
| Priester als Ziel | VII | Unabhängige Freigabe |
| Gebäude als Ziel | VIII | Unabhängige Freigabe |
| Erholung des Priesters | XIV | 6 auf 4 Sekunden |

Alle Stufen aus früheren Epochen gelten bei spätem Start. Aktuelle und neue Einheiten verwenden die gleichen Verbesserungen. Bei geänderten maximalen TP bleibt die Lebensfraktion aufgerundet erhalten. Propheten regenerieren alle zehn Takte zwei Energie bis 100. Eine Universität der Zielseite schützt vor Bekehrung. Die Gebäudefreigabe gilt im Szenario für fertige Kasernen, Bogenschießplätze, Wohnhäuser, Universitäten, Hospitäler und Tempel. Laufende Aufträge und Sammelpunkte des alten Besitzers werden entfernt. Zentren, Baustellen, Wirtschaftsgebäude und Schiffe bleiben ausgenommen. Priester und Propheten können derzeit keine Transportboote nutzen.

[Der Rust-Kern](../crates/earth-sim/src/faith.rs) prüft Stufen, Berechtigungen, Reichweiten, Erholung, Energie und Schadensimpulse. Der Host löst Bekehrungen in stabiler Einheitenreihenfolge nach Bewegung und Produktion auf. Neue Spiele tragen `faith: 1`. Bestehende Spiele ohne das Feld behalten ihren bisherigen Forschungsstand. Der Server prüft Ziele gegen die Sicht und gibt Energie, Aufträge und Abklingzeit nur an den Besitzer aus.

## Reproduktion

- `npm run build:kernel` und `node --test tests/faith.test.js` prüfen alle 56 Käufe über beide Profile jeweils mit Laden kurz vor Abschluss und Replay. Weitere Fälle decken beide unabhängigen Freigaben, laufende Aufträge, Unterbrechungen, Schutz und Spätstarts ab.
- `cargo build --locked -p earth-server --bin earth-web` und `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` prüfen das Speichern und Wiederaufnehmen einer laufenden Forschung samt Replay nach einem Prozessneustart.
- Nach `docker compose up --wait --build -d` prüft `GPU=1 node tests/temple.mjs` die Bedienung auf Deutsch und Englisch. Der erste Prophet stieg von 80 auf 95 TP. Nach Neuladen und vier Sturmimpulsen verblieben 68 Energie. Auf Linux mit Ryzen 9 9900X3D, RTX 4090, Chromium 161 und Vulkan erreichten beide Startdörfer bei 1280 × 800 über je 90 Bildintervalle 60 Bilder/s.
- `GPU=1 node tests/conversion.mjs` führt pro Profil zwei getrennte Browserplätze über den Docker-Server zusammen. Ein Späher hält die Sicht nach der Bekehrung. Beim EE-Lauf meldeten beide Seiten den Wechsel in Takt 195, bei AoC in Takt 192. Das entsprach jeweils dem aus dem laufenden Auftrag berechneten Abschlusstakt. Der Soldat behielt seine Kennung und alle 85 TP. Die absoluten Taktnummern hängen vom Verbindungsaufbau ab.
- `node tools/check-progression.mjs` findet alle 28 Stufen. Mit privaten Exporten prüfen `node tools/check-progression.mjs --local` und `node tools/check-research.mjs` zusätzlich Ziele und Freischaltungen. Die zweite Prüfung zählt übereinstimmende Preise mit Dauer, Schutzradien und Gebäudewerte. Hier standen nur die öffentliche Matrix und künstliche Prüfdaten zur Verfügung. Originalkennungen, Kosten, Sonderfälle der Erweiterung und Wirkungen in Referenzpartien bleiben zu prüfen.
