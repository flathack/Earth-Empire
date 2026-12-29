# Firefox und Chromium auf dem Linux-Desktop

[Wiederholung mit geprüftem Rust/WASM-Spielkern und Kontrolle der Firefox-Geräte](wasm/README.md)

Am 29.12.2026 lief die Flusskarte aus a1727a6 mit einem Spieler, laufender Simulation und vollständigen Grafikdetails. Für jede Kombination wurden zwei Browserprozesse nacheinander gestartet. Die Ausgabe hatte 1920 × 1080 Pixel. Alle Kameras erfassten je 180 Intervalle von `requestAnimationFrame` bei gedrückter E-Taste. Der Test misst die vom Browser gelieferten Bildintervalle, einschließlich der Begrenzung durch den Bildschirm.

## Messaufbau

CachyOS Linux, AMD Ryzen 9 9900X3D, Mesa 26.3.3 und NVIDIA GeForce RTX 4090 mit Treiber 620.85.02. Playwright 1.66.1 verwendete Firefox 162.0.1 und Chromium 161.0.8219.4. Unter Firefox zeigte WebGL allein verallgemeinerte Namen an. Die offenen Geräte der Browserprozesse bestätigten auf der integrierten GPU ausschließlich `renderD129` (PCI 16:00.0, AMD) und auf der dedizierten GPU `renderD128` (PCI 01:00.0, NVIDIA) und `nvidia0`. Bei Chromium ist die konkrete ANGLE-Kennung maßgeblich. Chromium kann beide Geräteknoten öffnen.

Die NVIDIA-Läufe beider Browser und die AMD-Läufe von Firefox liefen mit Fenster auf dem beschleunigten Desktop. Chromium verlor beim Versuch mit erzwungener Mesa-Auswahl im Fenster den Kontext. Der AMD-Vergleich verwendet daher Chromium im Headless-Modus mit RADV und ANGLE-Vulkan. Unterschiedliche Präsentationspfade und wechselnde Hintergrundlast begrenzen den Vergleich. Die Messung gilt für die Startansicht ohne Gefecht.

Vor jedem weiteren Kameratest lädt der Browser denselben Raum neu. So beginnt die Drehung immer mit demselben Winkel, unabhängig von der Dauer der vorherigen Messung. Die Zoomänderung erfolgt über ein Wheel-Ereignis mit festem Pixelwert. Die Kameradistanzen betragen etwa 38, 12 und 77 Karteneinheiten. Die alten Messreihen mit aufeinander aufbauenden Drehungen und browserabhängigen Radbewegungen sind nur bedingt vergleichbar.

## Ergebnisse

Die Spalten für die drei Ansichten enthalten p50 / p95 in Millisekunden. Start misst die Zeit von der ersten Seitennavigation bis zur Online-Anzeige mit gültigem WebGL-Kontext. RSS ist die Summe der residenten Speichermengen aller Browserprozesse in MiB nach jeder Drehung in derselben Reihenfolge. Gemeinsam genutzte Seiten können mehrfach zählen. Die Werte enthalten den Effekt der Seitenwechsel und erlauben keine Aussage über den Grafikspeicher.

| GPU | Browser | Start (ms) | RSS (MiB) | Spielhöhe | Nahsicht | Übersicht |
|---|---|---:|---|---|---|---|
| RTX 4090 | [firefox a](firefox-nvidia-a.json) | 975 | 1473 / 1888 / 2123 | 7,0 / 7,0 | 7,0 / 7,0 | 7,0 / 14,0 |
| RTX 4090 | [firefox b](firefox-nvidia-b.json) | 930 | 1404 / 1866 / 2129 | 7,0 / 7,0 | 7,0 / 7,0 | 7,0 / 7,0 |
| RTX 4090 | [chromium a](chromium-desktop-a.json) | 1116 | 1543 / 1650 / 1609 | 6,9 / 7,0 | 6,9 / 7,0 | 6,9 / 7,0 |
| RTX 4090 | [chromium b](chromium-desktop-b.json) | 1149 | 1549 / 1656 / 1613 | 6,9 / 7,0 | 6,9 / 7,0 | 6,9 / 7,0 |
| AMD | [firefox a](firefox-amd-a.json) | 910 | 1210 / 1476 / 1680 | 14,0 / 42,0 | 27,0 / 43,0 | 14,0 / 24,0 |
| AMD | [firefox b](firefox-amd-b.json) | 864 | 1226 / 1469 / 1677 | 21,0 / 32,0 | 28,0 / 35,0 | 14,0 / 20,0 |
| AMD | [chromium a](chromium-amd-a.json) | 902 | 1353 / 1457 / 1405 | 16,7 / 33,4 | 33,3 / 50,0 | 16,7 / 16,7 |
| AMD | [chromium b](chromium-amd-b.json) | 903 | 1344 / 1453 / 1499 | 16,7 / 33,4 | 33,3 / 33,4 | 16,7 / 16,7 |

Die RTX 4090 blieb in beiden Browsern in allen Ansichten unter dem vorläufigen Ziel von 33 ms für p95. Auf der integrierten GPU überschritten beide Browser in beiden Läufen das Ziel in der Nahsicht. In der Übersicht lagen alle Messungen darunter.

## Bildvergleich

Die Spalten zeigen Spielhöhe, Nahsicht und Übersicht vor der jeweiligen Drehung. Von oben nach unten sind Firefox auf NVIDIA, Chromium auf NVIDIA, Firefox auf AMD und Chromium auf AMD zu sehen. Für das Vergleichsbild wurde der erste Durchlauf jedes Paars verkleinert. Die Einzelaufnahmen bleiben beim lokalen Lauf in voller Auflösung erhalten.

Bei allen vier Kombinationen stimmen die Lage der Gebäude, die sichtbaren Einheiten und der Verlauf des Kriegsnebels überein. In der verkleinerten Darstellung fehlen keine auffälligen Flächen oder Modelle. Animierte Details können je nach Aufnahmezeitpunkt variieren.

![Drei Kamerastufen auf zwei GPUs in Firefox und Chromium](vergleich.jpg)

## Wiederholen

Bei laufendem Server aus dem Projektstamm ausführen. Die Gerätezuordnung mit `ls -l /dev/dri/by-path` und `vulkaninfo --summary` prüfen und bei abweichender Hardware die Pfade anpassen. Für den NVIDIA-Desktop war die RTX die Standardkarte. Die Ausgabe liegt je Lauf in `build/bench/<PROFILE_LABEL>/`. Die Umgebungsvariable `EARTH_URL` kann einen abweichenden lokalen Port wählen.

```bash
npx playwright install chromium firefox
export CHROMIUM_PATH="$(node -p "require('playwright').chromium.executablePath()")"
for run in a b
do
  PROFILE_LABEL=firefox-nvidia-$run PROFILE_BROWSER=firefox PROFILE_HEADED=1 node tools/profile.mjs
  PROFILE_LABEL=chromium-desktop-$run DEFAULT_GRAPHICS=1 PROFILE_HEADED=1 node tools/profile.mjs
  PROFILE_LABEL=firefox-amd-$run PROFILE_BROWSER=firefox PROFILE_HEADED=1 \
    DRI_PRIME=pci-0000_16_00_0 MOZ_DRM_DEVICE=/dev/dri/renderD129 \
    __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
    __GLX_VENDOR_LIBRARY_NAME=mesa node tools/profile.mjs
  PROFILE_LABEL=chromium-amd-$run VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json node tools/profile.mjs
done
```

Der Speicherbericht benötigt unter Linux `ps` und für die Geräteprüfung Leserechte auf die Dateideskriptoren der eigenen Browserprozesse. Auf anderen Plattformen bleibt das Speicherfeld leer. Bei Startfehler, Kontextverlust, Software-Fallback ohne ausdrückliche Freigabe oder Fristüberschreitung entsteht nur `failure.json`. Ein [kontrollierter Abbruch](timeout.json) mit `PROFILE_TIMEOUT_MS=100` endete während der ersten Stufe mit Fehlerstatus und ohne erfolgreiche Messung.
