# Godot 4.8 Compatibility unter Linux

Dieser native Vergleichslauf zu [Issue #3](https://github.com/flathack/Dawn-to-Orbit/issues/3) prüft den Aufwand der vereinfachten Geometrie aus [dem Browserbenchmark](../bench/scene.js). Für den Webexport fehlten auf dem Testsystem die Godot-Web-Templates. Aussagen über Browserleistung, Download oder WebAssembly-Start lassen sich aus diesen Werten nicht ableiten.

## Ergebnisse vom 29.12.2026

Je Kennzahl ist der Median aus drei warmen Programmstarts angegeben. Die [sechs Einzelmessungen](runs.jsonl) enthalten zusätzlich Maximalzeiten und den vom Renderer gemeldeten Videospeicher in Bytes.

| Gerät | Treiber | Aufbau bis zum ersten Bild | p50 | p95 |
|---|---|---:|---:|---:|
| GeForce RTX 5070 Ti | NVIDIA 620.85.02 | 35,248 ms | 1,537 ms | 4,908 ms |
| Ryzen 7 7800X3D, integrierte GPU | Mesa 26.3.3, radeonsi | 66,496 ms | 4,190 ms | 4,851 ms |

Gemessen auf CachyOS, Linux 7.4.0-1-cachyos x86_64, Wayland und Godot 4.8.stable.official.6b1d9928d mit OpenGL Compatibility. Das kleine Ausgabefenster enthält einen ständig aktualisierten 1920 × 1080 SubViewport ohne MSAA und ohne VSync. Der Bildaufbau beginnt beim Einrichten der Szene im Skript und umfasst den GLB-Import. Prozessstart und Initialisierung des Grafiktreibers liegen davor.

Die Messung verwendet die Zeit zwischen aufeinanderfolgenden `RenderingServer.frame_post_draw`-Signalen. Nach zwölf Vorlaufbildern folgen 60 Messbilder mit einer Kamerarunde. p50 und p95 sind der 30. und der 57. sortierte Messwert. Die Intervalle schließen Treiberpufferung und Systemlast ein. Sie messen weder reine GPU-Zeit noch die auf dem Monitor sichtbare Bildrate. Browsermessungen mit requestAnimationFrame haben einen anderen Takt.

## Szene und Grenzen

- Drei MultiMesh-Gruppen mit flachem Ufer, Wasser und 32 Bohlen, zwei Häusern und 200 Soldaten. Die 200 Matrizen werden pro Bild aktualisiert. Der Renderer meldet sechs Zeichenaufrufe und 279.772 sichtbare Primitive.
- Kamera mit 42° vertikalem Öffnungswinkel in 31 Einheiten Höhe auf einem Kreis mit Radius 35. Licht aus Richtung (−34, 46, 22), gerichteter Schatten mit 1024² Texeln. Godot passt den Schattenbereich an die Kamera an. Umgebungslicht und Belichtung sind dem Compatibility-Renderer angepasst.
- Die Szene dient der Messung. Animation einzelner Gelenke, Echtzeitwasser, Vegetation, Simulation, Netzwerk und Bedienoberfläche der vollständigen Siedlung bleiben außerhalb des Tests. Das letzte Bild wurde per PNG-Ausgabe auf sichtbare Instanzen, Ufer, Brücke und Beleuchtung geprüft.

## Wiederholen

Im Projektstamm mit vorhandener Godot-4.8-Installation und grafischer Sitzung ausführen. Bei Bedarf `GODOT` auf den absoluten Programmpfad setzen. Fehlende Soldatengeometrie lässt sich nach Installation der Hauptprojektabhängigkeiten mit `(cd tools/bench && node export.js)` erzeugen.

```bash
bash tools/godot-bench/run.sh --display-driver wayland
BENCH_PNG=/tmp/earth-bench.png bash tools/godot-bench/run.sh --display-driver wayland
```

Für die integrierte GPU wurde auf diesem Rechner zusätzlich die lokale PCI-Adresse und Mesa ausgewählt. Auf anderen Geräten die Adresse über `ls -l /dev/dri/by-path` prüfen und den tatsächlich verwendeten Renderer in der Ausgabe kontrollieren.

```bash
__EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
  DRI_PRIME=pci-0000_7a_00_0 bash tools/godot-bench/run.sh --display-driver wayland
```
