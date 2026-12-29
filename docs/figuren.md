# Bürger und Soldaten der Flusssiedlung

Die Aufnahmen zeigen den Browser-Renderer. In der Siedlung bleiben Kamera, Kriegsnebel und Spieloberfläche aktiv. Die drei Zoomstufen verwenden denselben Blickpunkt am Ufer und eine ACES-Belichtung von 1,15.

| Abstand zum Kameraziel | Vorher | Mit Gelenkmodell |
|---|---|---|
| 38 m | [Übersicht](bilder/flussufer/bank-wide.jpg) | [Übersicht](bilder/figuren/bank-wide.jpg) |
| 19,3 m | [Mittlere Distanz](bilder/flussufer/bank-mid.jpg) | [Mittlere Distanz](bilder/figuren/bank-mid.jpg) |
| 10,9 m | [Ufer](bilder/flussufer/shore.jpg) | [Ufer](bilder/figuren/shore.jpg) |

![Spielansicht am Fluss](bilder/figuren/shore.jpg)

## Bewegung und Materialien

Die folgenden Nahaufnahmen verwenden eine eigene Testszene mit seitlichem Licht. Links schlägt ein Bürger mit der Axt zu, in der Mitte arbeitet ein Bürger mit dem Hammer. Rechts stößt der Soldat mit seinem Speer zu.

![Werkzeuge und Speer im Einsatz](bilder/figuren/work.jpg)

[Stand](bilder/figuren/standing.jpg) · [Schritt](bilder/figuren/walk.jpg) · [Gesichter](bilder/figuren/faces.jpg)

Alle Figuren entstehen im Projekt aus eigenen Profilen und Flächen. [Anatomie](../web/anatomy.js) verwendet intern Millimeter und gibt Meter aus. Die Scheitelhöhe in der Grundpose liegt bei etwa 1,75 m. Ober- und Unterschenkel messen 43,5 und 38 cm. Der Schrittzyklus umfasst 1,36 m. Die [Beinbewegung](../web/gait.js) folgt der zurückgelegten Strecke. Die Position der Sohle bestimmt über Hüfte und Knie die mögliche Höhe des Beckens.

[Materialien](../web/garment.js) steuern Rauheit, Metallanteil und Gewebe pro Eckpunkt. [Kleidung und Werkzeuge](../web/people.js) teilen sich mit dem Körper ein animiertes Netz. Der Saum folgt beiden Oberschenkeln. Holz, Bergbau und Bauarbeiten verwenden Axt, Spitzhacke und Hammer. Die Auswahl folgt dem Arbeitsauftrag und der vom Server gemeldeten Ressource. Beim Einlagern und Gehen bleiben die Hände frei.

Die Nahstufe beginnt unter 18 m Abstand zur Figur und endet ab 21 m. Die Fernstufe beginnt über 56 m und endet bei 50 m. Im Sparmodus entfällt die Nahstufe und der Fernwechsel erfolgt bei 32 bzw. 28 m. [Das Gelenkmodell](../web/rig.js) behält beim Wechsel Skelett und Pose. Instanzen mit gleicher Ausstattung teilen die Geometrie. Höchstens zwölf ungenutzte Varianten bleiben im Speicher.

## Messung

[20 Figuren vorher](bilder/figuren/baseline.jpg) · [20 Figuren nachher](bilder/figuren/measured.jpg)

Vergleich mit a1cb7b6 unter Chromium 151.0.7922.34, Three.js r188, WebGL2 über ANGLE Vulkan auf einer RTX 5070 Ti. 1600 × 900 Pixel, zwölf Aufwärmbilder und 60 Messintervalle je Fall. Boden, Schatten und Hauptpass sind enthalten. Alle Figuren werden eingereicht, auch außerhalb des Bildausschnitts. Der Test mischt Bürger und Speerträger ohne zusätzliche Werkzeuge. Die Tabelle zeigt jeweils den alten und neuen Wert. Das 95. Perzentil erfasst den Abstand zwischen Browserbildern.

| Figuren | Abstand | FPS | P95 in ms | Zeichenaufrufe | Dreiecke |
|---:|---:|---:|---:|---:|---:|
| 1 | 12 m | 52,2 → 59 | 16,8 → 16,8 | 19 → 3 | 4.178 → 44.642 |
| 1 | 38 m | 57,1 → 60 | 16,8 → 16,7 | 19 → 3 | 4.178 → 4.762 |
| 1 | 78 m | 60 → 60 | 16,7 → 16,8 | 19 → 3 | 4.178 → 2.114 |
| 20 | 12 m | 60 → 60 | 16,7 → 16,7 | 401 → 41 | 103.410 → 1.046.754 |
| 20 | 38 m | 60 → 60 | 16,7 → 16,8 | 401 → 41 | 103.410 → 112.530 |
| 20 | 78 m | 60 → 60 | 16,8 → 16,8 | 401 → 41 | 103.410 → 52.946 |
| 200 | 12 m | 43,4 → 60 | 50,1 → 16,8 | 4.001 → 401 | 1.034.370 → 10.472.514 |
| 200 | 38 m | 60 → 60 | 16,7 → 16,7 | 4.001 → 401 | 1.034.370 → 1.125.570 |
| 200 | 78 m | 60 → 60 | 16,8 → 16,8 | 4.001 → 401 | 1.034.370 → 529.586 |

Die Nahansicht kostet rund zehnmal so viele Dreiecke wie vorher. In der Fernansicht sinkt die Zahl auf etwa die Hälfte. Die Bildrate ist bei 60 Hz begrenzt. Kurze Einzelmessungen erlauben keine Aussage über dauerhaft stabile Bildraten mit Landschaft, Simulation und großen Armeen. Für eine definierte Mittelklasse-Grafikkarte fehlt noch ein belastbares Ergebnis.

## Reproduktion

Nach dem Start mit Docker Compose und Installation der Entwicklungsabhängigkeiten im Projektordner ausführen. Für den Lasttest wird Hardware-WebGL benötigt. Über CHROMIUM_PATH kann ein vollständiger Chromium-Browser ausgewählt werden. GPU_ICD legt für den Lasttest die Vulkan-Treiberdatei fest.

```sh
npm test
node tools/bench-people.mjs measured
node tests/portrait.mjs tools
GPU=1 node tests/terrain.mjs measured
```

Die Messdaten und Bilder liegen lokal in `build/people` und `build/terrain`. Die Tests prüfen unter anderem beide Fußkontakte, Gewichte, Treffer mit dem Auswahlstrahl und das Freigeben ungenutzter Geometrie.

## Offene Bildarbeit

Die Nahaufnahme zeigt weiterhin starre Schultern, glatte Haut, vereinfachte Haarflächen und sichtbare Gelenkansätze. Finger und Gesicht bleiben in festen Posen. Werkzeuge folgen der Hand, der Auftreffpunkt hängt noch nicht von der Oberfläche des jeweiligen Ziels ab. Die endgültige visuelle Abnahme für [#38](https://github.com/flathack/Earth-Empire/issues/38) steht aus.

## Integrierte AMD-Grafik und Bildaufnahme

Bei [#39](https://github.com/flathack/Earth-Empire/issues/39) trat auf dem Ryzen 7 7800X3D mit RADV und ANGLE Vulkan 1.4.363 ein reproduzierbarer Kontextverlust nach dem ersten Aufruf von `canvas.toDataURL()` auf. Betroffen waren sowohl die alten als auch die neuen Figuren. Auch mit deaktiviertem GPU-Compositing brach der Test ab. Ohne Bildauslese liefen alle neun Fälle durch.

Der Test speichert jetzt über Playwright einen Browser-Screenshot nach der Messung. Damit liefen alle neun Fälle auf AMD und NVIDIA mit GPU-Compositing durch. Auch die sechs Spielansichten aus `tests/terrain.mjs` ließen sich auf AMD mit den dortigen Chromium-Optionen aufnehmen. Der Befund betrifft das Testwerkzeug. Die Ursache im Browser oder Treiber ist ungeklärt.

Beim Kontrolllauf mit 200 Figuren bei 12, 38 und 78 m erreichte die integrierte Grafik 18,9 / 50 / 60 FPS und die RTX 5070 Ti 57,1 / 60 / 60 FPS. Die Nahstufe ist auf der integrierten Grafik für diese Last zu teuer.

Mit `LITE=1` erreichte der AMD-Test bei 1040 × 585 internen Pixeln und 200 Figuren 60 / 59 / 60 FPS. Im Spiel aktiviert [der Parameter lite](http://127.0.0.1:8080/?lite) die reduzierten Einstellungen. Die Messung gilt ausschließlich für die isolierte Figurenszene.
