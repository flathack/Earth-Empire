# Szenarien und Kampagnen

Im Raumdialog führt „Szenarioeditor und Kampagnen“ zu [/editor.html](http://127.0.0.1:8080/editor.html). Das Beispiel enthält zwei eigene Missionen. „Spielen“ speichert und startet das gewählte freigeschaltete Kapitel als Einzelpartie gegen den Computer. Die Furt am Südufer ist das erste Ziel. Die Kamera schwenkt zum goldenen Kreis. Den Soldaten links davon markieren und mit einem Rechtsklick in den Kreis schicken. Im zweiten Kapitel im Stadtzentrum einen Bürger ausbilden. Für jedes Kapitel bleiben drei Spielminuten.

![Kapitel, Spieler, Landschaft und freie Platzierung](bilder/szenarioeditor.jpg)

## Einen Entwurf anlegen

1. Unter „Start“ Titel, Ziel, Profil, Epoche, Gelände, Spielernamen und Vorräte wählen. Flusswacht und die sieben generierten Landschaften mit je neun Größen stehen zur Verfügung. Startlager, Ufer und Bodenschätze folgen dem Startwert des Generators.
2. Über der Karte ein Werkzeug wählen und auf die Position klicken. Gebiete sind Kreise. Bürger und Soldaten haben einen Besitzer, Vorkommen sind neutral. Unter „Gebiete“ und „Objekte“ lassen sich X und Z in Metern ändern. Die Anzeige am Zeiger rundet auf zwei Stellen, die Simulation verwendet die vollständigen Koordinaten.
3. Unter „Regeln“ eine Bedingung, den frühesten Takt und einen Effekt wählen. Ein Kapitel braucht mindestens einen Sieg. Die Reihenfolge der Liste entscheidet bei gleichzeitigem Sieg und Verlust. Umbenennen eines Gebiets nimmt die Verweise mit. Beim Löschen müssen die betroffenen Regeln angepasst werden.
4. Über „+ Kapitel“ einen Nachfolger anfügen. Alle Kapitel sind bearbeitbar. Ein Sieg öffnet das jeweils nächste zum Spielen. „Neustart“ beginnt mit einem neuen Raum und leeren Zählern. „Fortsetzen“ führt in den zuletzt gestarteten Raum zurück.
5. „Speichern“ behält eine Kampagne in diesem Browser. Änderungen am Inhalt setzen die Freischaltung auf Kapitel 1 zurück. Vor einem Wechsel über „Exportieren“ eine JSON-Datei sichern. Der Import prüft alle Kapitel, bevor er den geöffneten Entwurf ersetzt. Raumzugang und Fortschritt gehören nicht zur Exportdatei.

## Kugelplanet

Unter **Kartenform** „Kugelplanet“ wählen. Der Planet lässt sich mit der Maus drehen und mit dem Mausrad bis auf 40 m Bildbreite vergrößern. Radius (2.048, 4.096 oder 12.000 m), Startwert, Profil, Epochen und Vorräte stehen im Formular. Ein anderer Radius oder Startwert ergibt einen neuen Planeten und entfernt nach Rückfrage die gesetzten Objekte.

Ein Klick setzt das gewählte Objekt an die genaue Stelle, ohne Raster. Der Kreis zeigt den belegten Platz in Spielgröße. Startplätze brauchen 27 m trockenes Land im Umkreis. Bis zu 64 Wohnhäuser, Kasernen, Kornspeicher, Siedlungen und Vorkommen sind möglich. Länge und Breite lassen sich je Objekt in Grad eingeben, auch am Pol und über der Datumsgrenze.

Editor und Server prüfen die Positionen mit demselben [Rust-Modul](../crates/earth-sim/src/globe/system/scenario.rs). „Spielen“ speichert den Entwurf und startet eine Einzelpartie gegen die KI. Der Kugelentwurf liegt getrennt von der Kampagne im Browser und hat ein eigenes Exportformat (`"shape":"globe"`). Ziele, Gebiete und Regeln gibt es bisher nur auf rechteckigen Karten.

## Aufgebot am Fluss

[Den Entwurf herunterladen](szenarien/aufgebot.json) und in `/editor.html` über **Importieren** öffnen. **Spielen** startet eine eigene kurze Einzelspielermission. Fünf Soldaten sichern den Sieg. Wähle Cäsar am Fluss und nutze zweimal [Einberufen](faehigkeiten.md#einberufung-in-aoc) mit unterschiedlichen Bürgern.

Kapitelversion 4 erfordert AoC, Epoche V und genau ein Objekt `consul` auf Seite 0. Die Kampagnenhülle bleibt bei Version 1. Im Editor lassen sich die Koordinaten des Konsuls und der Goldvorrat ändern. Kapitelversionen 1 bis 3 und freie Partien erhalten diese Fähigkeit nicht.

## Ablauf und Grenzen

Der [Rust-Kern](../crates/earth-sim/src/scenario.rs) prüft dieselbe Kapitelstruktur im Editor, am WebSocket-Eingang und im Spielprozess. Die Kampagne in Version 1 enthält ein bis zwölf Kapitel in fester Reihenfolge. Zum Server geht nur das gespielte Kapitel in `join.scenario` mit eigener Versionsnummer von 1 bis 4. Es darf kompakt höchstens 6144 UTF-8-Bytes mit 16 Gebieten, 32 zusätzlichen Objekten und 24 Regeln umfassen. Andere Spielmodi lehnen Szenarien ab. Der Server übernimmt Spieler, Vorräte und Kartenwahl aus dem geprüften Kapitel. Zum Spielclient gelangen der Auftrag, die Namen und die letzte Nachricht und Kameraposition. Das Skript bleibt im Spielstand und im Replay.

Zehn Takte entsprechen einer Spielsekunde. Alle Bedingungen eines Takts sehen denselben Zustand nach Bewegung und Produktion. Sie prüfen Uhrzeit, Eintritt eigener Einheiten, Abwesenheit gegnerischer Einheiten, Holz, Nahrung, Bürger oder fertige Wohnhäuser. Verstärkungen, Angriffe durch neue gegnerische Soldaten, Vorräte, Nachrichten, Kamerafahrten, Sieg und Niederlage werden der Reihe nach ausgelöst. Eine gesperrte Position oder fehlende Bevölkerung verzögert das Erscheinen von Soldaten. Die Regel zählt erst bei Erfolg. Wiederholungen warten mindestens zehn Takte seit der letzten erfolgreichen Auslösung. Der erste abschließende Effekt beendet die Partie. Ansonsten bleibt der normale Eroberungssieg möglich.

Die Kapitel sind eigene Entwürfe. Der Editor arbeitet mit den Landschaftsgeneratoren, ohne freie Höhenmalerei oder Import historischer Szenariodateien. Er bietet zwei feste Seiten, lineare Übergänge und lokale Freischaltungen. Das Bearbeitungsfenster unterstützt Deutsch und Englisch. Die Prüfung erkennt fehlerhafte Verweise und ungültige Startpositionen. Ob eine Mission lösbar ist, muss der Autor im Spiel prüfen.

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

## Sprache beim Spielen und Bearbeiten

Im Raumdialog, Editor und Kampagnenmenü wechselt „EN“ bzw. „DE“ die Sprache. Während einer Mission öffnet der Raumname die Sprachwahl. Die Partie verbindet sich danach erneut mit demselben Platz. Im Editor bleibt auch ein noch ungespeicherter Entwurf geöffnet. Eine URL mit `?lang=en` oder `?lang=de` gilt vor der gespeicherten Wahl. Links und Kapitelwechsel übernehmen die aktuelle Sprache.

Der Editor speichert die Herkunft der beiden mitgelieferten Beispiele getrennt vom Kapitel. Die Anzeige übersetzt Titel, Ziele, Gebietsnamen und Meldungen. In der JSON-Datei und im Replay bleiben die ursprünglichen Bezeichnungen und Verweise erhalten. Importierte Texte werden selbst dann wörtlich angezeigt, wenn sie den Beispielen entsprechen. Vor dieser Änderung gespeicherte Entwürfe ohne Herkunftsangabe behandelt der Editor ebenfalls als eigene Texte.

```sh
node --test tests/scenario-language.test.js
GPU=1 node tests/scenario-language.mjs
```

Der erste Test prüft die beiden Beispiele und alle 37 Kapitel aus der Kampagnenauswahl. Der zweite verwendet den laufenden Docker-Server. Er wechselt in der laufenden Mission zweimal die Sprache, bewegt den Soldaten zur Furt, setzt das zweite Kapitel fort und bildet den fünften Bürger aus. Er prüft zusätzlich einen ungültigen Gebietsverweis, die Rückfrage beim Entfernen sowie den unveränderten Import und Export eines eigenen Entwurfs. Die Bilder liegen in `build/translation/`.

![Englische Fehlermeldung zu einer fehlenden Gebietsreferenz](bilder/scenario-editor-en.jpg)

Der erste Vergleich bei 390 × 844 zeigte eine Überlagerung von „Wiederholung ansehen“ und „Zum Editor“. Die Missionskarte steht auf schmalen Bildschirmen beim Spielende unter der Wiedergabeschaltfläche. Beide Kapitelenden werden auf getrennte Klickflächen geprüft. Das Auswahlfeld in der unteren Spielleiste bricht bei 390 Pixeln weiterhin lange Wörter wie „Stadtzentrum“ um.

![Getrennte Klickflächen nach dem zweiten Sieg](bilder/szenario-abschluss.jpg)

Messung auf dem Stand der neuen Bedienleiste von 7e6f28f unter Linux mit Chromium 161.0.8219.4, Vulkan, RTX 4090 und Ryzen 9 9900X3D. Deutsch und Englisch liefen in getrennten Browserkontexten. Bei jeweils 1280 × 800 und 390 × 844 ergaben die 60 Bildintervalle während der Ausbildung in Kapitel 2 jeweils 60,0 Bilder/s. Die Eingabe erfolgte per Maus auch beim schmalen Fenster.
