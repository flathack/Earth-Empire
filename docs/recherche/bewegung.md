# Bewegung, Formationen und Befehle · #16

Die Referenz trennt drei Entscheidungen. Die Kontrollgruppe speichert die Auswahl, die Formation bestimmt die Aufstellung am Ziel und die Haltung regelt die Reaktion auf Gegner. Rechtsziehen am letzten Wegpunkt legt zusätzlich die Blickrichtung fest und veranlasst die Gruppe, schon unterwegs möglichst zusammenzubleiben. Ein gemeinsames Marschtempo ist damit noch nicht numerisch festgelegt.

## Formationen und Ausrichtung

Nach dem englischen Handbuch (Druckseiten 44, 53, 58 und 109) gilt eine gewählte Formation für die folgenden Bewegungsbefehle. Die Truppe stellt sich erst am Ende einer Bewegung auf. Beim Setzen des letzten Wegpunkts kann man die rechte Maustaste gedrückt halten, den Richtungspfeil ausrichten und loslassen. Eine bloße Auswahl der Formation löst keine sofortige Umgruppierung aus.

Die Menütexte in beiden lokalen `Language.dll` und die Namen der Schaltflächen im Grundspielarchiv ergeben acht Varianten. Die Kürzel unten sind die Namensbestandteile aus `textures/f_*_up.sst` und den zugehörigen gedrückten Zuständen.

| Aufstellung | Kürzel | Beleg und offene Details |
| --- | --- | --- |
| Kurze Linie | `short_line` | Anzahl der Plätze je Reihe offen |
| Lange Linie | `long_line` | Verhältnis von Breite zu Tiefe offen |
| Lockere Linie | `loose_line` | Abstand zwischen Einheiten offen |
| Versetzte Linie | `staggered_line` | Versatz und Reihenfolge offen |
| Tiefer Keil | `deep_wedge` | Öffnungswinkel offen |
| Flacher Keil | `shallow_wedge` | Öffnungswinkel offen |
| Kreis mit Blick nach vorn | `inward_circle` | Menü nennt Vorwärtsrichtung, Hilfetext und interner Name deuten nach innen |
| Kreis mit Blick nach außen | `outward_circle` | Radius und Verteilung auf mehrere Ringe offen |

Bei der ersten Kreisvariante muss eine Sichtprüfung klären, ob alle in die Befehlsrichtung oder jeweils zum Kreismittelpunkt blicken. Die Daten belegen auch keine Standardformation oder bevorzugte Reihenfolge von Nah- und Fernkämpfern.

## Auswahl und Befehle

Die Tasten gelten für die englische Referenzbelegung. Quellen sind die Druckseiten 52–54, 58, 62–63, 107–109, 220 und 222 des Handbuchs und die Korrekturen in `readme_aoc.txt`, Abschnitt III.G.

| Eingabe | Verhalten der Referenz |
| --- | --- |
| Klick, Auswahlrahmen, Strg + Klick | Einzelne, mehrere oder zusätzliche Einheiten auswählen. Doppelklick wählt gleiche Einheiten im Bildausschnitt. |
| Strg + Ziffer, Ziffer, zweimal Ziffer | Eine von zehn Gruppen speichern, auswählen oder auswählen und zentrieren. Die 0 steht für Gruppe zehn. Einzelbefehle an Mitglieder bleiben möglich. |
| Rechtsklick auf Haupt- oder Minikarte | Ziel möglichst direkt ansteuern, Hindernisse umgehen und bei unerreichbarem Ziel möglichst nah herankommen. |
| Umschalt + Rechtsklick | Wegpunkte in Eingabereihenfolge markieren und ablaufen. Freie Einheiten starten sofort. Rechtsklick ohne Umschalt ersetzt die Route. Bei laufender Arbeit empfiehlt das Handbuch vorheriges Stoppen. |
| M, dann Formation wählen | Aufstellung für künftige Bewegungsziele festlegen. Rechtsziehen beim letzten Wegpunkt ergänzt die Ausrichtung. |
| Rechtsklick auf Gegner | Bei Bedarf in Reichweite laufen und angreifen. Bei ungeeignetem Ziel stattdessen zur angeklickten Position gehen. Manche Waffen haben eine Mindestreichweite. |
| Strg + Rechtsklick auf Boden | Beim Vorrücken Gegner in Reichweite angreifen. Das Handbuch nennt keine genaue Auswahlpriorität. |
| P | Anhalten, auch bei Bewegung oder Bodenbeschuss. S. 109 nennt den laufenden Angriff auf einen Gegner ausdrücklich als Ausnahme zur allgemeinen Beschreibung auf S. 54. |
| L | Zuerst unbekanntes Gebiet erkunden, danach bereits erkundetes Gelände im Kriegsnebel. |
| Z | Angriffsfähige Landtruppen patrouillieren bei der nächsten Stadt von Gebäude zu Gebäude und setzen nach einem Sieg die Route fort. |
| T bei Bombern und Belagerungswaffen | Einen Ort beschießen. Die korrigierte Belegung steht in der Erweiterungs-Readme. |
| Sammelpunkt eines Produktionsgebäudes | Neue Einheiten laufen zum Ziel. Ein Rohstoff als Ziel eines Stadtzentrums oder einer Hauptstadt weist neuen Bürgern automatisch Sammelarbeit zu. |

### Dauerhafte Haltungen

Über B lässt sich die Haltung auswählen. Das Handbuch erklärt vier direkt zugängliche Haltungen (S. 58, 109 und 222). Die Indizes beziehen sich auf die privaten Exporte `EE/Haltungen.csv` und `AoC/Haltungen.csv`.

| Index | Haltung | Verhalten |
| ---: | --- | --- |
| 0 | Späher, Alt + S | Greift nur auf Befehl an und weicht bei Beschuss oder Angriff aus. |
| 1 | Stellung halten, Alt + D | Kämpft in Reichweite ohne Annäherung, Verfolgung oder Flucht. |
| 2 | Bewachen, Alt + G | Greift bei Sichtkontakt ein und kehrt nach dem Sieg oder Verlassen des Kontaktbereichs zum Ausgangspunkt zurück. |
| 5 | Aggressiv, Alt + A | Greift bei Sichtkontakt an und verfolgt bis zum Sichtverlust oder Tod. Standard für die meisten Militärtypen. |

Beide Tabellen enthalten außerdem die Einträge Harass, Cautious, Healing Hero und Morale Hero. Ein eigener Spielerbefehl für jeden dieser Einträge ist damit nicht belegt. Die Größe des Kontaktbereichs beim Bewachen bleibt offen.

## Bewegungstempo der mobilen Einheiten

Der lokale Export `local/recherche/details.py` liest aus jedem Objektdatensatz von `dbobjects.dat` einen 32-Bit-Gleitkommawert an Byteposition 148 als `Tempo_roh`. Abgeglichen wurden `EE/Kampf.csv` und `AoC/Kampf.csv` anhand der Objekt-IDs aus [Kaserne](../../web/infantry.js), [Bogenschießplatz](../../web/archery.js) und Bürger 32. Die 42 gemeinsamen Einträge stimmen überein. AoC ergänzt einen 43. Eintrag.

| Rohwert | Objekt-IDs der untersuchten Einheiten | Beispiele |
| ---: | --- | --- |
| 0,45 | 673, 674 | Präzisionsschütze und Scharfschütze |
| 0,50 | 16, 32, 262, 277 | Armbrustschütze, Bürger, Sampson, Elefantenbogenschütze |
| 0,55 | 10, 15, 17, 96, 170, 207, 296 | Bogenschütze, Steinwerfer, Schleuderer |
| 0,60 | 19–26, 28–31, 92, 121, 149–152, 204, 219, 368, 512, 657, 676, 677, 679 und in AoC 788 | Keulenkämpfer, Speerträger, Musketier und weitere Truppen |
| 0,70 | 678 | Barbar |
| 0,80 | 11, 12 | Berittener Bogenschütze und Streitwagenbogenschütze |

Das Handbuch beschreibt Tempo als verbesserbares Typattribut (S. 46 und 103). Die lokale `readme.txt` nennt Änderungen an Geschwindigkeitsboni und nimmt Helden von individuellen Attributverbesserungen aus. Der Katalog enthält Basiswerte. Weder Kacheln je Sekunde noch die Dauer eines Originalschritts lassen sich aus dieser Tabelle ableiten. Das Verhältnis 0,80 zu 0,50 ergibt 1,6. Ob ein berittener Bogenschütze tatsächlich 1,6-mal so schnell wie ein Bürger läuft, muss eine Zeitmessung klären.

## Grenzen und Vergleichsversuche für Flusswacht

Die Beschreibung oben gilt für die Referenz. Auf der Flusskarte sind Platzabstände, Kollisionsradien, Wegsuche an der Brücke und die Umrechnung auf zehn Simulationsschritte pro Sekunde eigene Entscheidungen. Die Quellen belegen keinen konkreten Wegfindungsalgorithmus, keine feste Obergrenze für die Wegpunktliste und keine Regel, nach der sich eine gemischte Gruppe immer am langsamsten Mitglied orientiert.

Für den Vergleich in beiden Originalprofilen jeweils Karte, Spieltempo, Spielzeit, Einheiten, Verbesserungen, Zivilisationsboni und Eingabeart festhalten. Die folgenden Versuche stehen noch aus.

1. Je einen Vertreter der sechs Tempoklassen über dieselbe freie Strecke schicken. Zwischen zwei festen Linien nach dem Anlaufen messen. Achsenparallele und diagonale Strecken gleicher Länge wiederholen.
2. Bürger und berittenen Bogenschützen erst einzeln, dann gemeinsam per Klick und per Rechtsziehen bewegen. Abstand unterwegs und Ankunftszeiten vergleichen. Den Test mit zwei militärischen Typen wiederholen.
3. Je acht und dreizehn gleichartige Soldaten in allen acht Formationen nach Norden und Osten schicken. Endpunkte, Blickrichtungen, unvollständige Reihen und Verhalten am nächsten Wegpunkt dokumentieren.
4. Eine Engstelle, ein unerreichbares Wasserziel und ein blockiertes Formationsziel prüfen. Festhalten, welche Plätze neu vergeben werden und wann die Gruppe wieder zusammenfindet.
5. Dasselbe Ziel bei allen vier Haltungen in Sichtweite eintreten, sich entfernen und außer Sicht geraten lassen. Anschließend den Stoppbefehl während gezieltem Angriff und Bodenbeschuss getrennt prüfen.

Die Quellen stammen aus der bereitgestellten Gold-Installation. Die Seitenzahlen beziehen sich auf die gedruckte Zählung in `Manual.pdf`. Die [Quellenübersicht](README.md) verlinkt zusätzlich die öffentliche englische Ausgabe. Die lokalen Archive und Tabellen bleiben außerhalb der Veröffentlichung.
