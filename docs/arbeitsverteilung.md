# Arbeitsverteilung in Flusswacht

Der [Vergleich mit der Rust-Planung](arbeitsverteilung-rust.md) verwendet die ursprünglichen Startzustände und prüft zusätzlich die Befehlsfolgen.

Dieser Bericht beschreibt den Stand 0905b56. Der [Folgevergleich](epochenbudget.md) untersucht Rücklagen und Verteidigung.

Die KI plant pro Sekunde neu. Sie zieht bezahlte Aufträge ab, berücksichtigt reservierte Bevölkerungsplätze und schätzt die Kosten für sechs Bürger, die Zieltruppe, passende Aufwertungen, Forschung und den nächsten Epochenwechsel samt fehlenden Kasernen. Sie kennt nur die eigene Sicht. Vorräte und eintreffende Ladungen reduzieren den Bedarf. Ein Außenposten an der Eisenmine verringert nach Deckung der unmittelbaren Militärkosten die Priorität für weitere Bergleute.

Nach der Ablieferung darf ein Arbeiter wechseln, wenn die Priorität je Arbeiter am neuen Ziel mehr als das 1,6-Fache beträgt. Ein neuer Sammelauftrag bleibt bis zur Ablieferung geschützt. Feldarbeiter bleiben beim Feld. Für Bauaufträge kommen zuerst freie, danach unbeladene Arbeiter nach der Ablieferung infrage. Die Gewichtung und die Reserven sind vorläufige Entscheidungen für diese Karte. Ein Abgleich mit dem Verhalten der Gold Edition steht noch aus.

## Messung

Je zwölf Partien mit zwei Computergegnern und zwei Beobachtern auf derselben Flusskarte. Der Tausch vertauscht die Positionen aller Startgebäude und Einheiten der Plätze 2 und 4. Die Ressourcen bleiben am Ort. Der Vergleich prüft für jedes Paar identische Startprüfsummen. Jeder Lauf prüft den Spielstand und die Endprüfsumme der Wiederholung.

Zehn Schritte entsprechen einer Spielsekunde. Die ersten 120 Sekunden sind gleich lang. Die Endspalten umfassen unterschiedlich lange Partien. Nahrungsmangel bezieht sich auf Spielerschritte, Auslastung auf fertige Gebäude und Arbeitsanteile auf Bürger einschließlich Reisezeit. Vorräte sind Summen über 24 Spieler. Die zweite Tabelle nennt Endschritt und Siegerplatz in Klammern sowie die Schritte der Aufstiege ab Epoche 3 für Platz 2 / Platz 4.

| Messwert | 120 s alt | 120 s neu | Ende alt | Ende neu |
|---|---:|---:|---:|---:|
| Spielerschritte | 28800 | 28800 | 70696 | 83096 |
| Nahrung leer | 6.43 % | 6.91 % | 5.56 % | 3.91 % |
| Nahrung unter 50 | 41.53 % | 35.53 % | 35.67 % | 35.95 % |
| Baustellenschritte | 8244 | 7560 | 11539 | 11013 |
| Auslastung Zentrum | 39.67 % | 37.14 % | 21.10 % | 15.46 % |
| Auslastung Kasernen | 34.63 % | 46.59 % | 25.09 % | 32.24 % |
| Arbeit Nahrung | 45.61 % | 45.96 % | 45.23 % | 45.01 % |
| Arbeit Holz | 19.61 % | 13.20 % | 16.92 % | 16.57 % |
| Arbeit Eisen | 18.23 % | 26.18 % | 22.49 % | 26.16 % |
| Arbeit Gold | 10.59 % | 8.46 % | 11.65 % | 9.06 % |
| Arbeit Bau | 5.62 % | 5.85 % | 3.45 % | 2.97 % |
| Leerlauf | 0.34 % | 0.34 % | 0.26 % | 0.23 % |
| Sammelbefehle | 172 | 275 | 243 | 602 |
| Vorräte Nahrung / Holz / Eisen / Gold | 5730 / 5210 / 2350 / 3830 | 3700 / 2540 / 3570 / 3110 | 12305 / 7285 / 10655 / 8635 | 8070 / 9150 / 7830 / 7310 |

| Profil | Stufe | Tausch | Ende alt | Ende neu | Epochen alt | Epochen neu |
|---|---|---|---|---|---|---|
| EE | easy | nein | 7720 (2) | 6237 (4) | 370 / 370 | 370 / 370, 6150 |
| EE | easy | ja | 3813 (4) | 6305 (4) | 370 / 370, 3400 | 370 / 370, 5790 |
| EE | medium | nein | 1905 (2) | 1960 (2) | 370 / 370 | 370 / 370 |
| EE | medium | ja | 1899 (4) | 1994 (4) | 370 / 370 | 370 / 370 |
| EE | hard | nein | 1924 (4) | 1592 (2) | 370 / 370 | 370 / 370 |
| EE | hard | ja | 1682 (4) | 1685 (4) | 370 / 370 | 370 / 370 |
| AoC | easy | nein | 4698 (2) | 7460 (2) | 370, 3150 / 370 | 370, 6670 / 370 |
| AoC | easy | ja | 4649 (4) | 6861 (4) | 370 / 370, 3280 | 370 / 370, 5520 |
| AoC | medium | nein | 1905 (2) | 1960 (2) | 370 / 370 | 370 / 370 |
| AoC | medium | ja | 1899 (4) | 1994 (4) | 370 / 370 | 370 / 370 |
| AoC | hard | nein | 1812 (2) | 1869 (2) | 370 / 370 | 370 / 370 |
| AoC | hard | ja | 1442 (4) | 1631 (2) | 370 / 370 | 370 / 370 |

## Auswertung

Alle zwölf neuen Partien endeten vor dem Limit von 900 Sekunden. Keiner der 602 Sammelbefehle betraf einen beladenen Arbeiter. Im leichten Grundspiel ohne Tausch hielt der Sieger am Ende 190 statt 3.335 Eisen. Sieger und Spieldauer änderten sich. Diese Werte zeigen die Größenordnung auf dieser Karte und erlauben keine allgemeine Aussage über die Spielstärke.

In den ersten zwei Minuten reichte die Nahrung häufiger für einen Bürger, fiel aber etwas öfter auf genau null. Die Kasernen produzierten häufiger. In allen vier leichten Partien erreichte eine Seite Epoche 5. Die drei bereits zuvor erfolgreichen Aufstiege verzögerten sich. Der Sieger im leichten Grundspiel ohne Tausch lagerte am Ende 1.625 Holz. [Aufgabe 42](https://github.com/flathack/Dawn-to-Orbit/issues/42) untersucht die Ausgaben für Ersatztruppen und Rücklagen bei sicheren Grenzen.

## Reproduktion

Vom Projektstamm aus mit der Version dieses Berichts ausführen. Die Rohberichte enthalten zusätzlich die einzelnen Arbeiter und Zeitfenster von je einer Spielminute.

```sh
base=$(mktemp -d)
git archive b580cd0 | tar -x -C "$base"
cp tools/bench-workforce.mjs "$base/tools/"
node "$base/tools/bench-workforce.mjs" build/ai/workforce-before.json
node tools/bench-workforce.mjs build/ai/workforce-after.json
node tools/compare-workforce.mjs build/ai/workforce-{before,after}.json
```
