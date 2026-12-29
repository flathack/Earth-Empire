# Flusswacht in Rust und wgpu

Die [Testszene](../tools/bench/river-scene.js) lädt im Browser die ursprüngliche Zweispielerkarte des Projekts mit beiden Siedlungen. Die drei Aufnahmen zeigen denselben Punkt (−11 m, 4 m) bei vier Sekunden, 42° vertikalem Bildwinkel und fester Belichtung 1,1. Die Abstände sind entlang der Blickrichtung gemessen.

| [38 m](bilder/fluss59/bank-wide.jpg) | [19,25 m](bilder/fluss59/bank-mid.jpg) | [10,89 m](bilder/fluss59/shore.jpg) |
| --- | --- | --- |
| [![RTS](bilder/fluss59/bank-wide.jpg)](bilder/fluss59/bank-wide.jpg) | [![Mittlere Entfernung](bilder/fluss59/bank-mid.jpg)](bilder/fluss59/bank-mid.jpg) | [![Wasserlinie](bilder/fluss59/shore.jpg)](bilder/fluss59/shore.jpg) |

## Was im Bild zu prüfen ist

- Auf [Dorfhöhe](bilder/fluss59/town.jpg) bleiben Holzrahmen, auskragendes Dach, Lehmfüllung, Sockel, die breiten Fahrspuren und der Übergang zur Brücke erkennbar. Pfosten und Geländer treffen die Bohlen. Gemessen an den transformierten Eckpunkten umfasst das Stadtzentrum einschließlich Dach und Anbauten 6,58 × 5,46 × 6,84 m (Breite, Höhe, Tiefe). Die Bauteile wurden visuell geprüft. Eine statische Berechnung liegt nicht vor.
- In der mittleren Ansicht lassen sich die dunkle Kieskante, Schilfgruppen und das vertäute Boot auseinanderhalten. Die Strömung versetzt zwei Wellenmuster, die den Spiegel der gegenüberliegenden Vegetation brechen. Die Wasserfläche liegt bei −0,32 m. Die Tiefe bis zum Flussbett bestimmt die Farbe.
- In der Nahansicht sind Plankennähte, Seilwindungen und Schatten der Ruder auf dem Rumpf zu sehen. Das schwankende Boot belegt am Start 4,23 × 0,96 × 1,27 m einschließlich Ausrüstung. Die erste [Figur](figuren.md) misst im Stand 1,74 m. Die Hände reichen etwa bis zur Oberschenkelmitte. Der Vergleich mit der laufenden Partie zeigt weniger feines Gewebe, ein gleichmäßigeres Gesicht und glattere Steine. Einzelne Grashalme und die Blätter im Dorf zeigen Treppenstufen. Die Fotorealismus-Abnahme bleibt offen.

## Renderweg und Grenzen

Der [Rust-Renderer](../tools/bench/wgpu/src/river.rs) erzeugt aus denselben Instanzen eine Schattenkarte mit 2048 × 2048 Texeln, eine gespiegelte Szene mit 800 × 450 Pixeln, das Hauptbild und zuletzt die Wasserfläche mit Tiefentest. Die Sonne wandert. Der [Shader](../tools/bench/wgpu/src/river.wgsl) schneidet Blätter auch im Schattenpass aus, mischt Farb-, Normalen- und ARM-Karten nach Gelände und dunkelt feuchte Stellen ab. Die [Quellen der Bodenscans](flussufer.md#material-und-herkunft) und eigenen Modelle entsprechen dem Browserprojekt. Die 16 RGBA8-Schichten mit elf Mipstufen belegen zusammen rund 85,3 MiB vor Treiberaufschlägen. Die Grasfarbe wird auf 1024² verkleinert. Stroh und Lehm verwenden die vorhandenen UVs und Farbkarten, ihre separaten Normalenkarten fehlen hier noch.

Three.js erzeugt Geometrie, Materialien und Posen. Rust übernimmt Kamera und alle Zeichenaufrufe. Tiere und Boot bewegen sich, Menschen stehen in der hochaufgelösten Ausgangspose. Die Szene verwendet einen lokalen Spielstart ohne Serverdaten anderer Teilnehmer. Sie enthält weder Kriegsnebel noch Bedienoberfläche. Die laufende Mehrspielerpartie behält ihren bisherigen Renderer und ihre Sichtfilter. Die neue Messung deckt keine generierten Karten oder Geräteverluste ab.

## Reproduktion

Im Projektstamm die [Werkzeuge für wgpu](../tools/bench/wgpu/README.md#reproduktion) einschließlich wasm-bindgen 0.2.131 installieren. Die Variablen unten gelten für das NVIDIA-Testsystem unter Linux. Der Docker-Server stellt die Spielmodule und Assets bereit. Playwright bindet die Messseite und das separate WASM-Paket nur im Test ein.

```bash
npm ci
npm ci --prefix tools/bench --ignore-scripts
npm run build:kernel
bash tools/bench/wgpu/build.sh
docker compose up --wait --build -d
export EARTH_URL=http://127.0.0.1:${EARTH_PORT:-8080}
export NO_COMPOSITOR=1 GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json
for pass in 1 2; do
  for backend in gpu gl; do
    RIVER_OUT=build/river-$backend-$pass node tools/bench/river.mjs "$backend"
  done
done
GPU=1 VK_DRIVER_FILES="$GPU_ICD" node tests/terrain.mjs rust59
```

Der [Browsertest](../tools/bench/river.mjs) kontrolliert Grafikpfad, Materialschichten, Größen, Geometrieumfang und Browserfehler. Er vergleicht vier Kamerabilder und ein weiteres Bild bei sechs Sekunden auf Veränderung. Pro Ansicht folgen auf zwölf Vorlaufbilder 90 Intervalle zwischen Aufrufen von requestAnimationFrame. Die Zahlen enthalten den Browser-Bildtakt und lassen keine Aussage zur maximalen GPU-Rate zu.

## Messung

Ryzen 9 9900X3D, GeForce RTX 4090, NVIDIA 620.85.02, Chromium 161.0.8219.4, Vulkan, GPU-Compositing aus, 1600 × 900. Pro Szene 139 Gruppen mit 27.002 Instanzen und 1.164.422 Dreiecken vor den einzelnen Renderdurchläufen. 42 Gruppen werden pro Bild aktualisiert.

| Grafikpfad | FPS in allen vier Ansichten | p95 Dorf in ms | p95 Ufer weit | p95 mittel | p95 nah |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGPU, Start 1 | 60,0 | 16,7 | 16,8 | 16,8 | 16,7 |
| WebGPU, Start 2 | 60,0 | 16,8 | 16,7 | 16,8 | 16,8 |
| WebGL2, Start 1 | 60,0 | 16,7 | 16,8 | 16,7 | 16,8 |
| WebGL2, Start 2 | 60,0 | 16,8 | 16,7 | 16,7 | 16,7 |

Die acht Paare aus WebGPU und WebGL2 unterscheiden sich nach JPEG-Kodierung (Qualität 76) im Mittel je Farbkanal um 0,73 bis 0,87 von 255 Stufen, gemessen als Betrag der Differenz pro Pixel. Die verlinkten Bilder stammen aus dem ersten WebGPU-Lauf. Der bestehende Test mit 200 Soldaten erreichte auf beiden Pfaden weiterhin 60 FPS. Zusätzlich wurden alle sechs Kamerabilder der Docker-Partie aufgenommen. Andere GPUs und der Vergleich zur Originalausgabe stehen aus.
