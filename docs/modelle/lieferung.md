# Ein externes Modell liefern

1. Im [Katalog](README.md) eine ID wählen. In [#366](https://github.com/flathack/Earth-Empire/issues/366) prüfen, ob sie schon in Arbeit ist. ID und geplanten Umfang im Kommentar oder verlinkten Teilauftrag nennen. Bildgleiche Varianten gemeinsam prüfen.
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

Für [#513](https://github.com/flathack/Earth-Empire/issues/513) im Projektstamm einmal `npm ci` und `npx playwright install chromium` ausführen. Die ID aus der Spalte **Modell-ID** der [Gebäudeliste](gebaeude.csv) übernehmen. Unter `local/modelle/<id>/export/` erwartet die Prüfung `<id>.glb`, `lod1.glb`, `lod2.glb` und `lod3.glb`. Die erste Datei ist die detaillierteste Spielversion. Das hochauflösende Mastermodell bleibt separat.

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
