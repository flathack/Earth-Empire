# Bau und Reparatur in Flusswacht

**Freie Platzierung** · Gebäude rasten nicht auf einem Raster ein. Der Klick legt die Position auf dem Gelände fest. Auch mit Umschalt gesetzte Folgeaufträge, Spielstände und Wiederholungen behalten die exakten Koordinaten. Abstände, Kartenrand, Flussufer und die Reichweite des Kornspeichers für Felder gelten weiterhin. Diese Regel weicht bewusst von der Spielreferenz ab.

Mit einem oder mehreren Bürgern ein Gebäude auswählen. Die Vorschau zeigt einen voraussichtlich freien Platz grün und einen belegten Platz oder fehlende Rohstoffe rot. Sie berücksichtigt nur den eigenen Sichtstand. Der Server prüft den Ort und die Ausweichplätze der Einheiten beim Auftrag erneut.

- **Linksklick** erteilt den Auftrag. Ein neuer Bau ohne Umschalttaste hat Vorrang. Anschließend kehren die Bürger zum vorherigen Bau zurück.
- **Umschalt und Linksklick** fügt einen Standort hinten an und lässt die Vorschau aktiv. Esc oder Rechtsklick beendet die Platzierung.
- **Rechtsklick mit Bürgern** auf eine eigene Baustelle nimmt den Bau wieder auf. Bei einem beschädigten fertigen Gebäude beginnt die Reparatur.
- **Bau abbrechen** oder **Entf** entfernt die ausgewählte eigene Baustelle. Die Anzeige nennt die Rückzahlung beim letzten empfangenen Simulationsschritt. Bei weiterlaufender Arbeit kann der Betrag bis zum Eintreffen des Befehls sinken.
- **Abreißen** entfernt eine einzelne fertige eigene Universität, ein Hospital oder einen Tempel. Dazu muss die Warteschlange leer sein. Mit **Behalten** lässt sich die Auswahl zurücknehmen. Erst **Ohne Erstattung abreißen** sendet den Befehl. Die Entf-Taste bleibt Baustellen vorbehalten.

Der Abriss ist eine Szenarioregel für Partien mit `faith: 1` oder `faith: 2`. Der Server prüft Besitzer und Gebäudetyp beim Eingang des Befehls. Eine inzwischen begonnene Forschung oder Ausbildung verhindert den Abriss. Abgeschlossene Forschung bleibt erhalten, die Wirkung des Gebäudes am Standort endet sofort. Für die Kostenregel fehlt ein Vergleich mit dem Original.

## Messungen und Entscheidungen

Das [Handbuch auf den Druckseiten 55–57 und 85–86](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=56) beschreibt die Baufolge, überlappende Fundamente, Rückzahlungen und Reparaturen. Beim Platzieren wird der volle Preis abgezogen. Vor Arbeitsbeginn ist das Fundament für Gegner unsichtbar und deckt selbst kein Land auf. Wenn sich zwei gegnerische Fundamente überschneiden, bleibt das zuerst begonnene erhalten. Der andere Spieler erhält seine Rohstoffe vollständig zurück. Bei gleichzeitiger Ankunft entscheidet in Flusswacht die stabile Reihenfolge der Einheiten.

Ein aufgegebenes Fundament vor Arbeitsbeginn erstattet den vollen Betrag. Für den laufenden Bau ist nur eine Teilrückzahlung belegt. Flusswacht multipliziert den Preis jeder Ressource mit dem verbleibenden Anteil des Baufortschritts und rundet ab. Der Baufortschritt wird getrennt von erlittenem Schaden geführt. Eine vergleichende Messung des genauen Erstattungsbetrags und der Rundung in der Referenzpartie steht aus.

### Beiträge pro Bürger

Ein Arbeitsintervall entspricht bei fünffacher Geschwindigkeit zwei Simulationsschritten. Die folgenden Werte gelten bei gleichbleibender Mannschaft und vor dem letzten, eventuell verkürzten Beitrag. Die Zahlen stammen aus isolierten Prüfungen der beiden installierten Regelprofile mit Standardpreisen. Insgesamt wurden 300 Bauschritte und 7.140 Reparaturfälle geprüft. Das ist noch kein vollständiger Vergleich in einer laufenden Originalpartie.

| Gebäude | Bau mit 1 / 2 / 3 / 4 Bürgern, TP je Bürger | Reparatur mit einem Bürger, TP | Holzbedarf / Abzug je vollem Reparaturbeitrag |
| --- | --- | --- | --- |
| Kaserne | 34 / 23 / 19 / 17 | 15 | 2 / 2 |
| Bogenschießplatz | 28 / 19 / 16 / 14 | 13 | 2 / 2 |
| Kornspeicher | 67 / 45 / 38 / 34 | 20 | 1 / 1 |
| Siedlung | 45 / 30 / 25 / 23 | 20 | 1 / 0 |
| Stadtzentrum | durch Besetzung | 40 | 1 / 0 |
| Hauptstadt | durch Besetzung | 50 | 1 / 0 |
| Feld | 4 / 3 / 2 / 2 | 1 | 0 / 0 |
| Haus | 15 / 10 / 9 / 8 | 5 | 0 / 0 (auch Stein) |

Für die Materialprüfung wird der Anteil der reparierten Trefferpunkte mit einfacher Genauigkeit berechnet und mit dem jeweiligen Rohstoffpreis multipliziert. Die Verfügbarkeitsprüfung addiert vor dem Abschneiden der Nachkommastellen 0,0001. Beim Abbuchen entfällt diese Toleranz. Das erklärt den Unterschied zwischen benötigtem und abgezogenem Holz. Sonderpreise, ein Wechsel der Mannschaft während der Reparatur und der verbesserte Kornspeicher benötigen weitere Referenztests. Beim Neubau wird der zweite Beitrag bei verändertem Personal korrigiert. Negative Beiträge werden vorläufig auf null begrenzt.

## Testläufe

- `node --test tests/construction.test.js tests/damage-fx.test.js` prüft unter anderem Sichtschutz, konkurrierende Fundamente, Rückzahlungen, Warteschlangen, Materialmangel, Bau- und Reparaturraten sowie identische Wiederholungen.
- `node tests/construction.mjs` startet für den reproduzierbaren Schaden einen separaten lokalen Server mit einer Kaserne bei 300 von 1.500 TP. Vier ausgewählte Bürger reparierten sie in Chromium für 148 Holz. Der zweite Teil verwendet den laufenden Compose-Server. Er baut zwei Fundamente, entfernt das zweite per Entf und bricht das erste während der Arbeiten ab. Die Aufnahmen liegen in `build/construction/`.
- Bei weniger als 45 % verbleibender Gesundheit zeigen sichtbare fertige Gebäude Rauch und Glut. Der Schwellenwert ist eine grafische Entscheidung. Das System zeigt höchstens 96 Quellen gleichzeitig. Beim Verlust der Sicht verschwindet der Effekt.
- Räume vor Einführung des neuen Bauablaufs behalten für bestehende Wiederholungen die alte einfache Bauzeitberechnung. Für Warteschlangen und verdeckte Fundamente einen neuen Raum starten.
- Neue Räume ab Bauversion 2 verteilen gemeinsam eintreffende Bürger bei Bau und Reparatur entlang der Gebäudewand. Pro Schritt bewegen sie sich höchstens um ihre normale Gehstrecke. Die Abstände sind eine eigene Entscheidung für bessere Lesbarkeit. Felder, volle oder blockierte Gebäuderänder und Begegnungen auf dem Weg bleiben Sonderfälle. Alte Wiederholungen verwenden weiterhin die ursprünglichen Positionen.

## Besetzung, Abgaben und Moral

Der Test in `tests/civic.test.js` setzt vier eigene fertige Wohnhäuser im Einflussbereich voraus. Er liefert jeweils 100 Gold aus einer zugeordneten Mine an der Entfernungsgrenze ab. Der Wert dient als Rechengröße. Die Bürger tragen im laufenden Szenario kleinere Mengen.

| Besetzung | Gebäude | Gutgeschriebenes Gold | Moral im Szenariomodus |
| ---: | --- | ---: | ---: |
| 0 | Siedlung | 100 | 0 |
| 4 | Siedlung | 120 | 0 |
| 5 | Stadtzentrum | 125 | 2 |
| 14 | Stadtzentrum | 148 | 2 |
| 15 | Hauptstadt | 150 | 4 |

Die Tabelle zeigt das Verhalten der Rust-Regeln im Spiel. Sie bestätigt keine exakte Übereinstimmung mit einer Referenzpartie. Die Steuerung der Bauvorschau und die freie Platzierung gelten auch nach dem Gebäudeaufstieg.
