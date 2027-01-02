# Dawn to Orbit · Modellarchiv

[Aufträge koordinieren in #366](https://github.com/flathack/Dawn-to-Orbit/issues/366) · [CSV mit Bildadressen und Briefings](modelle.csv) · [Lieferung und Prüfung](lieferung.md)

[Mondvorräte in der Partie](../bilder/mond-vorraete-562.jpg) · [Holzpaletten und Nahrungskisten](../../web/lunar-supplies.js) · [Maßprüfung](../../tests/lunar-supplies.test.js)

## Gebäude nach Epoche

[Startrampe der Kugelpartie, Epoche XV](../bilder/kugel-startrampe-559.jpg) · [Maße](../bauen.md#startrampe-in-der-kugelpartie) · [Prozedurales Modell](../../web/launchpad.js). Der größere Weltraumhafen `space-dock` bleibt ein eigener Entwurf.

[Gebäudeliste für alle 15 Epochen](gebaeude.md) · [CSV](gebaeude.csv) · [Lokale Galerie](gebaeude.html)

Für die Galerie `gebaeude.html` im Projektordner öffnen. Die Unterordner `live` und `needs` müssen daneben liegen. Nach einem Katalogexport im Projektstamm mit gebautem WASM-Kern `python3 tools/building-list.py` ausführen. Das Skript gleicht die Gebäudeliste mit beiden Regelprofilen ab und aktualisiert CSV und Galerie.

[Handelsmarkt](../../assets/models/market/README.md) · [Vollständiges Modell für Blender (GLB)](../../assets/models/market/market.glb)

| Wohnhaus | Reiter | Baum | Abfangjäger |
|---|---|---|---|
| ![Haus](live/house-s0-v1.webp) | ![Reiter](live/horseman-s0.webp) | ![Baum](extras/tree-0-0.webp) | ![Abfangjäger](live/fighter-3.webp) |

Für die Suche den Ordner vollständig herunterladen und **index.html** lokal öffnen. Auf eine Karte klicken, das Einzelbild speichern und das Briefing kopieren. Die Galerie funktioniert offline. Die Quellenlinks führen zu GitHub.

| Bereich | Bilder | Inhalt |
|---|---:|---|
| [Spiel](spiel.md) | 402 | Gebäude, Einheiten, Heldenrollen, Gewänder, Körper und Werkzeuge |
| [Umwelt](umwelt.md) | 139 | Vegetation, Tiere, Rohstoffe, Bauphasen, Wracks und Geschosse |
| [Teile](teile.md) | 46 | Waffen, Schilde, Reittiere und drei vorhandene GLB-Dateien |
| [Bedarf](bedarf.md) | 131 | 120 offene Motive und 11 optionale Szenariorequisiten |

Die 528 Bestandsbilder zeigen auch Varianten, geteilte Geometrien und Zustände. Neun Einträge verwenden bildgleiche Ansichten. Viele Modelle entstehen zur Laufzeit. „Vorhanden“ beschreibt den Bestand und sagt nichts über die Freigabe für die endgültige Grafik aus.

Das [Inventar](../modelle.md) erfasst die derzeit implementierten 131 Grundspiel- und 132 Erweiterungsobjekte mit Überschneidungen. Die Bedarfsliste ergänzt Entwürfe für die weitere Produktion. Sie ist offen für neue Rechercheergebnisse, etwa zu zusätzlichen Kulturen, Einheitenstufen und Kampagnen. Die Bilder sind eigene 3D-Renderings. Die Formstudien zeigen ungefähre Silhouetten und Ausrüstung, keine verbindliche Detailqualität.

Die Marinewerft liegt in zwei Ausführungen vor. [Industrie](live/navalYard-s2.webp) deckt die Epochen X und XI ab, [Moderne](live/navalYard-s3.webp) die Epochen XII bis XV. Der [frühere Entwurf](archive/naval-yard.webp) bleibt als Vergleich erhalten.

### Siedlung, Stadtzentrum und Hauptstadt

Die drei [Ausbaustufen](../bauen.md#stadtzentrum-auf-kontinentalkarten) haben je vier Baustile mit der Kennung `-continental` und je eine Ruine. Grundfläche und Eingang bleiben beim Ausbau erhalten. Stadtzentrum und Hauptstadt erhalten ein zweites Geschoss.

### Felder

Die vier [kontinentalen Feldmodelle](../bauen.md#felder-auf-kontinentalkarten) haben 4 m Bauradius und zwei einander kreuzende Wege. Beim Austausch des Getreides den Arbeitsplatz in der Mitte frei lassen. Die abgebrannte Variante steht im Umweltkatalog. Kleine Partien und alte Spielstände verwenden weiterhin die kompakten Modelle.

### Kornspeicher

Der [große Kornspeicher](../bauen.md#kornspeicher-auf-kontinentalkarten) hat vier Varianten mit der Kennung `-continental` und eine eigene Ruine. Beim Export muss `EARTH_URL` auf den Server mit dem aktuellen Client zeigen. Der Bildexport prüft die Mindestmaße der Hallen vor dem Schreiben.

### Tempel, Hospital und Universität

Die [Maße und Vergleichsbilder](../bauen.md#tempel-hospital-und-universität) zeigen die Zugänge neben Bürgern. Pro Gebäude enthält der Katalog vier neue Außenansichten mit der Kennung `-continental` und eine eigene Ruine unter Umwelt. Die kompakten Fassungen bleiben für kleine Karten und ältere Spielstände erhalten.

### Kaserne

Die vier Baustile für neue Kontinentalpartien verwenden einen 8 × 5 m großen Baukörper und 6 m Bauradius. Der Katalog führt die bisherigen Modelle für ältere Partien separat.

[Holz](live/barracks-s0-continental.webp) · [Ziegeldach](live/barracks-s1-continental.webp) · [Backstein](live/barracks-s2-continental.webp) · [Flachdach](live/barracks-s3-continental.webp) · [Ruine](extras/ruin-barracks-continental.webp)

### Flugplatz

Die Spielstandversion bestimmt die Bahnform. Ab Epoche XII wechseln Grasbahn, Signalbänder und Antenne zu einer befestigten Bahn und einem höheren Turm mit Radarkuppel. Die folgenden IDs bleiben auch bei einer freien Drehung der Anlage gleich.

| Bahn | Epoche X–XI | Epoche XII–XV |
|---|---|---|
| Kontinental, 100 × 8 m, Version 4 | [airfield-s2-continental](live/airfield-s2-continental.webp) | [airfield-s3-continental](live/airfield-s3-continental.webp) |
| Standard, 20 × 1,6 m, Version 2 und 3 | [airfield-s2](live/airfield-s2.webp) | [airfield-s3](live/airfield-s3.webp) |
| Altes Rollfeld, nur Version 1 | [airfield-s2-legacy](live/airfield-s2-legacy.webp) | [airfield-s3-legacy](live/airfield-s3-legacy.webp) |

[Einbaumaße und Drehpunkt](lieferung.md#flugplätze) · [Vorschau und fertige Anlage im Spiel](../luftfahrt.md#kontinentale-startbahn) · [Früherer Entwurf](archive/airfield.webp)

### Abfangjäger

Für [externe Modelle](lieferung.md) die ID des Spielmodells verwenden. Die Nase zeigt nach +Z. Schwerpunkt, Propellerachsen und Auslässe markieren. In Epoche XI folgen zwei Aufrüstungen aufeinander.

| Stufe | Spielmodell | Archivierter Entwurf |
|---|---|---|
| X · Doppeldecker | [fighter-0](live/fighter-0.webp) | [canvas-fighter](archive/canvas-fighter.webp) |
| XI · Propellerabfangjäger | [fighter-1](live/fighter-1.webp) | [prop-interceptor](archive/prop-interceptor.webp) |
| XI · Begleitjäger | [fighter-2](live/fighter-2.webp) | [prop-escort](archive/prop-escort.webp) |
| XII · Überschalljäger | [fighter-3](live/fighter-3.webp) | [jet-intercept](archive/jet-intercept.webp) |
| XIII · Digitaler Abfangjäger | [fighter-4](live/fighter-4.webp) | [delta-air](archive/delta-air.webp) |
| XIV · Nanojäger | [fighter-5](live/fighter-5.webp) | [nano-air](archive/nano-air.webp) |

### Jagd-U-Boote

Die drei früheren Entwürfe haben jetzt spielbare Modelle. Für externe Lieferungen gelten die IDs der Spielmodelle und Wracks.

| Stufe | Spielmodell | Wrack | Archivierter Entwurf |
|---|---|---|---|
| X · Küsten-U-Boot | [hunter-0](live/hunter-0.webp) | [wreck-hunter-0](extras/wreck-hunter-0.webp) | [coastal-sub](archive/coastal-sub.webp) |
| XII · Jagd-U-Boot | [hunter-1](live/hunter-1.webp) | [wreck-hunter-1](extras/wreck-hunter-1.webp) | [hunter-sub](archive/hunter-sub.webp) |
| XIV · Tiefsee-Jagd-U-Boot | [hunter-2](live/hunter-2.webp) | [wreck-hunter-2](extras/wreck-hunter-2.webp) | [silent-sub](archive/silent-sub.webp) |

## Neu erzeugen

Aus dem Projektstamm mit dem [eingerichteten Rust-Workspace](../rust.md) und einem freien Port ausführen. Für einen abweichenden Browser CHROMIUM_PATH setzen. Standardmäßig rendert Chromium per Software.

```sh
npm ci
npm run build:kernel
npx playwright install chromium
EARTH_PORT=18974 docker compose -p ee-gallery up -d --build --wait
export EARTH_URL=http://127.0.0.1:18974
node tools/check-models.mjs
for mode in live extras parts needs; do
  node tools/assets/render-models.mjs "$mode" || exit 1
done
node tools/assets/gallery.mjs
node tools/assets/test-gallery.mjs
EARTH_PORT=18974 docker compose -p ee-gallery down
```

Für eine einzelne Modellreihe nach dem Start des Servers etwa `node tools/assets/render-models.mjs live navalYard` und anschließend `node tools/assets/gallery.mjs` ausführen. Für mehrere Modelle können die IDs gemeinsam übergeben werden, etwa `node tools/assets/render-models.mjs live hunter-0 hunter-1 hunter-2`. Die übrigen Einträge müssen bereits aktuell sein.

Die vier index.json enthalten die Metadaten der jeweiligen Aufnahme. Beim Entfernen einer ID auch das alte Bild löschen. Der Generator prüft Objektlisten und IDs, erzeugt CSV, HTML und Markdown und legt die Kommentartexte für #366 in build/issue366 ab. Beim Aktualisieren bestehende Kommentare bearbeiten, damit die Links stabil bleiben.
