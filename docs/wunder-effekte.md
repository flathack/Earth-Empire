# Weltwunder bauen und verteidigen

Die Werte für den Kugelplaneten stehen unter [Planeten](planeten.md).

Bei alten Spielständen ohne Partieeinstellungen bleibt der Wundersieg deaktiviert. Das Laden startet keine neue Sieguhr.

Wähle in einer neuen Partie einen oder mehrere Bürger aus. Öffne unten **Weltwunder**, prüfe Kosten und Wirkung und klicke nach der Auswahl auf freien Boden. Die Baustelle folgt dem Klick ohne Raster. Die Freigabe erfolgt ab der Kupferzeit, frühestens eine Epoche nach dem Start. Ab dem Nanozeitalter ist sie sofort möglich.

![Auswahl mit Kosten und Wirkung](bilder/wunder/auswahl.jpg)

In der Lobby kannst du den Wundersieg ausschalten oder ein Ziel von einem bis sechs Wundern für 1, 3, 5 oder 10 Minuten festlegen. Das Ausschalten lässt Bau und Wirkungen aktiv. Nur fertige Wunder zählen, auch mehrere identische. Gegenseitig verbündete Spieler können das Ziel gemeinsam halten. Ein neues Bündnis startet die Uhr neu. Unterschreitet das Team die Zielzahl, verliert es die bisherige Haltezeit. Eine gleichzeitige Eroberung hat Vorrang. Alle sehen den Countdown, verborgene Baustellen bleiben privat.

[Turm zu Babel im Bau](bilder/wunder/bau.jpg) · [Bibliothek und laufender Countdown](bilder/wunder/alexandria.jpg)

## Wirkungen

Grundlage sind das lokal bereitgestellte Grundspielhandbuch, Kapitel XII, S. 157 und 159–161, sowie die [Recherche](recherche/README.md). Der [Rust-Kern](../crates/earth-sim/src/wonder_effects.rs) berechnet die Zahlenwerte. Die [Anbindung](../web/wonder-effects.js) berücksichtigt ausschließlich fertige, lebende Wunder in Partien mit `wonders:1` oder [`wonders:2`](bauen.md#kolosseum-auf-kontinentalkarten). Baustellen und Erinnerungen aus dem Kriegsnebel lösen keine Wirkung aus.

Die Zahlen in der folgenden Tabelle sind vorläufige Spielwerte für EE und AoC. Das Handbuch beschreibt die Wirkungsrichtung. Ein Abgleich der Radien, Höchstwerte, Heilraten und Rundung mit laufenden Vergleichspartien steht aus.

| Wunder | Umsetzung |
| --- | --- |
| Turm zu Babel | Nach einer erfolgreichen Bekehrung eines Soldaten können bis zu zwei weitere Soldaten im Radius von drei Metern um das Ziel folgen. Bei gleicher Entfernung entscheidet die kleinere Objekt-ID. Reichweite des Priesters, Feindschaft, Universitätsschutz und freie Plätze werden für jeden Kandidaten erneut geprüft. |
| Ischtar-Tor | Eigene Mauern, Tore und Türme erhalten 50 Prozent mehr maximale Trefferpunkte, im Turniermodus 100 Prozent. Die verbleibende Gesundheit wächst proportional. Fällt das letzte Tor, wird sie auf die ursprüngliche Skala zurückgerechnet. Mehrfaches Aktivieren heilt keine Schäden. Der Effekt erfordert vorhandene Befestigungen. |
| Zeustempel | Alle zehn Simulationsschritte erhalten eigene lebende Bürger, Soldaten, Priester, Propheten, Boote und Passagiere je einen Trefferpunkt bis zum Maximum. |
| Bibliothek von Alexandria | Alle fertigen feindlichen Gebäude einschließlich Wunder und Befestigungen sind als öffentliche Kontakte sichtbar. Der Effekt erteilt keine Sicht auf benachbarte Einheiten oder private Aufträge. |
| Leuchtturm von Pharos | Jeder Leuchtturm erfasst Gewässer und dortige Kontakte in 36 Metern Umkreis. Ladung und Aufträge bleiben privat. |
| Kolosseum | Pro gegnerischem Spieler ohne Kolosseum wandern fünf Prozent seiner ursprünglichen Grundkapazität zum Besitzer, abgerundet auf mindestens einen Platz. Zwei Besitzer gleichen einander paarweise aus. Gegenseitig Verbündete, Zuschauer, ausgeschiedene Plätze mit Aufgabe und geschlossene Plätze zahlen nichts. Bereits vorhandene Truppen bleiben bei einer sinkenden Grenze bestehen. |

Zusätzliche Exemplare erhöhen die Stärke nicht. Die zuletzt wirksame Kopie muss zerstört sein, damit der Bonus entfällt. Bei Pharos zählt die räumliche Abdeckung jedes Standorts. Bereits abgeschlossene Heilungen und Bekehrungen bleiben erhalten.

Die Tests in [wonder-effects.test.js](../tests/wonder-effects.test.js) behandeln beide Regelprofile, Konkurrenz und Mehrfachbau, das Entfernen der letzten Kopie, Entfernungsschwellen und die Kapazitätsgrenze während der Bekehrung. Die Rust-Tests prüfen außerdem alle 256 Verteilungen des Kolosseums auf acht Plätze und die Schadensrundung beim Wechsel des Ischtar-Bonus.

## Nachweise und Grenzen

Das Handbuch beschreibt auf S. 157–158 die Siegbedingung und steigende Kosten. Der [Datenvergleich](../tools/check-research.mjs) prüft in beiden Editionen die lokalen Bau-, Kampf- und Gruppentabellen. Alle sechs Wunder gehören zur Gruppe 132 und erhalten keine gewöhnlichen Gebäude- und Sichtboni. Sie haben 3.500 TP und kosten je 500 Holz und Stein sowie 500 Gold oder Eisen. Der Bau benötigt im Spiel 1.800 Arbeitsschritte. Die genaue Preisstaffel je Epoche, Baugrenzen, Bauzeit und Effektwerte müssen noch in Vergleichspartien gemessen werden (#172). Der Bonus des Ischtar-Tors gilt auch für [frei gebaute Befestigungen](bauen.md#befestigungen) (#173). Die Skalierung ist in [forts.rs](../crates/earth-sim/src/forts.rs) für beide Befestigungsrevisionen abgebildet.

[Simulationstests](../tests/wonders.test.js) prüfen Kosten, Abbruch, Überlappung, Bündniswechsel, Zerstörung vor Ablauf und die Prüfsummen von Spielstand und Replay. [Der Browserlauf](../tests/wonders.mjs) verwendet zwei Chromium-Clients auf demselben Docker-Server. Mit `PROFILE=EE node tests/wonders.mjs` entsteht die Bibliothek, mit `PROFILE=AoC node tests/wonders.mjs` der Turm. Die Uhr läuft nach dem Neuladen bis Schritt 600 weiter. Bei der Bibliothek sieht der Bauherr die feindliche Stadt und keine dort versteckten Bürger. Die kleine Szene erreichte bei 1280 × 800 in Chromium 151 mit Vulkan auf einem Ryzen 7 7800X3D mit RTX 5070 Ti 60 Browser-Bildcallbacks pro Sekunde. Für große Karten ist die Messung nicht aussagekräftig.

## Vergleichsreihe für #172

Am 29.12.2026 mit dem WASM-Kern aus dem Projektstand `5a0fd7e` auf der Flusskarte gemessen. Die Ergebnisse beschreiben Dawn to Orbit. Für den Vergleich mit der Gold Edition fehlen auf diesem Rechner die spielbaren Originalinstallationen.

```sh
npm run build:kernel
node --test tests/wonder*.test.js
```

[Preise und Abbruch](../tests/wonder-prices.test.js) verwenden zwei Plätze mit Deathmatch-Vorräten. Die Preisprüfung setzt die aktuelle Epoche gezielt zwischen Start- und Endepoche und vergleicht den Bestand aller fünf Rohstoffe vor und nach jedem Baubefehl. Der separate Abbruchversuch durchläuft die Epochen mit regulären Befehlen.

| Versuch | Messwert in EE und AoC |
| --- | --- |
| Alle sechs Typen in 560 EE- und 680 AoC-Kombinationen aus Start-, aktueller und Endepoche | 7.440 Fälle. Vor der Freigabe keine Abbuchung. Danach je 500 Holz, Stein und das in der Bauauswahl genannte Metall. |
| Zwei gleichartige Baustellen, zusätzlich eine zweite Kopie nach Fertigstellung der ersten in der letzten Epoche | Zweite Kopie zum selben Preis. Sofortiger Abbruch erstattet den ganzen Preis. Ein fertiges Wunder lässt sich nicht mehr abbrechen. |
| Start in der Steinzeit, drei weitere Kasernen, Aufstieg zur Kupferzeit, ein Bürger baut während des nächsten Aufstiegs | Bei Eintritt in die Bronzezeit verblieben 1.545 von 1.800 Arbeitsschritten. Alle zwölf Versuche erstatteten je 429 Holz, Stein und Gold oder Eisen. |
| Ein bis sechs Wunder, jeweils 1, 3, 5 und 10 Minuten | Alle 48 Profil- und Einstellungskombinationen endeten nach 600, 1.800, 3.000 oder 6.000 Schritten. Der Test ruft zwischen den Grenzschritten nur die Uhr auf. |
| Einseitige Auflösung nach 599 von 600 Schritten, Ziel zwei Wunder | Bei je einem Wunder erlischt die gemeinsame Uhr. Besitzt ein Spieler beide, steht seine eigene Uhr im nächsten Schritt bei 1. |

Die konstante Preisregel weicht vom Hinweis auf steigende Kosten im Handbuch ab. Für Vergleichspartien in jeder Edition den Vorrat vor und nach dem Auftrag, den Fertigstellungsgrad beim Abbruch und die tatsächlich erstatteten Mengen getrennt festhalten. Preisstaffel, Originaldauer und die Grenzen der sechs Wirkungen bleiben offen.

## Mehrfachbau mit und ohne Wundersieg

[Wundertests](../tests/wonders.test.js) mit `node --test tests/wonders.test.js` ausführen. Für EE und AoC starten zwei Spieler in Epoche XIV mit Deathmatch-Vorräten und einem Bevölkerungslimit von 200.

- Für jeden der sechs Typen lassen sich bei einem Siegziel von sechs sieben Baustellen gleichzeitig anlegen. Ein zweiter Auftrag an derselben Stelle scheitert jeweils an der Belegung. Das belegt eine Untergrenze von sieben Baustellen pro Typ auf dieser Karte.
- In 24 Partien bauen vier Bürger nacheinander zwei Exemplare desselben Typs. Bei Ziel zwei startet die Uhr erst mit dem zweiten fertigen Wunder. Schritt 599 bleibt ohne Sieger, Schritt 600 bringt den Sieg. Ohne Wundersieg bleibt die Uhr im selben Zeitraum aus. Der Spielstand besteht die Validierung und die Wiederholung erreicht dieselbe Prüfsumme.
- Kopien der Spielzustände dienen zur Wirkungsprüfung. Ein zusätzliches Bekehrungsziel, ein Turm mit 150 statt 100 maximalen Trefferpunkten, ein geheilter Trefferpunkt, Sicht auf einen feindlichen Turm oder ein Boot im gemeinsamen Leuchtradius und fünf übertragene Bevölkerungsplätze bleiben auch bei ausgeschaltetem Wundersieg erhalten. Setzt man die Trefferpunkte eines Wunders auf null, bleibt die zweite Kopie wirksam. Erst beim Ausfall beider Exemplare entfällt die Wirkung.

Die Messungen betreffen die freie Partie im Projekt. Der Vergleich mit den Gold-Editionen bleibt in [#172](https://github.com/flathack/Dawn-to-Orbit/issues/172) offen.

## Baugrenzen und Sieg im letzten Takt

Auf der festen Flusskarte dürfen die Mittelpunkte aller sechs Wunder bis einschließlich 46 m von der Kartenmitte je Achse entfernt liegen. Zum Fluss muss der Betrag der Z-Koordinate mindestens 8 m betragen. Die [Tests zu Bau und Sieg](../tests/wonders.test.js) prüfen beide Ufer und alle vier Kartenränder in EE und AoC. Vorschau und Spielkern erlauben die exakte Grenze. Bereits 0,00001 m darüber hinaus lehnen beide den Bau ab. Die Prüfsumme der Partie bleibt bei der Ablehnung gleich. Für generierte Karten gilt die jeweilige Geländeprüfung.

In Epoche XIV bauen vier Bürger den Turm zu Babel. Beim Stand von 599 der 600 nötigen Schritte bietet der Besitzer dem einzigen Gegner Frieden und 100 Holz an. Die Zahlung kostet einschließlich Gebühr 125 Holz. Der Spielstand wird nach den Befehlen vor dem entscheidenden Schritt gespeichert.

| Befehle im selben Takt | Ergebnis nach einem Schritt | Uhr |
| --- | --- | ---: |
| Nur der Besitzer bietet Frieden an | Wundersieg des Besitzers | 600 |
| Erst der Besitzer, dann der Gegner | Gemeinsamer Sieg durch Frieden | 599 |
| Erst der Gegner, dann der Besitzer | Gemeinsamer Sieg durch Frieden | 599 |

Die Zahlung erfolgt in allen drei Fällen genau einmal. In beiden Profilen stimmen die Prüfsummen der laufenden Partie, des wieder geladenen Spielstands und des Replays überein. Die Entscheidung über die verbleibenden Parteien fällt vor dem Fortschreiben der Wundersuhr.

Nach `npm run build:kernel` lassen sich die zugehörigen Prüfungen mit `node --test tests/{diplomacy,tribute,victory,wonders,wonder-effects,wonder-prices}.test.js` wiederholen.
