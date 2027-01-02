# Weglänge und Goldlieferungen (#67)

Nach `npm run build:kernel` gibt `node tools/bench-haul.mjs` die [Messreihe](../tools/bench-haul.mjs) als JSON aus. In EE und AoC beginnt ein Bürger der Kupferzeit bei (−2 | 20) neben einer Goldmine bei (0 | 20). Nur das eigene Stadtzentrum verschiebt sich auf derselben Linie. Das gegnerische Zentrum bleibt stehen. Weitere Hindernisse und Arbeiter fehlen. Alle drei Abstände liegen außerhalb des [Lieferbonus](../crates/earth-sim/src/civic.rs) für quadrierte Entfernungen bis 20.

Die Uhr startet mit dem Sammelauftrag. Zehn Schritte entsprechen einer Spielsekunde. Die Entfernung bezeichnet den Abstand der Mittelpunkte. Der Bürger dreht bereits in Reichweite um. Der Weganteil umfasst alle Schritte mit Bewegung einschließlich des ersten Anmarschs. Der Anfangsbestand beträgt 500 Gold.

| Abstand | Spielzeit | Erste Lieferung | Wegzeit | Entnommen | Gutgeschrieben | Bestand | Getragen |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6 | 60 s | 2,7 s | 16,2 s | 209 | 200 | 700 | 9 |
| 10 | 60 s | 3,8 s | 34,8 s | 120 | 120 | 620 | 0 |
| 14 | 60 s | 4,9 s | 41,8 s | 87 | 80 | 580 | 7 |
| 6 | 300 s | 2,7 s | 82,6 s | 1035 | 1030 | 1530 | 5 |
| 10 | 300 s | 3,8 s | 176,1 s | 590 | 590 | 1090 | 0 |
| 14 | 300 s | 4,9 s | 213,4 s | 412 | 410 | 910 | 2 |

Beide Profile ergaben dieselben Werte. Die Spannweite der Gutschrift zwischen kurzem und langem Weg beträgt nach 60 Sekunden 120 Gold und nach 300 Sekunden 620 Gold. Der Test prüft nach jedem Schritt, dass die Entnahme der Gutschrift plus Restladung entspricht. Er erfasst Hinweg, Rückweg, Arbeit und Abgabe getrennt.

Die Zahlen stammen aus Dawn to Orbit mit dem Rust-Kern. Für den Vergleich mit der installierten Gold Edition fehlen Messungen von Arbeitszeit, Laufzeit, Traglast und Gutschrift unter entsprechenden Bedingungen. Die Profilgleichheit hier belegt keine Übereinstimmung mit den Originalspielen.
