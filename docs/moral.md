# Wohnhäuser und Moral in Flusswacht

Ein fertiges eigenes Wohnhaus erhöht die Moral jedes Stadtzentrums und jeder Hauptstadt in Reichweite um eine Stufe, bis zur jeweiligen Obergrenze. Ein Haus zwischen zwei Zentren kann für beide zählen. Ein Bürger oder Soldat in der Überschneidung erhält den höheren der beiden Werte. Häuser erhöhen die Bevölkerungsgrenze nicht.

Ein Wohnhaus kostet 50 Holz und 40 Stein, hat 500 Trefferpunkte und benötigt mit einem Bürger am Bauplatz 70 Simulationsschritte (7 Sekunden). Fundamente, zerstörte Gebäude und bloße Sichtungserinnerungen zählen nicht. Eine Siedlung oder ein Kornspeicher erzeugt keine Hausmoral.

| Quelle | Objekt | Bereich | Szenario | Turnier | Standard |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stadtzentrum | 35 | 4 | 2 | 2 | 4 |
| Hauptstadt | 41 | 14 | 4 | 4 | 6 |

Die Werte gelten in EE und The Art of Conquest (AoC). Flusswacht verwendet ohne Angabe von `moraleMode` das Szenario. Die Einstellung `standard` erhöht beide Grenzen um zwei, `tournament` lässt sie unverändert. Damit wird hier nur die Moralregel des Modus ausgewählt.

## Wer erhält den Schutz?

[Die Bereichsberechnung](../web/morale.js) prüft für eine mobile Einheit beide Achsen einzeln. Bei normaler Reichweite dürfen die Beträge der Abstände zum Zentrum auf **beiden** Achsen höchstens 10 betragen. Die Eckpunkte gehören zum Quadrat. Die Koordinaten bleiben dabei ungerundet.

| Abstand (x, z) | Schutz |
| --- | --- |
| (10, 10), (−10, −10), (9, 9) | ja |
| (−10, 9.99), (0, 10) | ja |
| (10.01, 0), (0, −10.01) | nein |

Alle bisher spielbaren Bürger und Truppentypen der Kaserne und des Bogenschießplatzes gehören zur Empfängergruppe. Für weitere Einheitenklassen muss die Mitgliedschaft erneut geprüft werden. Gebäude erhalten diesen Schutz nicht.

[Die Schadensberechnung](../src/damage.js) zieht pro Moralstufe zehn Prozent vom ganzzahligen Direkttreffer ab. Sie rundet den **Abzug** vor der Subtraktion. Bei 20 Schaden und drei Stufen bleiben 14 Schaden. Die allgemeine technische Grenze von zehn Stufen ist unabhängig von den niedrigeren Hausgrenzen. Weitere Beispiele und die offene Frage zum Rundungsmodus stehen in der [Laufzeituntersuchung](recherche/laufzeit.md).

## Welche Häuser zählen?

Die Hausabfrage arbeitet mit Kacheln. Sie verwendet für ein Zentrum die jeweils abgerundeten Koordinaten als Ausgangspunkt. Auf jeder Achse zählen die Kacheln von −10 bis einschließlich +9 relativ zu diesem Punkt. Nur wenn **beide** Nachkommaanteile strikt zwischen 0.25 und 0.75 liegen, kommt auf beiden Achsen die Kachel +10 hinzu. Ein Wohnhaus belegt in dieser Abfrage genau eine Kachel. Die grafische Größe und der Kollisionsabstand beim Platzieren bestimmen die Abfrage nicht.

| Zentrum (x, z) | Gültige Kachelindizes je Achse, einschließlich |
| --- | --- |
| (30, 30), (30.25, 30.5) | 20 bis 39 |
| (30.2501, 30.5), (30.5, 30.5), (30.5, 30.7499) | 20 bis 40 |
| (30.5, 30.75), (30.99, 30.99) | 20 bis 39 |

Beispiel für die unterschiedliche Grenzbehandlung bei einem Zentrum auf (30, 30). Ein Haus auf Kachel (40, 40) zählt nicht mit. Ein Soldat auf (40, 40) erhält dennoch den von anderen Häusern erzeugten Schutz.

## Quellen und Nachweise

- Das lokale englische Handbuch `Manual.pdf` der Gold Edition beschreibt auf Druckseite 74 die fertigen Häuser und auf Seite 96 die Obergrenzen, gemeinsam genutzten Häuser und den Vorrang des stärksten Effekts.
- Die beiden lokalen Archive `Data/data.ssa` liefern die Tabellen `dbobjects`, `dbareaeffect` und `dbgamevariant`. Im Bereichsdatensatz stehen Form, Empfängergruppe, Eigentümerbeziehung, Grundgrenze und Reichweite an den Bytepositionen 112, 120, 124, 136 und 156. Das Feld an Position 200 im Modusdatensatz liefert den Zuschlag.
- [Der lokale Prüfer](../tools/check-morale.mjs) kombiniert diese Werte mit den privaten Exporten unter `local/recherche` für Bauten, Gruppen, Kampf und Spielmodi. Er folgt der Gruppenkette 1 → 2 → 3 → 140 → 92 und berücksichtigt Familien sowie einzeln eingetragene Objekte. Beim Abgleich waren je Bereich 42 Katalogeinträge für EE und 43 für AoC erfasst, jeweils einschließlich Bürger.

Aus dem Projektverzeichnis mit dem lokalen Archivleser und einer Python-Umgebung mit `dclimplode` ausführen. Die privaten Dateien werden nur für den ersten Befehl benötigt.

```sh
PYTHON=/pfad/zur/umgebung/bin/python node tools/check-morale.mjs "/pfad/zu/Empire Earth Gold"
node --test tests/damage.test.js
```

Der [Browsertest](../tests/morale.mjs) prüft an einer laufenden Instanz mit AoC und Standardmoral den Bau dreier Häuser, die Kosten, Moral 3/4, das unveränderte Bevölkerungslimit und den Zustand nach dem Neuladen.

### Isolierte Versuche und verbleibende Grenzen

Für beide lokalen Programmversionen wurden die x86-Routinen für die Kachelgrenzen und die Hausauswahl isoliert im CPU-Emulator ausgeführt. Pro Profil wurden die sieben Zentren aus der Tabelle mit Häusern auf den diagonalen Kacheln 19, 20, 39, 40 und 41 kombiniert. Alle 35 Fälle je Profil ergaben die angegebenen Grenzen. Die getrennte Empfängerprüfung verwendete die sieben Abstände oben, das Zentrum (30.25, 30.25) und den Reichweitenfaktor 1. Die entsprechenden JavaScript-Abfragen ergaben dieselben Ergebnisse für die 35 Hauspositionen und für beide mobilen Einheitentypen.

Der Emulator ersetzte die externe Betragsfunktion durch den mathematischen Betrag und setzte die AoC-Kartenbereichskennung auf 0. Die Tests erfassten keine vollständige Originalpartie. Bei einer von null verschiedenen Kennung prüft AoC zusätzlich die Zugehörigkeit zum Kartenbereich. Die Flusskarte besitzt bisher keine solche Unterteilung.

Die Originalroutine lässt auch beidseitig befreundete Empfänger zu. Für die Häuserzahl bleibt der Eigentümer maßgeblich. Flusswacht beschränkt den Schutz derzeit auf eigene Einheiten. Bündnisse, besondere Reichweitenmodifikatoren sowie weitere Moralquellen wie Helden oder Orbitalstationen sind durch diesen Abgleich nicht abgedeckt.

## Wohnhäuser auf Kugelkarten

In neuen Kugelpartien kannst du im Hauptmenü die Moralgrenzen wählen. Wähle einen Bürger, dann das Wohnhaus, drehe die Vorschau mit Komma oder Punkt und platziere es frei. Ein Bürger benötigt am Bauplatz 70 Takte, bei 1× auf Hermes also 35 Sekunden. Das Haus hat 500 Trefferpunkte, vier Meter Bauflächenradius und kostet 50 Holz und 40 Stein. Mit U wechselst du zwischen eigenen Wohnhäusern. Die Bevölkerungsgrenze bleibt unverändert.

Der Gebäudetyp TownCentre übernimmt auf der Kugel die Rolle des Stadtzentrums. Sein lokaler Schutzbereich dreht sich mit dem Gebäude. Haus und Einheit müssen auf demselben Himmelskörper liegen wie das Zentrum und dürfen entlang jeder seiner beiden Bodenachsen höchstens zehn Meter entfernt sein. Die Kugel nutzt dafür kontinuierliche Oberflächenabstände. Die Kachelgrenzen der Rechteckkarte für die Haussuche entfallen. Jedes fertige eigene Wohnhaus darin erhöht die Moral um eine Stufe, höchstens auf zwei im Szenario- und Turniermodus oder vier im Standardmodus. Bei Überlappungen gilt nur die stärkste Zone. Die Anzeige unter der Lebensleiste zeigt die Stufe am Zentrum und an geschützten Einheiten. Nur Bürger und Soldaten erhalten den Schadensschutz.

Frühere Kugelspielstände und deren Replays behalten die alten Bauoptionen. Hauptstädte und Moral durch Helden sind auf der Kugel noch offen. Der Browsertest `node tests/globe-house.mjs` prüft Bau, Auswahl, Moralanzeige und Wiederbeitritt.
