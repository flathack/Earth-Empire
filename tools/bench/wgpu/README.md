# Rust und wgpu bei 200 Soldaten

Die [Flussstudie](../../../docs/fluss-rust.md) prüft zusätzlich die Siedlung aus drei Kamerahöhen mit demselben Grafikgerät.

Der [Rust-Renderer](src/lib.rs) verwendet wgpu 31.0.1 und dieselben [drei Geometrien und Bewegungen](../scene.js) wie Three.js und Babylon.js. Beim Start übergibt der [Browser](../wgpu.js) Positionen, Normalen, Vertexfarben und Instanzmatrizen. Pro Bild folgen Kamera und 200 Matrizen mit zusammen 12.800 Byte. Rust erzeugt die Projektion, die Schattenkarte und das Farbbild. Beide APIs verwenden denselben [Shader](src/scene.wgsl). Der angeforderte Grafikpfad ist fest vorgegeben. Ein fehlender WebGPU-Adapter wird als Ausfall protokolliert.

## Reproduktion

Unter Linux mit Wayland, Godot 4.8, ImageMagick 7, Rust und dem WASM-Ziel aus dem Projektstamm starten. Die Skripte rufen lokale Dateien über Playwright auf. Es ist kein zusätzlicher Webserver nötig.

```bash
npm ci
npm ci --prefix tools/bench --ignore-scripts
npx playwright install chromium firefox
cargo install --locked --version 0.2.131 wasm-bindgen-cli
bash tools/bench/wgpu/build.sh
cd tools/bench
bash wgpu/matrix.sh
node wgpu/report.mjs > output/results.jsonl
```

Die Vorgaben für die integrierte GPU sind `AMD_DRM=/dev/dri/renderD129` und `AMD_PCI=pci-0000_16_00_0`. Mit `ls -l /dev/dri/by-path` prüfen und bei Bedarf anpassen. `AMD_ICD` und `NVIDIA_ICD` können andere Vulkan-Manifeste angeben. Der normale Wayland-Desktop verwendet auf diesem Rechner NVIDIA. Der Test kontrolliert die Herstellerfamilien. Bei Firefox prüft er zusätzlich alle geöffneten DRM-Rendergeräte, da Firefox Modellnamen maskiert. Alle Messbilder und Protokolle landen in `tools/bench/output/`. Das separate Cargo-Projekt zieht keine Grafikabhängigkeiten in Spielserver oder Simulationskern.

## Messmethode

- Ryzen 9 9900X3D mit integrierter Radeon-Grafik, Mesa 26.3.3, GeForce RTX 4090 mit NVIDIA 620.85.02. Chromium 161.0.8219.4 läuft ohne Fenster mit ANGLE/Vulkan und deaktiviertem GPU-Compositing, Firefox 162.0.1 im Fenster. Die Browser haben unterschiedliche Bildtakte.
- Pro Kombination zwei Starts mit frischem Browserprozess. Je 12 Vorlaufbilder und 60 Intervalle einer vollständigen Kamerafahrt bei 1920 × 1080 ohne MSAA. p50 und p95 sind der 30. und der 57. sortierte Wert. Die Zeit bis zum ersten Bild läuft ab Dokumentstart bis zur ersten abgeschlossenen Einreichung einschließlich lokaler Ressourcen und Initialisierung. Sie enthält keinen Browserstart und keinen Internettransfer.
- Der Speicherwert ist die Summe der RSS aller Browserprozesse einschließlich Unterprozessen nach dem Bildvergleich im Browser. Geteilte Seiten können mehrfach zählen. Der Messpunkt enthält die JPEG-Aufnahme. GPU-Speicher und Spitzenverbrauch lassen sich daraus nicht ableiten.
- 279.772 Dreiecke, 42° vertikaler Bildwinkel, Radius 35, Kamerahöhe 31, Sonnenrichtung aus (−34, 46, 22), Schattenkarte 1024². wgpu verwendet diffuse Beleuchtung mit Himmels- und Bodenfarbe. Three.js und Babylon.js rechnen mit ihren Materialmodellen. [Godot](../../godot-bench/README.md) verwendet dieselben Modelle und Bewegungen mit eigener Lichtskala und Umgebungsfarbe. Die Beleuchtung ist deshalb nur näherungsweise vergleichbar.

## Ergebnisse vom 29.12.2026

Die [52 Protokolle](results.jsonl) enthalten 36 Browserläufe mit Bildern, zwölf fehlgeschlagene WebGPU-Abfragen und vier native Läufe. In jeder Tabellenzelle steht Lauf A vor Lauf B. Auf Firefox gab es auf beiden GPUs bei allen drei Renderern in beiden Durchgängen keinen WebGPU-Adapter. Es wurden dort keine WebGPU-Zeiten durch WebGL-Messungen ersetzt.

| Browser | GPU | Renderer | Erstes Bild (ms) | RSS (MiB) | p50 (ms) | p95 (ms) |
|---|---|---|---:|---:|---:|---:|
| Chromium | Radeon | wgpu WebGL 2 | 132 / 132 | 583 / 584 | 16,7 / 16,7 | 16,8 / 16,7 |
| Chromium | Radeon | Three.js WebGL 2 | 87 / 84 | 560 / 555 | 16,7 / 16,7 | 17,1 / 16,8 |
| Chromium | Radeon | Babylon.js WebGL 2 | 520 / 517 | 607 / 597 | 16,6 / 16,7 | 17,1 / 17,6 |
| Chromium | Radeon | wgpu WebGPU | 128 / 126 | 589 / 582 | 16,7 / 16,7 | 16,8 / 16,8 |
| Chromium | Radeon | Three.js WebGPU | 164 / 144 | 580 / 579 | 16,7 / 16,7 | 16,7 / 16,8 |
| Chromium | Radeon | Babylon.js WebGPU | 549 / 534 | 625 / 620 | 16,7 / 16,7 | 16,7 / 16,7 |
| Chromium | RTX 4090 | wgpu WebGL 2 | 257 / 224 | 730 / 699 | 16,7 / 16,7 | 16,8 / 16,7 |
| Chromium | RTX 4090 | Three.js WebGL 2 | 181 / 199 | 704 / 666 | 16,7 / 16,7 | 16,8 / 16,8 |
| Chromium | RTX 4090 | Babylon.js WebGL 2 | 540 / 506 | 762 / 729 | 16,7 / 16,7 | 16,8 / 16,8 |
| Chromium | RTX 4090 | wgpu WebGPU | 290 / 259 | 754 / 727 | 16,7 / 16,7 | 16,7 / 16,8 |
| Chromium | RTX 4090 | Three.js WebGPU | 341 / 310 | 746 / 723 | 16,7 / 16,7 | 16,8 / 16,8 |
| Chromium | RTX 4090 | Babylon.js WebGPU | 603 / 561 | 798 / 760 | 16,7 / 16,7 | 16,7 / 16,7 |
| Firefox | Radeon | wgpu WebGL 2 | 255 / 280 | 980 / 965 | 7,0 / 7,0 | 13,0 / 8,0 |
| Firefox | Radeon | Three.js WebGL 2 | 240 / 246 | 938 / 933 | 7,0 / 7,0 | 19,0 / 15,0 |
| Firefox | Radeon | Babylon.js WebGL 2 | 750 / 769 | 1057 / 1056 | 8,0 / 7,0 | 21,0 / 27,0 |
| Firefox | RTX 4090 | wgpu WebGL 2 | 291 / 279 | 1135 / 1080 | 7,0 / 7,0 | 8,0 / 8,0 |
| Firefox | RTX 4090 | Three.js WebGL 2 | 296 / 281 | 1118 / 1065 | 7,0 / 7,0 | 8,0 / 8,0 |
| Firefox | RTX 4090 | Babylon.js WebGL 2 | 827 / 755 | 1231 / 1178 | 7,0 / 7,0 | 8,0 / 8,0 |

Im zweiten Firefox-Lauf mit Radeon und Babylon.js hatten zwei aufeinanderfolgende Aufrufe denselben Millisekundenwert. Das Intervall von 0 ms bleibt zusammen mit den vorherigen 27 ms in der Stichprobe. Die 60 Intervalle pro Durchgang sind kurz. Beide Browser können die Ergebnisse durch ihren eigenen Bildtakt begrenzen.

### Godot Compatibility auf Wayland

Godot 4.8 läuft nativ mit deaktivierter Vertikalsynchronisation. Gemessen wird zwischen zwei Signalen `frame_post_draw` in einem 1920 × 1080 großen SubViewport. Die Startzeit beginnt im Skript. Der Speicherwert stammt vom Renderer. Weder diese Zeit noch der Grafikspeicher sind direkt mit Browserlaufzeit und RSS vergleichbar.

| GPU | Erstes Bild (ms) | Grafikspeicher (MiB) | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|---:|
| Radeon | 23,5 / 23,8 | 27,8 / 27,8 | 4,096 / 4,104 | 4,167 / 4,179 |
| RTX 4090 | 14,8 / 18,4 | 33,9 / 36,0 | 0,191 / 0,189 | 0,301 / 0,505 |

## Bildvergleich und Entscheidung

Die Prüfsummen und der normierte quadratische Mittelwert der Farbabweichungen (RMSE) beziehen sich jeweils auf das letzte Bild. Die Vergleichsaufnahme ist Three.js WebGL 2 im selben Lauf auf demselben Gerät, bei Godot die Chromium-Aufnahme. Der Wert misst Bildunterschiede einschließlich JPEG-Kompression und Farbraum. Ein kleinerer Abstand zur gewählten Vergleichsaufnahme belegt keine höhere Detailqualität.

Bei wgpu liegen die Abstände zwischen 0,0337 und 0,0346, bei Three.js WebGPU um 0,007, bei Babylon.js um 0,129 und bei Godot um 0,096. Die beiden Formationen, die Hütten und die Brücke liegen bei wgpu wie erwartet. Die Ufer sind etwas dunkler als bei Three.js, bei Babylon.js heller. Außerhalb der Schattenkarte verhindert der Shader eine Wiederholung der letzten Schattenzeile. Im Chromium-Bild der RTX 4090 betrug die Abweichung zwischen den beiden wgpu-Pfaden rund 0,007.

**Empfehlung für den nächsten Rust-Prototyp** ist wgpu mit WebGPU bei erfolgreicher Geräteinitialisierung und einem eigenen WebGL-2-Start, falls kein Adapter verfügbar ist. Die Messreihe hat beide Pfade explizit gestartet. Sie prüft keinen automatischen Wechsel bei einem Geräteverlust. Der höchste p95 für wgpu lag auf der Radeon bei 16,8 ms in Chromium und 13 ms in Firefox. Auf der RTX 4090 waren es 16,8 ms und 8 ms. Alle liegen unter 33 ms. Die kurzen Läufe der vereinfachten Szene erlauben keine Zusage für die vollständige Spielkarte.

**Für die aktuelle Flusskarte bleibt Three.js WebGL 2 sinnvoll.** Auf Chromium ist der Bildtakt bei den meisten Varianten nahezu gleich. Three.js WebGL 2 kommt dort schneller zum ersten Bild als wgpu und benötigt keine Portierung. Ein Wechsel zu Babylon.js oder Godot würde Eingabe, Materialdefinitionen und Szenenverwaltung betreffen. Für Godot fehlt zudem ein vergleichbarer Browserexport.

Das wgpu-Modul umfasst lokal 3.169.165 Byte WASM und 111.249 Byte JavaScript für die Bindings. Der gemeinsame glTF-Import und die Animation hängen im Versuch weiterhin von Three.js ab. Für einen eigenständigen Client fehlen ein Rust-Importpfad, PBR-Materialien, animierte Gelenke, Gelände, Wasser, Vegetation, Kriegsnebel, Auswahl und Wiederherstellung nach Geräteverlust. Vor einer Umstellung sind dieselben Messungen in der vollständigen Spielansicht und längere Läufe mit GPU-Zeitmessung erforderlich.
