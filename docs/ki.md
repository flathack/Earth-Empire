# Computergegner in Flusswacht

Im Raumdialog die Schwierigkeit wählen und eine neue Einzelspieler- oder Teamrunde starten. Die Auswahl gilt für alle Computer in der Partie. Bei einem Beitritt zeigt das Spiel die Einstellung des Servers an. Eine Einladung ändert die eigene Voreinstellung für spätere Partien nicht. [Englische Spielansicht](bilder/ki/schwer.jpg)

![Auswahl im Raumdialog](bilder/ki/auswahl.jpg)

## Was die Stufen ändern

| Stufe | Vorstoß ohne Feindkontakt | Zielgröße der Truppe | KI-Schaden in AoC |
|---|---:|---:|---:|
| Leicht | 90 s | 8 | 66 % |
| Mittel | 60 s | 10 | 100 % |
| Schwer | 30 s | 14 | 150 % |

Auf Leicht bleibt bei mehr als zwei Soldaten eine Wache zurück. Die KI verteidigt das Stadtzentrum sofort. Im Feld schickt sie ohne Sichtkontakt alle zehn Sekunden Verstärkung und vergibt alle drei Sekunden neue Angriffsziele. Auf Schwer greifen marschierende Truppen bei Kontakt an. Bei mindestens vier Soldaten kann die KI einen Teil zur Verteidigung abstellen, während der andere Teil den Angriff fortsetzt.

Das lokale Grundspielhandbuch nennt auf Seite 30 die drei Stufen und Mittel als Standard. Die Erweiterung beschreibt in `readme_aoc.txt` unter „Difficulty Settings“ die gemeinsame Einstellung, die geänderte Aggressivität und die Schadenswerte. Die konkreten Zeitpunkte und Truppengrößen sind vorläufige Entscheidungen für die Flusskarte. Das Grundspiel erhält keinen unbelegten Schadensbonus. In AoC wird der Schaden von Computerangreifern nach Rüstung und vor der Ganzzahlrundung skaliert. Moral wirkt danach. Die Reihenfolge und der Rundungsmodus müssen in Originalpartien geprüft werden. Der bislang nicht zugeordnete Statusfaktor aus der [Laufzeituntersuchung](recherche/laufzeit.md) bleibt separat.

Für reproduzierbare Wiederholungen bleibt die Schwierigkeit eines gespeicherten Raums erhalten. Die AoC-Readme beschreibt bei geladenen Spielständen die Übernahme der aktuellen Einstellung. Ältere Flusswacht-Spielstände ohne Schwierigkeitsfeld verwenden Mittel. Eine Wiederholung spielt die aufgezeichneten Befehle ab. Beim Weiterspielen eines alten Spielstands trifft die aktualisierte KI neue Entscheidungen.

## Vergleich auf der Flusskarte vor der Umverteilung (b580cd0)

Die folgende Tabelle und der Messbericht dokumentieren den Ausgangsstand. Der [Vergleich der Arbeitsverteilung](arbeitsverteilung.md) erfasst auch vertauschte Startpositionen.

Die beiden KIs starten jeweils auf der Nordseite bei (10, −16) und (−25, −23), auf den Plätzen 2 und 4. Zwei Beobachter belegen die übrigen Plätze. Die Simulation läuft mit zehn Schritten je Spielsekunde. Die Karte ist fest vorgegeben. Der Test vergleicht die Startpositionen aller sechs Läufe und zusätzlich den vollständigen Anfangszustand je Regelprofil ohne das Schwierigkeitsfeld.

| Profil | Stufe | Erster Angriffsbefehl | Erster Treffer | Ende | Sieger | Eisen an neuen Siedlungen | Nahrung vom Feld |
|---|---|---:|---:|---:|---:|---:|---:|
| EE | Leicht | 93 s | 93,7 s | 772 s | Platz 2 | 13.350 | 5.220 |
| EE | Mittel | 62 s | 63,1 s | 190,5 s | Platz 2 | 1.180 | 0 |
| EE | Schwer | 32 s | 33,1 s | 192,4 s | Platz 4 | 1.010 | 0 |
| AoC | Leicht | 93 s | 93,7 s | 469,8 s | Platz 2 | 3.220 | 1.260 |
| AoC | Mittel | 62 s | 63,1 s | 190,5 s | Platz 2 | 1.180 | 0 |
| AoC | Schwer | 32 s | 33,1 s | 181,2 s | Platz 2 | 1.250 | 0 |

Die letzten beiden Spalten summieren abgelieferte Ladungen beider Seiten vor Besiedlungsboni. Alle sechs Wiederholungen erreichten dieselbe Endprüfsumme wie die jeweils aufgezeichnete Partie. Das sind sechs feste Paarungen gleich starker Gegner. Sie zeigen Unterschiede im Spielverlauf. Für eine Rangfolge der Spielstärken sind Partien gegen denselben Gegner mit vertauschten Positionen erforderlich.

### Wirtschaft und Stillstände

In allen Läufen wurde eine weitere Kaserne nach 9,7 Sekunden fertig. Beide KIs bauten an der Eisenmine nach 21,6 Sekunden eine Siedlung rund 12,8 Meter vom Stadtzentrum entfernt und erreichten nach 37 Sekunden die Bronzezeit. Bei weniger als vier Arbeitern oder einer sichtbaren Bedrohung direkt an der Mine stellt die KI die Expansion zurück.

Wenn der Vorrat an Beeren in der Nähe auf 500 oder weniger sinkt, sucht die KI einen sichtbaren Standort mit Platz für Kornspeicher und mindestens zwei Felder. Auf Leicht im Grundspiel sank der Eisenrest des Siegers im Vergleichslauf nach Einführung der Felder von 10.165 auf 3.335. Die verbleibenden Überschüsse zeigen, dass die Arbeitsverteilung weiter verbessert werden muss.

Die längste gemeinsame Pause ohne Lieferung, Schaden, neue Einheit, fertiges Gebäude oder Epochenwechsel betrug 4,3 Sekunden. Einzelne Verlierer blieben bis zu 218,8 Sekunden ohne eines dieser Ereignisse. Eine KI kann nach Verlust der Arbeiter und Truppen noch Gebäude besitzen. Die Auswertung trennt solche Phasen vom Stillstand beider Seiten.

## Nachvollziehen

```sh
npm test
node tools/bench-difficulty.mjs
node tools/verify-save.mjs build/ai/EE-*.json build/ai/AoC-*.json
docker compose up -d --build --wait
node tests/difficulty.mjs
```

Der [Messbericht](bench/ki-stufen.json) enthält Baufolgen, Arbeitsaufträge, Epochen, Vorräte und Prüfsummen. Platznummern im JSON beginnen bei null. Der Browsertest prüft getrennte lokale Einstellungen, Sprachwechsel, Wiederverbindung und die tatsächliche Stufe im Teamraum. Offene Aufgaben aus [#23](https://github.com/flathack/Earth-Empire/issues/23) sind unter anderem Konterwahl, Rückzug, Transport auf Inselkarten und der Vergleich mit dem ursprünglichen Spiel.
