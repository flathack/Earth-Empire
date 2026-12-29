# Gelände aufdecken

Beim Anlegen einer Partie im Raummenü **Gelände aufdecken** aktivieren. Jetzt lässt sich schon beim Start am Fluss erkennen, wo die Brücke liegt. Eine Einheit muss das andere Ufer weiterhin erkunden, um gegnerische Truppen zu entdecken. Die Einstellung gilt für den gesamten Raum, auch nach einem Neustart des Servers. Der Einladungslink braucht keine Kopie der Optionen.

![Die Brücke im abgedunkelten Gelände und der helle Sichtbereich um die Hauptstadt](bilder/erkundung/karte.jpg)

Die Voreinstellung und der aktive Kriegsnebel folgen dem Abschnitt *Reveal Map* im mitgelieferten Handbuch des Grundspiels auf Seite 31. Für die Flusskarte gilt derzeit folgende Auslegung.

| Zustand | Terrain und Minikarte | Kontakte |
| --- | --- | --- |
| Unbekannt (0) | Schwarz | Keine |
| Aufgedeckt (1) | Abgedunkelt | Bereits entdeckte Gebäude und Rohstoffquellen mit dem zuletzt gesehenen Zustand |
| Sichtbar (2) | Hell | Aktuelle öffentliche Daten der sichtbaren Objekte |

Der Server ersetzt bei aktivierter Option ausschließlich im ausgehenden Sichtfeld 0 durch 1. Er speichert die tatsächliche Erkundung separat für jeden Platz. Dadurch kann die KI weiterhin unbesuchte Gebiete ansteuern. Bewegliche Gegner verschwinden bei Sichtverlust. Einen Schuss überträgt der Server nur im aktuellen Simulationstakt und wenn beide Beteiligten sichtbar sind. Zuschauer sehen die öffentliche Partie vollständig.

Alte Spielstände und neue Räume ohne aktivierte Option enthalten kein zusätzliches Feld. Bei neuen Räumen entspricht die Checkbox dem URL-Parameter `revealMap=1`. Ein beitretender Client kann den Wert der laufenden Partie nicht ändern.

## Prüfung und Grenzen

- `npm test` prüft Sichtverlust, gespeicherte Kontakte, Zielbefehle und Raumoptionen nach einem Serverneustart. Je zwei Computerduelle pro Regelwerk laufen mit und ohne aufgedecktes Gelände bis zur Eroberung und werden anhand der Prüfsumme nachgespielt.
- `node tests/reveal.mjs` prüft am laufenden Docker-Server eine deutsche und eine englische Browser-Sitzung, die Minikartenpixel, empfangene Kontakte und den Wiedereinstieg des Gasts. Bilder liegen unter `build/reveal/`.
- Ob die Referenz bei aufgedecktem Gelände einzelne Rohstoffquellen schon vor dem ersten Sichtkontakt markiert, ist noch offen. Die Flusskarte verbirgt sie zunächst. Ebenso offen bleiben die Kalibrierung der Sichtradien und der Einfluss des Geländes in #45.

## Sichtverlust an der Brücke

`node tests/contact.mjs` schickt im zweiten Browser einen Bürger über die Brücke. Spieler 1 klickt ihn an. Der Test prüft den roten Kontakt auf der Minikarte und den Wechsel zur weißen Auswahlmarkierung. Nach dem Rückmarsch muss derselbe Pixel wieder dem ursprünglichen Gelände entsprechen. Der erste Client erhält keine Entität mehr, verliert die Auswahl und sieht den Gegner auch nach dem erneuten Beitritt nicht. Der zweite Client bestätigt, dass der Bürger am anderen Ufer lebt.

| Ausgewählt am Südufer | Zurück im Kriegsnebel |
| --- | --- |
| ![Gegner mit Lebensbalken und Auswahlring](bilder/erkundung/selected.jpg) | ![Freies Ufer ohne Markierung und geleerte Auswahl](bilder/erkundung/lost.jpg) |
