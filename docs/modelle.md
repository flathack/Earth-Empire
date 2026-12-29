# Modell- und Zustandsinventar

`node tools/check-models.mjs` inventarisiert jedes katalogisierte Gebäude- und Einheitsobjekt beider Profile je Epoche. Der Bericht nennt Modellfamilie, Bauquelle, Materialien, Animationen, Bau-, Schadens- und Zerstörungszustände sowie fehlende Varianten. Mit `--json` wird der vollständige Datensatz ausgegeben. Die Prüfung in [tests/model-inventory.test.js](../tests/model-inventory.test.js) stellt sicher, dass jedes Objekt mindestens einmal einer bekannten Familie zugeordnet ist und die Epochenzeilen vollständig sind.

```sh
npm run build:kernel
node tools/check-models.mjs
node --test tests/model-inventory.test.js
```

## Aktueller Bestand

| Profil | Objekte | Gebäude | Einheiten inkl. Bootsrefits | Epochenzeilen |
| --- | ---: | ---: | ---: | ---: |
| EE | 70 | 21 | 49 | 461 |
| AoC | 71 | 21 | 50 | 501 |

Die Familien umfassen Befestigungen (`fort`), Wunder (`wonder`), Tempel, Hospital, Universität, Haus, Siedlungsstufen (`civic`), Kaserne/Stadt/Bogenschießplatz (`lodge`), Feld/Kornspeicher (`farm`), Hafen (`dock`), Boote inklusive Refits (`vessel`) und Personen (`person`). Die Transportfähre nutzt dasselbe Bootsobjekt mit einer eigenen Transportvariante. Die Zuordnung und die Material-/Animationsangaben stehen in [tools/check-models.mjs](../tools/check-models.mjs); die tatsächlichen Bausteine liegen in den dort genannten Dateien unter `web/`.

## Bootsrefits

Die vier Refitstufen des Fischerboots erhalten eigene Silhouetten. Stufe 1 ergänzt Bronzebänder, Steven und Wimpel, Stufe 2 ein Achterdeck samt höherem Mast und Toppsegel, Stufe 3 ein Motorboot mit Ruderhaus, Schornstein und Kisten und Stufe 4 einen modernen Kutter mit Radarbogen, Rettungsring und zwei Außenbordern. Die Teamfarbe bleibt an Segeln, Aufbauten und Wimpeln sichtbar. `web/view.js` übergibt `e.level` an `fishingModel`; das Transportboot bleibt unverändert auf Stufe 0.

![Fünf Bootsstufen im Modellvergleich](bilder/modelle/boote.jpg)

Die Aufnahme zeigt die Stufen 0 bis 4 in einem eigenen Studiolicht bei 1500 × 650 Pixeln, erzeugt mit Chromium 161.0.8219.4 und SwiftShader. Sie belegt die unterscheidbaren Aufbauten und Teamfarben, keine Bildrate. [tests/vessel-models.test.js](../tests/vessel-models.test.js) prüft unterschiedliche Geometrie, endliche Grenzen, Schatteneinstellungen und Teamfarben aller Stufen sowie die unveränderte Transportvariante. `node tests/refits.mjs` erzeugt die Aufnahme gegen den laufenden Spielserver reproduzierbar unter `build/refits/boats.jpg`.

## Gemeldete Lücken

| Variante | EE | AoC | Bedeutung |
| --- | ---: | ---: | --- |
| `epoch-variants` | 55 | 56 | Dasselbe Objekt verwendet über mehrere Epochen ein gemeinsames Modell. Epochenspezifische Baustile fehlen. |
| `ruin-model` | 21 | 21 | Zerstörte Gebäude verschwinden ohne Trümmer- oder Ruinenmodell. |
| `death-animation` | 44 | 45 | Einheiten werden ohne Sterbeanimation oder Leichnam entfernt. |
| `mount-model` | 3 | 3 | Streitwagen-, Kavallerie- und Elefantenbogenschützen verwenden das Fußmodell und sind nicht in der Produktion. |
| `wreck-model` | 5 | 5 | Fischerboot, Transportvariante und Refit-Objekte hinterlassen kein Wrack. |

Alle 21 katalogisierten Gebäudetypen einschließlich Befestigungen, Wunder und Hafen besitzen inzwischen eine Rauch-, Glut- und Funkenquelle für beschädigte Zustände; die Ventpositionen stehen in `web/damage-fx.js`. Die übrigen Lücken sind der Ausgangsbestand für die weitere Modell- und Animationsarbeit aus #85. Die Inventarprüfung meldet sie bewusst als offene Varianten, statt sie als vorhanden zu zählen; ein unbekanntes oder nicht zugeordnetes Objekt führt dagegen zu einem Fehler und Exitcode 1.

## Abgrenzung

Das Inventar beschreibt den aktuellen Projektstand und ist keine Messung der Gold Edition. Frühe, industrielle und futuristische Szenen im selben Licht, Silhouetten und Teamfarben aus Spielhöhe, Vorladen beim Epochenwechsel sowie Speicher- und Texturmessungen bleiben offen. Die Modelle und Texturen sind eigene prozedurale Assets; Originaldateien werden nicht verwendet.
