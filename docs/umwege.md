# Gleichzeitige Marschbefehle auf Großkarten

Im Test für #320 ziehen vier Armeen von je vier Soldaten in einem Takt um das Binnenmeer. Das Ziel jeder Formation liegt gut 730 m entfernt auf der gegenüberliegenden Seite. Alle 16 Wege haben mehr als 300 Zwischenpunkte. Jede Einheit behält ihren eigenen Weg und ihr frei gewähltes Ziel.

## Messung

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

Der Test prüft die SHA-256-Summe der geordneten Wegpunktlisten gegen d9af28a. Für den direkten Vergleich denselben Test in einem zweiten Checkout von d9af28a nach `npm ci` und `npm run build:kernel` mit der aktuellen Datei `tools/bench-detours.mjs` ausführen. Für einen zusätzlichen Routenvergleich im aktuellen Checkout die alte WASM-Datei angeben.

```sh
node tools/bench-detours.mjs /pfad/zum/alten/checkout/web/earth_sim.wasm
```

Die Zusatzprüfung vergleicht jeden Zwischenpunkt auf allen sieben Landschaften für die Größen 0, 2, 6 und 7 mit zwei und acht Plätzen. Sie nimmt Land- und Wasserwege mit einem Hindernis auf halber Strecke. In 288 Fällen stimmten 226 Umwege und 62 unerreichbare Ziele vollständig überein.

## Wie der Rust-Kern Arbeit spart

- Der direkte Weg bleibt die erste Prüfung. Erst bei einem Umweg speichert die Karte für jeden Suchpunkt zwei Richtungsbitmasken pro Oberfläche. Eine kennzeichnet geprüfte Kanten, die andere begehbare Kanten. Für Land und Wasser zusammen benötigt die größte Karte höchstens 1 MiB zusätzlich. Der Cache gehört zur aktiven Karte und wird weder gespeichert noch gesendet.
- Für Zonen eindeutig abseits der Küste genügt eine konservative Schranke der Höhenänderung. Im Grenzbereich prüft der Kern den bisherigen Abstand von höchstens 0,5 m. Den Start, die letzten Meter bis zum Ziel und aktuelle Hindernisse prüft er immer direkt.
- Die Warteschlange vergleicht Gesamtkosten, bisherige Kosten und Punktindex in unveränderter Reihenfolge. Diese drei Angaben passen bis 1024 m Seitenlänge in ein 64-Bit-Wort. Vor weiteren Größen muss die Bitaufteilung erneut geprüft werden. Nahe einer ganzzahligen Kostengrenze verwendet der Kern weiterhin die ursprüngliche Distanzfunktion.
