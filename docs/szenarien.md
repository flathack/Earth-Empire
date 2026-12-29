# Szenarien und Kampagnen

Im Raumdialog führt „Szenarioeditor und Kampagnen“ zu [/editor.html](http://127.0.0.1:8080/editor.html). Das Beispiel enthält zwei eigene Missionen. „Spielen“ speichert und startet das gewählte freigeschaltete Kapitel als Einzelpartie gegen den Computer. Die Furt am Südufer ist das erste Ziel. Die Kamera schwenkt zum goldenen Kreis. Den Soldaten links davon markieren und mit einem Rechtsklick in den Kreis schicken. Im zweiten Kapitel im Stadtzentrum einen Bürger ausbilden. Für jedes Kapitel bleiben drei Spielminuten.

![Kapitel, Spieler, Landschaft und freie Platzierung](bilder/szenarioeditor.jpg)

## Einen Entwurf anlegen

1. Unter „Start“ Titel, Ziel, Profil, Epoche, Gelände, Spielernamen und Vorräte wählen. Flusswacht und die sieben generierten Landschaften mit je sechs Größen stehen zur Verfügung. Startlager, Ufer und Bodenschätze folgen dem Startwert des Generators.
2. Über der Karte ein Werkzeug wählen und auf die Position klicken. Gebiete sind Kreise. Bürger und Soldaten haben einen Besitzer, Vorkommen sind neutral. Unter „Gebiete“ und „Objekte“ lassen sich X und Z in Metern ändern. Die Anzeige am Zeiger rundet auf zwei Stellen, die Simulation verwendet die vollständigen Koordinaten.
3. Unter „Regeln“ eine Bedingung, den frühesten Takt und einen Effekt wählen. Ein Kapitel braucht mindestens einen Sieg. Die Reihenfolge der Liste entscheidet bei gleichzeitigem Sieg und Verlust. Umbenennen eines Gebiets nimmt die Verweise mit. Beim Löschen müssen die betroffenen Regeln angepasst werden.
4. Über „+ Kapitel“ einen Nachfolger anfügen. Alle Kapitel sind bearbeitbar. Ein Sieg öffnet das jeweils nächste zum Spielen. „Neustart“ beginnt mit einem neuen Raum und leeren Zählern. „Fortsetzen“ führt in den zuletzt gestarteten Raum zurück.
5. „Speichern“ behält eine Kampagne in diesem Browser. Änderungen am Inhalt setzen die Freischaltung auf Kapitel 1 zurück. Vor einem Wechsel über „Exportieren“ eine JSON-Datei sichern. Der Import prüft alle Kapitel, bevor er den geöffneten Entwurf ersetzt. Raumzugang und Fortschritt gehören nicht zur Exportdatei.

## Ablauf und Grenzen

Der [Rust-Kern](../crates/earth-sim/src/scenario.rs) prüft dieselbe Kapitelstruktur im Editor, am WebSocket-Eingang und im Spielprozess. Die Kampagne in Version 1 enthält ein bis zwölf Kapitel in fester Reihenfolge. Zum Server geht nur das gespielte Kapitel in `join.scenario` mit eigener Versionsnummer 1. Es darf kompakt höchstens 6144 UTF-8-Bytes mit 16 Gebieten, 32 zusätzlichen Objekten und 24 Regeln umfassen. Andere Spielmodi lehnen Szenarien ab. Der Server übernimmt Spieler, Vorräte und Kartenwahl aus dem geprüften Kapitel. Zum Spielclient gelangen der Auftrag, die Namen und die letzte Nachricht und Kameraposition. Das Skript bleibt im Spielstand und im Replay.

Zehn Takte entsprechen einer Spielsekunde. Alle Bedingungen eines Takts sehen denselben Zustand nach Bewegung und Produktion. Sie prüfen Uhrzeit, Eintritt eigener Einheiten, Abwesenheit gegnerischer Einheiten, Holz, Nahrung, Bürger oder fertige Wohnhäuser. Verstärkungen, Angriffe durch neue gegnerische Soldaten, Vorräte, Nachrichten, Kamerafahrten, Sieg und Niederlage werden der Reihe nach ausgelöst. Eine gesperrte Position oder fehlende Bevölkerung verzögert das Erscheinen von Soldaten. Die Regel zählt erst bei Erfolg. Wiederholungen warten mindestens zehn Takte seit der letzten erfolgreichen Auslösung. Der erste abschließende Effekt beendet die Partie. Ansonsten bleibt der normale Eroberungssieg möglich.

Die Kapitel sind eigene Entwürfe. Der Editor arbeitet mit den Landschaftsgeneratoren, ohne freie Höhenmalerei oder Import historischer Szenariodateien. Er bietet zwei feste Seiten, lineare Übergänge und lokale Freischaltungen. Das Bearbeitungsfenster ist deutsch. Die Prüfung erkennt fehlerhafte Verweise und ungültige Startpositionen. Ob eine Mission lösbar ist, muss der Autor im Spiel prüfen.

## Nachstellen

```sh
npm ci
npm run build:kernel
cargo test --locked -p earth-sim --lib scenario
cargo build --locked -p earth-server --bin earth-web
EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/scenarios.test.js
docker compose up --wait --build -d
GPU=1 node tests/scenarios.mjs
```

Der Simulationstest erzeugt alle 42 Varianten. In EE und AoC spielt er beide Kapitel mit Befehlen und vergleicht den Endzustand mit dem Replay. Ohne Befehl endet jedes Beispiel in Takt 1800 mit einer Niederlage. Ein weiterer Lauf prüft die zweite Lieferung nach einem Serverneustart. Der Browsertest schreibt seine Bilder nach `build/scenarios/`.

Unter Linux auf Ryzen 9 9900X3D und GeForce RTX 4090 mit Chromium 161.0.8219.4 und Vulkan bei 1280 × 800 liefen Import, Ablehnung eines fehlenden Gebiets und der vollständige Wechsel zur zweiten Mission über Docker. Der Test markierte den Soldaten per Maus und schickte ihn an die Furt. Nach Neustart und Neuladen des zweiten Kapitels maß er während der Bürgerausbildung 60,0 Bilder/s über 60 Bildintervalle. Die Freischaltung blieb nach dem Sieg im Editor erhalten. Bei 390 × 844 passte das Startformular in die Breite.

![Kamerafahrt und Zielring an der Furt](bilder/furt.jpg)
