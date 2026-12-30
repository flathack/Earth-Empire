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

Neue Zufallskarten mit 768 oder 1024 m Seitenlänge haben `marchRouting: 1`. Für blockierte Landmärsche vergibt Rust pro Takt bis zu vier Suchaufträge. Die erste Runde beginnt abwechselnd bei Platz 1 und 5. Freie Plätze werden übersprungen. Innerhalb eines Platzes gilt die Reihenfolge der Einheiten. Freie Direktwege bleiben sofort nutzbar. Andere Aufträge wie Angriffe und Schiffsrouten haben kein solches Limit.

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

Der lineare Speicher blieb unter 5,44 MiB. Bei 64 Soldaten waren die Prüfsummen aller ersten Wege je Raum identisch zum Vorgänger. Bei 256 Soldaten erfordern einzelne Blockaden weitere Suchen. Unter hoher konkurrierender Last mit parallelen Compilern stieg das Maximum im 256er-Lauf auf 822,96 / 537,97 ms. Die Werte pro Raum garantieren keinen gemeinsamen 100-ms-Takt. Die Wartezeit von bis zu 6,9 Sekunden bei normalem Spieltempo und die gemeinsame Last bleiben in #325 offen.

Der kleine Vergleich mit 16 Soldaten misst jetzt den jeweils längsten der vier Takte. Der Median beträgt nach vollständigem Kartenwechsel 39,47 ms und bei gleicher Karte 13,75 ms. Alle 16 ursprünglichen Wegpunktlisten stimmen exakt überein.
