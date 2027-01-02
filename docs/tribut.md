# Tribute und Handelsrecht

Im laufenden Spiel oben auf **Tribut** klicken. Jede Zeile steht für eine andere aktive Zivilisation. Linksklick oder Pfeil nach oben erhöht das Geschenk um 100, Rechtsklick oder Pfeil nach unten verringert es um 100. **Zurücksetzen** leert die Auswahl. **Tribut senden** überträgt alle Beträge gemeinsam. Ein Auftrag kann Nahrung, Holz, Stein, Gold und Eisen an bis zu sieben Verbündete oder Gegner enthalten.

Der Empfänger bekommt den ausgewählten Betrag. Der Absender bezahlt zusätzlich die Gebühr in derselben Ressource. Eine Auswahl von je 100 Nahrung und Holz kostet zunächst je 140. Nach Abschluss von Handelsrecht kostet sie je 125. Die Vorschau im geöffneten Fenster aktualisiert sich mit den Beständen und der Forschung.

![Auswahl nach Handelsrecht](bilder/tribut/send.jpg)

## Universität

Ab der Kupferzeit können Bürger für 175 Holz und 50 Stein eine Universität bauen. Sie hat vor der [Gebäudeforschung](gebaeudeforschung.md) 1.000 Lebenspunkte. Die [Gebäudeansicht](bilder/tribut/university.jpg) zeigt die Universität am Ufer der Flusskarte. Das Modell besteht aus sieben zusammengefassten Geometrien mit insgesamt 14.436 Dreiecken. Fundament, Säulenhalle und Dach werden nacheinander sichtbar.

![Universität an der Flusswacht](bilder/tribut/detail.jpg)

Ab Epoche 5 die Universität auswählen und **Handelsrecht** für 100 Holz und 100 Eisen erforschen. In der beschleunigten Flusswacht dauern Bau und Forschung nominal 110 und 50 Simulationsschritte. Bei einem neuen Start ab Epoche 6 ist die Technik wie andere Forschungen früherer Epochen bereits abgeschlossen. Ältere Spielstände behalten ihre gespeicherten Technologien. Eine Universität allein verhindert die Niederlage durch Eroberung nicht.

## Server und Sichtbarkeit

Der Server bestimmt den Absender aus der Verbindung. Er prüft sämtliche Empfänger und Gebühren vor der Buchung. Fehlende Mittel, doppelte Ziele, ungültige Beträge, eigene, verwaiste oder ausgeschiedene Plätze verwerfen den gesamten Auftrag. Vorübergehend getrennte Spieler behalten ihren Platz. Beobachter können keine Tribute senden oder erhalten. Nur angenommene Aufträge gehen in die Wiederholung ein.

Alle verbundenen Clients sehen eine Nachricht mit den beteiligten Spielern. Beträge und Lagerbestände bleiben privat. Die [englische Gegenansicht](bilder/tribut/receive.jpg) zeigt die Ankunft und die eigene Vorschau ohne Handelsrecht.

## Diagnose in GitHub Actions

`LITE=1 node tests/tribute.mjs` führt den Zwei-Browser-Test mit gedrosselter 3D-Ausgabe gegen den Docker-Server aus. Im [früheren Fehlerfall](https://github.com/flathack/Dawn-to-Orbit/actions/runs/52523342365) fehlte die erwartete Anzeige von 275 Holz. Der Test beobachtet nun vor dem Tastendruck beide WebSocket-Richtungen. Er akzeptiert die Abbuchung erst nach dem Versand von Handelsrecht, sobald der Server 275 Holz und 550 Eisen sowie den Auftrag oder die fertige Technik meldet. Das Protokoll nennt Befehlsnummer, Spielschritte und Bestände. Danach prüft der Test die passenden Felder der Anzeige und die Gutschrift auch nach dem Neuladen.

Bei einem Fehler enthält das Artefakt `river` die verfügbaren Bilder `failure-*.png` beider Browser. Das Testprotokoll lässt Anmeldedaten, vollständige Pakete und freie Konsolentexte aus.

## Quellen und Grenzen

Das [Grundspielhandbuch, S. 125](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=126) beschreibt Schritte, Empfänger, Gebühren und Benachrichtigung. Die lokalen Tabellen beider Profile nennen Bau 328, Kampfobjekt 60, Technik 69, Ereignis 102 und Effekt 937 für Attribut 38.

Die isolierten Messungen der Spielerinitialisierung, der Attributänderung und der Summenbildung im Diplomatiefenster umfassen zwei Programme, fünf Ressourcenfelder, sechs Beträge und jeweils beide Forschungszustände. Für 100, 200, 300, 500, 1.000 und 10.000 Einheiten stimmen alle 120 Originalwerte mit dem Spiel überein. Das Original senkt die Gebühr von 40 auf 25 Prozent. Der abweichende Hinweis auf eine Halbierung im Technologieblatt ist damit für diese Berechnung widerlegt.

Das Experiment erfasst die angezeigten Kosten. Die abschließende Kontobuchung, Nachrichten und Kombinationen mit Zivilisationsboni im laufenden Originalspiel sind ungemessen. Weitere Universitätstechnologien und der Schutz vor Bekehrung stehen aus. Das Gebäude behält vorerst dieselbe Architektur über alle Epochen.

## Buchung im Rust-Kern

`earth_sim::tribute::quote` berechnet die Vorschau. `transfer` prüft denselben Auftrag auf einer Kopie der beteiligten Konten. Erst wenn der Absender die Summe einschließlich Gebühren deckt und alle Empfänger aktiv sind und die Gutschrift aufnehmen können, übernimmt der Server das Ergebnis. Die Reihenfolge der fünf Beträge ist Nahrung, Holz, Stein, Gold und Eisen. Der Host prüft weiterhin die Anmeldung, belegte Plätze und Befehlsnummern. Nachrichten, Spielstände und Replayformat bleiben unverändert.

## Prüfung

- `npm test` prüft unter anderem die exakte Deckungsgrenze und einen Fehlbetrag von einer Einheit, die gemischte Übertragung, die Reihenfolge am Server, Wiederholung, Speichern und Wiederanmeldung.
- `node tools/check-research.mjs` vergleicht die lokalen Tabellen einschließlich `local/recherche/Tribut.csv`. Das lokale Messskript `local/recherche/tribut.py` und die Rohdaten bleiben außerhalb des Repositorys.
- `node tools/check-damage.mjs` prüft die Universität als Gebäudeziel.
- `docker compose up -d --build --wait` und anschließend `node tests/tribute.mjs` prüfen Bau, Forschung, Gebührenvorschau, Buchung und Neuladen in zwei getrennten Browserprofilen.
- `node tests/tribute-batch.mjs` prüft im Grundspiel drei Browserprofile. Nach dem Zurücksetzen gehen alle fünf Rohstoffe mit einem Befehl an zwei Empfänger. Die deutsche und englische Meldung und alle drei Konten werden verglichen. Der Server-Test in `tests/server.test.js` prüft zusätzlich die Sicht eines unbeteiligten vierten Spielers.
