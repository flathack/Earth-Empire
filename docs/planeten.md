# Planeten und Monde im ersten Release

**Spielstand heute.** Die aktuell spielbaren Landschaften haben weiterhin rechteckige Grenzen. Im [Planetenatlas](http://127.0.0.1:8080/planet.html?seed=42) lassen sich das Gelände und direkte Landwege auf einer Kugel prüfen. Der Server startet noch keine Partie auf der Kugel. Einheiten, Gebäude und Lobby verwenden weiterhin die bisherigen Karten.

## Gelände erkunden

1. Im [Kartenatlas](http://127.0.0.1:8080/atlas.html) einen Startwert wählen und **Planeten erkunden** öffnen. Übernommen wird der Startwert. Landschaft, Spielerzahl und Größe der Rechteckkarte bleiben für den Rückweg gespeichert.
2. Heimatplanet, Mond oder zweiten Planeten wählen. Radius und Startwert einstellen, dann **Gelände anzeigen** drücken. Die drei Himmelskörper sind unabhängige Vorschauen. Sie gehören noch keiner gemeinsamen Simulation an.
3. Durch Ziehen die Kugel auch über beide Pole drehen. Mit Mausrad oder zwei Fingern zoomen. Mit fokussierter Karte funktionieren auch die Pfeiltasten, Plus und Minus sowie die Eingabetaste für den Mittelpunkt.
4. An Land einen Startpunkt und danach das Ziel anklicken. Ein goldener Punkt markiert den Start. Grün bedeutet Ankunft, Orange die Grenze des begehbaren Abschnitts. Ein Klick ins Meer ohne Startpunkt zeigt die Tiefe.

[![Direkter Weg bis zur Küste](bilder/planetenatlas-kueste.png)](bilder/planetenatlas-kueste.png)

[Mobile Ansicht](bilder/planetenatlas-mobil.png) · [Oberflächengenerator](../crates/earth-sim/src/globe/surface.rs) · [Browserprüfung](../tests/planet-atlas.mjs)

Die Kamera zeigt eine schattierte Höhenkarte auf einer Kugel. Der Atlas nutzt eine Textur mit 1.536 × 768 Abtastpunkten. Für Mausklicks und Weglängen fragt er den kontinuierlichen Rust-Generator ab. Unmittelbar an der Küste kann die Textur von der exakten Wasserlinie abweichen.

## Wie die Küste geprüft wird

Version 1 kombiniert fünf räumliche Rauschfelder. Der Schlüssel berücksichtigt Startwert und Himmelskörper-ID. Die Abtastung folgt der Richtung vom Mittelpunkt zur Oberfläche. Identische Richtungen an benachbarten Sektorgrenzen ergeben dieselbe Höhe. Der Meeresspiegel liegt bei null Metern.

Ein direkter Marsch arbeitet auf dem kürzesten Großkreisbogen. Der Kern begrenzt die nächste Schrittweite anhand der aktuellen Höhe und der maximal möglichen Änderung des Höhenfelds. So erkennt er Wasser zwischen zwei trockenen Punkten. An der Küste endet der Weg vorsichtig auf der Landseite. Nach höchstens 4.096 Prüfschritten meldet der Kern bei Bedarf eine Teilstrecke zum Fortsetzen. Derzeit werden weder Umwege noch die Breite einer Formation oder die Steigung berücksichtigt. Die Weglänge bezieht sich auf den Kugelradius ohne Höhenunterschiede.

## Vor dem Start

Für neue freie Partien ist **Kugelplanet** als Standard vorgesehen. Im selben Dialog kann der Gastgeber **Rechteckige Karte** wählen. Kartenform, Größe, Landschaft und Startwert bleiben getrennte Einstellungen. Vor dem Start sehen alle Mitspieler die gewählte Form. Alte Speicherstände, Replays und feste Szenarien ohne Angabe behalten ihre bisherigen Grenzen. Der Server prüft und speichert die Form. Die Wahl muss auch nach dem Wiederbeitritt gelten.

Auf einem Planeten gibt es keinen Kartenrand. Eine Einheit kann nach Norden über den Pol und auf der anderen Seite weitergehen. Ein Verband direkt jenseits der Datumsgrenze kann näher sein als ein Ziel in der Mitte der Übersicht. Bei der klassischen Karte endet die Bewegung weiterhin am Rand.

## Maßstab und Oberfläche

Eine Welteinheit bleibt ein Meter. Der Radius bestimmt hier Umfang und Fläche. Als Größenbeispiel hat ein Planet mit 2.048 m Radius rund 12,87 km Umfang und 52,71 km² Oberfläche. Die bisherige rechteckige Größe Welt bietet 9,44 km². Der Beispielradius ist ein Testwert. Spielbare Größen hängen von Nutzfläche, Marschzeiten, Ressourcenverteilung, Netzlast und Bildrate ab. Gebäude bleiben frei platzierbar. Ein großes Bauwerk muss über eine Sektorgrenze hinweg dieselbe zusammenhängende Baufläche beanspruchen.

Der [Rust-Kern](../crates/earth-sim/src/globe.rs) speichert die Himmelskörper-ID, den Radius, die lokale Richtung nach oben und die tangentiale Blickrichtung. Beide Richtungen drehen sich bei jedem Schritt um denselben Winkel. Dadurch bleibt die Bewegung an beiden Polen definiert. Ein Rechtsdrehen bezieht sich auf die aktuelle Blickrichtung. Freier Marsch kann mehrere Umläufe fortgesetzt werden. Ein Zielbefehl nimmt den kürzesten Bogen und hält am Ziel. Bei exakt gegenüberliegenden Punkten legt die bisherige Marschrichtung den Weg fest. Hindernisse erfordern zusätzlich eine Wegsuche auf der Oberfläche.

## Mehrere Himmelskörper

Späte Epochen sollen Erkundung, Transport, Besiedlung und Kämpfe auf weiteren Planeten und Monden innerhalb derselben laufenden Partie erlauben. Eine Stadt produziert weiter, während der Spieler einen anderen Himmelskörper betrachtet. Identische lokale Koordinaten auf zwei Planeten ergeben keinen gemeinsamen Standort. Bodenbewegung, Nahkampf und Sicht bleiben lokal. Verbindungen zwischen Oberflächen benötigen gesonderte Reisebefehle und einen speicherbaren Transferzustand. Die bisherigen beiden Kreise im [Orbitalszenario](../crates/earth-sim/src/orbit/space.rs) bilden diese Mechanik noch nicht ab.

## Arbeitspakete und Abnahme

[Release-Anforderung #484](https://github.com/flathack/Earth-Empire/issues/484)

| Arbeit | Abnahme |
| --- | --- |
| [#485 Geometrie](https://github.com/flathack/Earth-Empire/issues/485) | Umläufe, Polübergänge, kürzeste Wege, Trennung der Himmelskörper und gleiche Ergebnisse in Rust und WASM |
| [#486 Simulation](https://github.com/flathack/Earth-Empire/issues/486) | Gelände, freie Platzierung, Wegsuche, Sicht, Wirtschaft, Kampf und KI auch über Sektorgrenzen |
| [#487 Darstellung](https://github.com/flathack/Earth-Empire/issues/487) | Drehbare Kamera, Horizont, Auswahl, Schatten und fließender Übergang von der Übersicht zur Siedlung |
| [#488 Kartenwahl](https://github.com/flathack/Earth-Empire/issues/488) | Beide Formen vor dem Start wählbar, deutsche und englische Oberfläche, Serverprüfung, Speicherstände und Replay |
| [#489 Mehrere Welten](https://github.com/flathack/Earth-Empire/issues/489) | Gleichzeitige Simulation mehrerer Planeten und Monde, Reisen, KI und vollständige Partien mit Sieg, Wiederbeitritt und Replay |

## Reproduzierbare Prüfung der Geometrie

```sh
cargo test --locked -p earth-sim --test globe --test surface
npm run build:kernel
node --test tests/globe.test.js
docker compose up -d --build --wait
node tests/globe-browser.mjs
node tests/planet-atlas.mjs
```

Der Vergleich in `globe-browser.mjs` lädt den ausgelieferten WASM-Kern in Chromium und vergleicht 48 Routen mit dem [nativen Rust-Programm](../crates/earth-sim/examples/globe.rs). Für einen abweichenden Serverport vorher `EARTH_URL` setzen. Die Tests verwenden drei Radien, unterschiedliche Startwinkel, Vorwärts- und Rückwärtsschritte und Zielbefehle. Die Rechenfunktionen für Sinus, Kosinus und Winkel stammen auf beiden Plattformen aus derselben Rust-Bibliothek. [144 weitere Vergleichsfälle](../crates/earth-sim/examples/surface.rs) prüfen Höhen und Landwege an Polen, Sektorgrenzen und Datumsgrenze. In Chromium stimmten alle Ergebnisse mit der nativen Berechnung überein.

Bei Startwert 42 endete die 623,70 m lange direkte Strecke der abgebildeten Vorschau nach 390,96 m an der Küste. Die Rotation erreichte in 120 angeforderten Bildern 60 FPS auf Ryzen 7 7800X3D und RTX 5070 Ti mit Chromium/Vulkan, Browserfenster 1.440 × 900 und Zeichenfläche 1.072 × 882. Die Messung gilt ausschließlich für die Vorschau. Mit `GPU=1 node tests/planet-atlas.mjs` nachmessen. Die mobile Bedienung wurde mit emuliertem Touch bei 390 × 844 geprüft.
