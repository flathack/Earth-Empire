# Messungen der spielbaren Flusskarte

Die erste Browserfassung nutzt Three.js und WebGL 2. Die Spielsimulation läuft getrennt vom Renderer. Für eine endgültige Wahl fehlen längere Läufe, belastbare Daten für große Armeen und die Prüfung in weiteren Browsern.

- [Isolierter Enginevergleich](../../tools/bench/README.md) mit 200 Soldaten in Three.js und Babylon.js, einschließlich der getesteten WebGPU-Pfade.
- [Nativer Godot-Vergleich](../../tools/godot-bench/README.md) mit derselben vereinfachten Geometrie.
- Die folgenden Messungen erfassen die vollständige Spielansicht von Stand 862e0e0 mit Gelände, Vegetation, Kriegsnebel, Oberfläche, Netzwerk und Startaufstellung. Es war nur der erste Spieler verbunden. Es gab keinen Kampf.

## Kamerafahrten

Chromium Headless 151.0.7922.34 unter Linux, 1920 × 1080 Pixel. Jeweils 180 Zeitintervalle zwischen Animationsbildern bei gedrückter E-Taste. Bilder werden vor jeder Drehung aufgenommen. Die FPS sind Mittelwerte je Ansicht. Wechselnde Last und ein Bildtakt von 60 Hz begrenzen die Aussagekraft.

| Gerät | Spielhöhe | Nahsicht | Übersicht | p95 über die drei Positionen |
|---|---:|---:|---:|---:|
| [AMD Ryzen 7 7800X3D iGPU](amd.json) | 37,8 FPS | 47,0 FPS | 39,3 FPS | 33,4 ms |
| [GeForce RTX 5070 Ti](nvidia-no-compositor.json) | 60,0 FPS | 60,0 FPS | 59,7 FPS | 16,7–16,8 ms |

Bei erzwungenem NVIDIA-Vulkan-Treiber verlor Chromium in der normalen und der reduzierten Auflösung den WebGL-Kontext. Für die NVIDIA-Messung lief Chromium mit deaktiviertem GPU-Compositing. Die WebGL-Ausgabe selbst lief laut ANGLE auf der RTX. Dieses Ergebnis ist an die Startoption gebunden. [Issue #34](https://github.com/flathack/Earth-Empire/issues/34) dokumentiert die Grenzen.

## Reproduktion

Bei laufender lokaler Partie und installiertem Playwright-Browser aus dem Projektstamm ausführen. Die Pfade zur Vulkan-ICD hängen von der Distribution ab. Eine abweichende Browserdatei kann per CHROMIUM_PATH angegeben werden.

```sh
VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json node tools/profile.mjs
NO_COMPOSITOR=1 VK_DRIVER_FILES=/usr/share/vulkan/icd.d/nvidia_icd.json node tools/profile.mjs
```

Jeder Durchlauf ersetzt die Bilder und den Bericht in `build/profile`. Den Ordner vor weiteren Läufen sichern.
