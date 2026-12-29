# Zivilisationen

## Einzelspieler

Im Spielmenü unter „Zivilisationen im Einzelspieler“ entweder „Vorgaben“ oder „Eigene Entwürfe“ wählen. „Ich“ und „Computer“ öffnen denselben Editor mit getrennten Auswahlen. Erst nach beiden Bestätigungen ist der Start möglich. Ein Wechsel des Regelwerks oder Modus setzt beide zurück. Gespeicherte Entwürfe bleiben verfügbar. „Ohne Boni“ ist die Voreinstellung.

Der Browser übergibt die beiden Auswahlen beim ersten Beitritt als `soloChoices` in der Reihenfolge Mensch, Computer. Bis zur Bestätigung durch den Server liegen sie im Sitzungsspeicher des Tabs. Der Rust-Kern prüft beide Plätze mit `civ_duel_mode`. Der Server wendet die Boni vor der ersten Replay-Aufzeichnung an. Beim Wiederbeitritt gelten die ursprünglichen Werte. Szenarien und Mehrspielerräume akzeptieren dieses Feld nicht.

## Teamspiel

Beim Erstellen eines Raums „Vor dem Start Teams und Plätze festlegen“ markieren. Standard bleibt „Ohne Boni“. „Vorgaben“ bietet 21 feste Kombinationen für EE und 23 für AoC. Unter „Eigene Entwürfe“ kann jeder Spieler bis zu 100 Punkte ausgeben. Die drei Speicherplätze pro Profil bleiben im jeweiligen Browser. Ein ungültiger Speicherplatz lässt die aktuelle Auswahl unverändert.

![Eigener Entwurf mit 100 Punkten und Kosten für das Abwählen](bilder/zivilisationen.jpg)

Erst „Übernehmen“ schickt die Wahl an den Server. Andere Spieler erfahren nur, ob schon gewählt wurde. Der Gastgeber sieht und bearbeitet auch seine Computerplätze. Beobachter haben keine Wahl. Alle aktiven Plätze brauchen eine gültige Auswahl. Änderungen heben die Bereitschaft auf, ein Rollenwechsel löscht die Wahl des betroffenen Platzes. Mehrspielerräume mit direktem Einstieg verwenden weiter die bisherigen Regeln.

## Punktwerte und Wirkung

| Gruppe | Bonus | Grundpreis | Änderung |
| --- | --- | ---: | ---: |
| Wirtschaft | Jagd und Sammeln | 11 | +20 % |
| | Holz | 13 | +15 % |
| | Stein | 9 | +20 % |
| | Gold | 11 | +15 % |
| | Eisen | 11 | +15 % |
| | Felder | 9 | +20 % |
| Bürger und Fischerboote | Angriff nur für Bürger | 1 | +30 % |
| | Ausbildungszeit | 20 | −10 % |
| | Ausbildungskosten | 25 | −20 % |
| | Lebenspunkte | 3 | +30 % |
| Allgemein | Bevölkerungsanteil | 9 | +15 % |

Jedes Paar innerhalb der Wirtschaft kostet zusätzlich sechs Punkte, innerhalb der zweiten Gruppe zwei. Bei zwei Wirtschaftsboni gibt das Entfernen von Holz 13 + 6 = 19 Punkte zurück. Die Reihenfolge spielt keine Rolle. Der Editor zeigt die tatsächliche Differenz. Der Server prüft die Nachricht `civilization` mit Platz und `choice` aus Version 1, Profil, Vorgabenummer (0 für eigene Entwürfe) und Bitmaske in Tabellenreihenfolge. Er berechnet Preise mit dem Rust-Kern neu. Startzustand, laufende Aufträge samt Rückerstattungen und Replay werden beim Laden geprüft.

## Messung und Grenzen

Die Vorgabe 3 beider Profile senkt die Bürgerkosten von 50 auf 40 Nahrung und die Ausbildungsdauer von 56 auf 50 Takte. Ein Fischerboot kostet 40 statt 50 Holz, braucht 54 statt 60 Takte und erhält 156 statt 120 TP. Forschung wirkt zuerst. Mit Bürgerkampf I steigen 75 TP auf 98 und 8 Angriff auf 10. Das ergibt 30 Schaden gegen einen Bürger im Test. Der Holzaufwand sinkt mit der Handaxt von 2000 auf 1700 und mit zusätzlichem Holzbonus auf 1478. Der Bevölkerungsbonus erhöht den abgerundeten Platzanteil vor der Hygiene. Aus 200 werden 230 und mit später Hygiene 245 in EE bzw. 250 in AoC.

```sh
npm ci
npm run build:kernel
cargo test --locked -p earth-sim --lib civilization
cargo build --locked -p earth-server --bin earth-web
EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/civilizations.test.js
docker compose up --wait --build -d
GPU=1 node tests/civilizations.mjs
GPU=1 node tests/solo-civ.mjs
```

Der Test prüft 2048 Masken, davon 1343 zulässige, 44 verschiedene Vorgaben, einen Neustart vor dem Spiel und die Replay-Prüfsumme nach 432 Takten. Chromium 161 unter Linux mit Vulkan, RTX 4090 und Ryzen 9 9900X3D, zwei Browserkontexte bei 1280 × 800. Nach dem Neuladen zeigten EE auf Deutsch und AoC auf Englisch je 7/230, 85 TP und 60,0 Bilder/s über 60 Bildintervalle. Der Dialog passte auch bei 390 × 844 in die Breite. Bilder liegen nach dem Lauf in `build/civilizations/`. Ohne GPU-Option läuft der Test mit SwiftShader.

Das [Handbuch, S. 31–32](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=33) beschreibt die Spielmodi, [Kapitel XIV](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=180) die Kategorien und Rückgabe. Die Zahlen orientieren sich am [Prima-Strategiehandbuch, Custom Civilizations, S. 165–168](https://www.scribd.com/document/488677547/Empire-Earth-Empire-Earth-the-Art-of-Conquest-Prima-Official-EGuide). Die Anzahl folgt [#15](https://github.com/flathack/Earth-Empire/issues/15). Namen, Zusammenstellungen und lokale Speicherplätze im Raum sind eigene Entscheidungen. Andere Einheitengruppen und Live-Spezialkräfte fehlen. Die 23 AoC-Zivilisationskräfte samt Profilisolation gegen EE sind im [deterministischen Erweiterungsmodell](weltraum.md) geprüft. Für die Kombination mit Forschung, Rundung und die historischen Vorgaben steht der Vergleich mit Gold-Edition-Partien noch aus.
