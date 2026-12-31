# Flusswacht in Rust und wgpu

Die [Testszene](../tools/bench/river-scene.js) lädt im Browser die ursprüngliche Zweispielerkarte des Projekts mit beiden Siedlungen. Die drei Aufnahmen zeigen denselben Punkt (−11 m, 4 m) bei vier Sekunden, 42° vertikalem Bildwinkel und fester Belichtung 1,1. Die Abstände sind entlang der Blickrichtung gemessen.

| [38 m](bilder/fluss59/bank-wide.jpg) | [19,25 m](bilder/fluss59/bank-mid.jpg) | [10,89 m](bilder/fluss59/shore.jpg) |
| --- | --- | --- |
| [![RTS](bilder/fluss59/bank-wide.jpg)](bilder/fluss59/bank-wide.jpg) | [![Mittlere Entfernung](bilder/fluss59/bank-mid.jpg)](bilder/fluss59/bank-mid.jpg) | [![Wasserlinie](bilder/fluss59/shore.jpg)](bilder/fluss59/shore.jpg) |

## Was im Bild zu prüfen ist

- Auf [Dorfhöhe](bilder/fluss59/town.jpg) bleiben Holzrahmen, auskragendes Dach, Lehmfüllung, Sockel, die breiten Fahrspuren und der Übergang zur Brücke erkennbar. Pfosten und Geländer treffen die Bohlen. Gemessen an den transformierten Eckpunkten umfasst das Stadtzentrum einschließlich Dach und Anbauten 6,58 × 5,46 × 6,84 m (Breite, Höhe, Tiefe). Die Bauteile wurden visuell geprüft. Eine statische Berechnung liegt nicht vor.
- In der mittleren Ansicht lassen sich die dunkle Kieskante, Schilfgruppen und das vertäute Boot auseinanderhalten. Die Strömung versetzt zwei Wellenmuster, die den Spiegel der gegenüberliegenden Vegetation brechen. Die Wasserfläche liegt bei −0,32 m. Die Tiefe bis zum Flussbett bestimmt die Farbe.
- In der Nahansicht sind Plankennähte, Seilwindungen und Schatten der Ruder auf dem Rumpf zu sehen. Das schwankende Boot belegt am Start 4,23 × 0,96 × 1,27 m einschließlich Ausrüstung. Die erste [Figur](figuren.md) misst im Stand 1,74 m. Die Hände reichen etwa bis zur Oberschenkelmitte. Der Vergleich mit der laufenden Partie zeigt weniger feines Gewebe, ein gleichmäßigeres Gesicht und glattere Steine. Einzelne Grashalme und die Blätter im Dorf zeigen Treppenstufen. Die Fotorealismus-Abnahme bleibt offen.

Die [Radeon-Messung mit getrennten Durchläufen](fluss-radeon.md) enthält den aktuellen Vergleich und die Grenzen der Optimierung.

## Renderweg und Grenzen

Der [Rust-Renderer](../tools/bench/wgpu/src/river.rs) erzeugt aus denselben Instanzen eine Schattenkarte mit 2048 × 2048 Texeln für WebGPU oder 1536 × 1536 für WebGL2, eine gespiegelte Szene mit halber Breite und Höhe, das Hauptbild und zuletzt die Wasserfläche mit Tiefentest. Die Sonne wandert. Der [Shader](../tools/bench/wgpu/src/river.wgsl) schneidet Blätter auch im Schattenpass aus, mischt Farb-, Normalen- und ARM-Karten nach Gelände und dunkelt feuchte Stellen ab. Die [Quellen der Bodenscans](flussufer.md#material-und-herkunft) und eigenen Modelle entsprechen dem Browserprojekt. Die 17 RGBA8-Schichten einschließlich der eigenen Baumrinde mit elf Mipstufen belegen zusammen rund 90,7 MiB vor Treiberaufschlägen. Die Grasfarbe wird auf 1024² verkleinert. Stroh und Lehm verwenden die vorhandenen UVs und Farbkarten, ihre separaten Normalenkarten fehlen hier noch.

Three.js erzeugt Geometrie, Materialien und Posen. Rust übernimmt Kamera und alle Zeichenaufrufe. Tiere und Boot bewegen sich, Menschen stehen standardmäßig in der hochaufgelösten Ausgangspose. Die Szene verwendet einen lokalen Spielstart ohne Serverdaten anderer Teilnehmer. Sie enthält weder Kriegsnebel noch Bedienoberfläche. Die laufende Mehrspielerpartie behält ihren bisherigen Renderer und ihre Sichtfilter. Die neue Messung deckt keine generierten Karten oder Geräteverluste ab.

## Bewegte Figuren in der Vergleichsszene

Mit `export RIVER_PEOPLE=1` vor der Messschleife bewegen sich acht Bürger und vier Soldaten im Stand. Three.js liefert die Gelenkmatrizen. Der Rust-Renderer überträgt je Bild 176 Matrizen (11.264 Byte). Derselbe Shader verformt Positionen und Normalen für Hauptbild, Spiegelung und Schatten. Das Szenenlimit liegt bei 252 Matrizen und drei Einflüssen je Eckpunkt. Der Vergleich prüft weder Marsch- und Arbeitsaufträge noch die laufende Mehrspielerpartie.

[Stand bei vier Sekunden](bilder/fluss59/people-4.jpg) und [bei sechs Sekunden](bilder/fluss59/people-6.jpg) zeigen die WebGPU-Aufnahme. Für diese Kontrolle bleiben Umgebung und Kamera unverändert. Nur die Figurenzeit läuft vor und zurück. Beide Grafikpfade lieferten unterschiedliche Bilder und nach dem Zurückstellen auf vier Sekunden wieder das erste JPEG bytegleich.

Messung auf Basis von 6ac9cae am lokalen Rust-Server, Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4, Vulkan, 1600 × 900. Zwei Durchläufe mit bewegten Figuren je Grafikpfad, vier Kameras, jeweils 90 Intervalle. Die zusätzliche Nahaufnahme wurde im zweiten Durchgang höher ausgerichtet. Die vier Messkameras blieben unverändert. WebGPU und WebGL2 erreichten jeweils 60 FPS bei p95 von 16,7 bis 16,8 ms. Ein Kontrolllauf mit statischen Figuren je Grafikpfad erreichte ebenfalls 60 FPS.

**Bildvergleich offen.** Alle acht direkten Vergleiche von WebGPU und WebGL2 bestanden. Alle 16 Vergleiche mit den bisherigen Referenzbildern überschritten die Toleranz. Der Bericht endet deshalb mit Fehlerstatus. Schon die statische Kontrolle mit reparierter Rindenschicht und ohne neuen Gelenkshader überschritt bei allen vier Kameras auf beiden Pfaden die Toleranz. In der Dorfansicht unterscheiden sich unter anderem Baumkronen, Beeren und Gebäude. Gegen diese statische Kontrolle blieb die größte mittlere Kachelabweichung bei identischer Figurenzeit unter 0,23 von 255. Die historischen Bilder und Grenzwerte bleiben unverändert.

## Reproduktion

Im Projektstamm die [Werkzeuge für wgpu](../tools/bench/wgpu/README.md#reproduktion) einschließlich wasm-bindgen 0.2.131 installieren. Die Variablen unten gelten für das NVIDIA-Testsystem unter Linux. Der Docker-Server stellt die Spielmodule und Assets bereit. Playwright bindet die Messseite und das separate WASM-Paket nur im Test ein.

```bash
npm ci
npm ci --prefix tools/bench --ignore-scripts
npm run build:kernel
bash tools/bench/wgpu/build.sh
docker compose up --wait --build -d
export EARTH_URL=http://127.0.0.1:${EARTH_PORT:-8080}
unset CHROMIUM QUICK
export NO_COMPOSITOR=1 GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json
export RIVER_HEIGHT=900
prefix=build/river
for pass in 1 2; do
  for backend in gpu gl; do
    RIVER_OUT=$prefix-$backend-$pass node tools/bench/river.mjs "$backend" || exit 1
  done
done
node tools/bench/river-report.mjs "$prefix" > "$prefix.json"
GPU=1 VK_DRIVER_FILES="$GPU_ICD" node tests/terrain.mjs rust59
```

Der [Browsertest](../tools/bench/river.mjs) kontrolliert Grafikpfad, Materialschichten, Größen, Geometrieumfang und Browserfehler. Er vergleicht vier Kamerabilder und ein weiteres Bild bei sechs Sekunden auf Veränderung. Pro Ansicht folgen auf zwölf Vorlaufbilder 90 Intervalle zwischen Aufrufen von requestAnimationFrame. Die Zahlen enthalten den Browser-Bildtakt und lassen keine Aussage zur maximalen GPU-Rate zu.

## Wiederholbarer Bildvergleich

Auf dem Ryzen 7 7800X3D traten [Geräteverluste](fluss-radeon.md#geräteverlust-auf-dem-ryzen-7-7800x3d) auf. Dort bis zur Klärung keine weiteren Lastläufe starten. Für andere integrierte Radeon-Geräte `GPU_ICD=/usr/share/vulkan/icd.d/radeon_icd.json` und einen eigenen Ausgabepfad setzen. `RIVER_HEIGHT=720` wählt 1280 × 720, mit 640 × 360 Pixeln für die Reflexion. Die Schattenauflösung hängt vom Grafikpfad ab. Zwei Starts je Pfad getrennt ausführen. Die Messung benötigt die zu Playwright gehörende Chromium Headless Shell und ImageMagick 7.

Nach jeder Zeitmessung zeichnet der Browser dieselbe Pose sechs Mal, bevor er die Seite aufnimmt. Das vermeidet veraltete Bilder bei verzögerter Ausgabe. Erst nach vollständigem Durchlauf einschließlich der Animationsprüfung wird `frames.jsonl` geschrieben. Ein Abbruch entfernt das frühere Messprotokoll des jeweiligen Starts. Der [Vergleich](../tools/bench/river-report.mjs) lehnt Kurzläufe, fehlende Ansichten, ungleiche Auflösungen und wechselnde Geräte innerhalb eines Pfads ab. Er prüft die Herstellerangabe zwischen den Pfaden. Bei zwei Karten desselben Herstellers muss die Gerätewahl zusätzlich überprüft werden.

Die mittlere absolute Abweichung pro RGB-Kanal wird über das Bild und in 16 × 9 Teilflächen berechnet. Mehr als 3 von 255 Stufen insgesamt oder mehr als 15 in einer Teilfläche lösen einen Fehler aus. Diese Projektgrenzen sollen grobe Abweichungen sichtbar machen. Sie belegen keine fotorealistische Qualität. Die beiden Pfade werden in Aufnahmegröße verglichen. Beim Vergleich von 720p mit dem hinterlegten 900p-Bild werden beide auf 320 × 180 verkleinert. Der Bericht listet Bildfehler in `failures` und Messungen unter 30 FPS in `below30` getrennt auf.

## Messung vor der Radeon-Optimierung

Ryzen 9 9900X3D, GeForce RTX 4090, NVIDIA 620.85.02, Chromium 161.0.8219.4, Vulkan, GPU-Compositing aus, 1600 × 900. Pro Szene 139 Gruppen mit 27.002 Instanzen und 1.164.422 Dreiecken vor den einzelnen Renderdurchläufen. 42 Gruppen werden pro Bild aktualisiert.

| Grafikpfad | FPS in allen vier Ansichten | p95 Dorf in ms | p95 Ufer weit | p95 mittel | p95 nah |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGPU, Start 1 | 60,0 | 16,7 | 16,8 | 16,8 | 16,7 |
| WebGPU, Start 2 | 60,0 | 16,8 | 16,7 | 16,8 | 16,8 |
| WebGL2, Start 1 | 60,0 | 16,7 | 16,8 | 16,7 | 16,8 |
| WebGL2, Start 2 | 60,0 | 16,8 | 16,7 | 16,7 | 16,7 |

Die acht Paare aus WebGPU und WebGL2 unterscheiden sich nach JPEG-Kodierung (Qualität 76) im Mittel je Farbkanal um 0,73 bis 0,87 von 255 Stufen, gemessen als Betrag der Differenz pro Pixel. Die verlinkten Bilder stammen aus dem ersten WebGPU-Lauf. Der bestehende Test mit 200 Soldaten erreichte auf beiden Pfaden weiterhin 60 FPS. Zusätzlich wurden alle sechs Kamerabilder der Docker-Partie aufgenommen. Andere GPUs und der Vergleich zur Originalausgabe stehen aus.

## Gegenprüfung auf zwei GPUs am 29.12.2026

Ryzen 7 7800X3D, RTX 5070 Ti mit NVIDIA 620.85.02 und integrierte Radeon mit Mesa 26.3.3, Playwright Chromium Headless Shell 161.0.8219.4, ANGLE/Vulkan, GPU-Compositing aus. Die Angaben sind die Spannen über zwei getrennte Starts. Die letzte Spalte enthält die höchste gemessene p95-Bildzeit aus den acht Einzelmessungen der Zeile.

| Gerät | API | Auflösung | Dorf FPS | Ufer weit FPS | Ufer mittel FPS | Nah FPS | p95 max. in ms |
|---|---|---|---:|---:|---:|---:|---:|
| RTX 5070 Ti | WebGPU | 1600 × 900 | 53,5–60 | 60 | 60 | 60 | 17,1 |
| RTX 5070 Ti | WebGL2 | 1600 × 900 | 60 | 60 | 60 | 60 | 16,8 |
| Radeon | WebGPU | 1600 × 900 | 35,5–38 | 49,2–50,7 | 43,4–45,9 | 46,6–48,4 | 40,0 |
| Radeon | WebGL2 | 1600 × 900 | 25,9–27 | 32,3–32,5 | 31,5–33,2 | 31–32,2 | 46,5 |
| Radeon | WebGPU | 1280 × 720 | 39,7–43,7 | 56,5–60 | 54,4–58,7 | 53,3–58,4 | 37,0 |
| Radeon | WebGL2 | 1280 × 720 | 28,1–28,4 | 36,1–37,2 | 35,5 | 34,8–36,3 | 42,2 |

Alle 24 Bildpaare bestanden den Vergleich beider Pfade und mit den Projektbildern. Zwischen den Pfaden lagen die mittleren Abweichungen bei 0,63 bis 0,84 von 255 Stufen. Die vier Werte unter 30 FPS betreffen die WebGL2-Dorfansicht der Radeon (#156). Eine niedrigere Auflösung reicht hier allein nicht. Die 48 Messungen gelten nur für diese Szene. Sechs weitere Kamerabilder im Docker-Spiel bestätigten Terrain und Sichtfilter im bisherigen Renderer.

Fehlversuche außerhalb der Tabelle gehören zur Kompatibilitätsprüfung (#89). Chromium 151 lieferte auf beiden Geräten trotz erkanntem WebGPU-Adapter schwarze Seitenbilder. Der vollständige Chromium 161 fand in der getesteten Headless-Konfiguration keinen WebGPU-Adapter. Bei einem Versuch mit direktem Canvas-Auslesen verlor ANGLE auf der Radeon das Vulkan-Gerät. Der Vergleich nutzt daher Seitenaufnahmen mit der Headless Shell, meldet leere Bilder und bricht bei WebGL-Kontextverlust ab. Eine Wiederherstellung des Gerätes wurde hier nicht nachgewiesen.
