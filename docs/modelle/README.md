# Earth Empire · Modellarchiv

[Aufträge koordinieren in #366](https://github.com/flathack/Earth-Empire/issues/366) · [CSV mit Bildadressen und Briefings](modelle.csv) · [Lieferung und Prüfung](lieferung.md)

[Handelsmarkt](../../assets/models/market/README.md) · [Vollständiges Modell für Blender (GLB)](../../assets/models/market/market.glb)

| Wohnhaus | Reiter | Baum | Flugzeugentwurf |
|---|---|---|---|
| ![Haus](live/house-s0-v1.webp) | ![Reiter](live/horseman-s0.webp) | ![Baum](extras/tree-0-0.webp) | ![Jet](needs/jet-pioneer.webp) |

Für die Suche den Ordner vollständig herunterladen und **index.html** lokal öffnen. Auf eine Karte klicken, das Einzelbild speichern und das Briefing kopieren. Die Galerie funktioniert offline. Die Quellenlinks führen zu GitHub.

| Bereich | Bilder | Inhalt |
|---|---:|---|
| [Spiel](spiel.md) | 339 | Gebäude, Einheiten, Heldenrollen, Gewänder, Körper und Werkzeuge |
| [Umwelt](umwelt.md) | 128 | Vegetation, Tiere, Rohstoffe, Bauphasen, Wracks und Geschosse |
| [Teile](teile.md) | 46 | Waffen, Schilde, Reittiere und drei vorhandene GLB-Dateien |
| [Bedarf](bedarf.md) | 137 | 126 offene Motive und 11 optionale Szenariorequisiten |

Die 513 Bestandsbilder zeigen auch Varianten, geteilte Geometrien und Zustände. Neun Einträge verwenden bildgleiche Ansichten. Viele Modelle entstehen zur Laufzeit. „Vorhanden“ beschreibt den Bestand und sagt nichts über die Freigabe für die endgültige Grafik aus.

Das [Inventar](../modelle.md) erfasst die derzeit implementierten 125 Grundspiel- und 126 Erweiterungsobjekte mit Überschneidungen. Die Bedarfsliste ergänzt Entwürfe für die weitere Produktion. Sie ist offen für neue Rechercheergebnisse, etwa zu zusätzlichen Kulturen, Einheitenstufen und Kampagnen. Die Bilder sind eigene 3D-Renderings. Die Formstudien zeigen ungefähre Silhouetten und Ausrüstung, keine verbindliche Detailqualität.

Die Marinewerft liegt in zwei Ausführungen vor. [Industrie](live/navalYard-s2.webp) deckt die Epochen X und XI ab, [Moderne](live/navalYard-s3.webp) die Epochen XII bis XV. Der [frühere Entwurf](archive/naval-yard.webp) bleibt als Vergleich erhalten.

### Flugplatz

| Epochen | Spielmodell | Kennzeichen |
|---|---|---|
| X–XI | [airfield-s2](live/airfield-s2.webp) | Grasbahn, Turm mit Signalbändern und Antenne |
| XII–XV | [airfield-s3](live/airfield-s3.webp) | Befestigte Bahn, höherer Turm mit Radarkuppel |

Der [frühere Entwurf](archive/airfield.webp) bleibt als Vergleich erhalten. Für beide Varianten die Hangarausfahrt und die Bahnachse an denselben Positionen ausrichten.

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
