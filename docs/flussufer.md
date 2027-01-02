# Flusswacht · Uferstudie

Die Aufnahmen zeigen die laufende Browserpartie in Chromium bei 1600 × 900. Kameraziel und Belichtung sind in den drei Ansichten gleich. Für die Dokumentation wurden die vollständigen Bildschirmaufnahmen als JPEG gespeichert.

| Strategische Höhe | Mittlere Distanz | Nahansicht |
| --- | --- | --- |
| [![Übersicht](bilder/flussufer/bank-wide.jpg)](bilder/flussufer/bank-wide.jpg) | [![Mittlere Distanz](bilder/flussufer/bank-mid.jpg)](bilder/flussufer/bank-mid.jpg) | [![Nahansicht](bilder/flussufer/shore.jpg)](bilder/flussufer/shore.jpg) |

Der [frühere Stand](bilder/flussufer/before.jpg) zeigte verstreute Grasbüschel und gleichmäßig helle Wasserflächen. Die [neue Uferansicht](bilder/flussufer/shore.jpg) enthält ein vertäutes Holzboot mit überlappenden Planken, Spanten, Riemen und Seil. Es reagiert mit leichter Rollbewegung auf die Wellen. Es ist Kulisse und hat keine Transportfunktion. Die Enten nehmen einen Bogen um den Rumpf. Fünf instanzierte Pflanzengruppen bilden unter anderem Rohrkolben, Seggen, Blüten und freiliegende Wurzeln. Am [Dorfweg](bilder/flussufer/path.jpg) hebt die Kamera bei knapper Sicht den Blickpunkt über naheliegende Dächer. Die Hindernisprüfung verwendet geschätzte Abmessungen der sichtbaren Gebäude und Bäume.

## Vögel im Flusstal

Die Full-HD-Bilder vergleichen eine kontrollierte Flussszene mit derselben Kameraführung und pausierter Spielzeit vor und nach #265 und #273. Die alten Bilder stammen aus e2c738e.

| Ansicht | Vorher | Jetzt |
| --- | --- | --- |
| Milan vor der Kamera | [Vorbeiflug](bilder/flussufer/voegel/east-alt.jpg) | [Freie Sicht](bilder/flussufer/voegel/east.jpg) |
| Enten am Ruderboot | [Ufer](bilder/flussufer/voegel/bank-alt.jpg) | [Ufer](bilder/flussufer/voegel/bank.jpg) |
| Enten neben der Königsfregatte | [Nahansicht](bilder/flussufer/voegel/deck-alt.jpg) | [Nahansicht](bilder/flussufer/voegel/deck.jpg) und [Flussabschnitt](bilder/flussufer/voegel/river.jpg) |

Der [Rust-Kern](../crates/earth-sim/src/wildlife.rs) berechnet die Deckkraft des Milans aus der Bildhöhe in Weltkoordinaten auf Höhe des Vogels. Bei 42° vertikalem Sichtfeld ist er bis rund 6,5 m Kameraabstand ausgeblendet und ab 13 m vollständig sichtbar. Körper und Flügel folgen derselben Kurve. Der Schatten entfällt während der Blende. Die Flugbahn bleibt erhalten. Der Browser prüft drei Blickrichtungen, darunter eine [Wende über der Fregatte](bilder/flussufer/voegel/turn.jpg), den [Übergang](bilder/flussufer/voegel/fade.jpg) bei 8,67 m und die [Übersicht](bilder/flussufer/voegel/overview.jpg) bei 21,05 m.

Die Enten messen jetzt rund 0,15 statt 0,60 Welteinheiten vom Schwanz bis zur Schnabelspitze. Der Faktor 0,25 ist eine gestalterische Wahl für den komprimierten Schiffsmaßstab. Wellenbreite, Nachlaufzeit und vertikale Bewegung verwenden denselben Faktor. Die Wasserfläche bleibt bei −0,32 m. Der [Geometrietest](../tests/river-birds.test.js) prüft 720 Zeitpunkte über einen vollständigen Umlauf.

Mit laufendem Docker-Server erzeugt `node tests/river-birds.mjs` acht Bilder, mit `LITE=1` zusätzlich eine eigene Serie bei reduzierter Grafik. Die Vergleichsmessung lief mit Chromium 151.0.7922.34, ANGLE/Vulkan, Ryzen 7 7800X3D und RTX 5070 Ti bei 1920 × 1080. Bei voller Grafik ergaben je drei Sekunden vor und nach der Änderung rund 60 FPS. Beim nahen Vorbeiflug änderte sich das 95. Perzentil des Bildabstands von 17,0 auf 17,1 ms, in der Übersicht blieb es bei 17,0 ms. Die kurzen Messungen umfassen keine Gefechtslast.

## Material und Herkunft

Die [CC0-Lizenz von Poly Haven](https://polyhaven.com/license) gilt für die verwendeten Scans. Alle Original-JPEGs liegen unter `web/terrain/`. Der [Katalog](../assets/catalog.csv) nennt die Urheber. Das [Dateiverzeichnis](../assets/terrain.json) enthält für jede Karte Herkunft, Größe und SHA-256. Der Browser lädt sie vom Spielserver. Es entstehen keine externen Anfragen an Poly Haven.

- [Grass Ground](https://polyhaven.com/a/grass_ground) von Charlotte Baglioni liefert die Grasnarbe.
- [Grass Path 3](https://polyhaven.com/a/grass_path_3) von Rob Tuytel bildet den Weg.
- [River Small Rocks](https://polyhaven.com/a/river_small_rocks) von Rob Tuytel und Rico Cilliers bildet das Kiesbett.

Die Geländeoberfläche mischt die drei Materialien nach Uferabstand und Wegverlauf. Die Farbkarten werden aus sRGB umgerechnet. OpenGL-Normalkarten und die Rot- und Grünkanäle der ARM-Karten liefern Relief, Umgebungsverdeckung und Rauheit. Der nasse Ufersaum ist dunkler und glatter. Die Grasfarbe liegt in 2K vor, die übrigen Karten in 1K. Die volle Einstellung benötigt neun JPEGs mit zusammen 11.144.542 Byte. Lite verwendet drei 1K-Farbkarten mit 2.551.870 Byte und weniger Pflanzen.

Nur in der vollen Einstellung berechnet eine gespiegelte Kamera das Spiegelbild bei 640 × 360. Ihre Schnittebene folgt der Wasseroberfläche. Auswahlmarkierungen, Benutzeroberfläche und Wasser selbst erscheinen darin nicht. Die Sichtmaske gilt auch in der Spiegelung. Zwischen 28 und 44 Höheneinheiten geht sie in eine einfache Himmelsreflexion über. Außerhalb des Sichtfelds oder in großer Höhe entfällt der zusätzliche Durchgang. Vollständig verdecktes Land schreibt direkt Tiefe und Nebelfarbe.

## Messung und Grenzen

Mit laufendem Docker-Server und installiertem Chromium erzeugt `GPU=1 node tests/terrain.mjs production` sechs Ansichten unter `build/terrain/production/`. Mit `GPU=1 LITE=1 node tests/terrain.mjs lite` wird die reduzierte Variante geprüft. Die Skripte unterstützen `CHROMIUM_PATH` und `EARTH_URL`. Der Browser prüft zusätzlich die Anzahl und Herkunft der geladenen Karten. Die automatisierten Geometrietests prüfen Boot, Enten, Spiegelkamera, Uferbewuchs und Kamerawinkel.

Messung mit `NO_COMPOSITOR=1 node tools/profile.mjs`, Chromium 151.0.7922.34 unter Linux, WebGL 2 über ANGLE/Vulkan auf einer NVIDIA GeForce RTX 5070 Ti bei 1920 × 1080. Pro Ansicht wurden 180 Bildintervalle bei Kameradrehung gemessen. Der Client meldete nach 1,86 Sekunden einen verbundenen Spieler.

| Kamera | Bilder/s | Bildzeit P95 |
| --- | ---: | ---: |
| Standard | 60,0 | 16,7 ms |
| Nah | 58,7 | 16,8 ms |
| Übersicht | 59,7 | 16,8 ms |

Das ist eine Momentaufnahme der Startpartie mit teilweise verdeckter Karte. Messungen auf Mittelklasse-Hardware, mit vollständig aufgedeckter Karte und mit großen Armeen bleiben offen. Gesichter, Hände, Kleidung, Dachkanten, flächige Fahnen und die Baumkronen fallen in der Nahansicht weiterhin als vereinfachte Modelle auf. Auch die Wasserfarbe und die Übergänge des Kriegsnebels benötigen weitere Arbeit. Die grafische Abnahme von [Issue 4](https://github.com/flathack/Dawn-to-Orbit/issues/4) bleibt offen.

## Schilfdach der Halle

| Bisherige Nahaufnahme | Neue Nahaufnahme |
|---|---|
| ![Gleichförmige Dachstreifen](bilder/schilf/vorher.jpg) | ![Unregelmäßiger Schnitt und überlappende Reihen](bilder/schilf/detail.jpg) |

Die Aufnahmen aus dem Browser verwenden dieselbe Zoomstufe und Beleuchtung. Durch die Kameradrehung vor dem Zoom weicht der Blickwinkel leicht ab. Weitere Aufnahmen zeigen die [Spielhöhe](bilder/schilf/normal.jpg) und die [Übersicht](bilder/schilf/overview.jpg).

Das Material erzeugt pro Quadratmeter 1.536 leicht gebogene Halme mit variabler Dicke und Färbung. Ihr Relief liefert die Normalen. Die Unterkante jeder Lage schließt an die unterschiedlich langen Halme an. Farb- und Rauheitswerte variieren gemeinsam. Die Texturen sind prozedural und mit 512 × 512 Pixeln je Quadratmeter noch begrenzt. Die Flächen zwischen den Lagen wirken in der Nähe stellenweise zu regelmäßig.

Die Halle hat zwei gemeinsam genutzte Dachgeometrien. Unter 22 Metern erscheinen die Schnittkanten mit 19.040 Dreiecken pro Dach. Ab 25 Metern und in Lite genügen 2.720 Dreiecke. Die unterschiedlichen Schwellen verhindern ständiges Umschalten. Der Test in `tests/reed.test.js` prüft Schnittkanten, Faserrichtung, Grenzwerte und unabhängige Detailwahl bei gemeinsam genutzten Geometrien.

Ein [Lauf ohne Detailwechsel](bench/schilf-ohne-lod.json) mit dem neuen Dach ergab in der Übersicht 51,7 FPS. [Mit Detailwechsel](bench/schilf-lod.json) waren es 57,8 FPS auf Spielhöhe und jeweils 60,0 FPS in Nahsicht und Übersicht. Gemessen mit `tools/profile.mjs` auf der RTX 5070 Ti unter Chromium bei 1920 × 1080 und deaktiviertem GPU-Compositing. Die Einzelmessungen in der Startaufstellung lassen keine gesicherte Aussage über den Geschwindigkeitsgewinn oder über große Gefechte zu.
