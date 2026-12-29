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

## Gemessene Sichtgrenzen

`node --test tests/visibility.test.js` vergleicht für beide Profile auf Flusskarte und Ebene mit Startwert 42 alle 10.000 Zellen mit einem Kreis um einen einzelnen Bürger. Bei den Standorten (0, ±6) an der Brücke und (20, ±6) am Ufer sind jeweils 441 Zellen sichtbar. Auf der gegenüberliegenden Seite ist ein Gegner in zwölf Zellen Abstand noch sichtbar und als Ziel erreichbar, in dreizehn Zellen Abstand verborgen. Die Messung betrifft die Sichtprüfung eines Zielbefehls. Die Waffenreichweite wird getrennt geprüft.

Die Flusskarte beschränkt die Bewegung durch das Wasser. Die Sicht reicht ungehindert darüber. Ein Bürger läuft von (20, 14) nach (20, −14) und zurück. Er nutzt am Fluss die Brücke und auf der Ebene den direkten Weg. Bei jedem Schritt stimmen der Zieltest, die Sicht des Bürgers und die übertragenen Kontakte überein. Nach dem Rückweg bleibt das Gebiet erkundet.

Fällt der letzte verbündete Späher, endet die Verfolgung noch beim Aktualisieren des Sichtfelds. Bei einem Teamwechsel wird nur die aktuelle Sicht geteilt. Frühere Erkundungen eines neuen Partners bleiben privat. Nach einer Trennung bleibt das zuletzt gemeinsam gesehene Gebäude mit den damaligen Trefferpunkten im Gedächtnis. Der Test wechselt die Teamzuordnung direkt im Simulationszustand. Die Teams laufender Partien bleiben fest.

Auch ein Marsch mit Angriff unterwegs kann nach Verlust der Sicht kurzzeitig noch die Kennung des alten Ziels enthalten. Der Server entfernt diese Kennung aus der ausgehenden Ansicht und behält Marschziel und Auftrag bei. Die gespeicherte Simulation und ihre Prüfsumme bleiben unverändert.
