# Stichprobe der lokalen Gold-Kartenskripte

Für [#66](https://github.com/flathack/Earth-Empire/issues/66) wurden beide lokal bereitgestellten Spielverzeichnisse ausgewertet. Das [Prüfwerkzeug](../../tools/audit-map-gold.py) liest unter `Data/Random Map Scripts` je Profil die Klimadatei, sieben Hauptskripte und 42 Größendateien. Es führt keinen fremden Code aus. Es erfasst Größen von Tiny bis Gigantic und die Zweige für zwei bis acht Spieler. Das ergibt je Profil 294 Kombinationen. Die Werte unten sind Parameter aus diesen Dateien. Ihre Wirkung auf tatsächlich erzeugte Karten muss separat im laufenden Spiel gemessen werden.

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
