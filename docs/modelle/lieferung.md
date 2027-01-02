# Ein externes Modell liefern

1. Im [Katalog](README.md) eine ID wählen. In [#366](https://github.com/flathack/Dawn-to-Orbit/issues/366) prüfen, ob sie schon in Arbeit ist. ID und geplanten Umfang im Kommentar oder verlinkten Teilauftrag nennen. Bildgleiche Varianten gemeinsam prüfen.
2. Einzelbild und Briefing zusammen übergeben. Die Perspektive verdeckt die Rückseite. Vor der Freigabe zusätzlich Vorder-, Seiten- und Rückansicht sowie eine Ansicht aus Spielhöhe prüfen. Für Menschen natürliche Proportionen, glaubwürdige Bekleidung und unterschiedliche Gesichter ausarbeiten. Für Gebäude regionale Konstruktion, Materialien und Gebrauchsspuren ausarbeiten.
3. Eigene oder nachweislich veröffentlichungsfähige Arbeiten liefern. Urheber, Herkunft, Werkzeug, Lizenz und Bearbeitungsrechte einschließlich Texturen dokumentieren. Ungeprüfte Dateien zunächst unter `local/modelle/<id>/` ablegen. Keine Originalspielinhalte hochladen.
4. Bearbeitbare Blender-Datei, `<id>.glb` (glTF 2.0), vereinfachte Fernansicht und Vorschaubilder liefern. Beispiel für die erste Hausvariante ist `house-s0-v1.glb`. Meter, Y nach oben, Skalierung anwenden. Vorwärtsachse dokumentieren. Drehpunkt am Boden oder auf der Wasserlinie. Gebäude müssen frei ohne Bauraster stehen können. Die XYZ-Werte im Katalog sind die Ausdehnung der dargestellten Pose in Szeneneinheiten.
5. UVs, Flächennormalen und Nähte prüfen. Basisfarbe in sRGB, Normalmap und ORM linear liefern. ORM nutzt Rot für Umgebungsverdeckung, Grün für Rauheit und Blau für Metallanteil. Beleuchtung und Schlagschatten aus der Vorlage weglassen.
6. Bei Figuren Rig, Ruhe, Gehen, Arbeit oder Angriff und Tod prüfen. Hände, Werkzeuge, Zügel und Füße müssen in Bewegung Kontakt halten. Bauphasen, Schäden und bewegliche Teile nach Auftrag trennen.
7. Im Pull Request ID, Zuordnung zur Spielquelle, Rechte, Dreiecke, Texturspeicher und Vorher-Nachher-Bilder vermerken. Die [Importprüfung](../asset-import.md) erprobt vier Referenzmodelle. Ihre Grenzen von 3 MiB GLB, 32.000 Dreiecken und 6 MiB Puffern und Karten gelten für diesen Test. Neue Modelle benötigen eine eigene Zuordnung, Importprüfung und Abnahme im Browser bei Nah- und Fernansicht. Eine Datei im Eingangsordner ändert das Spiel noch nicht.

## Flugplätze

Die [sechs Modell-IDs](README.md#flugplatz) unterscheiden Baustil und Grundriss. Verwende den Baupunkt am Hangar als lokalen Ursprung auf Bodenhöhe. Die Ausfahrt zeigt nach +Z. Bahn und Gebäude drehen sich gemeinsam um diesen Punkt. Eine automatische Zentrierung auf den geometrischen Mittelpunkt würde die Piste gegenüber der Bauprüfung verschieben.

| Spielstandfeld `aviation` | Lokaler X-Bereich der Piste | Lokaler Z-Bereich | Z der Mittellinie |
|---|---|---|---|
| 4 | −50 bis +50 m | 0,26 bis 8,26 m | 4,26 m |
| 2 oder 3 | −10 bis +10 m | 0,26 bis 1,86 m | 1,06 m |
| 1 | Altes Rollfeld am Hangar | Keine separate Pistenkollision | 1,06 m |

Die Geometriemaße in der CSV umfassen auch Hangar und Turm. Die kontinentale Anlage ist insgesamt 10,31 m tief, die eigentliche Bahn 8 m breit. Für die Abnahme beide Enden in der Vorschau und nach dem Bau vergleichen, einmal ungedreht und einmal schräg. Die [Regeln zur Platzierung](../luftfahrt.md#kontinentale-startbahn) gelten auch für Spielstände vor Einführung der Kontinentalkarte.

## Lokale Eingangsprüfung für Gebäude

Für [#513](https://github.com/flathack/Dawn-to-Orbit/issues/513) im Projektstamm einmal `npm ci` und `npx playwright install chromium` ausführen. Die ID aus der Spalte **Modell-ID** der [Gebäudeliste](gebaeude.csv) übernehmen. Unter `local/modelle/<id>/export/` erwartet die Prüfung `<id>.glb`, `lod1.glb`, `lod2.glb` und `lod3.glb`. Die erste Datei ist die detaillierteste Spielversion. Das hochauflösende Mastermodell bleibt separat.

```sh
node tools/assets/inspect-building.mjs house-s0-v1-continental
```

Der [Prüfer](../../tools/assets/inspect-building.mjs) schreibt pro vorhandener Stufe eine PNG-Vorschau und für die Lieferung einen gemeinsamen `report.json` unter `build/intake/<id>/`. Die Vorschau zeigt links den Blick von +Z und rechts eine schräge Strategieansicht. Der rot-weiße Stab beginnt bei Y=0 und hat neun Abschnitte zu je 20 cm. Er steht neben dem Gebäude. Die Aufnahmen werden pro Stufe separat eingepasst. Für den Größenvergleich die Messwerte verwenden.

- Der Bericht zählt Dreiecke pro sichtbarer Instanz und misst die tatsächlich verwendeten Eckpunkte nach den Transformationen der aktiven Szene. Die Unterkante darf für den automatischen Vergleich 5 cm von Y=0 abweichen. Fundamente und Keller bei Bedarf einzeln beurteilen.
- Abweichungen über 10 % von den Bildmaßen sind Hinweise zur Prüfung. Die Katalogmaße beschreiben das bisherige Bildmodell. Für Modelle ohne bekannte Maße entfällt dieser Vergleich. Gegenüber der vorigen Detailstufe prüft das Werkzeug die abnehmende Dreieckszahl und die Verschiebung der Außenkanten um mehr als 5 % der jeweiligen Ausdehnung oder mindestens 5 cm Toleranz.
- Pro Material werden Basisfarbe, Normalen, Rauheit, Metallanteil, Umgebungsverdeckung und UV-Kanäle geprüft. Die Ausgabe nennt Bildauflösung und Verwendung. Die Prüfung bewertet weder die Bildinhalte noch die Materialqualität. Gemeinsam verwendete ORM-Bilder können mehrere Kanäle versorgen.
- Exitcode 0 bedeutet technisch unauffällig, 1 fehlerhafte oder fehlende Dateien und 2 vollständige Lieferung mit Prüfhinweisen. Bereits eine einzelne GLB kann begutachtet werden. Die fehlenden Stufen bleiben dabei sichtbar.
- Nur vertrauenswürdige lokale GLB 2.0 mit eingebetteten Puffern und Bildern prüfen. Pro Datei gilt ein Vorschaulimit von 256 MiB. Es sind keine zusätzlichen Decoder für Draco, Meshopt oder KTX2 eingerichtet. Die Prüfung nutzt Chromium und Three.js mit Software-Rendering. Sie ändert keine Modelle, lädt keine Dateien ins Spiel und ersetzt keine Lizenz-, Kollisions- oder Laufzeitprüfung.

Mit einem optionalen zweiten Argument lässt sich ein anderer Exportordner prüfen. Beim folgenden Archivbeispiel ist Exitcode 1 zu erwarten, da die drei Fernstufen fehlen.

```sh
node tools/assets/inspect-building.mjs market assets/models/market
node tests/building-intake.mjs
```

Der [Handelsmarkt](../../assets/models/market/README.md) misst im Export rund 0,977 × 0,950 × 1,000 m bei 503.070 Dreiecken. Die Unterkante liegt bei −0,475 m. Vor dem Einbau Maßstab und Bodenbezug festlegen, die fehlende AO-Zuordnung prüfen und die Geometrie für den Browser optimieren.

## Gebäude im Spiel ausprobieren

### Laufende Exporte automatisch packen

Nur für vertrauenswürdige lokale Exporte. Auf dem Host Python mit Pillow und NumPy, KTX-Software 4.4 und die Node-Abhängigkeiten installieren. Den [Beobachter](../../tools/assets/watch-buildings.mjs) im Projektordner laufen lassen. Der dritte Parameter ist optional, wenn `ktx` im Suchpfad liegt.

```sh
node tools/assets/watch-buildings.mjs local/modelle local/modelle/_vorschau local/werkzeuge/ktx-4.4.2/bin/ktx
```

In einem zweiten Terminal nach dem ersten Packlauf starten.

```sh
EARTH_MODEL_DIR=./local/modelle/_vorschau EARTH_PORT=32944 docker compose -f compose.yaml -f compose.models.yaml up -d --build --wait
```

Der Beobachter prüft alle fünf Sekunden die 188 bekannten [Varianten](../../web/building-assets.js). Unter `local/modelle/<id>/export/` müssen `<id>.glb`, `lod1.glb`, `lod2.glb` und `lod3.glb` bei zwei Prüfungen unverändert vorliegen. Neue Gebäudetypen benötigen eine Zuordnung im Renderer. Nur aktualisierte Sätze werden neu gepackt. Bei fehlerhaften oder entfernten Quellen bleibt die bisherige Kopie bestehen. Nach Behebung eines Werkzeugfehlers den Beobachter neu starten. Für eine vollständige Neuerstellung den Beobachter stoppen und ein frisches Ausgabeverzeichnis wählen. Die automatische Ausgabe getrennt von manuellen Paketen halten.

Die Testszene `EARTH_URL=http://127.0.0.1:32944 node tests/preview-extensions.mjs` prüft die zusätzlichen 52 Varianten in vier Epochen mit Bauphasen und schreibt Ansichten nach `build/extensions/`. Die Gebäude stehen dafür frei auf Testgelände, auch Häfen. Die Prüfung deckt keine spielbare Küstenplatzierung ab.

### Gebäudewerkstatt

Die [lokale Werkstatt](http://127.0.0.1:32944/modelle.html?id=market) zeigt alle erfolgreich importierten Varianten. Mit der Maus drehen und zoomen, die vier Detailstufen bei unveränderter Kamera vergleichen. Die Maße stammen von den transformierten Eckpunkten in Metern. Das Raster hat einen Meter Abstand. Nach einem neuen Export die Seite neu laden. Die Adresse mit `?id=space-dock` öffnet direkt den Raumhafen.

104 Varianten haben Zuordnungen zu Spielobjekten. 17 weitere Einträge aus `conceptIds` sind als Entwurf gekennzeichnet. Die Werkstatt macht diese Modelle für die Prüfung zugänglich, ohne ihnen fremde Baukosten, Kollisionen oder Fähigkeiten zuzuweisen. Die Abnahme erfordert zusätzlich den Test der jeweiligen Spielfunktion auf der Karte. Neue Entwürfe mit vollständigem Export in `conceptIds` aufnehmen, Beobachter und Docker-Image aktualisieren. Bei Übernahme ins Spiel die ID aus dieser Liste entfernen und die Zuordnung in `assetId` testen.

`GPU=1 EARTH_URL=http://127.0.0.1:32944 node tests/model-workshop.mjs` prüft alle 17 Entwürfe und ein Wohnhaus in vier Detailstufen sowie eine schmale Ansicht. Die Screenshots liegen in `build/workshop/`.

### Automatische Docker-Vorschau

Mit dem optionalen [Compose-Zusatz](../../compose.models.yaml) lädt das Spiel lokal gepackte Gebäude auf Kontinental- und Kugelkarten (#572). Nur mit eigenen, vertrauenswürdigen Exporten auf einem lokalen Testserver verwenden. Wer Zugriff auf den Server hat, kann die bereitgestellten Modelle herunterladen.

```sh
python3 tools/assets/pack-buildings.py local/modelle local/modelle/_spiel
EARTH_PORT=32944 docker compose -f compose.yaml -f compose.models.yaml up -d --build --wait
```

Der erste Befehl entfällt, wenn der Export bereits gepackt vorliegt. Der Container liest `local/modelle/_spiel` schreibgeschützt. Die [Vorschau](../../tools/assets/preview-buildings.mjs) prüft alle fünf Sekunden auf Änderungen und übernimmt nur bekannte IDs mit vier GLB-Stufen und den zugehörigen KTX2-Dateien. Die Strukturprüfung ersetzt keine visuelle oder rechtliche Abnahme. Eine neue Versionsadresse verhindert veraltete Texturen. Das öffentliche Image enthält nur einen leeren Index.

Nach einem Export die Seite neu laden. [Verfügbare IDs prüfen](http://127.0.0.1:32944/model-preview/index.json). Auf der Rechteckkarte eine Kontinentalkarte mit Epoche I bis XV starten. Auf der Kugel stehen Stadtzentrum und Kaserne dieser Stile zur Verfügung. Beim Laden und bei fehlenden Modellen bleiben die bisherigen Gebäude sichtbar. Mit `modelle=0` in der Spieladresse kann jeder Client die Vorschau ausschalten. Ohne Compose-Zusatz startet der Server wieder ohne den lokalen Import.

Für die Browserprüfung `export EARTH_URL=http://127.0.0.1:32944` setzen. `GPU=1 node tests/globe-buildings.mjs` prüft auf vier Kugelkarten die Epochen III, VII, X und XV, die Detailstufen und die getrennte Anzeige pro Client. Für die rechteckige Karte die beiden unten genannten Tests ausführen.

### Manueller Import ohne Docker

Zum Vergleich lassen sich lokale GLB-Gebäude im Spielrenderer anzeigen (#366). Packe sie zuerst und kopiere sie dann nach `web/modelle/`. Git und Docker-Builds schließen diesen Ordner aus. Der lokale Webserver liefert diese Dateien auch an andere Clients mit Zugriff auf den Server aus. Verwende nur freigegebene Modelle.

```sh
python3 tools/assets/pack-buildings.py local/modelle local/modelle/_spiel
node tools/assets/install-buildings.mjs local/modelle/_spiel
```

Der Installer prüft vor dem Austausch die GLB-Köpfe, die Bildverweise und die KTX2-Kennungen. Er kopiert nur die benötigten Dateien und lässt andere lokale Dateien stehen.

Der Packer verkleinert die Texturen auf die im Spiel sichtbare Auflösung, legt gemeinsame Materialien nur einmal ab und komprimiert alles als KTX2 (UASTC). Die Grafikkarte hält die Texturen damit bei einem Byte je Bildpunkt. Er braucht Pillow, numpy und `ktx` aus [KTX-Software](https://github.com/KhronosGroup/KTX-Software) 4.4. Der Pfad zu `ktx` lässt sich als drittes Argument angeben. Unveränderte Texturen werden beim nächsten Lauf übersprungen. Ein Material namens `korn` mit ausgeschnittenen Rändern behält seine gekachelte Textur in allen Stufen.

Öffne danach eine Partie mit dem Zusatz `modelle=1` in der Adresse, zum Beispiel `http://127.0.0.1:8081/?room=Probe&modelle=1`. Ohne den Zusatz oder bei einer fehlenden Datei bleibt das vorhandene Modell sichtbar. Der Schalter wirkt nur auf die eigene Ansicht. Welche IDs das Spiel kennt, steht in [building-assets.js](../../web/building-assets.js). Die Detailstufe wechselt bei 18, 45 und 90 m Abstand zur Kamera, beim größeren Kolosseum erst bei 40, 99 und 198 m. Beim Bau wächst das Kolosseum in 20 Schritten von unten nach oben. Die übrigen Gebäude steigen aus dem Boden.

`GPU=1 node tests/building-assets.mjs` vergleicht mit gesetzter `EARTH_URL` beide Darstellungen aus denselben Kamerapositionen. `ONLY=nachher` lässt den Vergleichslauf weg, `SMOKE=1` prüft ohne Grafikkarte zwei Ansichten in kleinem Fenster. `GPU=1 node tests/building-assets-live.mjs` prüft Bau, Fertigstellung und Wiederbeitritt mit zwei getrennten Browserprofilen. Beide Tests brauchen die lokalen Modelle und laufen deshalb nicht in der CI.

### Kompakte Gebäude älterer Spielstände

Häuser, Kaserne, Hauptstadt, Flugplatz und weitere Gebäude gibt es mit zwei Grundrissen. Kontinentale Modelle tragen die Endung `-continental`. Ohne Endung gilt der kompakte Grundriss für bestehende Spielstände und kleine Szenarien. Steht das Feld `housing`, `arena` oder `aviation` in einem alten Spielstand nicht, wählt [building-assets.js](../../web/building-assets.js) das kompakte Modell. `COMPACT=1 EPOCH=7 GPU=1 ONLY=nachher node tests/building-assets.mjs` prüft sie. `REST=1` prüft Hafen, Mauern, Wunder und spätere Anlagen.

Im Spiel zeichnet LOD0 eines Gebäudes nur die Vorderseite jeder Fläche. Prüfe Schüsseln, dünne Dächer und Blätter deshalb auch von hinten. Ab LOD1 ist das Material beidseitig.

## Figuren und Einheiten im Spiel ausprobieren

Menschen, Reittiere, Belagerungsgeräte, Geschütze, Schiffe und Flugzeuge nutzen denselben Zusatz `modelle=1`. Der dritte Parameter ist wieder der Pfad zu `ktx`.

```sh
python3 tools/assets/pack-units.py local/modelle local/modelle/_spiel ktx
node tools/assets/install-units.mjs local/modelle/_spiel
python3 tools/assets/pack-figures.py local/modelle local/modelle/_spiel ktx
node tools/assets/install-figures.mjs local/modelle/_spiel
```

- Das Spiel behält die Gelenke und Bewegungen des bisherigen Modells. Ersetzt wird nur die Oberfläche, sobald die Datei geladen ist. Ein fehlendes Modell bleibt beim bisherigen Aussehen.
- [unit-assets.js](../../web/unit-assets.js) nennt alle Einheiten-IDs in `unitIds`. Eine Datei enthält drei Stufen als `lod0_<teil>` bis `lod2_<teil>`. Bewegliche Teile heißen zum Beispiel `bruecke`, `winde` oder `rad` und haben ihren Drehpunkt im Ursprung des Knotens. Materialien mit `team` im Namen nehmen die Spielerfarbe an.
- [figure-assets.js](../../web/figure-assets.js) sucht Figuren nach Name und Baustil, etwa `arquebus-s1` oder `villager-s2-f1`. Gibt es den Baustil nicht, gilt der nächstliegende. Drei Stufen teilen sich ein Skelett.
- Schiffe und Flugzeuge behalten die Länge der bisherigen Spielmodelle. Sie sind damit kleiner als ihre Vorbilder. Menschen, Reittiere und Geschütze sind in Metern gebaut.

Mit gesetzter `EARTH_URL` vergleichen diese Tests beide Darstellungen aus denselben Kamerapositionen. Auch sie brauchen die lokalen Modelle.

```sh
SCENE=land GPU=1 node tests/unit-assets.mjs
SCENE=wasser GPU=1 node tests/unit-assets.mjs
SCENE=luft GPU=1 node tests/unit-assets.mjs
EPOCH=7 HERITAGE=1 GPU=1 node tests/figure-assets.mjs
```

`GPU=1 node tests/epoch-lineup.mjs` stellt für jede der 15 Epochen alle dort verfügbaren Bürger, Truppen, Helden, Reiter, Geschütze, Schiffe und Jagdflugzeuge auf. Der Test schlägt fehl, sobald eines davon noch das bisherige Modell zeigt. Die Bilder liegen in `build/epoch-lineup/`. `EPOCHS=7,8` prüft einzelne Epochen.

## Natur, Ruinen und Wracks im Spiel ausprobieren

Bäume, Sträucher, Uferpflanzen, Vorkommen, Hirsche, Fische, Vögel, Gerüste, Ruinen, Wracks, Geschosse, Brücke, Kahn und Vulkan nutzen ebenfalls `modelle=1`. Der dritte Parameter ist der Pfad zu `ktx`.

```sh
python3 tools/assets/pack-plants.py local/modelle local/modelle/_spiel ktx
python3 tools/assets/pack-units.py local/modelle local/modelle/_spiel ktx
node tools/assets/install-scenery.mjs local/modelle/_spiel
```

- `pack-units.py` legt Einheiten unter `einheiten/` und alles Übrige unter `landschaft/` ab. Der Installer kopiert nach `web/modelle/landschaft/` und nennt jede ID, zu der noch ein Modell fehlt. Das Spiel zeigt dafür das bisherige Modell.
- [scenery.js](../../web/scenery.js) nennt alle IDs und lädt sie. Pflanzen liegen gemeinsam in `pflanzen.glb` und teilen sich einen Blattatlas. Ruinen und Wracks werden erst geladen, wenn sie gebraucht werden.
- Eine Ruine heißt nach Gebäude und Baustil, zum Beispiel `ruin-temple-s2` oder `ruin-house-s1-continental`. Ein Wrack trägt Gruppe und Ausbaustufe, zum Beispiel `wreck-ferry-3`.
- Die Testsiedlung im Atlas zeigt weiter die bisherigen Pflanzen.

Mit gesetzter `EARTH_URL` vergleicht `GPU=1 SCENE=wald node tests/scenery-assets.mjs` beide Darstellungen. Weitere Szenen sind `fluss`, `wracks`, `ruinen` und `bau`. `SEED=45` zeigt Winter, `SEED=50` ein trockenes Klima und `EPOCH=10` die Ruinen der zehnten Epoche. `tests/scenery.test.js` prüft die Zuordnung ohne lokale Modelle und läuft in der CI mit.

## Statische GLB mit Blender vorbereiten

Der [Blender-Helfer](../../tools/assets/prepare-building.py) für [#514](https://github.com/flathack/Dawn-to-Orbit/issues/514) verarbeitet vertrauenswürdige lokale GLB mit statischen Gebäuden. Er liest den Modellnamen aus dem Katalog, übernimmt die Welttransformationen und skaliert alle Achsen mit demselben Faktor. Die horizontale Lage zum Baupunkt bleibt erhalten. Der Exportordner `build/prepared/<id>/` wird bei Wiederholung aktualisiert. Quellen und handbearbeitete Modelle getrennt aufbewahren. Die Ableitungen bleiben lokal.

Mit Blender 5.3.1 aus dem Projektstamm geprüft. Der folgende Aufruf gilt ausschließlich für den [Archivmarkt](../../assets/models/market/README.md).

```sh
blender -b -t 6 --factory-startup --python-exit-code 1 \
  -P tools/assets/prepare-building.py -- market assets/models/market/market.glb \
  --height 8.6 --cut -0.181
node tests/prepared-market.mjs
```

- `--height` gibt die gewünschte Gesamthöhe ab Boden in Metern vor. Ohne `--cut` setzt das Werkzeug den tiefsten Punkt auf Bodenhöhe.
- `--cut` schneidet unterhalb der angegebenen glTF-Y-Koordinate in **ursprünglichen** Einheiten ab und schließt offene Schnittränder. Nur für einfache entbehrliche Sockel verwenden. Die Unterseite erhält keine eigens gestaltete UV-Abwicklung. Bei Kellern, Löchern oder verschachtelten Konturen den Sockel manuell bearbeiten.
- `--budgets 60000 30000 15000 8000` gibt die vier Dreiecksziele vor. Kleinere Eingaben werden proportional reduziert. `--texture-sizes 2048 1024 512 256` begrenzt je Stufe die längste Bildkante. Beides sind anpassbare Startwerte für den Versuch. Der Export erstellt keine fehlenden Texturen.
- Für andere Gebäude anschließend `node tools/assets/inspect-building.mjs <id> build/prepared/<id>` ausführen. Die Datei `preparation.json` enthält den Maßstabsfaktor, die Bezugsebene und die Dreieckszahlen. Die Vorschau unter `build/intake/<id>/` auf Verzerrungen prüfen.

### Ergebnis am Handelsmarkt

Die horizontale Fläche bei etwa −0,183 liegt unter der Standfläche der Händler bei etwa −0,135. Der Schnitt bei −0,181 entfernt den tiefen Sockel. Die Testhöhe 8,6 m ergibt rund 2,44 m zwischen der Standfläche und der gemessenen Vordachfläche bei 0,051. Diese Annahme muss für den Spieleinsatz noch an den tatsächlichen Durchgängen mit Figuren geprüft werden. Der verbleibende erhöhte Platz braucht einen zugänglichen Aufgang.

| Stufe | Dreiecke | Texturbreite | GLB in Bytes | Höhe in m |
| --- | ---: | ---: | ---: | ---: |
| 0 | 60.000 | 2.048 | 6.324.736 | 8,598 |
| 1 | 30.000 | 1.024 | 2.161.480 | 8,601 |
| 2 | 15.000 | 512 | 950.520 | 8,619 |
| 3 | 8.000 | 256 | 473.076 | 8,620 |

Der [Browsertest](../../tests/prepared-market.mjs) prüft die tatsächlichen Exporte mit Chromium. Alle Unterkanten liegen weniger als einen Millimeter von Y=0 entfernt. Bei 2.000 Dreiecken verzogen sich Dach und Verkaufsstände und die Unterkante lag 30 cm über Grund. Diese Stufe wurde verworfen. Auch bei 8.000 Dreiecken gehen Details an den Ständen verloren. Diese Variante ist nur für große Entfernung vorgesehen. Die AO-Zuordnung und die Klärung der kommerziellen Nutzung bleiben offen. Keine der Ableitungen wird automatisch ins Spiel oder Repository übernommen.

### Figuren und Einheiten in der lokalen Docker-Vorschau (#596)

Die Vorschau verwendet die Python-Packer und die Client-Loader aus #366. Vor dem Start der Beobachter einmal `npm ci` und `npm run build:kernel` ausführen. Im normalen Image sind keine privaten Modelle enthalten.

1. Vertrauenswürdige Exporte in `local/modelle/<id>/export/` ablegen. Figuren benötigen `figur.json` und `<id>.glb` mit drei Detailstufen und Gelenken. Einheiten benötigen `einheit.json`, `<id>.glb`, `lod1.glb` und `lod2.glb`. Kennungen mit `probe-` bleiben privat außerhalb der Vorschau.
2. Auf dem Host Python mit Pillow und NumPy sowie KTX bereitstellen. Einen Beobachter je Ausgabe starten und laufen lassen. Der zweite Parameter ist das Verzeichnis mit `pack-figures.py` und `pack-units.py`.

```sh
node tools/assets/watch-actors.mjs local/modelle tools/assets /pfad/zu/ktx
```

3. Nach der ersten Ausgabe unter `local/modelle/_actors/public/index.json` den schreibgeschützten Zusatz einbinden. Für Gebäude wie oben auch `compose.models.yaml` verwenden.

```sh
EARTH_MODEL_DIR=./local/modelle/_vorschau EARTH_PORT=32944 docker compose -f compose.yaml -f compose.models.yaml -f compose.actors.yaml up -d --build --wait
```

Die Prüfung läuft alle fünf Sekunden. Erst nach zwei unveränderten Messungen gehen vollständige Sätze an die Packer. Vorhandene Ergebnisse in `_spiel` beschleunigen den ersten Lauf. Geänderte Quellen während des Packens, fehlerhafte Ausgaben und entfernte Dateien lassen den letzten gültigen Stand bestehen. Nach einem Werkzeugfehler den Beobachter neu starten. Für eine vollständige Neuaufbereitung nach Änderungen der Packer ein frisches Ausgabeverzeichnis verwenden.

Die Vorschau veröffentlicht gemeinsam geprüfte Stände per atomarem Indexwechsel. Unveränderte Dateien teilen sich den Speicher über Hardlinks. Der vorherige Stand bleibt erhalten. Ältere Stände werden frühestens nach 24 Stunden bei einer weiteren Veröffentlichung aufgeräumt. Nach einem Export die Seite neu laden. Mit `?modelle=0` lässt sich die Vorschau ausschalten. Der kombinierte Client verwendet auf Kontinentalkarten `actorBase()` aus `web/actor-preview.js` einmal beim Start und übergibt den Pfad mit `figuren/` bzw. `einheiten/` an die beiden Loader. Die Kugelansicht lädt Stadtzentrum, Kaserne, Bürger und Speerträger. Der generische Nahkämpfer verwendet auch in späten Epochen das nächstliegende vorhandene Speermodell. Fremde Figuren behalten den frühen Standardstil, weil der Server ihre Epoche nicht überträgt. Die Veröffentlichung eines Modells allein erzeugt keine neue spielbare Einheit.

#### Prüfung im Browser

Mit dem lokalen Vorschaucontainer und frisch gebauten WASM-Dateien ausführen. Die Szenen verwenden eigene Testpartien.

```sh
export EARTH_URL=http://127.0.0.1:32944 GPU=1
node tests/globe-figures.mjs
node tests/globe-buildings.mjs
SMOKE=1 node tests/figure-assets.mjs
for szene in land wasser luft
do
  SCENE="$szene" OUT="build/$szene" SMOKE=1 node tests/unit-assets.mjs
done
```

Der [Kugeltest](../../tests/globe-figures.mjs) misst in III, VII und XV die animierten Eckpunkte in Metern, prüft Bodenkontakt, Normalmaps, Detailwechsel und Bewegung und speichert Nahansichten in `build/globe-figures/`. Ein zweiter Client prüft in III die deaktivierte Vorschau, in VII die Teamfarben im Farbkanal der gerenderten Figuren und in XV den Rückfall bei leerer Figurenliste. Die Höhe der Speerträger umfasst die Waffe. Die Prüfungen der Kontinentalkarte lesen die Modellliste aus dem Vorschaucontainer oder der manuellen Installation.
