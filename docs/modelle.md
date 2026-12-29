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

Die vier Refitstufen des Fischerboots erhalten eigene Silhouetten. Stufe 1 ergänzt Bronzebänder, Steven und Wimpel, Stufe 2 ein Achterdeck samt höherem Mast und Toppsegel, Stufe 3 ein Motorboot mit Ruderhaus, Schornstein und Kisten und Stufe 4 einen modernen Kutter mit Radarbogen, Rettungsring und zwei Außenbordern. Die Teamfarbe bleibt an Segeln, Aufbauten und Wimpeln sichtbar. `web/view.js` übergibt `e.level` an `fishingModel` und ersetzt eine vorhandene Bootsinstanz beim Aufwerten sofort durch das neue Modell; bei einem Replay-Rücksprung oder Neuladen entsteht wieder die gespeicherte Stufe. Auswahl, Position und private Spieldaten bleiben unverändert, das Transportboot bleibt auf Stufe 0.

![Fünf Bootsstufen im Modellvergleich](bilder/modelle/boote.jpg)

Die Aufnahme zeigt die Stufen 0 bis 4 in einem eigenen Studiolicht bei 1500 × 650 Pixeln, erzeugt mit Chromium 161.0.8219.4 und SwiftShader. Sie belegt die unterscheidbaren Aufbauten und Teamfarben, keine Bildrate. [tests/vessel-models.test.js](../tests/vessel-models.test.js) prüft unterschiedliche Geometrie, endliche Grenzen, Schatteneinstellungen und Teamfarben aller Stufen sowie die unveränderte Transportvariante. `node tests/refits.mjs` erzeugt die Aufnahme gegen den laufenden Spielserver reproduzierbar unter `build/refits/boats.jpg`.

Bei eigenen Booten wechselt das Modell nach Abschluss der Aufwertung und beim Zeitsprung im Replay. Die Auswahl bleibt am Boot. Fremde Sichtkontakte ohne Stufenangabe zeigen das Grundmodell. Transportboote behalten ihren Aufbau. `node tests/live-refits.mjs` prüft die Geometrie aller fünf Stufen in derselben Spielszene für EE und AoC gegen den laufenden Server.

## Ruinen

Zerstörte fertige Gebäude hinterlassen eine typabhängige Ruine. [web/ruins.js](../web/ruins.js) erzeugt für alle 21 Gebäudetypen eigene Trümmerfelder aus Mauerresten, Steinblöcken und verkohlten Balken; Wunder erhalten größere Sockelreste und gebrochene Säulen, Felder eine niedrige Erdschicht mit Zaunresten, der Hafen gebrochene Pfähle, Bretter und ein loses Seil. Die Modelle werden je Typ einmal erzeugt und im Client auf höchstens 48 gleichzeitige Ruinen begrenzt. Bei einem neuen Spielstand, einem Replay-Sprung oder dem Neuladen werden sie mit der Szene geleert. Geplante Fundamente und noch im Bau befindliche Gebäude hinterlassen keine Ruine.

![Ruinen von Wunder, Wohnhaus, Feld, Turm, Mauer und Hafen](bilder/modelle/ruinen.jpg)

Die Studioaufnahme zeigt sechs Beispiele bei 1500 × 640 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, wiederum ohne Aussage zur Bildrate. [web/ruins.js](../web/ruins.js) wird durch [tests/ruins.test.js](../tests/ruins.test.js) für alle Katalogtypen, endliche Grenzen, Schatteneinstellungen, Geländehöhe, Begrenzung und Zurücksetzen geprüft. `node tests/ruins.mjs` erzeugt die Aufnahme unter `build/ruins/sites.jpg`. Das Verhalten in einer laufenden Partie mit Zerstörung und die visuelle Abnahme am fertigen Spielbild stehen weiterhin aus.

## Wracks

[web/wrecks.js](../web/wrecks.js) erzeugt für die fünf Fischerbootstufen und das Transportboot jeweils ein dunkles Wrack aus gebrochenem Rumpf, Balken und Planken. Bis zu 32 Wracks schaukeln pro Szene im Wasser. Beim Laden und beim Sprung im Replay wird die Szene zurückgesetzt.

Der Client vergleicht aufeinanderfolgende Zustände während einer laufenden Partie. Bei doppeltem Live-Tempo liegen zwei Takte zwischen den Paketen, beim Replay jeweils einer. Fremde Boote müssen nach dem Verschwinden noch mit ihrer gesamten letzten Zellnachbarschaft in Sicht liegen. Ein Boot legt in zwei Takten höchstens 0,8 Meter zurück. Bei mehr als zwei Plätzen muss ein weiteres Objekt desselben Besitzers aktuell sichtbar sein. Andernfalls könnte der Spieler aufgegeben haben. Dadurch kann das letzte tatsächlich versenkte Boot ohne Wrack bleiben. Der Client erhält keine weiteren privaten Spielerdaten.

![Wracks der Bootsstufen 0 bis 4 und des Transportboots](bilder/modelle/wracks.jpg)

Die Studioaufnahme zeigt sechs Beispiele bei 1500 × 650 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/wrecks.test.js](../tests/wrecks.test.js) prüft die sechs Modelle, endliche Grenzen, Schatten, Begrenzung, Schwebeanimation, Zurücksetzen und die Sichtbarkeitsprüfung. [tests/wrecks-live.mjs](../tests/wrecks-live.mjs) prüft in beiden Profilen eigene und sichtbare fremde Boote, einen Kontakt am Sichtrand sowie das Zurücksetzen über die echte Szenenschnittstelle. `node tests/wrecks.mjs` erzeugt die Aufnahme unter `build/wrecks/boats.jpg`. Die visuelle Abnahme im laufenden Gefecht steht weiterhin aus.

## Epochenvarianten der Befestigungen

[web/fort-model.js](../web/fort-model.js) wählt für Mauer, Tor und Wachturm vier Baustile nach der Epoche des Besitzers: Bronzezeit (warmes Steinmauerwerk mit Zinnen), Mittelalter (kühleres Steinmauerwerk mit hölzernen Wehrgängen), Industriezeitalter (Ziegel mit Eisenbändern) und Moderne (Beton mit Stahlplatten und Radarstab auf dem Turm). Die Zinnen, Durchgänge, Wappenbanner und freien Mauerverbindungen bleiben unverändert. Der Eigenbau wechselt beim Epochenwechsel sofort das Modell, Auswahl, Position und Replay-Zustand bleiben erhalten. Fremde oder erinnerte Befestigungen ohne bekannte Epoche verwenden den Bronzezeit-Stil; die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Mauer, Tor und Wachturm](bilder/modelle/festungen-epochen.jpg)

Die Aufnahme zeigt alle zwölf Kombinationen bei 960 × 1020 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/fort-epochs.test.js](../tests/fort-epochs.test.js) prüft die vier Stile, endliche Grenzen, Schatten, Baufortschritt und Cache-Trennung; [tests/fort-epochs-live.mjs](../tests/fort-epochs-live.mjs) prüft den Epochenwechsel eigener Befestigungen in beiden Profilen über die Szene. `node tests/fort-epochs.mjs` erzeugt die Aufnahme unter `build/fort-epochs/styles.jpg`.

## Epochenvarianten der Wohnhäuser

[web/house.js](../web/house.js) erzeugt für die drei Hausvarianten vier Baustile nach der Epoche des Besitzers: Bronzezeit (Lehm- und Fachwerkbau mit Reetdach und bunten Stoffmarkisen), Mittelalter (hellere Steinflächen, Eckquader und Steinkamin), Industriezeitalter (Ziegelwände, Schieferdach, hoher Schornstein mit Eisenbändern und zwei Dachlüfter) und Moderne (helle Putzflächen, Flachdach mit Attika, Solarfeld, Wärmepumpe und Antenne). Teamfarben bleiben an Fachwerkbändern, Markisen und Fenstern sichtbar. Die Geometrie wird je Variante und Stil einmal erzeugt und zwischen Spielern mit derselben Teamfarbe geteilt; nur die gefärbten Holzattribute werden je Team kopiert.

Eigene Häuser wechseln beim Epochenwechsel sofort das Modell, ohne Auswahl oder Position zu verlieren. Fremde oder erinnerte Häuser ohne bekannte Epoche bleiben beim Bronzezeit-Stil; die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt. Auch die Bauvorschau verwendet die aktuelle Epoche des Spielers.

![Vier Epochenstile für die drei Hausvarianten](bilder/modelle/haeuser-epochen.jpg)

Die Aufnahme zeigt alle zwölf Kombinationen bei 960 × 1020 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/house-epochs.test.js](../tests/house-epochs.test.js) prüft die vier Stile, Varianten, Teamfärbung, Cache-Trennung, endliche Grenzen, Schatten und die gemeinsame Epochenzuordnung; [tests/house-epochs-live.mjs](../tests/house-epochs-live.mjs) prüft den Epochenwechsel eigener Häuser sowie die Epochenprivatsphäre fremder Häuser in beiden Profilen über die Szene. `node tests/house-epochs.mjs` erzeugt die Aufnahme unter `build/house-epochs/styles.jpg`.

## Gemeldete Lücken

| Variante | EE | AoC | Bedeutung |
| --- | ---: | ---: | --- |
| `epoch-variants` | 51 | 52 | Dasselbe Objekt verwendet über mehrere Epochen ein gemeinsames Modell. Epochenspezifische Baustile fehlen. |
| `death-animation` | 44 | 45 | Einheiten werden ohne Sterbeanimation oder Leichnam entfernt. |
| `mount-model` | 3 | 3 | Streitwagen-, Kavallerie- und Elefantenbogenschützen verwenden das Fußmodell und sind nicht in der Produktion. |

Alle 21 katalogisierten Gebäudetypen einschließlich Befestigungen, Wunder und Hafen besitzen inzwischen eine Rauch-, Glut- und Funkenquelle für beschädigte Zustände; die Ventpositionen stehen in `web/damage-fx.js`. Die übrigen Lücken sind der Ausgangsbestand für die weitere Modell- und Animationsarbeit aus #85. Die Inventarprüfung meldet sie bewusst als offene Varianten, statt sie als vorhanden zu zählen; ein unbekanntes oder nicht zugeordnetes Objekt führt dagegen zu einem Fehler und Exitcode 1.

## Abgrenzung

Das Inventar beschreibt den aktuellen Projektstand und ist keine Messung der Gold Edition. Frühe, industrielle und futuristische Szenen im selben Licht, Silhouetten und Teamfarben aus Spielhöhe, Vorladen beim Epochenwechsel sowie Speicher- und Texturmessungen bleiben offen. Die Modelle und Texturen sind eigene prozedurale Assets; Originaldateien werden nicht verwendet.
