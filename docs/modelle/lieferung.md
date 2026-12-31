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
