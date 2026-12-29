# Firefox und Chromium mit dem Rust-Spielkern

Messung vom 29.12.2026 auf dem Stand `170ed4c` im Docker-Container. Der Browser lädt für alle drei Ansichten der Flusssiedlung dasselbe `earth_sim.wasm`. Der Profiler liest die Prüfsumme aus der tatsächlich empfangenen Antwort und bricht bei einem Wechsel ab. Die Szene verwendet weiterhin Three.js und WebGL 2. Die Übertragung auf wgpu sowie der Vergleich mit einer vollständigen Rust-Partie aus #87 stehen aus.

## Wiederholen

Es gilt der [Linux-Aufbau des ersten Vergleichs](../README.md) mit 1920 × 1080, vollen Details, einem Spieler und je 180 Bildintervallen. Firefox 162.0.1 nutzt das beschleunigte Display für beide GPUs. Chromium 161.0.8219.4 nutzt das Display auf der RTX 4090 und läuft auf der integrierten Grafik des Ryzen 9 9900X3D mit ANGLE-Vulkan ohne Fenster. Die verschiedenen Wege der Bildausgabe begrenzen den Vergleich, besonders bei der Bildrate. Mesa 26.3.3 und NVIDIA 620.85.02. Vor dem Start die lokalen PCI-Adressen und Geräteknoten prüfen.

```sh
export CHROMIUM_PATH="$(node -p "require('playwright').chromium.executablePath()")"
for run in a b
do
  PROFILE_LABEL=gpu102-firefox-nvidia-$run PROFILE_GPU=nvidia PROFILE_BROWSER=firefox PROFILE_HEADED=1 node tools/profile.mjs
  PROFILE_LABEL=gpu102-chromium-nvidia-$run PROFILE_GPU=nvidia DEFAULT_GRAPHICS=1 PROFILE_HEADED=1 node tools/profile.mjs
  PROFILE_LABEL=gpu102-firefox-amd-$run PROFILE_GPU=amd PROFILE_BROWSER=firefox PROFILE_HEADED=1 \
    DRI_PRIME=pci-0000_16_00_0 MOZ_DRM_DEVICE=/dev/dri/renderD129 \
    __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
    __GLX_VENDOR_LIBRARY_NAME=mesa node tools/profile.mjs
  PROFILE_LABEL=gpu102-chromium-amd-$run PROFILE_GPU=amd \
    VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json node tools/profile.mjs
done
node tests/profile-timeout.mjs
```

Firefox gab verallgemeinerte Modellnamen aus. Mit `PROFILE_GPU` muss bei jeder Kamerafahrt die Herstellerkennung der geöffneten Render-Geräte aus sysfs zum WebGL-Renderer passen. Auf diesem Rechner war das bei AMD ausschließlich `renderD129` (0x1002), bei NVIDIA ausschließlich `renderD128` (0x10de). Bei Chromium entscheidet die konkrete ANGLE-Kennung, da der Browser beide Geräte öffnen kann. Die Herstellerprüfung allein unterscheidet keine zwei Karten desselben Herstellers. CPU-Messungen mit `ALLOW_SOFTWARE=1` benötigen einen separaten Lauf ohne `PROFILE_GPU`.

Der Profiler entfernt auch vor einem fehlgeschlagenen Browserstart den vorherigen Erfolgsbericht des gewählten Verzeichnisses. Die Frist von 60 Sekunden gilt je Kamerafahrt. Erst nach allen drei Ansichten und dem Schließen des Browsers entsteht `report.json`. Der [Abbruchtest](firefox-timeout.json) hinterlegt einen alten Bericht und prüft bei einer Frist von 100 ms den Fehlerstatus, die Kamerastufe und die Entfernung des alten Berichts.

## Ergebnisse

Start und p50 / p95 in Millisekunden. RSS in MiB nach Spielhöhe, Nahsicht und Übersicht, einschließlich mehrfach gezählter gemeinsamer Seiten. Die Rohberichte enthalten zusätzlich die Ladezeit jeder Ansicht ab Navigation und die Dauer der Messung. Bei den Folgestufen zählt das Neuladen zur Messdauer.

| Lauf | Start | RSS | Spielhöhe | Nahsicht | Übersicht |
|---|---:|---|---|---|---|
| [firefox-nvidia-a](firefox-nvidia-a.json) | 1187 | 1464 / 1873 / 2150 | 7,0 / 7,0 | 7,0 / 14,0 | 7,0 / 7,0 |
| [firefox-nvidia-b](firefox-nvidia-b.json) | 917 | 1457 / 1881 / 2116 | 7,0 / 13,0 | 7,0 / 7,0 | 7,0 / 7,0 |
| [chromium-nvidia-a](chromium-nvidia-a.json) | 1544 | 1557 / 1670 / 1715 | 6,9 / 7,0 | 6,9 / 7,0 | 6,9 / 7,0 |
| [chromium-nvidia-b](chromium-nvidia-b.json) | 1130 | 1539 / 1647 / 1704 | 6,9 / 7,0 | 6,9 / 7,0 | 6,9 / 7,0 |
| [firefox-amd-a](firefox-amd-a.json) | 954 | 1260 / 1493 / 1706 | 21,0 / 30,0 | 24,0 / 48,0 | 14,0 / 28,0 |
| [firefox-amd-b](firefox-amd-b.json) | 912 | 1225 / 1485 / 1700 | 20,0 / 30,0 | 28,0 / 35,0 | 14,0 / 20,0 |
| [chromium-amd-a](chromium-amd-a.json) | 895 | 1360 / 1468 / 1519 | 16,7 / 33,4 | 33,3 / 33,4 | 16,7 / 16,8 |
| [chromium-amd-b](chromium-amd-b.json) | 902 | 1351 / 1458 / 1421 | 16,7 / 33,4 | 33,3 / 33,4 | 16,7 / 16,8 |

Alle 24 Ansichten der acht abgeschlossenen Läufe verwendeten denselben WASM-Stand. In den vollständigen Messreihen auf NVIDIA lag p95 bei höchstens 14 ms. Ein weiterer [Chromium-Lauf](chromium-timeout.json) blieb nach der ersten Kamerafahrt in der Nahsicht hängen. Nach 60 Sekunden endete er mit Fehlerstatus. Die Ursache ist offen. Die Wiederholung mit unveränderten Optionen gelang. Auf der integrierten Grafik verfehlten beide Browser in der Nahsicht das vorläufige Ziel von 33 ms. Firefox erreichte dort 35 und 48 ms.

## Bildvergleich

Die PNG-Aufnahmen vor der Drehung wurden je Lauf und GPU zwischen Firefox und Chromium verglichen. Die Werte zeigen den normierten quadratischen Mittelwert der Kanalabweichungen (RMSE) in Prozent. Sie umfassen die Benutzeroberfläche, laufende Animationen und Unterschiede beim Zeichnen der Schrift. Daraus allein folgt keine Freigabe der Bildqualität.

| Gerät und Lauf | Spielhöhe | Nahsicht | Übersicht |
|---|---:|---:|---:|
| NVIDIA a | 4,23 | 4,19 | 4,12 |
| NVIDIA b | 4,19 | 4,07 | 4,13 |
| AMD a | 4,93 | 4,82 | 4,93 |
| AMD b | 4,94 | 4,79 | 4,93 |

Die Aufnahmen bleiben im lokalen Messverzeichnis. ImageMagick gibt den normierten Wert in Klammern aus. Bei unterschiedlichen Bildern liefert `compare` Status 1.

```sh
magick compare -metric RMSE build/bench/gpu102-firefox-amd-a/detail.png \
  build/bench/gpu102-chromium-amd-a/detail.png null:
```
