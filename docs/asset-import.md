# Vom Projektmodell über Blender nach Rust und WASM

[Bildkatalog und CSV](modelle/README.md) · [Externe Modelle einreichen](modelle/lieferung.md)

Der [Test](../tools/assets/run.sh) baut 16 GLB-Dateien aus den eigenen Modellen für Bürger, Speerträger, Wohnhaus und Ruderboot. Die Dateien bleiben unter `build/assets/`. Als Fahrzeug dient das Boot mit dem Drehpunkt auf der Wasserlinie. Die Ansicht zeigt die Modelle zur Prüfung auf einer ebenen Fläche.

| [Axt in der Hand](bilder/import60/near.jpg) | [Speerstoß](bilder/import60/attack.jpg) | [Entfernte Instanzen](bilder/import60/far.jpg) |
| --- | --- | --- |
| [![Arbeit](bilder/import60/near.jpg)](bilder/import60/near.jpg) | [![Angriff](bilder/import60/attack.jpg)](bilder/import60/attack.jpg) | [![Ferne](bilder/import60/far.jpg)](bilder/import60/far.jpg) |

## Reproduzieren

Getestet mit Blender 5.3.1 einschließlich glTF-Exporter, Node 24, Rust mit dem WASM-Ziel des Projekts und Chromium 161.0.8219.4. Aus dem Projektstamm ausführen.

```bash
npm ci
npm run build:kernel
npx playwright install chromium
cargo install --locked --version 0.2.131 wasm-bindgen-cli
bash tools/assets/run.sh
```

Der Standardlauf nutzt SwiftShader. Er bestand dieselben Prüfungen bei 9,2 FPS und p95 von 164,5 ms. Blender meldete hier eine fehlende optionale MeshOptimizer-Bibliothek. Der Export verwendet den eingebauten glTF-Exporter ohne diese Erweiterung. Für die Messung unter Linux die letzte Zeile ersetzen.

```bash
GPU=1 NO_COMPOSITOR=1 GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json bash tools/assets/run.sh
```

1. [Quellen](../tools/assets/source.mjs) prüfen für sechs Einträge in [catalog.csv](../assets/catalog.csv) Pfad, Urheber, Bearbeitungsvermerk und Freigabe als eigenes Projektmaterial. Fehlende, mehrdeutige oder ausstehende Einträge brechen den Lauf ab. Keine Fremdmodelle oder Installationsmedien.
2. [Blender](../tools/assets/export.py) erzeugt GLB in Metern mit Y nach oben, angewandter Skalierung, lokalen Gelenkpivots und zwei Detailstufen in getrennten Dateien. Figuren nutzen die nahen und fernen Projektgeometrien. Blender vereinfacht Haus und Boot auf rund 44 Prozent der Dreiecke. Jede zweite statische Instanz verweist auf dasselbe Mesh. UVs werden je Dreieck entlang der Hauptachse projiziert. Der Test misst die Flächendichte als 256 mal die Quadratwurzel des Verhältnisses von UV- zu Modellfläche.
3. Der [Rust-Import](../tools/assets/src/lib.rs) liest Binärdaten, Indizes, Farben, Normalen, UVs und Animationen direkt im WASM-Modul. Die eingebetteten PNGs sind verlustfrei komprimiert. Albedo wird als sRGB gelesen, Normalen und ORM als lineare Daten. Rot trägt Umgebungsverdeckung, Grün Rauheit, Blau Metallanteil. Pro Datei gelten hier als Testgrenzen 3 MiB GLB, 32.000 Dreiecke und 6 MiB für einmalige Vertex- und Indexpuffer plus RGBA8-Karten mit Mipstufen. Der größte Fall ist das Haus mit 2.698.820 Byte GLB und 5.250.996 Byte geschätzten Puffern und Karten. CPU-Kopien, Treiber und Renderziele kommen hinzu.
4. Die [Testszene](../tools/assets/scene.js) übergibt die von Rust gelesenen Daten an Three.js und WebGL2. Sie prüft auch Ablehnungen bei fehlender Normalkarte, unvollständiger Datei und überschrittenem Dateibudget. Der [Browsertest](../tools/assets/test.mjs) prüft Maße, Wiederverwendung und den Wechsel beim Annähern unter 18 m und Entfernen über 21 m. Die Ausgaben nennen die tatsächlichen Werte pro Datei.

## Ergebnisse

| Modell | Bezugspunkt und Größe | Dreiecke nah → fern | Texel je Meter |
| --- | --- | ---: | ---: |
| Bürger | zwischen den Sohlen, Standhöhe 1,72 bis 1,74 m | 23.152 → 1.080 | 240–242 |
| Speerträger | Sohlen bei 0 m, einschließlich Speer 2,34 m vor dem Stoß | 29.768 → 1.584 | 242–243 |
| Haus | Sockel 6,2 cm unter dem Boden, First bei 3,12 m | 14.620 → 6.402 | 244–248 |
| Boot | 4,23 m lang, 1,27 m breit, Tiefgang 26,4 cm | 8.244 → 3.627 | 245 |

Für Stehen, Gehen, Axt, Spitzhacke, Marsch und Angriff prüft der Test je 25 Zeitpunkte in beiden Stufen gegen die Gelenkmatrizen vor dem Export. Die größte Abweichung eines Matrixeintrags betrug 0,00000087. Der maximale Versatz eines aufgesetzten Fersen- oder Zehenpunkts zwischen zwei Kontaktbildern lag bei 0,00011 mm, der Abstand von Speergriff und Handpunkt unter 0,00033 mm. Zwischen zwei Schlüsseln wich der jeweils tiefste Stützpunkt um maximal 0,38 mm von der Bodenebene ab. Bei Axt und Spitzhacke teilen sich Schaft und Faust den Unterarm. Hier wird die örtliche Schaftgeometrie geprüft, keine Kollision mit einem Zielbaum.

Die alte Haltung senkte das Schaftende beim Marsch bis 13,6 cm und im Angriff bis 3,1 cm unter die Ebene. Im Spiel kippen Speer, Hellebarde und Pike nun am Griff nach vorne. Der [Regressionstest](../tests/rig.test.js) prüft die tatsächlichen unteren Schaftpunkte und den Handkontakt in allen drei Spielstufen.

Auf dem Ryzen 9 9900X3D mit RTX 4090, NVIDIA 620.85.02 und ANGLE/Vulkan erreichte die Fahrt bei 1280 × 800 über 120 Intervalle 60,3 FPS und p95 von 16,8 ms. Bei 17,66 und 21,03 m gab es jeweils einen Wechsel. In der Ferne verlieren Gesicht und Finger sichtbar Details. Die Silhouette von Dach und Boot bleibt erkennbar. Der separate Docker-Test mit 2.048 Soldaten in EE und AoC bei 1280 × 800 und 1920 × 1080 erreichte in der Nahfahrt 58,54 bis 58,57 FPS, sonst rund 60 FPS. Der höchste p99 lag bei 28,7 ms.

## Prüfung über den Zykluswechsel

Die Kamerafahrt wechselt beim Annähern unter 18 m zur nahen und beim Entfernen über 21 m zur fernen Stufe. An den beiden Grenzen selbst bleibt die vorherige Stufe erhalten. Der Browsertest prüft beide Richtungen und die tatsächlichen Wechsel bei 17,66 und 21,03 m.

Beim Marsch sprang der Speerträger zunächst nach 0,96 Sekunden um rund 1,36 m zurück. Jetzt liest Rust die zurückgelegte Strecke zwischen erstem und letztem Rumpfschlüssel aus dem GLB und verschiebt alle Gelenke um dieselbe Strecke pro abgeschlossenem Zyklus. Der Browser prüft die Weltposition unmittelbar vor und nach dem Übergang bei Bürger und Speerträger in beiden Detailstufen sowie nach zwei Zyklen. Der native Test verwendet einen abweichenden Schritt von 2 m und prüft 1.501 Zeitpunkte über 30 Sekunden.

Die Gegenprüfung auf dem Ryzen 7 7800X3D mit RTX 5070 Ti, Blender 5.3.1 und Chromium Headless Shell 161.0.8219.4 ergab bei 1280 × 800 über 120 Intervalle 60 FPS und p95 von 16,9 ms. Die GitHub-Prüfung kompiliert die separaten Rust-Pakete für Grafik und Import für WASM mit Clippy und führt die nativen Importtests aus. Der vollständige Blender- und Bildvergleich bleibt ein eigener Lauf auf dem Grafikrechner.

## Grenzen

Der Import ist für diese lokalen Blender-Ausgaben mit flachen Knoten, linearen Kanälen und 25 Hz vorgesehen. Im Export folgt der Saum starr dem Rumpf, wodurch die Oberschenkel bei Bewegung durch den Stoff treten können. Die Figur nutzt eine gemeinsame Oberflächenkarte mit vereinfachtem Gewebe und ohne eigene Metallmaske. Die PNGs werden vor dem Zeichnen entpackt. GPU-Texturkompression, gewichtete glTF-Skelette, Fußkontakt an Hängen, eine Abnahme mit der Originalausgabe und der Anschluss an den wgpu-Spielrenderer stehen aus. Die Messgrenzen sind Vorschläge für diesen Importtest.
