# Eingaben und Grafik nach einem Ausfall

Stand von [#89](https://github.com/flathack/Dawn-to-Orbit/issues/89) auf Basis von `ae78854`. Die vollständige Flusskarte nutzt Three.js mit WebGL 2. Der WASM-Kern und der WebSocket zum Rust-Prozess laufen bei einem Kontextverlust weiter. Der Client verwirft angefangene Mausgesten, einschließlich Sammelpunkten und Bauvorschau. Die Sperre greift bereits bei `isContextLost()`, bevor das Ereignis eintrifft. Nach `webglcontextrestored` bleibt die Meldung sichtbar, bis der Renderer die Karte neu gezeichnet hat. Auch bei einer Begrenzung auf 0,1 Bilder/s wartet der Client dafür keinen alten Bildtermin ab.

## Wiederherstellung

[WebGL-Test](../../../tests/context.mjs) in Chromium 161.0.8219.4 auf Linux, Ryzen 9 9900X3D, RTX 4090, Treiber 620.85.02. Jeweils zwei erzwungene Verluste per `WEBGL_lose_context` auf der laufenden Karte bei 800 × 600, in Lite intern 520 × 390. Die Farbprobe liest 96 × 72 Punkte des neu gezeichneten Bildes aus. Sie zählt unterschiedliche Kanalwerte und verwirft leere Bilder. Ein neuer Versuch nach verweigerter Kontexterzeugung verbindet sich erst in Lite mit dem ursprünglichen Raum.

| Pfad | Wiederhergestellt | Kanalwerte | Spielbefehle während der Sperre | Bürgeraufträge danach |
| --- | ---: | --- | ---: | ---: |
| Standard, OpenGL ES 3.2 | 2/2 | 209 und 209 | 0 | 1 |
| NVIDIA, Vulkan 1.4.357 | 2/2 | 208 und 209 | 0 | 1 |
| NVIDIA, Vulkan, Lite | 2/2 | 208 und 208 | 0 | 1 |
| SwiftShader, Software, Lite | 2/2 | 211 und 210 | 0 | 1 |

Bei jedem Lauf blieb genau ein Socket offen. Der Test hält die rechte Maustaste bis nach der Wiederherstellung gedrückt und versucht dabei Aufträge über Aktionsleiste und Minikarte. Der erste gewollte Auftrag danach hat Sequenznummer 1 und senkt Nahrung von 1.200 auf 1.150.

Der [WebGPU-Test](../../../tests/device-loss.mjs) verwendet im selben Browserclient ein eigenes Canvas mit der [Vergleichsszene](../../../tools/bench/README.md) und 200 Einheiten. Nach `GPUDevice.destroy()` wartet der Test auf `device.lost` mit Grund `destroyed`, entsorgt den alten Renderer und erstellt einen neuen auf demselben Canvas. Auf der RTX 4090 meldeten beide Durchläufe jeweils zwei verschiedene Geräte mit `nvidia / lovelace`, jeweils 229 Kanalwerte und 0 abweichende RGBA-Bytes bei 960 × 540. Der WebGL-Kontext der Partie blieb erhalten. Es gab je einen gewollten Auftrag und keine Wiederholung.

Auf einer RTX 5070 Ti mit Vulkan lieferte die frühere Übernahme über Canvas2D in Chromium 151 ein einfarbiges Bild. Der Test liest die WebGPU-Textur jetzt vor der Präsentation direkt in einen GPU-Puffer und prüft dessen Inhalt. Chromium 151.0.7922.34 und 161.0.8219.4 lieferten auf dieser Karte je 229 Kanalwerte und 0 abweichende Bytes nach dem Gerätewechsel. Die WebGL-Karte blieb während des Wechsels verbunden. Der separate WebGL-Test stellte zwei Bilder mit Vulkan und zwei mit SwiftShader Lite wieder her.

Der frühere SwiftShader-Start scheiterte in Chromium 151 und 161 vor dem Geräteverlust mit `OperationError`. Explizites Vulkan über SwiftShader erlaubte den Gerätewechsel. In Chromium 151 ging dabei einmal der WebGL-Kontext verloren. Der isolierte Softwaretest setzt zusätzlich `--disable-gpu-compositing`. Je zwei Läufe mit beiden Versionen auf dem Ryzen 7 7800X3D ergaben 228 Kanalwerte, 0 abweichende Bytes und 0 WebGL-Verluste. Der allgemeine Vergleichslauf in `tools/bench/run.js` behält seine ursprünglichen Startoptionen.

**Grenzen.** Für die komplette Karte fehlt weiterhin der WebGPU-Renderer aus #58 und #59. Die Tests simulieren einen Verlust und belegen keine Behebung des früheren [Treiberproblems beim Start](../nvidia-4090/README.md).

## Kamerafahrten

Je zwei weitere Läufe mit der vollständigen Karte, drei Kamerahöhen, 60 Intervalle pro Höhe. Die Zeiten messen die Bildausgabe bei unterschiedlicher Bildwiederholrate. Der Profiler stuft einen Lauf auch dann als fehlgeschlagen ein, wenn der Browser einen verlorenen Kontext zwischen zwei Stichproben selbst wiederherstellt. Die JSON-Berichte enthalten Adapter, Flags, WASM-Prüfsumme, Ladezeiten, Speicher und Ereignisse.

| Modus und Lauf | Spielhöhe p50 / p95 (ms) | Nahsicht p50 / p95 (ms) | Übersicht p50 / p95 (ms) | Bilder/s (Spielhöhe) |
| --- | ---: | ---: | ---: | ---: |
| [desktop-1](desktop-1.json) | 6,9 / 7,0 | 6,9 / 7,0 | 6,9 / 7,0 | 144,0 |
| [desktop-2](desktop-2.json) | 6,9 / 7,0 | 6,9 / 7,0 | 7,0 / 7,0 | 144,0 |
| [vulkan-1](vulkan-1.json) | 16,7 / 16,7 | 16,7 / 16,8 | 16,7 / 16,7 | 60,0 |
| [vulkan-2](vulkan-2.json) | 16,7 / 16,7 | 16,7 / 16,7 | 16,7 / 16,7 | 60,0 |
| [lite-1](lite-1.json) | 16,7 / 16,8 | 16,7 / 16,7 | 16,7 / 16,7 | 60,0 |
| [lite-2](lite-2.json) | 16,7 / 16,8 | 16,7 / 16,8 | 16,7 / 16,8 | 60,0 |

## Wiederholen

Nach `npm ci`, `npx playwright install chromium` und dem Compose-Start im Projektstamm ausführen. Für den Standardpfad ist eine grafische Sitzung nötig. Die Vulkan-Messungen nutzen ANGLE mit deaktiviertem GPU-Compositing. Die Auflösung beträgt 1920 × 1080, intern 1248 × 702 in Lite. Für den isolierten WebGPU-Pfad setzt [launch.js](../../../tools/bench/launch.js) die Browserflags.

```bash
node tests/context.mjs
PROFILE_HEADED=1 node tests/context.mjs default
icd=/usr/share/vulkan/icd.d/nvidia_icd.json
VK_DRIVER_FILES="$icd" REQUIRE_NVIDIA=1 node tests/context.mjs vulkan
VK_DRIVER_FILES="$icd" REQUIRE_NVIDIA=1 LITE=1 node tests/context.mjs vulkan
GPU_ICD="$icd" node tests/device-loss.mjs hardware

export PROFILE_GPU=nvidia PROFILE_FRAMES=60
for i in 1 2
do
  DEFAULT_GRAPHICS=1 PROFILE_HEADED=1 PROFILE_LABEL=desktop-$i node tools/profile.mjs
  VK_DRIVER_FILES="$icd" NO_COMPOSITOR=1 PROFILE_LABEL=vulkan-$i node tools/profile.mjs
  VK_DRIVER_FILES="$icd" NO_COMPOSITOR=1 LITE=1 PROFILE_LABEL=lite-$i node tools/profile.mjs
done
```

Den getrennten Softwaretest mit `env -u VK_DRIVER_FILES node tests/device-loss.mjs software` ausführen. Für die wiederholte Messung mit einer anderen Chromium-Version den Pfad zur ausführbaren Datei über `CHROMIUM` setzen.

## Großkarte (1024 m) über drei Kamerahöhen und erweiterte Eingabesperre

Am 30.12.2026 auf Basis von `f636961` gegen das native Release-Gateway `target/release/earth-web` in Chromium 161.0.8219.4 (Linux, Ryzen 9 9900X3D, RTX 4090, Treiber 620.85.02) nachgeprüft. Bei `webglcontextlost` sperrt [main.js](../../../web/main.js) jetzt zusätzlich `#production-queue` und `#navigation` per `inert`, bricht eine aktive Teamsignal-Zielwahl (`signals.cancel()`) ab und blockiert `signals.send()`, `canvas.onpointerdown` und `canvas.onpointerup` bereits bei synchronem `scene.contextLost()`. [tests/context.mjs](../../../tests/context.mjs) prüft zusätzlich mit `LARGE=1` die 1024 m breite Binnenmeerkarte (`mapType=generated&terrainKind=1&mapSize=7&seed=42`) über alle drei Kamerahöhen (`normal`, `detail`, `overview`, jeweils 800 × 600, in Lite intern 520 × 390) einschließlich fehlender `command`- und `flare`-Pakete während der Sperre.

| Karte und Pfad | Wiederhergestellt | Kanalwerte (normal / detail / overview) | Befehle / Signale während Sperre | Bürgeraufträge danach |
| --- | ---: | --- | ---: | ---: |
| Fluss · SwiftShader, Lite | 2/2 | 197 und 197 | 0 | 1 |
| Fluss · NVIDIA Vulkan 1.4.357 | 2/2 | 197 und 196 | 0 | 1 |
| Fluss · NVIDIA Vulkan 1.4.357, Lite | 2/2 | 196 und 196 | 0 | 1 |
| Binnenmeer 1024 m · SwiftShader, Lite | 3/3 | 194 / 217 / 185 | 0 | 1 |
| Binnenmeer 1024 m · NVIDIA Vulkan 1.4.357 | 3/3 | 197 / 214 / 187 | 0 | 1 |
| Binnenmeer 1024 m · NVIDIA Vulkan 1.4.357, Lite | 3/3 | 196 / 217 / 189 | 0 | 1 |

Im selben Lauf bestanden die getrennten WebGPU-Wechsel (`tests/device-loss.mjs`): RTX 4090 (`nvidia / lovelace`, Hardware-Adapter) mit 200 Einheiten, 229 Kanalwerten, 0 abweichenden Bytes und 0 WebGL-Verlusten sowie SwiftShader (`google / swiftshader`, Fallback-Adapter) mit 228 Kanalwerten, 0 abweichenden Bytes und 0 WebGL-Verlusten.

```bash
icd=/usr/share/vulkan/icd.d/nvidia_icd.json
env -u VK_DRIVER_FILES LARGE=1 node tests/context.mjs software
VK_DRIVER_FILES="$icd" REQUIRE_NVIDIA=1 LARGE=1 node tests/context.mjs vulkan
VK_DRIVER_FILES="$icd" REQUIRE_NVIDIA=1 LITE=1 LARGE=1 node tests/context.mjs vulkan
```

## Wiederholte Starts auf RTX 5070 Ti

Mit Linux-Treiber 620.85.02 und dem Spiel aus de69bd8 wurden nach einzelnen erfolgreichen Starts zwei Reihen zu jeweils sechs Versuchen durchgeführt. Die Reihen liefen nacheinander. Innerhalb jeder Reihe wechselten sich Chromium 151.0.7922.34 und 161.0.8219.4 ab. Beide verwendeten ANGLE mit Vulkan und denselben Docker-Endpunkt. Ein früher WebGL-Verlust macht den gesamten Test ungültig, auch wenn beide WebGPU-Bilder übereinstimmen.

| Treiberabfrage per CDP vor der ersten Seite | WebGL-Verluste in Chromium 151 | WebGL-Verluste in Chromium 161 | Erfolgreiche Gesamtläufe |
| --- | ---: | ---: | ---: |
| Ohne | 3 von 3 | 3 von 3 | 0 von 6 |
| Mit | 0 von 3 | 0 von 3 | 6 von 6 |

Ohne Vorabfrage meldete das Karten-Canvas `world` den Verlust nach 669 bis 718 ms, jeweils vor der ersten Ausgabe des WebGPU-Adapters. Die unabhängige WebGPU-Prüfung ergab in beiden Reihen null abweichende Bytes nach dem Gerätewechsel. Die Beobachtung passt zum [früheren Startproblem](../nvidia-4090/README.md). Eine Ursache lässt sich daraus nicht ableiten. Die Vorabfrage verändert den Startablauf und bleibt eine optionale Diagnose. Der Standardtest meldet den Verlust weiterhin als Fehler.

```sh
CHROMIUM="$chrome" GPU_ICD="$icd" node tests/device-loss.mjs hardware
CHROMIUM="$chrome" GPU_ICD="$icd" GPU_INVENTORY=1 node tests/device-loss.mjs hardware
```

## Tastatur während der Wiederherstellung

Am 30.12.2026 auf Basis von `de42faa` mit dem lokalen Rust-Gateway geprüft. Der [Kontexttest](../../../tests/context.mjs) löst W und V direkt nach `loseContext()`, während der Sperre und in `webglcontextrestored` vor dem ersten neuen Bild aus. Vor der Korrektur nahm die Kamera W in allen drei Phasen an. Die Aktionsleiste verarbeitete V vor dem Verlustereignis, die Sendesperre hielt den Auftrag zurück.

Chromium 161.0.8219.4 ohne sichtbares Fenster, Linux, Ryzen 9 9900X3D, RTX 4090, Treiber 620.85.02, 800 × 600, Binnenmeer mit 1.024 m und Seed 42. Die drei Kamerastufen verwenden dieselbe Verbindung.

| Aufruf mit `LARGE=1` | Tatsächlicher Renderer | Kanalwerte normal / nah / Übersicht |
| --- | --- | --- |
| `node tests/context.mjs default` | SwiftShader, Vulkan 1.3.0 | 193 / 218 / 185 |
| `REQUIRE_NVIDIA=1 node tests/context.mjs vulkan` | NVIDIA, Vulkan 1.4.357 | 197 / 211 / 187 |
| `LITE=1 REQUIRE_NVIDIA=1 node tests/context.mjs vulkan` | NVIDIA, Vulkan 1.4.357 | 196 / 213 / 189 |
| `node tests/context.mjs software` | SwiftShader Lite mit Chromium-ICD | 195 / 216 / 185 |

Alle zwölf Wechsel stellten das Bild wieder her. Kein Tastaturereignis wurde während der Sperre abgefangen, kein Spielbefehl und kein Signal gesendet. V löste nach der letzten Wiederherstellung genau einen Bürgerauftrag pro Lauf aus. Der erneute Start in reduzierter Auflösung gelang ebenfalls. Das Bildlimit von 0,1 Hz dient dem Test der Wiederherstellung vor der nächsten regulären Bildfrist. Der Versuch liefert keine Leistungsbewertung.

Die unabhängige WebGPU-Vergleichsszene mit 200 Einheiten lieferte auf NVIDIA 229 und auf SwiftShader 228 Kanalwerte, jeweils null abweichende Bytes und keinen WebGL-Verlust. Reale Treiberabbrüche und die vollständige Spielkarte unter WebGPU bleiben offen.

## Mausrad und Minikarte während der Wiederherstellung

Am 30.12.2026 auf Basis von `6ac9cae` am lokalen Rust-Gateway geprüft. Auf NVIDIA änderte das Mausrad den Zoom direkt nach `loseContext()`, während der Verlustmeldung und im Ereignis `webglcontextrestored`. Auch der erste Minikartenklick verschob die Kamera. Der [Kontexttest](../../../tests/context.mjs) liest dafür die Kameraposition und Entfernung über den vorhandenen Tonzugriff direkt vor und nach den Eingaben aus. Die Instrumentierung bleibt im Test.

Nach der Änderung blockiert die Ansicht Mausrad, Minikartenklick und Kontextmenü bis zum ersten neuen Bild. In allen zwölf Fällen blieben Position und Entfernung unverändert und der Socket ohne Befehle und Signale. Nach jeder Dreierserie bewegten Mausrad und Minikarte die Kamera wieder und V löste genau einen Auftrag aus.

Chromium 161.0.8219.4, Linux, Ryzen 9 9900X3D, RTX 4090, Treiber 620.85.02, 800 × 600, Binnenmeer mit 1.024 m und Seed 42. Dieselben vier Aufrufe mit `LARGE=1` wie im Tastaturtest. Die Begrenzung auf 0,1 FPS prüft das sofortige Neuzeichnen trotz langer Bildpause. Sie erlaubt keine Aussage zur Spielleistung.

| Aufruf | Renderer | Kanalwerte normal / nah / Übersicht |
| --- | --- | --- |
| default | SwiftShader, Vulkan 1.3.0 | 192 / 209 / 186 |
| vulkan | NVIDIA, Vulkan 1.4.357 | 197 / 217 / 187 |
| vulkan mit Lite | NVIDIA, Vulkan 1.4.357 | 196 / 203 / 189 |
| software | SwiftShader Lite mit Chromium-ICD | 194 / 217 / 187 |

Die separate WebGPU-Szene mit 200 Einheiten lieferte auf NVIDIA 229 und auf SwiftShader 228 Kanalwerte, jeweils null abweichende Bytes und keinen WebGL-Verlust. Die vollständige Karte läuft weiterhin unter WebGL 2. Ein echter Treiberabbruch steht als Prüfung aus.
