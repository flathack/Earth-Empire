# Messungen der spielbaren Flusskarte

[NVIDIA-Startdiagnose auf der RTX 4090](nvidia-4090/README.md) mit Protokollen zu Kontextverlust, Wiederherstellung und Einfluss der Treiberabfrage.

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

## Chromium 161 und Grafikverlust

Nachmessung mit dem Schilfdach aus fffacb3 und Playwright 1.66.1, Chromium 161.0.8219.4 unter Linux. Dieselben drei Drehungen in der Startaufstellung bei laufendem Docker-Server. Die 3D-Ausgabe war unbegrenzt. Andere Anwendungen erzeugten gleichzeitig wechselnde CPU- und GPU-Last. Die Messung dient der Fehlersuche, eine Abnahme unter kontrollierter Last steht aus.

| AMD Ryzen 7 7800X3D, RADV, Vulkan 1.4.363 | Spielhöhe | Nahsicht | Übersicht |
|---|---:|---:|---:|
| [1920 × 1080, erster Lauf](chromium161/amd-1.json) | 35,3 FPS | 29,1 FPS | 47,2 FPS |
| [1920 × 1080, zweiter Lauf](chromium161/amd-2.json) | 34,7 FPS | 23,7 FPS | 35,9 FPS |
| [Lite, 1248 × 702](chromium161/amd-lite.json) | 51,7 FPS | 48,4 FPS | 60,0 FPS |

Die Nahansicht unterschreitet auf der integrierten GPU in beiden vollen Durchläufen das Ziel von 30 FPS. Die beiden Durchläufe haben hier p95-Bildzeiten von 50,0 und 50,1 ms. In Lite liegt p95 bei 33,4 ms.

Der Test mit automatischer Treiberwahl und erzwungenem ANGLE-Vulkan konnte unter Chromium 161 keinen WebGL-2-Kontext anlegen. Mit NVIDIA-ICD (RTX 5070 Ti, Treiber 620.85.02) ging der Kontext sowohl in voller Auflösung als auch in Lite verloren. Auch zwei weitere Versuche mit deaktiviertem GPU-Compositing scheiterten. Das unter Chromium 151 erfolgreiche Vorgehen ist damit versionsabhängig. Kein fehlgeschlagener Versuch ging als FPS-Wert ein. Für einen ungeänderten Desktop-Browser ohne erzwungenes Vulkan fehlen Vergleichswerte.

Für die obigen Befehle das zur installierten Playwright-Version gehörende vollständige Chromium wählen. Lite und die beiden Versuche ohne Compositing lassen sich zusätzlich mit den folgenden Befehlen prüfen.

```sh
export CHROMIUM_PATH="$(node -p "require('playwright').chromium.executablePath()")"
node tools/profile.mjs
LITE=1 VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json node tools/profile.mjs
LITE=1 VK_DRIVER_FILES=/usr/share/vulkan/icd.d/nvidia_icd.json node tools/profile.mjs
NO_COMPOSITOR=1 VK_DRIVER_FILES=/usr/share/vulkan/icd.d/nvidia_icd.json node tools/profile.mjs
```

[Geräteverlust und Wiederherstellung](recovery/README.md) dokumentiert die getrennten Versuche mit WebGL 2 und WebGPU. `node tests/context.mjs` prüft mit SwiftShader den Verlust und die Wiederherstellung eines laufenden WebGL-Kontexts. Während des Ausfalls darf kein Befehl über den WebSocket gehen. Nach der Wiederherstellung muss genau ein Bürgerauftrag angenommen werden. Ein zweiter Test verweigert die Erstellung des ersten Kontexts. Erst der ausdrückliche Wiederholungsversuch in Lite verbindet den Client mit seinem ursprünglichen Raum. Diese kontrollierten Fehlerfälle prüfen die Bedienung und belegen keine Behebung des NVIDIA-Treiberproblems.

## Software-Renderer und wechselnde Systemlast

Mit `env -u VK_DRIVER_FILES DEFAULT_GRAPHICS=1 node tools/profile.mjs` verzichtet der Test auf zusätzliche Grafikoptionen. Im vollständigen Headless-Chromium 161 wählten sowohl die normale als auch die [reduzierte Variante](chromium161/swiftshader.json) SwiftShader. Diese Ergebnisse lassen keine Aussage über den normalen Desktop-Browser zu. Beim Erkennen von SwiftShader, llvmpipe oder lavapipe schreibt das Werkzeug die Gerätekennung und beendet den Lauf mit Fehlerstatus. `ALLOW_SOFTWARE=1` ermöglicht getrennte CPU-Messungen. Neue Berichte speichern zusätzlich die gesetzten Chromium-Optionen und die Grafikstufe.

Die [Wiederholung mit Chromium 151](nvidia-151-wiederholung.json) auf der RTX 5070 Ti mit deaktiviertem GPU-Compositing erreichte unter wechselnder Systemlast 39,1 FPS auf Spielhöhe, 36,0 FPS in Nahsicht und 42,7 FPS in der Übersicht. Die deutlich höheren p95-Zeiten bis 83,3 ms zeigen, dass der frühere Lauf mit rund 60 FPS keine stabile Untergrenze belegt. Für eine belastbare Messreihe sind konstante Hintergrundlast und eine definierte Schlacht erforderlich.

## Firefox 162.0.1

`PROFILE_BROWSER=firefox` wählt das Firefox-Paket von Playwright. Die Chromium-Startparameter entfallen. `PROFILE_HEADED=1` startet den Browser mit einem Fenster. Dafür ist ein Display erforderlich. Die Berichte und Screenshots landen im Ordner `build/profile-firefox-headed/`. Über `FIREFOX_PATH` lässt sich ein abweichender Playwright-kompatibler Build angeben.

Auf dem Linux-Testsystem lehnte Firefox im Headless-Modus die WebGL-2-Erstellung ab. Im virtuellen X-Server Xvfb lieferte der Standardpfad [llvmpipe](firefox162/llvmpipe.json). Der Benchmark erkannte die Softwareausgabe. Mit Mesa Zink und der Radeon-ICD gelang eine [Aufnahme der vollen Spielansicht](firefox162/normal.jpg). Der volle Lauf überschritt das Zeitbudget von 85 Sekunden. Firefox meldete einen verallgemeinerten Radeon-Namen. Eine native GPU-Messung mit dem normalen Desktop-Treiber bleibt offen.

```sh
npx playwright install firefox
PROFILE_BROWSER=firefox node tools/profile.mjs
PROFILE_BROWSER=firefox PROFILE_HEADED=1 node tools/profile.mjs
```

Der folgende Kurztest ist speziell für den virtuellen Bildschirm gedacht. Er nutzt Lite und 20 statt 180 Intervalle je Stufe. Die unterschiedlichen Stichprobengrößen, die Bildausgabe über Xvfb und der zusätzliche Übersetzungsschritt über Zink schließen direkte Geschwindigkeitsvergleiche mit dem Chromium-Lauf aus.

```sh
MESA_LOADER_DRIVER_OVERRIDE=zink LIBGL_KOPPER_DRI2=1 \
  VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json \
  PROFILE_BROWSER=firefox PROFILE_HEADED=1 PROFILE_FRAMES=20 LITE=1 \
  xvfb-run -a -s '-screen 0 1920x1080x24' node tools/profile.mjs
```

Auch dieser Zink-Kurztest blieb auf Spielhöhe stehen und wurde nach 130 Sekunden beendet. Für weitere Versuche gilt pro Kamerastufe eine Frist von 60 Sekunden. `PROFILE_TIMEOUT_MS` akzeptiert 100 bis 600000 Millisekunden. Bei Überschreitung beendet sich der Prüfer mit Fehlerstatus, schreibt Kamera, Adapter und Teilmessungen in `failure.json` und schließt den Browser. Der nächste Start entfernt die vorherigen Ergebnisdateien und Kamerabilder im jeweiligen Ausgabeordner. Ein absichtlich auf 100 ms begrenzter Test brach wie erwartet bei der ersten Kamera ab. Die Wiederholung mit regulärer Frist durchlief alle drei Stufen.

Ein explizit zugelassener [CPU-Lauf mit llvmpipe](firefox162/lite-cpu.json) lieferte auf Spielhöhe 15,8 FPS, in [Nahsicht](firefox162/lite-cpu.jpg) 10,9 FPS und in der Übersicht 13,5 FPS. Hier wurden 180 Intervalle je Stufe bei 1248 × 702 Pixeln ausgewertet. Das sind Werte für die Softwareausgabe.

```sh
ALLOW_SOFTWARE=1 PROFILE_BROWSER=firefox PROFILE_HEADED=1 LITE=1 \
  xvfb-run -a -s '-screen 0 1920x1080x24' node tools/profile.mjs
```

## Hardwarevergleich unter Linux

[Firefox und Chromium auf integrierter AMD-Grafik und NVIDIA RTX 4090](linux-gpu/README.md) mit Bildvergleich, Speicher, Ladezeit und Bildintervallen aus je zwei Läufen. Das aktuelle Werkzeug setzt die Kamera vor jeder Stufe zurück.

## 2.048 Soldaten auf der RTX 5070 Ti

[Messdaten](army-5070ti.jsonl) zur [Kamerafahrt](../grossgefecht.md) aus #149, integriert in 7e0a769. Die Messung lief am 29.12.2026 mit der Hafenlogik aus e7da434 unter Linux auf einem Ryzen 7 7800X3D, einer RTX 5070 Ti und Chromium 151 über Vulkan. Nach dem Compose-Start lief `ARMY_RUNS=1 node tests/army-camera.mjs` mit dem NVIDIA-Vulkan-Treiber. Dies ist ein einzelner Durchgang je Profil und Auflösung, kein Vorher-Nachher-Vergleich.

| Profil | Pixel | Schwenk FPS | Zoom FPS | Rückkehr FPS | Bildzeit beim Zoom p95 / p99 in ms |
|---|---|---:|---:|---:|---:|
| EE | 1280 × 800 | 60,00 | 55,42 | 59,51 | 27,9 / 38,7 |
| AoC | 1280 × 800 | 60,00 | 55,82 | 59,51 | 27,7 / 38,7 |
| EE | 1920 × 1080 | 60,00 | 54,14 | 60,01 | 33,9 / 43,8 |
| AoC | 1920 × 1080 | 59,69 | 54,55 | 59,99 | 33,1 / 41,8 |

Beim Zoom überschreitet schon die CPU-Zeit für die Animation im 95. Perzentil mit 19,1 bis 20,7 ms das Budget von 16,7 ms. Für #147 fehlen weiterhin stabile Bildzeiten, der Vergleich mit dem Rust-Renderer und ein Lauf auf Mittelklasse-Hardware.

### Kontrolle der Waffenhaltung nach #157

Beim [Kontrolllauf](army-5070ti-157.jsonl) mit dem Stand 755ec7b auf Ryzen 7 7800X3D, RTX 5070 Ti und Chromium 151.0.7922.34 unter Vulkan bestanden Einzel- und Rahmenauswahl in allen zwölf Abschnitten. Der Test verwendet den Three.js-Renderer aus Docker mit einem vorgegebenen Zustand für 2.048 Soldaten. Die GLB-Importstudie ist separat. Der Rechner war während der Messung auch anderweitig ausgelastet. Dieser einzelne Durchgang erlaubt keine Zuordnung der niedrigeren Bildraten zur Waffenhaltung.

| Profil | Pixel | Schwenk FPS | Zoom FPS | Rückkehr FPS | Bildzeit beim Zoom p95 in ms |
|---|---|---:|---:|---:|---:|
| EE | 1280 × 800 | 55,52 | 49,61 | 59,51 | 41,1 |
| AoC | 1280 × 800 | 43,17 | 45,30 | 57,60 | 45,4 |
| EE | 1920 × 1080 | 32,40 | 39,81 | 56,86 | 52,8 |
| AoC | 1920 × 1080 | 30,22 | 39,24 | 56,25 | 54,6 |

Die Animationszeit beim Zoom lag im 95. Perzentil zwischen 28,4 und 35,5 ms. Für #147 bleibt der Vergleich mit identischer Hintergrundlast und mehreren Wiederholungen offen.

### Gelenkdaten der Formationen

Am 29.12.2026 auf Ryzen 7 7800X3D, RTX 5070 Ti, Linux und Chromium 151.0.7922.34 unter Vulkan. [Ausgangsfahrt mit 1d2ce2d](army-palette-base.jsonl), [zwei Fahrten mit kompakter Textur](army-palette.jsonl) und [separater Kontrolllauf](army-palette-check.jsonl). Die Arrays enthalten p50, p95 und p99 in ms. Die [Testbeschreibung](../grossgefecht.md#kamerafahrt-über-die-aufstellung) beschreibt die Messgrenzen von CPU, GPU und Prozessspeicher.

Bei den instanzierten Figuren enthält die letzte Zeile jeder affinen Matrix immer dieselben Werte. Der Client schreibt die drei übrigen Zeilen direkt in die gemeinsame Textur. Der Shader ergänzt die letzte Zeile im Farb- und Schattenpass. Die Einzelmodelle für die Auswahl bleiben erhalten. Die [Tests](../../tests/crowd.test.js) vergleichen die rekonstruierte Matrix jedes Gelenks mit Three.js nach Bewegungen, Skalierung, Detailwechsel und Wechsel der Instanzreihenfolge.

Der isolierte [Vergleich](../../tools/bench-palette.mjs) verwendet 2.048 Gewehrschützen in drei Gruppen zu je 1.024 reservierten Zeilen mit zwölf Gelenken. Er misst die CPU-Arbeit ab fertigen Weltmatrizen einschließlich Gruppierung und Texturvorbereitung. Nach je 60 Aufwärmdurchläufen folgen 400 Messpaare mit wechselnder Reihenfolge. Das Ergebnis gilt für diese Aufstellung. Der tatsächliche Platzbedarf hängt von den aktiven Gruppen und ihrer Kapazität ab.

| Variante | Texturbytes | p50 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|
| Vier Texel pro Gelenk | 2.359.296 | 1,647 | 1,778 | 1,961 |
| Drei Texel pro Gelenk | 1.769.472 | 1,409 | 1,442 | 1,640 |

Mit installierten Projektabhängigkeiten und dem Ausgangscommit in der lokalen Historie ausführen.

```sh
mkdir -p build
git show 1d2ce2d:web/crowd.js > build/crowd-old.mjs
node tools/bench-palette.mjs
```

Alle zwölf JPEG-Dateien der ersten neuen Fahrt und des Kontrolllaufs sind jeweils bytegleich mit den zwölf Ausgangsbildern. Die Prüfungen für Schatten, Markierung, Rahmenauswahl, Verlassen des Sichtfelds und erneutes Anklicken nach der Rückkehr bestanden. Die Tabelle zeigt den Schwenk mit den meisten sichtbaren Figuren. Die übrigen Phasen stehen in den verlinkten Messreihen.

| Profil | Breite | FPS vorher | FPS danach, drei Fahrten | Bildzeit p95 danach, ms |
|---|---:|---:|---:|---:|
| EE | 1280 | 43,47 | 55,34 / 43,51 / 52,44 | 24,9 / 38,1 / 28,4 |
| AoC | 1280 | 43,37 | 41,78 / 54,52 / 56,45 | 40 / 21,3 / 23,7 |
| EE | 1920 | 47,7 | 29,81 / 24,68 / 46,56 | 54,8 / 55,2 / 29 |
| AoC | 1920 | 38,45 | 21,67 / 46,79 / 36,64 | 75,3 / 33,2 / 33,3 |

Die Gesamtbildrate schwankt stark. Beim AoC-Schwenk in 1080p ergaben die ersten beiden Messungen mit der kompakten Textur 21,67 bzw. 46,79 FPS. Auch die Zeiten der übrigen Renderabschnitte schwankten. Die Hintergrundlast war nicht kontrolliert. Belegt sind der um 25 Prozent kleinere Texturpuffer und die geringere CPU-Zeit im isolierten Vergleich. Eine allgemeine Verbesserung der Bildrate ist daraus nicht ableitbar. Stabile 60 FPS, Mittelklasse-Hardware und der Vergleich mit dem Rust-Renderer bleiben in #147 offen.

## Gelenktexturen in Rust

Für 2.048 Schützen werden bis zu 64 Posen mit derselben Bindepose zusammen in Rust/WASM berechnet. Der Vergleich nutzt für beide Pfade dieselben Figuren mit gemeinsam verwendeten inversen Bindematrizen. Drei [Messreihen](army-palette-wasm-pairs.jsonl) mit je 60 Aufwärmrunden und 400 Paaren in wechselnder Reihenfolge auf dem Ryzen 7 7800X3D ergaben 1,85–1,95 ms Median für den bisherigen JS-Pfad und 0,87–0,90 ms für Rust. Die Texturen sind bytegleich (2.211.840 Bytes). Die Arrays enthalten Median, P95 und P99.

```sh
git show b3dd0d8:web/crowd.js >build/crowd-affine.mjs
PALETTE_BASE=affine node tools/bench-palette.mjs
ARMY_PROFILE=EE ARMY_RESOLUTION=1920x1080 ARMY_RUNS=2 node tests/army-camera.mjs
```

Die [Kamerafahrten](army-palette-wasm.jsonl) mit Chromium 151 und RTX 5070 Ti ergaben drei bytegleiche Vergleichsbilder zu b3dd0d8. Im separaten Live-Test mit einem Browser und sieben WebSocket-Clients wurden in Full HD 39,4 FPS (EE) und 44,6 FPS (AoC) gemessen. Die Auslastung schwankt. Die isolierte Zeitersparnis lässt sich nicht direkt auf die Bildrate übertragen.

## Zielwahl bei Tarnung

`node tools/bench-camouflage.mjs` nach dem WASM-Build auf 727d6c3 und dem Stand von #355 ausführen. In zwei ruhenden Formationen stehen sich gleich viele getarnte und aggressive Arkebusiere gegenüber. Die erste Reihe hat 3,2 Meter Abstand. Nach fünf Aufwärmtakten folgen je 30 Messungen auf einem Ryzen 7 7800X3D. Die Zahlenpaare geben Median und P95 in Millisekunden an. Die [Ausgangsdaten](tarnung-vorher.jsonl) und [Folgemessung](tarnung-nachher.jsonl) enthalten zusätzlich die Zeit für Sichtaktualisierung und eine Spielersicht. Die Prüfsummen der beiden Endstände stimmen jeweils überein.

| Soldaten | Takt vorher | Takt nachher |
| ---: | ---: | ---: |
| 512 | 171,80 / 198,30 | 1,27 / 1,78 |
| 2.048 | 502,16 / 538,92 | 5,85 / 6,85 |

Zuvor lehnte jeder Angreifer dieselben versteckten Ziele einzeln ab. Rust merkt sich jetzt pro Spieler und Takt, welche Kontakte bei der Zielsuche verdeckt waren. Positionsänderungen und neue Aufklärer lösen in der Nähe eine erneute Prüfung aus. Tod, individuelle Waffenwirkung und Reichweite bleiben getrennt. Für Naherkennung in der Spielersicht wird bei Bedarf ein eigener räumlicher Index aufgebaut. Dieser verändert den Kriegsnebel nicht.

Der Versuch misst ausschließlich diesen künstlichen Engpass. In Bewegung ändern sich die Erkennung und die Anzahl möglicher Ziele laufend. Die Werte erlauben keine Aussage über Browser-FPS oder eine vollständige Partie mit acht Spielern.

## Gelenkdrehungen beim Gehen

Bei jedem Schreiben auf ein Gelenk gleicht Three.js die Darstellungen als Eulerwinkel und Quaternion ab. Für jeden Stiefel entsteht die vollständige Drehung vor der Übergabe an Three.js. Auch die beiden Winkel des Oberkörpers werden gemeinsam gesetzt. Die Reihenfolge der Drehungen bleibt erhalten (#362).

```sh
mkdir -p build
git show f636961:web/gait.js | sed "s|'./kernel.js'|'../web/kernel.js'|" >build/gait-before.mjs
node tools/bench-gait.mjs
ARMY_PROFILE=EE ARMY_RESOLUTION=1920x1080 ARMY_RUNS=1 node tests/army-camera.mjs
```

Der [isolierte Vergleich](gait-pairs.jsonl) auf dem Ryzen 7 7800X3D mit Node 26.8.1 prüft für zwölf Figuren je 32 Posen in Ruhe, im Gehen, beim Bauen und beim Angriff auf geneigtem Boden. Alle 1.536 Stichproben stimmen bei den Weltmatrizen und Animationsparametern exakt überein. Je Messreihe folgen 40 Aufwärmrunden und 200 Messpaare mit wechselnder Reihenfolge für 2.048 Gewehrschützen. Die Arrays enthalten Median, P95 und P99 in Millisekunden. Im Stand beim Angriff sank der Median in drei Messreihen von 2,23–2,50 auf 1,90–2,13 ms, in Bewegung von 3,39–3,64 auf 2,97–3,29 ms.

Die Kamerafahrt [vorher](gait-before.jsonl) und [nachher](gait-after.jsonl) verwendete Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080. Die drei Vergleichsbilder waren bytegleich. Auswahl, Zeigertreffer und Schatten blieben erhalten. Ein einzelner Durchlauf ergab beim Schwenk 46,36 bzw. 48,20 FPS, in der Nähe 48,78 bzw. 48,56 FPS und bei der Rückkehr 58,76 bzw. 58,55 FPS. Beim Zoom blieb die Animationszeit im P95 mit 23,6 ms über dem Budget für 60 FPS. Eine dauerhafte Verbesserung der gesamten Bildrate ist damit nicht belegt.
