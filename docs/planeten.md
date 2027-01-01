# Planeten und Monde im ersten Release

**Spielstand heute.** Die aktuell spielbaren Landschaften haben weiterhin rechteckige Grenzen. Der Rust-Kern berechnet bereits Wege auf einer Kugel. Gelände, Einheitenbefehle und Lobby nutzen diese Berechnung noch nicht.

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
cargo test --locked -p earth-sim --test globe
npm run build:kernel
node --test tests/globe.test.js
docker compose up -d --build --wait
node tests/globe-browser.mjs
```

Der letzte Test lädt den ausgelieferten WASM-Kern in Chromium und vergleicht 48 Routen mit dem [nativen Rust-Programm](../crates/earth-sim/examples/globe.rs). Für einen abweichenden Serverport vorher `EARTH_URL` setzen. Die Tests verwenden drei Radien, unterschiedliche Startwinkel, Vorwärts- und Rückwärtsschritte und Zielbefehle. Die Rechenfunktionen für Sinus, Kosinus und Winkel stammen auf beiden Plattformen aus derselben Rust-Bibliothek. Die Tests betreffen die Bewegung auf hindernisfreier Oberfläche.
