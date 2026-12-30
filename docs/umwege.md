# Gleichzeitige Marschbefehle auf Großkarten

Im Test für #320 ziehen vier Armeen von je vier Soldaten in einem Takt um das Binnenmeer. Das Ziel jeder Formation liegt gut 730 m entfernt auf der gegenüberliegenden Seite. Alle 16 Wege haben mehr als 300 Zwischenpunkte. Jede Einheit behält ihren eigenen Weg und ihr frei gewähltes Ziel.

## Frühere Messung vor #322

Mittelmeer, 1024 × 1024 m, vier Plätze, Startwert 42. Node.js 26.8.1 mit Release-WASM auf einem Ryzen 7 7800X3D. Gemessen wurden vier Befehle und der erste Simulationsschritt, jeweils als Median aus fünf Läufen nach einem Aufwärmlauf. Die Karte enthält für den Test nur die Soldaten. Kartenerzeugung, Netz, Sichtberechnung, Grafik und Prüfsumme liegen außerhalb der Zeitmessung.

| Geländezustand | Stand d9af28a | Mit optimierter Wegsuche |
| --- | ---: | ---: |
| Nach Kartenwechsel | 1664,79 ms | 81,64 ms |
| Bei gleicher aktiver Karte | 1758,62 ms | 54,01 ms |

Die Werte gelten für diesen isolierten Vergleich. Unter paralleler Testlast benötigte der neue Stand in einem weiteren Lauf 118,65 und 82,55 ms. Bei 100 ms pro Takt kann eine Befehlswelle weiterhin die Simulation verzögern. Hindernisse durch Gebäude und größere Verbände können die Kosten zusätzlich erhöhen.

## Prüfung und Wiederholung

Im aktuellen Checkout nach `npm ci` ausführen.

```sh
npm run build:kernel
cargo test -p earth-sim --lib terrain::travel
node tools/bench-detours.mjs
```

Der Test prüft die SHA-256-Summe der geordneten Wegpunktlisten gegen d9af28a. Für einen zusätzlichen Routenvergleich im aktuellen Checkout die alte WASM-Datei angeben.

```sh
node tools/bench-detours.mjs /pfad/zum/alten/checkout/web/earth_sim.wasm
```

Die Zusatzprüfung vergleicht jeden Zwischenpunkt auf allen sieben Landschaften für die Größen 0, 2, 6 und 7 mit zwei und acht Plätzen. Sie nimmt Land- und Wasserwege mit einem Hindernis auf halber Strecke. In 288 Fällen stimmten 226 Umwege und 62 unerreichbare Ziele vollständig überein.

## Wie der Rust-Kern Arbeit spart

- Der direkte Weg bleibt die erste Prüfung. Erst bei einem Umweg speichert die Karte für jeden Suchpunkt zwei Richtungsbitmasken pro Oberfläche. Eine kennzeichnet geprüfte Kanten, die andere begehbare Kanten. Für Land und Wasser zusammen benötigt die größte Karte höchstens 1 MiB zusätzlich. Der Cache gehört zur jeweiligen Karte und wird weder gespeichert noch gesendet.
- Für Zonen eindeutig abseits der Küste genügt eine konservative Schranke der Höhenänderung. Im Grenzbereich prüft der Kern den bisherigen Abstand von höchstens 0,5 m. Den Start, die letzten Meter bis zum Ziel und aktuelle Hindernisse prüft er immer direkt.
- Die Warteschlange vergleicht Gesamtkosten, bisherige Kosten und Punktindex in unveränderter Reihenfolge. Diese drei Angaben passen bis 1024 m Seitenlänge in ein 64-Bit-Wort. Vor weiteren Größen muss die Bitaufteilung erneut geprüft werden. Nahe einer ganzzahligen Kostengrenze verwendet der Kern weiterhin die ursprüngliche Distanzfunktion.

## Acht Plätze und zwei wechselnde Räume (#322)

Die erste Begrenzung auf Zufallskarten mit 768 oder 1024 m Seitenlänge verwendete `marchRouting: 1`. Für blockierte Landmärsche vergibt Rust pro Takt bis zu vier Suchaufträge. Die erste Runde beginnt abwechselnd bei Platz 1 und 5. Freie Plätze werden übersprungen. Innerhalb eines Platzes gilt die Reihenfolge der Einheiten. Freie Direktwege bleiben sofort nutzbar. Andere Aufträge wie Angriffe und Schiffsrouten haben kein solches Limit.

Der Bewegungsbefehl selbst bleibt bis zur Suche erhalten. Abbruch, neue Ziele und angehängte Wegpunkte benötigen keine zweite Warteschlange. Der Test in `tests/generated-match.test.js` speichert nach dem ersten Takt, lädt erneut und vergleicht den nächsten Takt mit dem durchlaufenden Spiel und der Wiederholung. Ältere Spielstände ohne diese Revision planen weiterhin alle Wege sofort.

Die letzten zwei Karten behalten ihre Geländemasken, zusammen höchstens 2 MiB. Bei einer dritten Karte wird die länger ungenutzte verdrängt. Ein räumlicher Index beschränkt die Hindernisprüfung auf nahe Gebäude. Er benötigt bei 4096 Gebäuden maximal 901124 Byte Nutzdaten pro Suche im WASM. Bei mehr Gebäuden oder ungeeigneten Radien greift der vollständige Vergleich. Gebäude bleiben frei platzierbar. Der Index beeinflusst keine Baukoordinaten.

```sh
node tools/bench-march-load.mjs 8
node tools/bench-march-load.mjs 16
node tools/bench-march-load.mjs 32
```

Jeder Raum enthält acht Plätze auf 1024 m, 64 zusätzliche Häuser und die Startbesiedlung. Die Räume wechseln nach jedem Takt. Gemessen werden Befehle, Simulation und Sicht pro Raum bis jede Einheit ihre erste Route hat. Danach prüft das Skript jeden Teilweg gegen Land, Gebäude und das genaue Formationsziel. Die Ausgabe trennt verstrichene Zeit und CPU-Zeit des Node-Prozesses. Der Speicherwert beschreibt nur den linearen WASM-Speicher. Netzwerk, Grafik, Speicherung und die Zeit bis zur Ankunft sind nicht enthalten.

### Messwerte auf dem Ryzen 7 7800X3D mit Node 26.8.1

Je Zeile stehen die Ergebnisse für die Startwerte 42 und 43 in dieser Reihenfolge. Die alte Version berechnete alle Routen im ersten Takt. Die neue verteilt sie über mehrere Takte.

| Soldaten pro Raum | Vorher in ms | Median in ms | Maximum in ms | Takte bis alle Routen vorliegen |
| ---: | ---: | ---: | ---: | ---: |
| 64 | 1202 / 1145 | 28,85 / 28,77 | 86,30 / 84,21 | 16 / 16 |
| 128 | 2270 / 2205 | 32,41 / 32,51 | 80,70 / 68,74 | 32 / 32 |
| 256 | 4472 / 4429 | 33,05 / 32,36 | 81,69 / 70,06 | 69 / 66 |

Der lineare Speicher blieb unter 5,44 MiB. Bei 64 Soldaten waren die Prüfsummen aller ersten Wege je Raum identisch zum Vorgänger. Bei 256 Soldaten erfordern einzelne Blockaden weitere Suchen. Unter hoher konkurrierender Last mit parallelen Compilern stieg das Maximum im 256er-Lauf auf 822,96 / 537,97 ms. Die Werte pro Raum garantieren keinen gemeinsamen 100-ms-Takt. Die Wartezeit von bis zu 6,9 Sekunden bei normalem Spieltempo und die gemeinsame Last waren der Anlass für #325.

Der kleine Vergleich mit 16 Soldaten misst jetzt den jeweils längsten der vier Takte. Der Median beträgt nach vollständigem Kartenwechsel 39,47 ms und bei gleicher Karte 13,75 ms. Alle 16 ursprünglichen Wegpunktlisten stimmen exakt überein.

## Gemeinsame Teilwege (#325)

Die zweite Fassung verwendet `marchRouting: 2`. Bei einem gewöhnlichen Landmarsch darf eine Einheit bis zu 15 weitere desselben Spielers mitnehmen, wenn ihre Startpositionen und Ziele jeweils höchstens 12 m von denen der ersten Einheit entfernt liegen. Die ersten und letzten Meter prüft Rust für jeden Soldaten einzeln gegen das Gelände und dieselben Gebäude. Ein Anschluss ist erst ab 32 Zwischenpunkten möglich. Bei blockierten Anschlüssen bleibt der Marsch zur individuellen Planung offen. Jede Einheit behält einen eigenen Wegpunktstapel und ihr freies Formationsziel. Bei nachträglich gebauten Hindernissen wird der nächste Abschnitt neu geprüft.

Bis 31 laufende Marschbefehle sind vier Suchen je Takt möglich, ab 32 zwei und ab 128 eine. Die Reihenfolge folgt der Taktnummer. Die Regel berücksichtigt alle laufenden Landmärsche, auch freie Direktwege. Sehr verstreute Gruppen können dadurch länger als bisher auf ihren Weg warten. Für ältere Spielstände bleiben die bisherigen Regeln erhalten. Eine abweichende Revision zwischen Spiel und Replay wird abgewiesen.

### Laufzeit und tatsächlich zurückgelegte Wege

```sh
MARCH_REVISION=1 node tools/bench-march-load.mjs 32
node tools/bench-march-load.mjs 32
node --test tests/generated-match.test.js
```

Der Lasttest ermittelt die erste Positionsänderung je Soldat und summiert beide Raumzeiten pro Takt. Die nachgelagerte Wegprüfung zählt nicht zur gemessenen Zeit. Bei 256 Soldaten pro Raum auf dem Ryzen 7 7800X3D mit Node 26.8.1 ergab sich folgender Vergleich in einzelnen Läufen ohne zusätzlichen Lastprozess.

| Regel | Letzter Start in Raum 42 / 43 | Median beider Räume | Maximalzeit beider Räume |
| --- | ---: | ---: | ---: |
| Revision 1 | Takt 69 / 66 | 59,41 ms | 147,44 ms |
| Revision 2 | Takt 16 / 16 | 32,69 ms | 69,70 ms |

In beiden Räumen bewegten sich die ersten 16 Soldaten eines Platzes in den Takten 1 bis 8 und die übrigen in den Takten 9 bis 16. Die letzte Gruppe lief damit nach 1,6 Sekunden Simulationszeit. Der lineare WASM-Speicher erreichte 5,375 MiB. Der Test prüft jede Verbindung bis zum genauen Ziel auf Wasser und Gebäude.

Ein getrennter Test schickt 32 Soldaten um das Binnenmeer bis an ihre endgültigen Plätze. Bei Revision 1 erreichte der letzte Soldat sein Ziel im Takt 2979. Eine Vorversion mit 32 Soldaten auf derselben Route kam erst nach 3746 Takten an. Mit zwei Gruppen zu je 16 Soldaten dauerte es 2376 Takte. Das ist der Grund für die Begrenzung. Der Test prüft jeden Zielabstand mit 1 cm Toleranz. Andere Tests decken Stopp, neues Ziel, nachträglich blockierte Wege, Speichern und Replay ab.

### Gleichzeitige CPU-Last

```sh
taskset -c 6 node tools/bench-march-load.mjs 32 > /tmp/march-a.log &
taskset -c 6 node tools/bench-march-load.mjs 32 > /tmp/march-b.log
wait
```

Zwei Prozesse auf derselben logischen CPU während eines parallelen Builds und weiterer Systemlast ergaben dieselben Wege und Starttakte. Die Mediane lagen bei 103,87 und 124,27 ms. Die Spitzen von 1607,32 und 1150,61 ms enthalten auch die Wartezeit des Prozesses. Die höchste Prozess-CPU-Zeit betrug 179,21 bzw. 196,67 ms pro Doppeltakt. Das 100-ms-Ziel ist unter dieser Last offen (#327).

Eine weitere Messreihe auf demselben Rechner ergab bei 64, 128 und 256 Soldaten pro Raum 4, 8 und 16 Takte bis zum letzten Start. Die gemeinsamen Maxima waren 110,78 ms, 88,92 ms und 85,21 ms. Der kleinere Fall überschritt in einem Takt die 100 ms. Bei 256 Soldaten ergab der Vergleich mit Revision 1 im selben Durchlauf 155,83 ms Spitze und 67,89 ms Median gegenüber 32,36 ms Median bei Revision 2. Die Zahl der Takte ist reproduzierbar, die Laufzeit hängt von der verfügbaren CPU-Zeit ab.

## Verstreute Ziele und Angriffsbewegungen (#327)

Neue Großkarten verwenden `marchRouting: 3`. Für lange Landmärsche expandiert der Rust-Kern pro Suchschritt bis zu 8192 Punkte. Bei 32 oder mehr laufenden Märschen gibt es drei Suchschritte pro Takt, sonst vier. Der erste Platz wechselt mit der Taktnummer. Direkte Wege bleiben frei. Die Regel gilt auch für das Marschziel bei einer Angriffsbewegung. Die unmittelbare Verfolgung eines entdeckten Gegners, Schiffe und Arbeitsaufträge behalten ihre bisherige Suche.

Das gewichtete A* multipliziert die Distanzschätzung mit 1,5 und öffnet abgeschlossene Punkte nicht erneut. Ein Weg kann dadurch länger ausfallen als zuvor. Die alten Revisionen behalten die ursprüngliche Priorität. Ein 32-Bit-Wort speichert Kosten und Herkunftsrichtung. Der Vergleich mit dem Vorgänger prüft 288 Land- und Wasserwege inklusive unerreichbarer Ziele.

Ein laufender Auftrag speichert nur die Zahl abgeschlossener Suchschritte in `routeSlices` (1 bis 31). Die letzten zwei Karten halten je bis zu acht angefangene Suchen im Speicher. Der Wiedereinstieg prüft Start, Ziel, Fortschritt und sämtliche Hindernisse. Fehlt der passende Eintrag, berechnet der Kern den bisherigen Stand erneut. Nach einem Neustart, Hinderniswechsel oder einer Verdrängung kann die tatsächliche Arbeit daher das normale Schrittbudget überschreiten. Mehr als 4096 Hindernisse oder eine Heap-Kapazität über 32768 Einträgen verhindern das Zwischenspeichern. Der größte gemessene lineare WASM-Speicher der vier folgenden Läufe betrug 20,25 MiB.

### Vergleich mit je 256 Soldaten in zwei Räumen

```sh
for mode in formation scatter engage retarget
do
  MARCH_REVISION=2 MARCH_MODE="$mode" node tools/bench-march-load.mjs 32
  MARCH_MODE="$mode" node tools/bench-march-load.mjs 32
done
```

Der Test endet, sobald jede Einheit einen geprüften Weg hat und ihre Position tatsächlich geändert hat. Für getrennte Ziele beträgt der Abstand 25 oder 32 m. Im Wechseltest werden die noch wartenden Soldaten 16 Takte lang pro Takt um 16 m umgelenkt. Die nachfolgenden Zeiten messen Befehle, Simulation und Sicht beider Räume zusammen auf dem Ryzen 7 7800X3D mit Node 26.8.1. Die [Netzwerkmessung](raumlast.md) läuft getrennt.

| Fall | Letzter Start alt / neu in Takten | Median neu in ms | Maximum neu in ms | Prozess-CPU gesamt neu in ms | Linux-Wartezeit Hauptthread gesamt in ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Formationen | 16 / 9 | 26,16 | 77,16 | 494,39 | 0,35 |
| Einzelziele | 257 / 101 | 18,66 | 91,60 | 2240,12 | 26,28 |
| Angriffsbewegung | 257 / 101 | 20,34 | 97,26 | 2476,91 | 53,50 |
| Zielwechsel | 257 / 107 | 19,50 | 89,38 | 2950,98 | 41,77 |

Bei Zielwechseln hängt die Zahl der neu erteilten Befehle von der verbleibenden Warteschlange ab. Revision 2 erhielt 8432, Revision 3 noch 8097 Befehle. Die Wartezeit aus `/proc/thread-self/schedstat` erfasst die Zeit, in der der Hauptthread rechenbereit war und auf eine CPU wartete. Die Prozess-CPU erfasst auch Hilfsthreads.

Zwei gleichzeitige Durchläufe mit `MARCH_MODE=scatter taskset -c 6 node tools/bench-march-load.mjs 32` während des Builds ergaben dieselben Wegprüfsummen und 101 Takte. Die Hauptthreads warteten 3088 und 3187 ms auf CPU-Zeit. 5 bzw. 6 Doppeltakte überschritten 100 ms mit Spitzen von 298 und 355 ms. Die Messung liefert keine Taktgarantie. Ein längerer Vergleich mit Speicherpunkten und konkurrierenden Räumen ist in #329 vorgesehen.

## Gruppenbefehle

Seit #393 plant [Rust](../crates/earth-sim/src/march/orders.rs) Marsch und Patrouille für bis zu 200 ausgewählte Einheiten. Der Server prüft zuerst Besitz und Einheitentyp. Der Kern prüft das gemeinsame Ziel, den optionalen Winkel und die Länge der Warteschlangen. Hat beim Anhängen bereits eine Einheit 32 weitere Ziele, bleibt die gesamte Gruppe unverändert. Ein ersetzender Befehl ist weiterhin möglich.

Die Reihenfolge der Einheiten auf der Karte bestimmt die Plätze. Bei gemischter Formationswahl verwendet der Kern die kurze Aufstellung. Ist ein berechneter Platz unpassierbar, übernimmt die Einheit den angeklickten Punkt ohne zusätzliche Blickrichtung. Für eine angehängte Patrouille bildet das letzte geplante Ziel den Ausgangspunkt des Rückwegs. Wachen beginnen einen neuen Auftrag von ihrem aktuellen Standort.

Der [Serveradapter](../src/march-orders.js) übernimmt erst den vollständigen Plan in die gespeicherten Aufträge. Für die Winkel bleiben `Math.atan2`, `Math.sin` und `Math.cos` der bisherigen Laufzeit erhalten. Die [Vergleichstests](../tests/march-orders.test.js) gleichen pro Profil 4.320 Befehle mit e5ad36f ab. Sie umfassen Karten mit Fluss, Ebene und generiertem Gelände, Gruppen mit 1, 2, 7 oder 200 Mitgliedern sowie alte Speicherstände ohne Bewegungsfassung und die Fassungen 1 bis 8.

## Automatische Marschziele

Bei einem Gruppenbefehl ohne gewählte Formation und ohne manuelle Ausrichtung berechnet [earth-sim](../crates/earth-sim/src/march/formation.rs) die Ziele für Marsch und Patrouille in stabiler Einheitenreihenfolge. Der Server übernimmt einen ganzen Satz Koordinaten pro Befehl und prüft jedes Ziel gegen das Gelände. Für bewusst gewählte Formationen und manuelle Ausrichtung gilt die folgende Berechnung.

Mit Bewegungsregeln beträgt der Abstand 1,65 m. Am Rand verschiebt sich die Gruppe, auf der Brücke gehen höchstens sechs Einheiten nebeneinander. Die letzte Reihe ist mittig ausgerichtet. Alte Partien ohne Bewegungsrevision behalten 1,25 m und ihre frühere Randbehandlung. Diese Projektwerte stammen aus der bisherigen Simulation. Für Bauplätze gilt weiterhin freie Platzierung.

Der [Vergleichstest](../tests/default-formation.test.js) prüft 844.200 Zielpaare gegen die vor dem Port aufgezeichnete Prüfsumme von c107cb8. Er umfasst jede Gruppengröße von 1 bis 200, sieben Klickpositionen, beide Abstandsregeln sowie Fluss, Ebene und eine 1024-m-Karte. Gespeichert werden die Koordinaten vor der Geländeprüfung als zwei IEEE-754-Werte mit je 64 Bit in Little-Endian-Reihenfolge. Eine weitere Prüfung hält eine alte Formation während eines neuen Befehls vor.

```sh
npm run build:kernel
node --test tests/default-formation.test.js tests/march.test.js tests/formations.test.js
EARTH_URL=http://127.0.0.1:8081 node tests/traffic.mjs
```

## Gewählte Formationen und Ausrichtung

Beim Ziehen mit der rechten Maustaste berechnen Vorschau und Spielserver die acht Aufstellungen mit [derselben Rust-Funktion](../crates/earth-sim/src/march/directed.rs) im WASM-Modul. Der Server erhält die Auswahl, den Zielpunkt und gegebenenfalls den Winkel. Er ermittelt die einzelnen Positionen selbst. Anschließend prüft er das Gelände je Platz. Bei einer Blockade kann das bestätigte Ziel daher von der geometrischen Vorschau abweichen.

Für Reihen und Keile zentriert der Kern die gesamte Gruppe. Auf der Brücke bleiben auch in der letzten Reihe die vorgesehenen Spuren erhalten. Die beiden Kreisvarianten teilen sich Plätze und unterscheiden sich in der Blickrichtung. Oberhalb von 44 Einheiten kommen weitere Ringe hinzu. Die größte einzelne Reihe im Kreis hat 53 Plätze bei 176 Einheiten. Bei 177 öffnet sich der fünfte Ring.

**Kompatibilität.** Die gleichmäßig verteilten Kreiswinkel verwenden die Sinus- und Kosinuswerte des bisherigen JavaScript-Verfahrens aus 6ff9377. Die [Tabelle](../crates/earth-sim/src/march/rings.f64le) enthält 2.912 Little-Endian-Doubles für zwei bis 53 Plätze. Das [Prüfwerkzeug](../tools/formation-angles.mjs) kann sie mit `--write` reproduzieren. Änderungen erfordern einen Vergleich mit alten Wiederholungen. Bei frei gewählten Winkeln liefern Browser und Server weiterhin jeweils lokal Sinus und Kosinus. Ohne vorgegebene Richtung bestimmt [march.js](../web/march.js) den Winkel aus den bisherigen Positionen oder Wegpunkten. Das Befehlsformat bleibt gleich.

Der [Vergleich](../tests/formation-compat.test.js) prüft 1.125.600 Tripel aus X, Z und Blickrichtung. Er enthält alle acht Varianten, jede Gruppengröße bis 200 und sieben Zielkonstellationen einschließlich 1024-m-Karte. Die Werte stimmten unter Node 24 im Container und Node 26 lokal bitgenau mit 6ff9377 überein. Drei früher gespeicherte Flusspartien erreichten bei Takt 139, 155 und 174 wieder ihre ursprünglichen Prüfsummen. Eine allgemeine Gleichheit aller JavaScript-Engines ist damit nicht belegt.

Der [Browsertest](../tests/formation-preview.mjs) beobachtet den Rückgabewert der Vorschau vor dem Loslassen der Maustaste. Er vergleicht ihn bei vier Bürgern und freier Zielfläche mit jeder vom Server bestätigten Position und Blickrichtung. Beide Profile durchlaufen alle acht Varianten. Der Test hält direkt beim Empfang des ersten vollständigen Marschauftrags alle vier Zielpunkte mit Blickrichtung fest. So bleiben die Werte prüfbar, wenn der Browser erst nach Ankunft einzelner Bürger auf die Mausfreigabe reagiert (#379).

```sh
npm run build:kernel
node tools/formation-angles.mjs
node --test tests/formation-compat.test.js tests/formations.test.js tests/march.test.js
EARTH_URL=http://127.0.0.1:8081 LITE=1 node tests/formation-preview.mjs
```

## Warteschlangen in Rust

Seit #373 hält [earth-sim](../crates/earth-sim/src/march/routing.rs) die acht Warteschlangen für einen Takt. Der Kern überspringt bereits zugeteilte Begleiter und vergibt die bisherigen Suchbudgets der Revisionen 1 bis 3. Ein freier Weg kostet keinen Suchauftrag. Scheitert der Anschluss an eine Gruppe, kann die Einheit selbst eine Gruppe anführen. Mit Beginn jedes Takts werden alle Zuteilungen verworfen, auch bei einem Wechsel zwischen Partien.

[Der Host](../src/sim.js) übergibt die Indizes der gültigen Marschbefehle in Objektfolge. Er berechnet beide Entfernungen mit dem bisherigen `Math.hypot` für die 12-m-Grenze und setzt die bestätigte Gruppe am Auftrag ein. Die Weglisten und der Spielfortschritt bleiben im bisherigen Speicherformat. Die vollständige Partie benötigt weiterhin den Simulationsprozess (#141).

### Wegwahl pro Takt

Seit #388 prüft der [Rust-Kern](../crates/earth-sim/src/navigation/march.rs) bei der Vergabe von Suchzeit zuerst den nächsten Wegpunkt. Ist er erreichbar, bleibt die Suche für andere frei. Nach drei blockierten Schritten braucht die Einheit auch bei freier Sicht auf das Ziel eine Freigabe für einen lokalen Umweg.

Beim Marsch hat der direkte Weg Vorrang. Ist er versperrt, folgt die Einheit einem erreichbaren Zwischenziel. Nur wenn beides ausscheidet, benötigt sie eine neue Suche. Ohne Freigabe wartet sie und behält den bisherigen Suchfortschritt.

Auf generierten Karten prüft Rust die Landfläche und übernimmt die Hindernisse aus dem aktiven Navigationspuffer. Die Suche lässt Ziel und zugehörigen Hafen anhand ihrer Indizes aus. Die Begleiter verwenden dieselben Hindernisse wie die führende Einheit, bevor die nächste Suche den Puffer ersetzt.

Der Vergleich mit 40a7cca für #388 ergab in allen 24 Räumen dieselben Wegprüfsummen, Wartezahlen und Starttakte. Mit Revision 3 dauerte der längste kombinierte Takt der zwei gleichzeitig simulierten Räume 90,89 ms. Bei Revision 1 dauerte bereits das 95. Perzentil der Formationsläufe 118,79 ms. Parallel liefen zeitweise weitere Tests. Diese Messung prüft die Kompatibilität, die Laufzeiten sind keine garantierten Obergrenzen.

Für eine Wiederholung auf einem Ryzen 7 7800X3D mit Node 26.8.1 alle Kombinationen nacheinander ausführen. Jeder Durchlauf nutzt zwei Räume mit acht Spielern und je 32 Soldaten pro Spieler.

```sh
for rev in 1 2 3; do
  for mode in formation scatter engage retarget; do
    MARCH_REVISION=$rev MARCH_MODE=$mode node tools/bench-march-load.mjs 32
  done
done
```

### Vergleich mit 40a7cca

Je Durchlauf zwei Räume mit Startwert 42 und 43, je acht Plätze mit 32 Soldaten. Die 24 Prüfsummen über Startpunkte, Ziele und Wege stimmen mit dem bisherigen Stand überein. Auch die Wartenden pro Takt und die Starttakte je Platz blieben gleich. Die Tabelle nennt den letzten Takt des gemeinsamen Durchlaufs bis zur Bewegung aller Einheiten.

| Marschrevision | Formation | Einzelziele | Angriffsbewegung | Zielwechsel |
| --- | ---: | ---: | ---: | ---: |
| 1 | 69 | 68 | 68 | 68 |
| 2 | 16 | 257 | 257 | 257 |
| 3 | 9 | 101 | 101 | 107 |

Bei Revision 3 dauerte der jeweils längste gemeinsame Takt 78,37 / 96,88 / 98,85 / 95,31 ms in Tabellenreihenfolge. Einzelmessung auf einem Ryzen 7 7800X3D mit Node 26.8.1 und Release-WASM, teilweise parallel zum Docker-Build. Die Messung umfasst Simulation und Sicht beider Räume, keine Grafik oder Netzübertragung.

[Der Wiederbeitrittstest](../tests/march-routing.test.js) schickt je vier Bürger von beiden Seiten um das Binnenmeer. Nach erneutem Beitritt laufen alle acht weiter. Die gespeicherten Wege enthalten je über 100 Zwischenpunkte. Der gefilterte Zustand verrät weder die Wegliste noch Suchfortschritt oder Ausweichpfad. Beide Profile bestanden den Test mit Node, dem Rust-Gateway und Docker. Vier Marschspielstände und ein Spielstand aus dem Zwei-Browser-Test auf der 1024-m-Karte ergaben beim Abspielen mit beiden Kernen identische Endprüfsummen.

```sh
npm run build:kernel
node --test tests/march-routing.test.js tests/generated-match.test.js
for revision in 1 2 3
do
  for mode in formation scatter engage retarget
  do
    MARCH_REVISION="$revision" MARCH_MODE="$mode" node tools/bench-march-load.mjs 32
  done
done
# Optional mit einer separaten Testinstanz auf Port 18974
MARCH_DOCKER_PORT=18974 node --test tests/march-routing.test.js
```

## Freie Wegsegmente

Für direkte Wege, Bauränder und Umwege prüft `earth-sim` den kürzesten Abstand vom Wegsegment zur Gebäudemitte. Bei genau 0,35 m Abstand zum Gebäuderand ist der Weg frei. Auch Start und Ziel dürfen identisch sein. Auf der Flusskarte muss jeder Uferschnitt bei z = ±4 innerhalb der Brücke liegen (−5 < x < 5). Auf erzeugten Karten kommt die Geländeprüfung hinzu. Die Weltkoordinaten bleiben ungerundet.

Der [Rust-Kern](../crates/earth-sim/src/navigation/barriers.rs) bestimmt für jeden Spieler, welche Objekte den Landweg blockieren. Eigene Baupläne zählen bereits als Hindernisse. Fremde Pläne, Felder, Boote und mobile Landeinheiten bleiben bei der Wegsuche frei. Fertige Tore öffnen sich für den Besitzer und für Spieler, die sich gegenseitig als Verbündete eingetragen haben. Bei älteren Spielständen gelten die festen Teams. Ohne Teams kann nur der Besitzer passieren. Ohne die Festungsregeln bleibt ein Tor gesperrt.

JavaScript reicht die Objekte in Kartenreihenfolge weiter und behält ihre Identität. Nur das Zielobjekt selbst und der zum Anlaufpunkt gehörende Hafen dürfen bei dieser Prüfung entfallen. Ein zweites Gebäude an derselben Stelle blockiert weiterhin. Beim Wechsel zwischen Spielern, Räumen und lokalen Umwegen lädt der Server die passenden Hindernisse in den WASM-Puffer. Änderungen an Position oder Radius führen beim nächsten Graphabruf zum Neuaufbau, auch beim Umbau einer Mauer zum Tor.

Nach `npm run build:kernel` prüfen `node --test tests/segments.test.js` und `cargo test -p earth-sim navigation::` die Grenzfälle.

## A* auf Ebene und Flusskarte

Seit #377 verwaltet Rust offene Knoten, Wegkosten, Vorgänger und die Sichtverbindungen zwischen Hindernissen. Seit #380 erzeugt Rust auch die geordneten Stützpunkte an Gebäuden und Ufern. Der Kern behält bei Gleichstand die Reihenfolge der Aufnahme in die offene Liste. Normale Wege verwenden die skalierte Distanz wie bei `Math.hypot` in V8. Lokales Ausweichen behält die bisherige Rust-Rundung. Der Test in `tests/segments.test.js` zeigt einen Fall, in dem das die Seite des Umwegs entscheidet.

Pro WASM-Instanz wird nur der zuletzt benutzte feste Graph zwischengespeichert. Jede Änderung der Knoten, Hindernisse oder Flussregel verwirft die Kanten. Start und Ziel bleiben auftragsspezifisch. Der Speicher für Kantenmarkierungen ist auf 16 MiB begrenzt. Bei über 4.096 festen Knoten prüft die Suche die Kanten direkt.

Der Vergleich mit b98f19d ergab bei 4.000 Aufträgen auf 200 Graphen identische Wegpunktfolgen, einschließlich 858 Umwegen und 948 unerreichbaren Zielen. Auch 80 Aufträge auf vier Graphen mit 50, 60, 70 und 80 Gebäuden stimmten überein. Das sind synthetische Prüfungen der Wegwahl, keine Bildratenmessung.

## Stützpunkte an Gebäuden und Ufern

Der [Rust-Planer](../crates/earth-sim/src/navigation.rs) setzt auf der 100-m-Flusskarte zuerst sechs Punkte an beiden Brückenrampen. Für jedes Hindernis folgen zwölf Punkte in Schritten von 30 Grad. Der Kreisradius beträgt (Gebäuderadius + 0,36 m) / cos(15°). So bleibt auch die gerade Verbindung benachbarter Punkte außerhalb des benötigten Mindestabstands. Punkte außerhalb der Karte oder im Wasser abseits der Brücke entfallen. Frei gesetzte Gebäude behalten ihre Koordinaten.

Die zwölf Richtungen entsprechen den bisherigen Werten von `Math.cos(Math.PI*i/6)` und `Math.sin(Math.PI*i/6)` einschließlich kleiner Restwerte an den Achsen. Der [Vergleich gegen a88f4ca](../tests/segments.test.js) prüft 6.000 Aufträge auf 300 Kartenkonfigurationen, darunter 1.214 Umwege und 1.615 unerreichbare Ziele. Nur die tatsächlich gewählten Wegpunkte gehen zurück an den Server. Erzeugte Karten nutzen ihre eigene Geländesuche und berechnen keine ungenutzten Gebäuderinge mehr.

## Zielannäherung und Zwischenpunkte

Wenn ein Formationsplatz weniger als 0,35 m vom Gebäuderand entfernt oder im Gebäude liegt, steuert die Einheit auf dessen Mitte zu und hält 0,40 m vor dem Rand. Bei mehreren Treffern gilt das erste Gebäude in der Hindernisliste. Diese Ersetzung betrifft den eigenen Marschauftrag. Bei einem ausdrücklich gewählten Arbeits- oder Angriffsziel gilt dessen jeweilige Reichweite.

Auf der Flusskarte laufen Einheiten einen Hafen im Wasser am Ufer derselben Seite an. Dabei verschiebt sich nur der Anlaufpunkt auf z = ±4. Die frei gesetzten Koordinaten des Hafens bleiben erhalten. Die Wegprüfung darf den Hafen selbst ausnehmen, weitere Hindernisse bleiben wirksam.

Der [Rust-Kern](../crates/earth-sim/src/navigation/approach.rs) begrenzt einen Schritt auf die verbleibende Strecke bis zur Reichweite. Ein erreichter Zwischenpunkt wird sofort entfernt, auch bei zwei identischen Punkten nacheinander höchstens einer pro Schritt. Am endgültigen Ziel wird die Ankunft zu Beginn des nächsten Aufrufs erkannt. Die Toleranz beträgt wie in 6992838 10⁻⁸ m. Der Rust-Kern bestimmt auch die Geschwindigkeit für den jeweiligen Regelstand. Die Simulation verwaltet weiter Weganforderungen und Folgeaufträge.

Nach `npm run build:kernel` prüfen `node --test tests/segments.test.js tests/plains-movement.test.js tests/fishing.test.js tests/patrol.test.js` Gebäude, Häfen, Zwischenpunkte und Angriffsreichweiten. `cargo test -p earth-sim --lib navigation::approach` prüft die Grenzen direkt im Kern.

## Marschtempo

Der [Rust-Kern](../crates/earth-sim/src/navigation/speed.rs) bestimmt die Strecke in Metern pro Simulationstakt. Bürger laufen ohne Verbesserungen 0,36 m, gewöhnliche Soldaten 0,45 m. Bürger, Priester und Propheten erhalten zuerst den Forschungswert und dann ihren Zivilisationsbonus. Die Forschungsanzeige verwendet dieselben Funktionen wie die Bewegung. Bei Truppen wird zunächst der Geschwindigkeitsrang ihrer Verbesserungslinie angewandt. Ab Zivilisationsversion 4 folgt der passende Gruppenbonus.

Reiter verwenden das Grundtempo aus dem Stall. Belagerungsgeräte verwenden ab `siege: 4` von Anfang an das eigene Tempo. In älteren Partien ohne Zivilisationsversion 4 oder höher liefen sie zunächst mit 0,45 m pro Takt. Erst der erste Attributkauf des Spielers aktivierte dann das Gerätetempo, auch wenn eine andere Einheit die Verbesserung erhielt. Die Unterscheidung zwischen fehlender Attributliste und einer vorhandenen Liste mit Rang null ist für solche Wiederholungen entscheidend.

Nach `npm run build:kernel` prüft `node --test tests/stride.test.js tests/siege-speed.test.js` beide Kataloge und ältere Spielstände. Der Vergleich mit 6e1434f umfasst 47.280 EE- und 48.720 AoC-Werte in fester Reihenfolge als Little-Endian-Doubles. Die künstlichen Bonusmasken prüfen die vier Datenwörter einzeln und sind keine Vorgaben für erlaubte Zivilisationen.
