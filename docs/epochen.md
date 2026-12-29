# Epochen und Wirtschaft in Flusswacht

Neue Räume wählen im Dialog Grundspiel oder Erweiterung. Das Grundspiel umfasst Vorzeit bis Nanozeit, die Erweiterung zusätzlich die Weltraumzeit. Start und Ende dürfen gleich sein. Die Eröffnung eines bestehenden Raums übernimmt dessen gespeicherte Optionen. Ältere Spielstände ohne Regelprofil behalten das bisherige Kupfer- bis Bronzezeit-Szenario.

Die Auswahl steuert Zeitabschnitt, Voraussetzungen, Forschung und [Infanterie](infanterie.md). Spätere Zeitalter verwenden weiterhin die frühen Gebäudemodelle. Es fehlen insbesondere die weiteren Truppengattungen und Weltallregeln.

## Quellen und Vergleich

- Das [Handbuch](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922) beschreibt Start- und Endepoche auf S. 29, Aufstieg und Produktionsvorrang auf S. 64 und 75–77, Sammlung und Landwirtschaft auf S. 82–83 sowie den Kornspeicher im Gebäudekapitel.
- Mit den lokalen Exporten prüfen `node tools/check-epochs.mjs` und `node tools/check-research.mjs` beide Profile. Die Epochenprüfung erfasst 116 Zahlenwerte und prüft zusätzlich, dass die Aufstiege weder Holz noch Stein kosten. Die Technikprüfung vergleicht Kosten, Epochen, Ausbildungsort, Wirkung und Freischaltungsfolge der 22 Wirtschaftstechnologien pro Profil.
- Die Szenariozeit beträgt ein Fünftel der nominellen Datenbankzeit. Das beschleunigt unter anderem die Aufstiege auf 25 bis 38 Spielsekunden. Die Handaxt verkürzt die Arbeitszeit pro Holzeinheit um 15 Prozent. Mehrere Effekte derselben Reihe werden vorläufig nacheinander multipliziert. Ob die Referenz so rundet, ist offen.
- Bei Start in einer späteren Epoche sind die Wirtschaftstechnologien früherer Epochen abgeschlossen. Forschung der gewählten Startstufe bleibt zu bezahlen. Die 22 Optionen verteilen sich auf Holz, Stein, Eisen, Gold und Feldarbeit. Forschung am Kornspeicher wirkt auf Feldarbeit, nicht auf das Sammeln von Beeren.
- Das Szenario zählt aktuell zwei zusätzliche fertige Kasernen je Aufstieg. Die bisher vorhandene Kaserne zählt beim ersten Aufstieg mit. Ob zerstörte Bauten noch zählen, bleibt offen. Der Aufstieg folgt dem bereits laufenden Auftrag und hat Vorrang vor den übrigen. Der Abbruch des laufenden Auftrags erstattet im Szenario die Kosten vollständig. Das genaue Erstattungsverhalten der Referenz ist offen.
- Die Tabellen beider Profile nennen beim Deathmatch 15.000 Nahrung und Holz, 5.000 Stein und je 10.000 Gold und Eisen. Die kleineren Vorräte der Flusswacht sind eigene Szenariowerte. Als vorläufige Kapazitäten dienen 500 je Baum, 2.500 je Busch und 300.000 je Mine aus den lokalen Objektfeldern. Die Referenzwerte sind noch nicht in vollständigen Partien vermessen.
- Pro Mine sind höchstens sechs Bergleute vorgesehen. Jeder Kornspeicher versorgt bis zu acht Felder, jedes Feld beschäftigt einen Bürger. Der Abstand von sechs Karteneinheiten ist vorläufig. Solange Feld und Kornspeicher bestehen, verbraucht eine Ernte keine Gebäudetrefferpunkte.

## Reproduzierbare Tests

`node --test tests/progression.test.js` prüft beide Reihen mit zusätzlich bereitgestellten Testressourcen, einschließlich Speicherung einen Schritt vor jedem Aufstieg. `node --test tests/economy.test.js` verwendet ausschließlich normale Spielerbefehle und die regulären Deathmatch-Vorräte. Ein Testspieler baut 27 weitere Kasernen, einen Kornspeicher und ein Feld, erforscht Bewässerung und steigt von der Vorzeit bis zur Weltraumzeit auf. Der zweite Spieler bleibt passiv. Der erste Lauf benötigte 30.608 Schritte.

Der Linux-Test `node tests/farming.mjs` verwendet Chromium mit Vulkan und setzt eine laufende Partie-Instanz voraus. Er zieht einen Auswahlrahmen um vier Bürger, erteilt beide Bauaufträge per Maus und prüft die erste Nahrungslieferung. Mit `CHROMIUM_PATH` lässt sich ein vorhandener Browser wählen.

## Bevölkerungsgrenze

Flusswacht behält ohne weitere Einstellung 200 Plätze pro Spieler. Bei einem neuen Raum lässt sich optional ein Weltlimit festlegen, etwa mit `?room=Vier&count=4&worldLimit=800`. Alle vier Sitze erhalten dann je 200 Plätze wie im Beispiel des Handbuchs auf Seite 88. Die Zahl der verbundenen Browser ändert die Verteilung nicht. Die angebotenen Gesamtwerte und das Abrunden bei ungleichmäßiger Verteilung sind vorläufige Szenarioentscheidungen.

Die Anzeige „6 +1/200“ bedeutet sechs aktive Plätze und eine Reservierung. Einheiten in Ausbildung reservieren Kapazität in allen Produktionsgebäuden. Abbruch und Zerstörung geben reservierte Plätze frei. Forschung und Aufwertungen verbrauchen keine weiteren Plätze. In einer Achtspielerpartie mit Weltlimit 100 blockierte die Simulation wie erwartet den siebten zusätzlichen Auftrag nach sechs anfänglichen Einheiten und sechs reservierten Plätzen. Rohstoffe blieben unverändert.

Das Handbuch beschreibt ein mögliches geringfügiges Überschreiten. In Flusswacht gilt vorerst eine strikte Reservierung einschließlich mehrplatziger Einheiten. Die genaue Referenzregel, Krankenhausforschung, Kolosseum und Besetzung von Siedlungen sind offen. Die Tests stehen in `tests/population.test.js` und `tests/browser.mjs`.
