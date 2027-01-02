# Browservergleich für die Flusskarte

Der [Rust-Vergleich mit wgpu](wgpu/README.md) ergänzt dieselbe Szene um einen WASM-Renderer, Firefox, Messungen der Startzeit und des Speichers sowie den Vergleich mit Godot Compatibility.

Der Test zu [Issue #3](https://github.com/flathack/Dawn-to-Orbit/issues/3) prüft in Chromium Headless 151.0.7922.34 die Renderpfade von Three.js 0.188.0 und Babylon.js 9.40.0. Die Playwright-Routen liefern alle Dateien lokal aus. Die Messung benötigt weder einen Spielserver noch externe Shader-Downloads.

## Testlast

- In [scene.js](scene.js) entsteht eine gemeinsame Geometrie aus zwei Ufern, Wasserfläche, 32 Bohlen, zwei Instanzen von [lodge.glb](../../web/lodge.glb) und 200 Instanzen des [Soldaten](soldier.glb). Drei Gruppen, insgesamt 279.772 Dreiecke vor dem Schattenpass. Beide Renderer nutzen dieselben Positionen, Normalen, Vertexfarben und Transformationsmatrizen. Die Einheiten verschieben sich während der Kamerafahrt synchron.
- 1920 × 1080 Pixel ohne MSAA, 42° vertikaler Bildwinkel, eine vollständige Kamerarunde in 31 Einheiten Höhe mit Radius 35. Hemisphärenlicht und gerichtete Sonne, Schattenkarte mit 1024² Texeln und harter Kante. Die Material- und Lichtmodelle der Engines erzeugen unterschiedliche Helligkeiten. Die Korrektur des Schattenversatzes ist auf die jeweilige Engine abgestimmt.
- 12 Vorlaufbilder, anschließend 60 aufeinanderfolgende Intervalle zwischen requestAnimationFrame-Aufrufen. p50 und p95 sind der 30. und der 57. sortierte Wert. Die FPS berechnen sich aus 60 geteilt durch die Summe der Intervalle in Sekunden. Das Programm wartet vor und nach der Messung auf die GPU. Nur die Intervalle fließen in die Zahlen ein.
- Nach dem letzten Messbild rendert der Test dieselbe Kameraposition erneut und liest den Canvas als JPEG. Er prüft auf leere Bilder, Shaderfehler und unerwünschte Software-Fallbacks. Die JPEGs und einzelnen Messungen bleiben unter dem ignorierten Ordner `output/`. Alte Ausgaben vor einem neuen Vergleich separat archivieren.

## Wiederholen

Im Projektstamm mit Node.js und npm beginnen. `CHROMIUM` kann optional auf den absoluten Pfad einer vorhandenen Chromium-Binärdatei zeigen. Ohne diese Variable verwendet Playwright seinen installierten Browser. Für dieselbe Browsergeneration wie bei den Messungen wurde Chromium Build 1234 als vollständiger Chrome im Headless-Modus verwendet.

```bash
npm ci
cd tools/bench
npm ci --ignore-scripts
node run.js software three-gl,babylon-gl
GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json node run.js hardware three-gl,babylon-gl
GPU_ICD=/usr/share/vulkan/icd.d/radeon_icd.json node run.js hardware three-gl,babylon-gl,three-gpu,babylon-gpu
node report.js > comparison.jsonl
```

Die beiden Vulkan-Manifeste gehören zum Testsystem. Bei nur einer GPU genügt etwa `node run.js hardware three-gl,babylon-gl`. Das Sammelskript erwartet die acht oben genannten Geräte- und Engine-Kombinationen. Es verwirft unvollständige Bildreihen und unerwartete Dreieckszahlen. `node export.js` regeneriert bei Bedarf den Soldaten aus dem eigenen Browser-Modell. Für deckungsgleiche Vergleiche die eingecheckte GLB-Datei benutzen.

## Ergebnisse vom 29.12.2026

Linux x86_64, Ryzen 7 7800X3D, Mesa RADV 26.3.3 und NVIDIA 620.85.02. Die Einzelintervalle und Adapterkennungen stehen in [runs.jsonl](runs.jsonl). WebGL2 lief über ANGLE mit Vulkan. WebGPU verwendete den AMD-Adapter RDNA 2. Die Browseroptionen in [launch.js](launch.js) aktivieren experimentelle Pfade ausschließlich für die lokale Messung.

| Gerät | API | Engine | p50 in ms | p95 in ms | FPS |
|---|---|---|---:|---:|---:|
| RTX 5070 Ti | WebGL2 | Three.js | 16,6 | 18,0 | 56,28 |
| RTX 5070 Ti | WebGL2 | Babylon.js | 16,8 | 29,5 | 56,25 |
| Ryzen 7800X3D iGPU | WebGL2 | Three.js | 17,0 | 33,2 | 49,31 |
| Ryzen 7800X3D iGPU | WebGL2 | Babylon.js | 16,7 | 19,1 | 60,01 |
| Ryzen 7800X3D iGPU | WebGPU | Three.js | 16,7 | 23,6 | 59,10 |
| Ryzen 7800X3D iGPU | WebGPU | Babylon.js | 16,6 | 24,9 | 58,51 |
| SwiftShader | WebGL2 | Three.js | 222,2 | 472,3 | 4,31 |
| SwiftShader | WebGL2 | Babylon.js | 274,9 | 545,5 | 3,13 |

Die Hardware-Mediane liegen nahe am 60-Hz-Takt des Browsers. Pro Kombination ist ein kurzer Lauf unter wechselnder Systemlast erfasst. Unterschiede bei p95 können deshalb von gleichzeitig laufender Arbeit stammen. Für eine belastbare Engine-Wahl bleiben längere Wiederholungen mit der vollständigen Spielszene, Firefox, Startzeiten, Speicherbedarf und Qualitätsvergleich erforderlich.

Bei der Auswahl des NVIDIA-Manifests lieferte Chromium für WebGPU keinen verwendbaren Hardware-Adapter. Der WebGPU-Softwareversuch verlor die GPU-Instanz beziehungsweise scheiterte beim Kompilieren. Dafür gibt es keine verwertbaren Leistungswerte. Auf AMD war die WebGPU-Ausgabe per Canvas-Export sichtbar, obwohl der Headless-Seitenscreenshot weiß blieb. Deshalb wird der Canvas direkt geprüft.

Diese Testlast enthält keine Wasser- oder Vegetationsshader, Gelenkanimationen, aktive Spiellogik, Vernetzung oder Benutzeroberfläche. Die Bildintervalle enthalten Browserplanung und GPU-Pufferung. Einen [nativen Godot-Vergleich](../godot-bench/README.md) mit denselben Geometriedaten gibt es separat.
