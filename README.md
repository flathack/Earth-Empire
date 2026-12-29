# Earth Empire · 2027 Edition

Eigenständiges 3D-Echtzeitstrategiespiel in Godot 4.8. Der aktuelle Stand ist ein **Mechaniktest mit Platzhaltergrafik**. Alle Modelle entstehen im Code. Keine Originaldateien oder externen Asset-Pakete enthalten.

## Start

In T3 „Gefecht starten“, „Godot-Editor“ oder „Tests“ auswählen. Alternativ die project.godot mit Godot 4.8 öffnen und F5 drücken. Unter Linux erkennt das Startskript die lokale Installation im Benutzer-Cache, GODOT als absoluten Pfad oder godot4 bzw. godot im PATH.

```bash
bash tools/godot.sh
bash tools/godot.sh --editor
bash tools/godot.sh --headless --script tests/run.gd
```

## Küstenwacht

Die Halle muss drei Wellen überstehen. Alle drei Siedler sind anfangs ausgewählt. Schicke sie per Rechtsklick zum Stein, wähle anschließend einen einzelnen Siedler per Linksklick und schicke ihn zum Holz. Platziere einen Turm am Weg zur Halle. Der Aufstieg in die Eisenzeit verdoppelt Ertrag und Turmschaden.

- Umschalt + Linksklick erweitert die Auswahl. A wählt alle Siedler aus.
- Rechtsklick auf den Boden bewegt die Gruppe. Esc oder Rechtsklick bricht die Bauvorschau ab.
- Mausrad zoomt, Leertaste pausiert. Neustart setzt das Gefecht zurück.

## Entwicklung

- game/match.gd enthält Wirtschaft, Zeit, Kampf und Siegbedingungen.
- game/world.gd verbindet Eingaben, Kamera, Darstellung und Benutzeroberfläche.
- assets/models.gd stellt austauschbare Testmodelle bereit.
- tests/run.gd prüft unter anderem Kosten, Bauabstände, Epochenwechsel, Eingaben, Sieg und Niederlage.

Die aktuelle Karte hat unbegrenzte Vorkommen, direkte Laufwege ohne Hindernisprüfung und geskriptete Gegner. Freier Städtebau, befehligbare Armeen, weitere Epochen, Kampagne und Mehrspieler sind offen.

[Grafik und nächste Entwicklungsschritte](docs/produktion.md)
