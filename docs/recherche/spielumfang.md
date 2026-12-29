# Spielumfang und Nachweis der Übereinstimmung

[Roadmap mit 32 Arbeitspaketen](https://github.com/flathack/Earth-Empire/issues/1) · [Erste Browserpartie](https://github.com/flathack/Earth-Empire/issues/32) · [Freigabetests](https://github.com/flathack/Earth-Empire/issues/33)

Die Referenz ist die lokal bereitgestellte Gold Edition. Angaben aus Handbüchern beschreiben die vorgesehenen Regeln. Die [isolierten Laufzeittests](laufzeit.md) prüfen einzelne Berechnungen. Für das Verhalten einer ganzen Partie sind Vergleichsläufe erforderlich.

## Kampagnenbestand

In beiden Installationen wurden die Verzeichnisse der SSA-Archive unter `Data/Campaigns` gelesen und Einträge mit der Endung `.scn` gezählt. Für die Lernkampagne wurden zusätzlich die gespeicherten Nutzdaten je gleichnamigem Eintrag per SHA-256 verglichen.

| Profil | Archivgruppe | Szenariodateien |
|---|---|---:|
| Grundspiel | Lernen | 8 |
| Grundspiel | Griechen | 8 |
| Grundspiel | Briten | 8 |
| Grundspiel | Deutsche | 7 |
| Grundspiel | Zukunft | 6 |
| Erweiterung | Rom | 6 |
| Erweiterung | Pazifik | 6 |
| Erweiterung | Asien | 6 |
| Erweiterung | Lernen | 8 |

63 Archiveinträge verteilen sich auf 55 Szenariopositionen, wenn die Lernkampagne einmal zählt. Fünf Lernmissionen stimmen byteweise überein. Bei den übrigen drei unterscheiden sich die gespeicherten Längen. Diese Differenz kann auch durch Metadaten oder Kompression entstehen.

| Lernmission | Grundspiel in Bytes | Erweiterung in Bytes |
|---|---:|---:|
| Building Up | 68 612 | 74 952 |
| Combat and Defense | 141 739 | 146 244 |
| Priests and Prophets | 115 915 | 121 551 |

Für [#29](https://github.com/flathack/Earth-Empire/issues/29) je Variante Startobjekte, erlaubte Befehle, Dialogauslöser, Ziele und Abschlussbedingungen vergleichen.

## Regeln für kontrollierte Vergleichspartien

| Quelle | Testaufbau | Zu prüfen |
|---|---|---|
| Grundspiel S. 28–29 | Sieben Kartentypen, sechs Größen, identische Spielerzahl | Inselzugang auf kleinster Turnierkarte, Landanteil, Höhen, Ressourcen und erreichbare Startwege |
| S. 30 | Standard und Turnier mit gleicher Ausgangslage | Kosten des Aufstiegs, Gebäudetrefferpunkte, maximale Moral und Sammelrate getrennt erfassen |
| S. 31 | Karte aufgedeckt, Späher zieht ab | Gelände bleibt bekannt, aktuelle gegnerische Bewegung wird verdeckt |
| S. 31 und Kap. XII | Start in Stein-, Kupfer- und Nanozeit | Früheste Wunderfreigabe relativ zur Startepoche und Sonderfälle prüfen |
| S. 37 | Letzte Kampfeinheit fällt, nur ein Haus oder ein Turm bleibt | Eroberung prüfen und mit verbleibender Produktionsstätte vergleichen |
| S. 37 | Wunder kurz vor Ablauf des Teamzählers zerstören | Zähler, erneuter Bau und konkurrierender Eroberungssieg |
| S. 184–196 | Zwei verknüpfte Szenarien | Wiederholte Auslöser, Siegpriorität und Freischaltung nach Laden |
| Erweiterung S. 11–14 | Landgrenze zum Weltraum, beschädigte Schiffe | Platzierung und Reparaturradius des Raumhafens, Träger und Transporte |
| Erweiterung S. 12–14, 17 ff. | Digitalzeit bis Weltraum mit verschiedenen Zivilisationen | Spionagesatellit, Orbitalstation, Meteorsturm und Zeitfenster der Spezialkräfte |

Quellen sind das [Grundspielhandbuch](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922), das lokale Erweiterungshandbuch und die Kampagnenarchive. Die Publikation der Prüfergebnisse enthält keine Originalmedien.

## Messprotokoll

Pro Fall Profil, Version, Karte, Spielmodus, Geschwindigkeit, Startzustand, Eingabezeit, Beobachtungszeit und Ergebnis festhalten. Bei wiederholten Läufen Spannweite ausweisen. Echte Spielzeit und verstrichene Wandzeit getrennt erfassen. Jede Abweichung erhält einen reproduzierbaren Fall. Die neue Grafik wird mit identischen Kamerapositionen und festem Licht separat beurteilt.
