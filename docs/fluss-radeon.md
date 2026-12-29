# Flusswacht auf der integrierten Radeon

Die [ursprüngliche Messung](fluss-rust.md#gegenprüfung-auf-zwei-gpus-am-29122026) von flathack gehört zum Ryzen 7 7800X3D. Die nachfolgenden Zahlen stammen von der integrierten Radeon des Ryzen 9 9900X3D mit Mesa 26.3.3, ANGLE/Vulkan und Chromium Headless Shell 161.0.8219.4 unter Linux ohne GPU-Compositing. Die isolierte Szene enthält 27.002 Instanzen. Für den Vergleich auf demselben Gerät lief zuerst der Renderer aus `86eefcd` mit zusätzlicher Zeitmessung.

## Was Zeit kostet

Die Auflösung des Hauptbilds beeinflusste die Schatten kaum. Bei 1600 × 900 kosteten sie in der Dorfansicht 16,22 ms und bei 1280 × 720 noch 16,17 ms. Drei Änderungen wurden bei 1600 × 900 einzeln ergänzt.

| Stand im ersten Vergleichslauf | Dorf FPS | Schatten ms | Spiegelung ms | Opaques Bild ms | Wasser ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vorher | 33,4 | 16,22 | 2,89 | 10,42 | 0,18 |
| Instanzen je Durchlauf filtern | 34,9 | 16,18 | 2,37 | 9,81 | 0,19 |
| Zusätzlich Schattenkarte mit 1536² Texeln | 43,0 | 11,18 | 2,35 | 9,78 | 0,19 |
| Zusätzlich ungenutzte Bodenmaterialien überspringen | 47,4 | 11,01 | 2,03 | 8,05 | 0,19 |

[Rust](../tools/bench/wgpu/src/cull.rs) prüft konservative Kugeln einschließlich Wind und nicht einheitlicher Skalierung gegen die sechs Ebenen von Licht, Spiegelkamera und Hauptkamera. Die drei Instanzlisten bleiben getrennt. Sonst könnten Schatten von außerhalb des Bilds verschwinden. Unveränderte Listen bleiben im Grafikspeicher. Bewegte Objekte und geänderte Blickrichtungen lösen eine neue Prüfung aus. Die zusätzlichen zwei Instanzpuffer kosten bei dieser Szene zusammen rund 4,12 MiB vor Treiberaufschlägen.

WebGPU behält 2048² Schattentexel. WebGL2 verwendet 1536². Das entspricht auf der 72 m breiten Schattenfläche 4,69 statt 3,52 cm pro Texel. Die Spiegelung, der Tiefentest am Ufer, die Vegetation und der Bildausschnitt bleiben erhalten. Der [Shader](../tools/bench/wgpu/src/river.wgsl) liest Farb-, Normalen- und ARM-Karten nur für Materialien mit positivem Anteil. Alle vier WebGL2-JPEGs blieben beim letzten Schritt bytegleich.

## Messung wiederholen

Zuerst die [Build-Schritte](fluss-rust.md#reproduktion) einschließlich Docker und ImageMagick ausführen. Im Projektstamm starten.

```bash
export EARTH_URL=http://127.0.0.1:${EARTH_PORT:-8080}
export GPU_ICD=/usr/share/vulkan/icd.d/radeon_icd.json
bash tools/bench/river-radeon.sh
cargo test --locked --manifest-path tools/bench/wgpu/Cargo.toml
node --test tests/river-report.test.js
```

Der [Lauf](../tools/bench/river-radeon.sh) startet pro Auflösung zwei frische Browser je Grafikpfad. Zwölf Vorlaufbilder und 90 Intervalle pro Kamera. Die Auswertung bricht bei Gerätefehler, falschem Hersteller, Überschreiten der Bildtoleranzen oder einem Kameramittel unter 30 FPS ab. Unter `build/river-radeon/` bleiben Protokolle und Bilder. Ein abgebrochener Start hat kein vollständiges `frames.jsonl`.

Nach den Zeitmessungen erfasst der [WebGL2-Test](../tools/bench/river-profile.js) je Kamera zwölf zusätzliche Bilder mit EXT_disjoint_timer_query_webgl2. Er misst vom ersten instanzierten Zeichenaufruf bis zum nächsten Programmwechsel oder Frameende. Die Tabelle verwendet den sechsten sortierten Wert. Ungültige Zeitstempel und unerwartete Programmwechsel brechen die Messung ab. Die Werte einzelner Durchläufe dürfen wegen überlappender Arbeit und separater Stichproben nicht als Gesamtbildzeit addiert werden.

Ein weiteres Bild bei vier Sekunden nutzt die ursprüngliche Instanznummer als verlustfreie Rot-Grün-Kennung mit denselben Tiefen- und Alpha-Tests. Die Auswertung zählt jede Kennung einmal, auch wenn sie viele Pixel belegt. Eingereichte Instanzen ohne sichtbares Pixel umfassen verdeckte Objekte, ausgeschnittene Blätter, Objekte zwischen Abtastpunkten und nur mit ihrer Hüllkugel sichtbare Geometrie. Die Messung unterscheidet diese Ursachen nicht. Es gibt keinen direkten Lesezugriff auf den WebGL-Zeichenpuffer.

## Zwei Starts pro Kombination

Die Bereiche geben das kleinste und größte Kameramittel in FPS an. Die letzte Spalte zeigt das höchste p95 der acht Messungen pro Zeile.

| Pfad | Auflösung | Dorf | Weit | Mittel | Nah | p95 max. in ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| WebGL2 | 1600 × 900 | 47,2–47,7 | 60 | 60 | 60 | 21,9 |
| WebGPU | 1600 × 900 | 43,9–44,3 | 60 | 58,7 | 58,8–59,6 | 26,7 |
| WebGL2 | 1280 × 720 | 55,2–55,3 | 60 | 60 | 60 | 19,2 |
| WebGPU | 1280 × 720 | 50,1–50,4 | 60 | 60 | 60 | 23,7 |

WebGL2 erreichte vor der Änderung in 720p im Dorf 38,7 FPS. Die folgenden Instanzzahlen und Zeiten gehören jeweils zum ersten WebGL2-Start. Die Spalten für sichtbare und überdeckte Instanzen beziehen sich auf das Hauptbild einschließlich Wasser.

| Kamera | Sichtbar | Ohne Pixel | Ausgefiltert | Schatten ms | Spiegelung ms | Opaques Bild ms | Wasser ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dorf 900p | 2781 | 626 | 23595 | 11,06 | 2,02 | 8,06 | 0,19 |
| Weit 900p | 2876 | 541 | 23585 | 6,95 | 1,98 | 6,76 | 0,27 |
| Mittel 900p | 2080 | 791 | 24131 | 6,90 | 2,29 | 7,41 | 0,25 |
| Nah 900p | 2538 | 1513 | 22951 | 6,91 | 2,52 | 7,07 | 0,22 |
| Dorf 720p | 2723 | 684 | 23595 | 11,10 | 1,62 | 5,71 | 0,14 |
| Weit 720p | 2808 | 609 | 23585 | 6,92 | 1,59 | 4,80 | 0,19 |
| Mittel 720p | 2051 | 820 | 24131 | 6,96 | 1,77 | 5,19 | 0,17 |
| Nah 720p | 2427 | 1624 | 22951 | 6,95 | 1,85 | 4,95 | 0,16 |

Alle 16 Bildpaare bestanden den [Bildvergleich](fluss-rust.md#wiederholbarer-bildvergleich). Zwischen den Grafikpfaden lagen die größte mittlere Abweichung bei 1,42 und der höchste Kachelmittelwert bei 5,93 von 255 Stufen. Gegen die Projektbilder waren es höchstens 2,13 und 6,22. Die größte lokale Änderung im direkten WebGL2-Vergleich vor und nach der Optimierung bei 900p lag in der Dorfansicht nahe den Dach- und Baumschatten. Die Schattenränder sind gröber. In der Nahansicht blieben Wasserspiegel, Kontakt am Boot und Vegetation erhalten.

In den acht vollständigen Starts trat kein Geräteverlust auf. Der separate Prüflauf mit direktem Auslesen auf flathacks Rechner ist bei [#89](fluss-rust.md#gegenprüfung-auf-zwei-gpus-am-29122026) dokumentiert. Eine erneute Messung auf dem Ryzen 7 7800X3D und der Nachweis im laufenden Spiel nach dem Wechsel auf wgpu stehen aus.
