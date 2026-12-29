# Einheiten einer Linie verbessern

Eine eigene Einheit aus Kaserne oder Bogenschießplatz einzeln auswählen. Im Menü unter den Bewegungsbefehlen stehen die verfügbaren Attribute, der nächste Rang und die Kosten. **Typ verbessern** bezahlt die gewählte Stufe. Die Anzeige nennt die verbleibende Zeit und die bereits verbrauchten Schritte.

Ein Beispiel aus der Flusssiedlung in Epoche III. Die erste Lebenspunkte-Stufe für Speerträger kostet 60 Nahrung und 60 Eisen. Nach fünf Spielsekunden haben beide Speerträger 98 statt 85 maximale Lebenspunkte. Ein verwundeter Speerträger mit 50 TP erhält 58 von 98 TP. Seine Nachfolger in der Phalanx haben mit derselben Stufe 178 statt 155 maximale TP.

## Geltungsbereich

- Die Verbesserung gilt für die gesamte Aufwertungslinie des Spielers. Andere Linien mit denselben Tabellenwerten bleiben unabhängig. Die Spezialisierung bleibt auch nach dem Verlust der ausgewählten Einheit erhalten.
- Ein Auftrag kann parallel zu Gebäudeforschung, Ausbildung und Typwechsel laufen. Je Linie ist ein Attributauftrag gleichzeitig möglich. Die Kaserne bleibt frei.
- Bereits ausgebildete Einheiten, eingeschiffte Soldaten, laufende Ausbildungen und spätere Rekruten bekommen die Verbesserung. Ein Typwechsel erhält den relativen Gesundheitszustand. Ein abgeschossenes Projektil behält den Angriffswert vom Abschusszeitpunkt.
- Reichweite gilt für geeignete Fernwaffen, auch bei Bewachung. Je nach Truppentyp sind Schutz gegen Schlag-, Pfeil- oder Stichwaffen und Verbesserungen von Angriff, Lebenspunkten und Tempo verfügbar. Helden, Reittiere, Schiffe und Flugzeuge sind hier nicht enthalten.
- Neue Partien verwenden die Komponente `attributes` in Version 1. Ältere Spielstände ohne die Komponente behalten ihre bisherigen Regeln. Der Server erhält die ID der gewählten Einheit und den Attributnamen. Er prüft Besitzer, Typ, Budget und Vorräte selbst. Fremde Spieler erhalten keine privaten Aufträge oder Angaben zu gekauften Rängen.

## Quellen und offene Fragen

Das Grundspielhandbuch beschreibt auf S. 46, 73 und 103–105 die Wirkung auf bestehende und neue Einheiten, die Übernahme beim Aufwerten und die Gewichtung der Schritte. Ein Rüstungsrang zählt als ein Schritt, ein anderer Rang als zwei. Das Beispiel des Keulenkämpfers ergibt bei der ersten Verbesserung einen zusätzlichen Angriffspunkt.

`node tools/check-attributes.mjs` verknüpft die lokalen Tabellen Kampf und Verbesserungen nach Objekt und Profil. Die 38 ausbildbaren Typen des Grundspiels und die 39 der Erweiterung verwenden je elf Profile. Je Typ stimmen sieben Werte aus F100–F124 und sieben aus F156–F180 mit der [Rust-Implementierung](../crates/earth-sim/src/attributes.rs) überein. Das sind 532 bzw. 546 Vergleiche. Der Zuordnungstest belegt die Zahlen, die genaue Berechnung im Original bleibt offen.

**Vorläufige Szenarioregeln** gelten für die folgenden Berechnungen.

- Je Attribut sind zwei Ränge möglich, je Linie insgesamt zehn Schritte. Ein Auftrag dauert 50 Ticks bei 10 Hz.
- Der Preis ergibt sich je Rohstoff aus den Ausbildungskosten des aktuellen Typs mal dem zweiten Feldwert, aufgerundet. Beide Ränge verwenden denselben Faktor.
- Die erste Feldgruppe liefert den prozentualen Zuschlag auf den Grundwert je Rang. Angriff, TP und Rüstung runden den gesamten Zuschlag auf die nächste ganze Zahl mit mindestens einem Punkt je Rang. Tempo und Reichweite behalten Nachkommastellen. Die Grundgeschwindigkeit der Szenarioinfanterie bleibt 0,45 m je Tick.
- Die Auslegung der Felder, Preissteigerungen, Zeit, Obergrenzen, Mindestbonus und Rundung sind noch durch kontrollierte Vergleichspartien zu prüfen.

## Prüfung

Nach `npm run build:kernel` prüft `node --test tests/attributes.test.js tests/progression.test.js` Kauf, Kampf, Bewegung, Warteschlangen, Transport, Projektilflug, Spielstand und Replay. Für alle 20 bzw. 21 bezahlbaren Landaufwertungen wird ein verletzter Veteran mit laufender Nachproduktion einen Tick vor dem Wechsel gespeichert. Der Test vergleicht die Fortsetzungen nach dem Laden einschließlich eines danach bezahlten Rekruten. Die Übergangsmatrix setzt die Epoche gezielt. Der separate Epochenlauf bezahlt die Aufstiege.

Nach `docker compose up -d --build --wait` prüft `node tests/attributes.mjs` beide Profile in Chromium mit deutscher und englischer Oberfläche. Die Seite wird während des Auftrags neu geladen. Erwartet werden eine Abbuchung und eine einzige Anwendung.
