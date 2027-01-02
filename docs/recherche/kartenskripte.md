# Stichprobe der lokalen Gold-Kartenskripte

Für [#66](https://github.com/flathack/Dawn-to-Orbit/issues/66) wurden beide lokal bereitgestellten Spielverzeichnisse ausgewertet. Das [Prüfwerkzeug](../../tools/audit-map-gold.py) liest unter `Data/Random Map Scripts` je Profil die Klimadatei, sieben Hauptskripte und 42 Größendateien. Es führt keinen fremden Code aus. Es erfasst Größen von Tiny bis Gigantic und die Zweige für zwei bis acht Spieler. Das ergibt je Profil 294 Kombinationen. Die Werte unten sind Parameter aus diesen Dateien. Ihre Wirkung auf tatsächlich erzeugte Karten muss separat im laufenden Spiel gemessen werden.

## Klima und Profilunterschiede

Alle sieben Hauptskripte beziehen das gemeinsame Klima ein. In beiden Profilen wird zuerst gemäßigtes Klima mit einem Prozentwert von 55 geprüft. Im zweiten Zweig folgt Winter mit 45. Andernfalls gilt Wüste. Bei zwei unabhängigen Ziehungen ergibt das rechnerisch 55 % gemäßigt, 20,25 % Winter und 24,75 % Wüste. Die Auswahl der Zufallszahlen im Original ist ungeklärt. [Rust](../../crates/earth-sim/src/terrain.rs) verwendet ab Geländeversion 4 zwei getrennte Werte aus dem Startwert. Version 3 behält die frühere Verteilung von 80 %, 10 % und 10 %.

49 der 50 Dateipaare sind bytegleich. Auf mittleren Turnierinseln mit vier Spielern liegt der Parameter für die Anzahl der Landgruppen im Spielerbereich im Grundspiel bei 1 und in der Erweiterung bei 2. Der Projektgenerator teilt sich die Kartenform zwischen beiden Profilen. Zusätzliche Weltraumkarten der Erweiterung gehören nicht zu dieser Stichprobe.

## Land, Wasser und Relief

Die Spannen umfassen alle sechs Größen und sieben Platzzahlen pro Kartentyp, inklusive der Grenzen alternativ definierter Werte. Die Höhen zeigen die kleinste Untergrenze und größte Obergrenze vor Skalierung, auch wenn sie aus verschiedenen Konfigurationen stammen. Die letzte Spalte bezieht sich nur auf den Spielerbereich. Aus ihrem Wert lässt sich die Zahl der bebaubaren Standorte auf einer Karte nicht berechnen.

| Landschaft | Landvorgabe | Höhengrenzen | Höhenfaktor | Flachanteil im Spielerbereich |
| --- | ---: | ---: | ---: | ---: |
| Kontinent | 70–76 % | −10 bis 10 | 0,5–0,7 | 90–94 % |
| Mittelmeer | 66–94 % | −8 bis 20 | 0,99–1 | 85–99 % |
| Hochland | 100 % | 0 bis 16 | 1 | 59–99 % |
| Ebene | 100 % | 1 bis 12 | 0,5–0,6 | 80 % |
| Große Inseln | 43–65 % | −10 bis 8 | 1 | 70–95 % |
| Kleine Inseln | 35–70 % | −10 bis 9 | 1 | 60–95 % |
| Turnierinseln | 20–65 % | −8 bis 10 | 0,2–1 | 85 % |

Für die kleinsten Turnierinseln ist der Wasserrand in allen sieben Zweigen null. Bei den übrigen Größen werden positive Werte von 6 bis 15 vorgegeben. Der Kontinent hat einen Randwert von 6 bis 17. Ein Wert von null bei den anderen Landschaften schließt Binnenwasser oder Küsten nicht aus. Aus diesen Vorgaben folgt keine garantierte Hafenroute.

Der eigene [Kartengenerator](../kartengenerator.md) erzeugt kontinuierliche Höhen mit einem ebenen Startbereich von 11,5 m Radius oder 26 m auf neuen Kontinentalkarten. Er setzt die Wasserlinie bei null. Für einen [Bauplatz](../../crates/earth-sim/src/terrain/travel.rs) prüft Rust die Landfläche und acht Randhöhen gegen die Höhe des Mittelpunkts. Zulässig ist jeweils eine Abweichung von höchstens 60 % des Gebäuderadius. Die Maßeinheiten des Originals sind damit nicht kalibriert. Die beiden größten Projektkarten mit 768 und 1024 m sind eigene Ergänzungen.

## Rohstoffe pro Spieler

Die Tabelle erfasst die direkten Vorgaben pro Spieler vor Platzierung, ohne neutrale Gebiete oder gesonderte Waldgruppen. Bei Beeren gibt es unter anderem epochenabhängige Alternativen. Die Spalte Eisen verwendet das Metallfeld `Steel` der Kartenskripte.

| Landschaft | Beeren | Gold | Eisen | Stein | Fisch |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kontinent | 1–2 | 1 | 1 | 1 | 5 |
| Mittelmeer | 1–2 | 1–2 | 1–2 | 1 | 0 |
| Hochland | 1–2 | 1–2 | 1–2 | 1 | entfällt |
| Ebene | 1–2 | 1 | 1 | 0–1 | entfällt |
| Große Inseln | 1–2 | 1–4 | 1–4 | 1–2 | 10–50 |
| Kleine Inseln | 1–2 | 1–2 | 1–2 | 1 | 10–30 |
| Turnierinseln | 1 | 1 | 1 | 1 | 10–20 |

Die Zahl persönlicher Fischvorgaben erlaubt keine Aussage zur Anzahl aller Fischgründe. Das gilt insbesondere für das Mittelmeer. Der [Rust-Generator](../../crates/earth-sim/src/terrain/resources.rs) platziert pro Start jeweils ein Vorkommen Beeren, Gold, Eisen und Stein sowie zwölf Bäume. Er sucht auf Wasserlandschaften einen Fischgrund je Start. Zusatzvorkommen werden getrennt berechnet. In den Gold-Skripten unterscheiden sich die persönlichen Metallvorgaben nur in einem der 294 Fälle je Profil. Entsprechend reichen reine Summen über die ganze Karte für einen Vergleich der Startwirtschaft nicht aus.

## Lokal nachprüfen

Im Projektstamm mit Python 3.9 oder neuer und dem gemeinsamen Elternordner beider Spielprofile ausführen.

```sh
python3 tools/audit-map-gold.py "/pfad/zur/Empire Earth Gold"
```

Der Bericht enthält Minima und Maxima sowie die abweichenden Parameter der beiden Profile. Die Auswertung liest die gebundenen numerischen Felder für die angegebenen Kartengrößen und Spielerzahlen. Sie umfasst auch bedingte Alternativen, ohne diese nach Häufigkeit zu gewichten. Rohdateien und vollständige Spielskripte bleiben lokal. Für den Abgleich von tatsächlichen Höhen, Bauplätzen, Wasserzugängen und Verteilungen fehlen noch reproduzierbare Originalpartien mit identischen Einstellungen.

## Seitenlängen im Szenarioeditor

Für [#334](https://github.com/flathack/Dawn-to-Orbit/issues/334) wurden beide Gold-Editoren unter Wine in getrennten Spielkopien gestartet. Die Tabelle zeigt je einen erzeugten und gespeicherten Zufallsstart auf Plains pro Größe und Profil. Die Editorvorgaben für die Spieler blieben unverändert. Die letzten beiden Spalten geben Seitenlänge und Fläche der quadratischen Karten im eigenen Rust-Generator an.

| Größe | EE 2.00.2974 in Feldern | AoC 1.00.2165 in Feldern | Startwert EE / AoC | Dawn to Orbit in m | Fläche in km² |
| --- | ---: | ---: | --- | ---: | ---: |
| Tiny | 42 | 42 | 991554 / 377422 | 128 | 0,0164 |
| Small | 58 | 58 | 421576 / 893214 | 160 | 0,0256 |
| Medium | 75 | 75 | 850901 / 475015 | 208 | 0,0433 |
| Large | 105 | 105 | 285407 / 390824 | 272 | 0,0740 |
| Huge | 160 | 160 | 719616 / 427733 | 352 | 0,1239 |
| Gigantic | 220 | 220 | 758490 / 932970 | 448 | 0,2007 |

Eine weitere EE-Karte mit Continental, Gigantic und Startwert 962514 ergab 220 × 220 Felder. Für eine leere EE-Kontrollkarte mit manuell eingestellter Breite 60 und Höhe 15 lieferte der Leser exakt 60 und 15 in dieser Reihenfolge. Das mitgelieferte Szenarioeditor-Handbuch nennt als Einheit „tiles“. Der Abgleich mit den [größeren eigenen Karten](../grosskarten.md#vergleich-mit-empire-earth) benötigt noch einen gemeinsamen Maßstab.

### Messung wiederholen

1. Im Szenarioeditor unter Map und Random die Landschaft und Größe wählen, Create Map drücken und den neuen Startwert ablesen. Alternativ Seed mit einem bekannten Startwert wählen. Beim Wechsel der Größe immer neu erzeugen.
2. In einer separaten Testinstallation per Quick Save speichern. Vorher bestehende Schnellsicherungen sichern. Jede neue EEQuickSave.scn separat unter local/ ablegen. Das Grundspiel schreibt im Spielordner, AoC unter Data/Scenarios.
3. Mit Python und `dclimplode==0.0.1.0` zuerst `python tests/scenario-gold.py` ausführen. Dann ausschließlich eigene vertrauenswürdige lokale Schnellsicherungen mit `python tools/audit-scenario-gold.py local/map334/*.scn` auswerten. Je Datei erscheint eine Zeile in Eingabereihenfolge. Keine Spieldateien veröffentlichen.

Der Leser begrenzt die Auswertung auf die deklarierte Dateilänge. Nach erneutem Speichern einer kleineren Karte können am Ende alte Daten verbleiben. Der erste komprimierte Geländeabschnitt hat in diesen 14 Proben den Typ 4 und nach dem Entpacken genau 102 × Breite × Höhe + 61 × (Breite + Höhe) + 41 Bytes. Andere Layouts verwirft der Leser.

Die vermuteten Höhenwerte am Ende des Abschnitts sind eine Arbeitshypothese. Alle 2.026 Stichproben der leeren Karte waren null. Auf den zwölf Ebenen waren sämtliche Werte positiv. Auf der Continental-Karte lagen 30.157 von 98.121 Werten unter null. Daraus lässt sich noch kein Wasser- oder Bauflächenanteil ableiten. Es fehlen Kontrollmessungen mit gezielt veränderter Höhe, Wiederholungen je Landschaft, Klima, Startressourcen und Wasserzugang sowie der Viererfall der Turnierinseln.

## Startabstände der Hauptstädte

Auf der leeren Startkarte des Grundspieleditors mit gespeicherter Breite und Höhe 58 standen zwei Hauptstädte mit Mittelpunkten (54, 58) und (56, 58) direkt nebeneinander. Eine überlappende Platzierung wurde rot und änderte die Zahl der Gebäude nach dem Klick nicht. Einen weiteren Anhaltspunkt liefert die Differenz von jeweils einer Koordinateneinheit zwischen dem ganzzahligen Ursprung und dem Mittelpunkt des Bauwerks. Als Mindestabstand verwenden wir deshalb zwei interne Einheiten.

Die vier an den Ecken platzierten Hauptstädte hatten die Mittelpunkte (2, 58), (58, 114), (114, 58) und (58, 2). Die Seiten des Spielfeldes verlaufen diagonal zu den internen Achsen. Zwischen zwei benachbarten Eckgebäuden liegen 56 × √2 Koordinateneinheiten. Mit den beiden Randanteilen ergibt sich als Modell für eine Karte mit N Feldern die Seitenlänge N × √2. Für N = 220 sind das rund 155,56 Mindestabstände. Die Hochrechnung setzt dieselbe Geometrie auf den anderen Größen voraus. Die folgenden Startabstände werden direkt aus den Positionen berechnet und sind unabhängig von der Hochrechnung.

| Ebene | EE | AoC | Dawn to Orbit, beide Profile |
| --- | ---: | ---: | ---: |
| Tiny | 23,93 | 24,99 | 13,52 |
| Small | 27,59 | 37,58 | 16,90 |
| Medium | 42,71 | 40,22 | 21,96 |
| Large | 69,73 | 77,93 | 28,72 |
| Huge | 118,88 | 110,72 | 37,17 |
| Gigantic | 143,93 | 174,84 | 47,31 |

Jeweils Luftlinie zwischen den Startzentren geteilt durch den Mindestabstand zweier Hauptstädte. Originale wie oben, eigenes Spiel mit Startwert 42. Auch unsere Startzentren reservieren bereits die spätere Baufläche der Hauptstadt. [Größere Karten und Einschränkungen](../grosskarten.md#wie-viel-platz-bleibt-zwischen-zwei-spielern).

Für die Originale mit zwei Spielern `python tools/audit-scenario-gold.py --spacing local/map334/plains?.scn local/map334/aoc?.scn` ausführen. Der Leser sucht im Spielerblock nach Objekt 41, prüft 5.000 Lebenspunkte, Ursprung, Mittelpunkt und Besitzer und verlangt genau eine intakte Hauptstadt je Spieler. Der Filter gilt für frisch erzeugte Startkarten. Er ist kein allgemeiner Objektleser. Für das eigene Spiel nach dem Kernel-Build `node tools/bench-town-spacing.mjs` ausführen.
