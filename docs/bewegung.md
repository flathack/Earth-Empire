# Bewegungsversuch auf der Flusskarte

`node tools/bench-movement.mjs` führt pro Fall einen Warmlauf und fünf Messungen mit dem Servercode aus. Das Gelände bleibt erhalten, die Startgebäude und Rohstoffquellen werden entfernt. Die Gruppen wechseln zwischen Bürgern und Soldaten mit 0,36 und 0,45 Längeneinheiten pro Schritt. Der Einzelversuch nutzt einen Bürger. Das Rechteck mit 1,25 Abstand startet um (−29, 26). Ein gemeinsamer Befehl bewegt es nach (29, 26) oder über die Brücke nach (29, −26). Die letzte Reihe ist zentriert. Die Einheiten behalten ihre Zielplätze nach Erstellungsreihenfolge und laufen auf dem Weg unabhängig voneinander.

Messung auf Ryzen 7 7800X3D unter Node 26.8.1. Die Ankunftszeiten sind Schritte bei 10 Hz. Die CPU-Spalte enthält die Prozesszeit für den ganzen Versuch einschließlich Messlogik. Die letzte Spalte misst nur den längsten einzelnen Aufruf von step in verstrichener Zeit. Beide Zeitspalten zeigen den Median der fünf Durchgänge. Netzwerk und Grafik laufen dabei nicht.

| Strecke | Anzahl | Erste | Median | P95 | Letzte | Doppelbelegungen | CPU ms | Spitze ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ufer | 1 | 163 | 163 | 163 | 163 | 0 | 1,52 | 0,22 |
| Ufer | 20 | 130 | 130 | 163 | 163 | 0 | 7,11 | 0,43 |
| Ufer | 200 | 130 | 130 | 163 | 163 | 39 | 39,96 | 1,46 |
| Brücke | 1 | 218 | 218 | 218 | 218 | 0 | 0,77 | 0,01 |
| Brücke | 20 | 175 | 175 | 218 | 218 | 0 | 8,29 | 1,72 |
| Brücke | 200 | 175 | 182 | 223 | 227 | 6 | 38,82 | 1,36 |

Alle haben ihren vorgesehenen Platz bis auf 0,011 erreicht. Niemand stand vor der Ankunft zehn aufeinanderfolgende Schritte still. Ankunftsstatistiken und Doppelbelegungen waren über fünf Wiederholungen gleich. Pro Schritt zählt jede zusätzliche Einheit auf einer auf drei Nachkommastellen gerundeten Position als Doppelbelegung. Damit werden nur sehr starke Überlappungen sichtbar. [Issue 35](https://github.com/flathack/Earth-Empire/issues/35) verfolgt den Fehler. Gegenverkehr, Tore und Formationswechsel sind noch separat zu prüfen.
