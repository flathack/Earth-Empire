# Computergegner in Flusswacht

Im Raumdialog die Schwierigkeit wählen und eine neue Einzelspieler- oder Teamrunde starten. Die Auswahl gilt für alle Computer in der Partie. Bei einem Beitritt zeigt das Spiel die Einstellung des Servers an. Eine Einladung ändert die eigene Voreinstellung für spätere Partien nicht. [Englische Spielansicht](bilder/ki/schwer.jpg)

![Auswahl im Raumdialog](bilder/ki/auswahl.jpg)

## Was die Stufen ändern

| Stufe | Vorstoß ohne Feindkontakt | Zielgröße der Truppe | KI-Schaden in AoC |
|---|---:|---:|---:|
| Leicht | 90 s | 8 | 66 % |
| Mittel | 60 s | 10 | 100 % |
| Schwer | 30 s | 14 | 150 % |

Auf Leicht bleibt bei mehr als zwei Soldaten eine Wache zurück. Die KI verteidigt das Stadtzentrum sofort. Im Feld schickt sie ohne Sichtkontakt alle zehn Sekunden Verstärkung und vergibt alle drei Sekunden neue Angriffsziele. Auf Schwer greifen marschierende Truppen bei Kontakt an. Bei mindestens vier Soldaten kann die KI einen Teil zur Verteidigung abstellen, während der andere Teil den Angriff fortsetzt. Sichtbare feindliche Soldaten lösen auch auf Landkarten die Konterwahl in der Kaserne aus: Die KI wählt unter den bezahlbaren freien Einheiten die mit dem höchsten Verhältnis aus Schaden pro Angriffsintervall und überlebbaren Gegentreffern. Ohne Sichtkontakt bleibt die Standardlinie aktiv.

Das lokale Grundspielhandbuch nennt auf Seite 30 die drei Stufen und Mittel als Standard. Die Erweiterung beschreibt in `readme_aoc.txt` unter „Difficulty Settings“ die gemeinsame Einstellung, die geänderte Aggressivität und die Schadenswerte. Die konkreten Zeitpunkte und Truppengrößen sind vorläufige Entscheidungen für die Flusskarte. Das Grundspiel erhält keinen unbelegten Schadensbonus. In AoC wird der Schaden von Computerangreifern nach Rüstung und vor der Ganzzahlrundung skaliert. Moral wirkt danach. Die Reihenfolge und der Rundungsmodus müssen in Originalpartien geprüft werden. Der bislang nicht zugeordnete Statusfaktor aus der [Laufzeituntersuchung](recherche/laufzeit.md) bleibt separat.

Für reproduzierbare Wiederholungen bleibt die Schwierigkeit eines gespeicherten Raums erhalten. Die AoC-Readme beschreibt bei geladenen Spielständen die Übernahme der aktuellen Einstellung. Ältere Flusswacht-Spielstände ohne Schwierigkeitsfeld verwenden Mittel. Eine Wiederholung spielt die aufgezeichneten Befehle ab. Beim Weiterspielen eines alten Spielstands trifft die aktualisierte KI neue Entscheidungen.

## Bauplanung

Pro Entscheidungsschritt schlägt der [Rust-Kern](../crates/earth-sim/src/projects.rs) der KI eine Reihenfolge vor. Ein benötigtes Transportboot hat bei freiem Hafen und Platz in der Bevölkerung Vorrang. Eine begonnene Baustelle ohne Arbeiter lässt die KI wieder besetzen. Bei einer offenen Baustelle beginnt sie keinen weiteren Bau.

Ohne laufenden Bau prüft die KI zuerst einen nötigen Hafen und dann die Landwirtschaft. Für ein bestehendes freies Feld kann sie auch ohne Holz einen Bürger einteilen. Ab vier Bürgern und zwei Kasernen kommt ein Minenlager infrage. Fehlt für den Epochenwechsel eine weitere Kaserne, bleibt ihr Holz reserviert. Für einen Stall muss die KI zusätzlich das Holz für ein Minenlager übrig haben. Die Preise berücksichtigen Zivilisationsboni.

Der [Server](../src/bot.js) sucht in der gefilterten Spielersicht nach einem freien Standort und einem passenden Arbeiter. Er zieht nur die Kosten des ersten umsetzbaren Auftrags vom Planungsbudget ab. Die normale Befehlsprüfung bleibt zuständig für die tatsächliche Abbuchung. Die freie Platzierung bleibt erhalten.

Beim Port #310 lieferten 30.600 Testansichten auf Fluss, Ebene und zwei Inselkartentypen dieselben Befehle wie `14bc7e7`. Der [Regressionstest](../tests/bot-building-civ.test.js) blockiert in beiden Profilen einen Minenstandort mit einem Baum. Die KI kann dann am genauen Holzlimit den Stall bauen. Bei einem Holz weniger wartet sie.

### Freie Standorte

Der [Rust-Kern](../crates/earth-sim/src/terrain/sites.rs) ordnet Bauplätze für Kasernen und Stall nach den Abständen zu Hindernissen aus der eigenen Spielersicht. Eine Reservierung für ein Minenlager stellt überlappende Standorte zurück. Sind alle Alternativen blockiert, kann die KI den reservierten Platz trotzdem für die Kaserne nutzen.

Für ein Minenlager berücksichtigt die KI sichtbare Vorkommen mit mindestens 100 Einheiten und mindestens acht Metern Abstand zur Stadt. Sichtbare Gegner in weniger als zwölf Metern Entfernung verhindern die Wahl der Mine. Auf kleinen Inseln bewertet Rust zusätzlich Abstand zum Hafen und Bedrohung am Bauplatz. Bei gleichem Ergebnis bleibt die Reihenfolge der Suchrichtungen erhalten.

Der [Server](../src/bot-sites.js) prüft die sortierten Vorschläge auf generierten Karten mit den üblichen Sicht-, Gelände- und Kollisionsregeln. Auf kleinen Inseln muss die Strecke zwischen Mine und Lager begehbar sein. Für die anderen Minenstandorte liefert der Server die bisherigen trigonometrischen Koordinaten, damit der Port die Positionen exakt erhält. Die Platzierung bleibt rasterfrei.

Für #313 ergaben 4.032 Abfragen für Militärgebäude und 17.756 für Minenlager dieselben Ergebnisse wie `05c9aab`. Die [Regressionstests](../tests/bot-sites.test.js) prüfen eine diagonale Mine genau an der Acht-Meter-Grenze, eine blockierte erste Wahl und eine reservierte Fläche als letzten sichtbaren Bauplatz.

## Bauplätze auf dem Startplateau

Die KI sucht auf neuen Kontinentalkarten in 64 Richtungen. Die zusätzlichen Suchringe für Kasernen liegen 12,5, 14,5 und 16 m vom Stadtzentrum entfernt. Für kleinere Werkstätten gibt es auch Ringe mit 9 und 12 m Radius. Minenlager halten 7,25 m Abstand zum Vorkommen.

`node tools/verify-camp-sites.mjs` prüft bei Startwert 42 den Schießplatz in Epoche III, Stall und Belagerungswerkstatt sowie die übrigen Vorhaben in Epoche IX auf sieben Landschaften je acht Plätze in beiden Profilen. Für die KI-Entscheidung simuliert der Test eine Rückkehr vom Eisen oder verbrauchte Beeren. Der Server prüft die Bauaufträge mit sämtlichen Hindernissen der unveränderten Karte. 672 Einzelaufträge und 112 Paare aus Kaserne und reserviertem Eisendepot wurden angenommen.

## Feldwirtschaft

Der [Rust-Kern](../crates/earth-sim/src/farming.rs) wartet mit dem Kornspeicher, solange ein sichtbarer Beerenstrauch im Umkreis von 15 Metern um das Stadtzentrum noch mehr als 500 Nahrung trägt. Die KI reserviert Holz für Speicher und erstes Feld. Beide Preise enthalten den jeweils separat gerundeten Zivilisationsbonus. Für kompakte Speicher gilt die bisherige Planung. Die [Standortsuche](../crates/earth-sim/src/terrain/fields.rs) prüft in zwölf Richtungen jeweils acht Meter vom Stadtzentrum entfernt, ob ein Speicher und mindestens zwei getrennte Felder auf sichtbarem Gelände Platz haben. Die Felder liegen 4,5 Meter vom Speicher entfernt. Diese Abstände dienen der Planung des Computers. Spieler können Gebäude weiterhin frei platzieren.

Auf generierten Karten prüft die KI bei Bedarf bis zu 160 weitere Standorte. Nur bei diesen Alternativen verlangt sie zusätzlich einen durchgehenden Landweg vom Stadtzentrum und mindestens zwölf Meter Abstand zu sichtbaren feindlichen Soldaten. Für weitere Felder muss ein fertiger eigener Speicher mit freier Kapazität innerhalb von sechs Metern liegen. Die normale Serverprüfung gilt für alle Aufträge.

Beim [großen Kornspeicher](bauen.md#kornspeicher-auf-kontinentalkarten) prüft die KI ab Version 6 in 12,5, 14,5, 16, 21,5 und 23 m Abstand zum Zentrum jeweils bis zu 64 Richtungen. Sie verlangt Sicht, begehbares Land, eine geeignete Baufläche, mindestens zwei mögliche Felder und 12 m Abstand zu sichtbaren feindlichen Soldaten. Sie bevorzugt Standorte mit acht Feldplätzen. Alle 60 Ticks ändert sich die Suchreihenfolge. Die KI verteilt bis zu acht Feldmitten auf einem Kreis mit 12,5 m Radius um den Speicher. Zwischen Speicher und Feld bleiben 2,50 m Weg, zwischen benachbarten Feldern mindestens 1,56 m. Version 4 und 5 behalten die Suchradien 12, 14,5, 16 und 10 m und den Feldabstand von 8,85 m zum Speicherzentrum. Die Grenze von drei Feldarbeitern gilt weiterhin.

Nach dem Kernel-Build prüft `node tools/verify-fields.mjs` für #314 insgesamt 4.068 Entscheidungen beider Profile gegen `d5e9cf5`. Der Test vergleicht auch die Koordinaten und prüft jeden vorgeschlagenen Bau unabhängig mit den Platzierungsregeln für Spieler. Er deckt unter anderem volle und unfertige Speicher, blockierte Flächen, eigene und fremde Fußgänger sowie sichtbare und erinnerte Gegner ab.

Die KI besetzt zuerst ein vorhandenes freies Feld. Sie plant dafür die halbe Arbeiterschaft ein, abgerundet auf mindestens einen und höchstens drei Bürger. Bürger auf dem Rückweg belegen ihr Feld weiterhin. Bei der Auswahl haben freie Bürger Vorrang, dann Beerensammler aus der Umgebung und zuletzt andere Sammler. Die KI wartet bei einem neuen Sammelauftrag bis zur ersten Lieferung und teilt beladene Bürger nicht um.

Für #311 stimmten 2.844 Entscheidungen einschließlich Koordinaten mit `06748a1` überein. Verglichen wurden beide Profile auf Fluss, Ebene und zwei Inselkartentypen sowie Grenzwerte für Holz, Beeren, Reichweite und Besetzung.

Mit `EARTH_FARM_TEST=1` legt der [Browsertest](../tests/workforce-live.mjs) auf einem separaten Docker-Testserver pro Profil einen neuen Spielstand mit fast leeren Beerensträuchern an. Bei dieser Startlage beginnt die KI den Speicher in Schritt 0 und das erste Feld in Schritt 70. Dessen Erbauer erntet automatisch. Der Test prüft die tatsächliche Zunahme des Nahrungsvorrats bei Abgabe, die freien Koordinaten und den Replay-Prüfwert nach 200 Schritten.

## Kaufplanung

Nach Bau- und Flottenaufträgen übergibt der Server dem [Rust-Kern](../crates/earth-sim/src/purchases.rs) das verbleibende Budget, die Angebote der eigenen Gebäude und die Kampfbewertung gegen den nächsten sichtbaren feindlichen Soldaten. Die Reihenfolge gilt für einen Entscheidungsschritt. Im Frieden zahlt zuerst das Stadtzentrum. Bei einem Angriff erhalten Stall und Kasernen Vorrang, wenn eine fertige Kaserne frei ist und die Truppe unter ihrer Zielgröße liegt.

Das Stadtzentrum prüft Forschung, Krieger oder dessen Aufwertung, den Epochenwechsel und zuletzt einen Bürger. Die erste bezahlbare und zulässige Option belegt den Auftrag. Sobald die Wache wieder stark genug ist, schützt die KI die Rücklagen für den Aufstieg auch bei den folgenden Käufen desselben Schritts. Eine fehlende Holzreserve sperrt keinen Auftrag, der ausschließlich Nahrung und Eisen kostet. Der Server prüft jeden Befehl beim Ausführen erneut. Die Kaufregeln beziehen sich auf die Projekt-KI. Der Laufzeitvergleich mit dem Original steht unter #127 aus.

Für #307 stimmten 15.660 künstliche Spielersichten mit den Befehlen aus `4bc332b` überein. Enthalten waren 4.422 direkte Überfälle, 3.798 Fälle mit belegter Kaserne und 1.974 mit höchstens einem freien Platz. Auch die zwölf vollständigen Messberichte und die längere AoC-Partie bis Schritt 17.227 stimmten überein. Die [Docker-Prüfung](../tests/workforce-live.mjs) trennt Käufe von Lieferungen im selben Schritt. Sie prüft beide Profile auf Schwer.

| Schritt | Aufträge in Reihenfolge | Nahrung | Holz | Gold | Eisen |
|---|---|---:|---:|---:|---:|
| 0 | Kaserne, Forschung, Speerträger | 130 | 325 | 0 | 30 |
| 100 | Aufstieg, Speerträger aus der anderen Kaserne | 1.030 | 0 | 500 | 530 |

### Freie Bevölkerungsplätze

Bei einem freien Platz und zwei leeren Kasernen plant die KI genau einen Phalanx-Soldaten. Früher versuchte sie beide Aufträge, der Server wies den zweiten zurück. Das dafür eingeplante Material fehlte der KI dann für andere Entscheidungen.

Seit #308 zieht die KI vorhandene Warteschlangen, Passagiere und die im selben Schritt geplanten Transporte ab. Der Rust-Kern reserviert Plätze und Rohstoffe zusammen. Ein Reiter benötigt zwei Plätze, Bürger, Helden und Infanteristen je einen. Aufwertungen erhalten den bisherigen Platzbedarf. Die anschließende Arbeitsverteilung nutzt denselben Restbestand an Plätzen. Die Serverprüfung bleibt unverändert. Laufende Partien verwenden nach dem Update die verbesserte KI für neue Entscheidungen. Bereits gespeicherte Befehle werden beim Abspielen unverändert ausgeführt.

- [40 Grenzfälle](../tests/bot-population.test.js) prüfen beide Profile mit null bis drei freien Plätzen, belegten Warteschlangen, Aufwertungen und Wiederholungen.
- `node tools/verify-purchases.mjs` prüft nach dem Kernel-Build bei 15.660 Spielersichten die Platzgrenze und die Befehlsfolgen. Gegenüber #307 änderten sich 250 Pläne in EE und 252 in AoC. In allen 502 Fällen hatte die frühere KI mehr Plätze verplant als verfügbar waren.
- Die zwölf Vergleichsberichte blieben bytegleich. Die längere Gegenprobe auf Leicht in AoC endete erneut bei Schritt 17.227 mit identischer Befehls- und Replay-Prüfsumme.

## Truppenaufteilung und Zielwahl

Der [Rust-Kern](../crates/earth-sim/src/deployment.rs) bestimmt den Zeitpunkt der Angriffswelle, die Gruppeneinteilung und das Angriffsziel. Bei einer Bedrohung bis einschließlich 17 Meter um das Stadtzentrum verteidigt auf Leicht die ganze Truppe. Auf Schwer teilt sich eine Armee ab vier Soldaten, wenn sie gleichzeitig Ziele innerhalb und außerhalb dieses Radius sieht. Die nächstgelegenen Soldaten verteidigen. Die KI schickt einen Verteidiger mehr als die Zahl der nahen Ziele, höchstens aber die Hälfte der Armee. Bei ungerader Truppengröße rundet sie ab.

Bei der gemeinsamen Zielwahl bevorzugt die Gruppe Soldaten, Priester und Propheten vor Bürgern und Produktionsgebäuden. Bei gleicher Priorität entscheidet die Entfernung zum ersten Gruppenmitglied, bei gleicher Entfernung die Reihenfolge der Spielersicht. Erinnerte Gebäude können ein Marschziel sein. Ein Angriff erfordert Sichtkontakt. Der Server übersetzt die vom Rust-Kern gewählten Erkundungspunkte in reguläre Marschbefehle. Die besonderen Regeln für Landungen und den Rückzug zum Strand bleiben bestehen.

Für #306 prüft `node tools/verify-deployment.mjs` nach dem WASM-Build die Befehlsfolgen aus `677c1ef`. Beide Profile, beide Startplätze, drei Stufen, zwölf Situationen, sechs Gruppengrößen und 14 Zeitpunkte ergeben 12.096 Entscheidungen. Alle stimmten überein, darunter 392 mit getrennten Angriffen. Der [Integrationstest](../tests/deployment.test.js) prüft zusätzlich die Zuordnung aller Zieltypen und die stabile Gruppierung von 4.096 Einheiten. Das ist kein Bildratentest.

Die [zwölf Partieberichte](arbeitsverteilung-rust.md#quellenwahl-und-minenplätze) blieben bytegleich. Die längere Gegenprobe auf Leicht in AoC endete erneut in Schritt 17.227. Im [Docker-Browsertest](../tests/workforce-live.mjs) auf Schwer rückten in beiden Profilen bei Schritt 300 acht Soldaten vor und griffen bei Schritt 340 ein sichtbares Ziel an. Die Replays reproduzierten den Spielstand bei Schritt 400.

Die [Inseltests](../tests/island-ai.test.js) prüfen beide Profile auf kleinen und großen Inseln mit Startwert 42. Ein zunächst unsichtbarer Phalanx-Soldat beeinflusst die Ausbildung nicht. Sobald er die Stadt sichtbar bedroht, bestellt die KI einen Barbaren und befiehlt die Verteidigung. Drei Bürger sammeln weiter, ein vierter baut den Hafen. Weitere Fälle prüfen einen Rückzug zum Strand bei Unterzahl und schwerer Verwundung sowie das Laden eines Spielstands während der Überfahrt.

### Erkundung im Kriegsnebel

Fehlt ein bekanntes Marschziel, prüft die [Erkundungslogik](../crates/earth-sim/src/terrain/scouting.rs) zuerst die gegenüberliegende Position der eigenen Basis. Sie erhält die Sichtmaske des Spielers, die eigene Ausgangsposition und die Position der führenden Einheit. Sie liest keine gegnerischen Startplätze oder verborgenen Einheiten aus.

Auf Fluss und Ebene wählt die KI danach den nächstgelegenen unbekannten Suchpunkt. Auf der Flusskarte überspringt sie die Mittellinie. Auf generierten Karten sucht sie in 16 Richtungen in Schritten von elf Metern und prüft den direkten Landweg. Fehlt ein erreichbares unbekanntes Ziel, darf eine zur Patrouille eingeteilte Gruppe bereits erkundetes Gelände erneut absuchen. Eine zurückgelassene Wache wartet dagegen auf Abholung. Die Suchpunkte schränken die freie Gebäudeplatzierung nicht ein.

Beim Port #312 stimmten 17.600 Zielabfragen mit `a060316` überein, einschließlich 8.245 Entscheidungen ohne Marschziel. Der [Regressionstest](../tests/scouting.test.js) wechselt zwischen Räumen und Sichtmasken. Er prüft auch, dass eine unvollständige Sichtmaske zurückgewiesen wird, bevor Daten eines anderen Spielers einfließen können.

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

Der [Messbericht](bench/ki-stufen.json) enthält Baufolgen, Arbeitsaufträge, Epochen, Vorräte und Prüfsummen. Platznummern im JSON beginnen bei null. Der Browsertest prüft getrennte lokale Einstellungen, Sprachwechsel, Wiederverbindung und die tatsächliche Stufe im Teamraum. Den aktuellen Stand beschreibt die [Abnahme der strategischen KI](#abnahme-der-strategischen-ki).

## Bauplanung mit Zivilisationsboni

Die KI verwendet für Kaserne, Siedlung, Kornspeicher, Feld und Hafen die Preise des eigenen Spielers. Mit 15 % Rabatt kostet eine Kaserne 191 Holz und eine Siedlung 85 Holz. Vor dem Kornspeicher reserviert die KI auch das Holz für ein Feld, insgesamt 106 + 43 Holz.

Im Entwurfsformat 18 prüft die Insel-KI vor der küstennahen Erweiterung die Reserve für zwei Kasernen, Kornspeicher, Feld, Hafen und zwei Transportboote. Bei modernen Transportbooten benötigt sie mit beiden Preisboni 1.080 Holz, mit Gebäuderabatt allein 1.180 Holz und mit dem reinen Bauzeitbonus 1.300 Holz. Ältere Formate behalten für reproduzierbare Replays ihre frühere Schwelle von 1.000 Holz.

## Überfahrten in Inselduellen

Auf generierten großen und kleinen Inseln mit zwei Plätzen plant der [Rust-Kern](../crates/earth-sim/src/terrain/expedition.rs) eine Überfahrt. Ausgangspunkt ist die eigene Stadt. Die KI erkundet in Richtung der gegenüberliegenden Seite und nutzt die öffentliche Geländeform, die der Client ebenfalls kennt. Sie liest keine gegnerischen Startpositionen. Für den Hafen prüft sie bis zu acht seitliche Versätze und verwirft sichtbare Hindernisse. Die [Befehle](../src/expedition.js) werden aus der Spielersicht erzeugt und durchlaufen Sicht-, Kosten-, Weg- und Belegungsprüfung des Hosts. Erst angenommene Eingaben gelangen ins Replay.

Ein freier Bürger baut den Hafen, sobald die Epoche und die Holzvorräte es erlauben. Die übrigen Bürger arbeiten nach der [Bedarfsplanung](arbeitsverteilung.md). Ein Soldat bleibt zur Verteidigung zurück. Bei einem Angriff auf der Heimatinsel unterbleibt das Einschiffen. Sonst sammeln sich bis zu vier Soldaten neben dem Hafen. Das Boot wartet auf die Gruppe und kann bei blockierten Nachzüglern alle zwölf Sekunden mit einer Teilgruppe ablegen. Nach der Landung kehrt es zur nächsten Fahrt zurück. Für eingeschiffte Truppen gelten dieselben Zielgrößen wie an Land.

Bei Sichtkontakt bewertet die KI bezahlbare Kaserneneinheiten nach Schaden pro Angriffsintervall und der Zahl überlebbarer Gegentreffer. Grundlage sind die öffentlichen Einheitenwerte des beobachteten Typs. Bei Unterzahl ziehen sich Angreifer mit höchstens einem Viertel ihrer Lebenspunkte zum Strand zurück. Entfernung, vorhandene Deckung, Moral, gegnerische Forschung und spätere Abholung Verwundeter sind im Vergleich unberücksichtigt. Die Schwellen, das Erkundungsziel und der Vorrang des Hafens sind eigene Annahmen. Es fehlen Originalmessungen zum Inselspiel. Für mehr als zwei Plätze, ältere Stände ohne Transport und andere Kartentypen bleibt die bisherige Landstrategie aktiv.

### Zwölf Duelle vom 29.12.2026

[Vorher](bench/islands-before.jsonl) mit der KI aus `6f1a599` und [nachher](bench/islands-after.jsonl) mit identischem WASM, je zwei Computergegner derselben Stufe, Seed 42, 128 m, Epoche 3, Flussvorräte. Das [Messprogramm](../tools/island-duels.mjs) prüft in jedem Lauf die Wiederholung einschließlich Zwischenprüfsummen und Endzustand. Die Protokolle enthalten pro Platz Bauaufträge, erreichte Epochen, Ladungen, Landungen, Angriffsbeginn, Vorräte und die längste Pause zwischen strategischen Befehlen. Alle Zeiten in den Dateien sind Schritte zu 100 ms.

| Inseln | Stufe | Erste Landung in s | Erster Angriff in s | Epoche 4 in s | Siedlungsauftrag in s |
| --- | --- | ---: | ---: | ---: | ---: |
| Groß | Leicht | 118 / 111 | 112 / 112 | 54 / 54 | 31 / 34 |
| Groß | Mittel | 82 / 81 | 82 / 82 | 54 / 54 | 31 / 34 |
| Groß | Schwer | 51 / 51 | 52 / 51 | 65 / 67 | 42 / 47 |
| Klein | Leicht | 113 / 113 | 114 / 113 | 52 / 53 | – |
| Klein | Mittel | 83 / 85 | 84 / 83 | 52 / 53 | – |
| Klein | Schwer | 54 / 53 | 54 / 54 | 63 / 63 | – |

Links steht jeweils Platz 1, rechts Platz 2. Die Tabellenwerte waren in EE und AoC gleich. Ein Angriff kann bereits beim Abwehren der ersten Landung erfolgen. Vorher begann die KI mit einer Kaserne und erteilte auf keiner der beiden Karten einen Angriffsbefehl. Jetzt baut sie zuerst den Hafen. Alle 24 Seiten setzten beim ersten Mal vier Soldaten über. Bei 306 Landungen insgesamt gab es in den zwölf Duellen keine vom Befehlsprüfer abgewiesenen Eingaben.

Die längste Pause pro Platz sank im Median von 318 auf 20 Spielsekunden. Als Aktivität zählen hier neue Bauvorhaben, Ausbildung, Forschung, Aufstieg, Verbesserung, Einschiffen, Landen oder Angreifen. Laufen und Sammeln können während einer solchen Pause weitergehen. Im schweren EE-Duell auf großen Inseln gewann Platz 1 nach 202,1 s. Elf Partien hatten nach 600 s noch keinen Sieger. Wiederkehrende Landungen können sich also lange gegenseitig aufreiben.

Der Ausbau verlangsamt sich. Auf kleinen Inseln gab keine Seite einen Siedlungsauftrag. Insgesamt erreichten 7 statt 18 von 24 Seiten Epoche 5 innerhalb der Messzeit. Die Medianvorräte am Ende änderten sich bei Nahrung von 3.015 auf 435, bei Holz von 4.502,5 auf 3.380, bei Gold von 635 auf 630 und bei Eisen von 800 auf 770. Stein blieb bei 200. Besonders Holz bleibt häufig ungenutzt. Das kurze Siegerduell ist in diesen Werten enthalten.

```sh
npm run build:kernel
node --test tests/island-ai.test.js
node tools/island-duels.mjs
docker compose up -d --wait --build
node tests/island-ai.mjs
```

Der Chromium-Test mit Vulkan spielt auf beiden Inselsorten gegen Schwer bei doppelter Geschwindigkeit. Er prüft die Ankunft und den Schutz der gegnerischen Ladung. Auf großen Inseln bleibt das Boot bei diesem Start außerhalb der Sichtweite. Die Soldaten erscheinen an Land. Die Simulationstests laden während der Überfahrt neu und vergleichen alle nachfolgenden Befehle und beide Endzustände.

## Küstenziele und Langzeittest

Inselstrategie ab #186. Die KI wählt an Land zuerst sichtbare Landziele. Sie prüft bei jedem Soldaten einzeln, ob er ein sichtbares Boot vom eigenen Standort aus treffen kann. Der Rust-Kern vergleicht die Entfernung mit Waffenreichweite und Zielradius. Die Wache kann schießen, während die übrigen Soldaten zum Einschiffen bereitbleiben. Ein Boot allein unterbricht das Einschiffen nicht. Befehle laufen durch die normale Sicht- und Befehlsprüfung. Ein Replay spielt die damals bestätigten Befehle ab.

Beim schweren EE-Duell auf kleinen Inseln erhielten zuvor 13 Speerträger immer wieder den Angriffsbefehl für Transportboot 56, obwohl sie das Wasser nicht betreten konnten. Die gegnerische Stadt hatte bei Takt 18000 weiterhin alle 4000 TP. Mit der neuen Zielwahl gewinnt die erste Seite bei Takt 2267.

| Messlauf | Sieger ermittelt | Angriffsaufträge auf Boote | Soldaten außerhalb der Reichweite |
| --- | ---: | ---: | ---: |
| [59c3c92 bis 6000 Takte](bench/island-targets-before.jsonl) | 0/12 | 1964 | 16402 |
| [Neue Zielwahl bis 6000 Takte](bench/island-targets-after.jsonl) | 1/12 | 0 | 0 |
| [Neue Zielwahl bis 18000 Takte](bench/island-targets-long.jsonl) | 7/12 | 0 | 0 |

Jeder Lauf enthält je zwei Computergegner gleicher Schwierigkeit, beide Profile, alle drei Stufen und beide Inselsorten mit Startwert 42, Kartengröße 0 und Epoche 3. Ein Soldat wird je Auftrag erneut gezählt. Der Vergleich verwendet dieselbe WASM-Datei und dieselben Messfelder. Für die Ausgangsversion wurde die vorhandene Reichweitenfunktion zum Messen exportiert. Bei den zwölf Testaufstellungen kamen keine Boote in eine geeignete Schussposition. Der [Einzeltest](../tests/island-ai.test.js) prüft den Schuss eines Bogenschützen neben einem Speerträger sowie ungeeignete Waffen und erinnerte Kontakte.

Alle sechs Langpartien auf großen Inseln endeten mit einem Sieger. Auf kleinen Inseln blieben fünf Duelle nach 30 Spielminuten offen. Die Parteien landeten weiter Truppen, erreichten aber keine Schäden am Stadtzentrum. Die Messung gilt nur für diesen Startwert. Die Prüfsumme jeder Partie wurde aus der Wiederholung rekonstruiert.

```sh
npm run build:kernel
node tools/island-duels.mjs
ISLAND_TICKS=18000 node tools/island-duels.mjs
```

## Verstärkung und Rücktransport

Bei der bisherigen Strategie trafen auf kleinen Inseln im mittleren EE-Duell vier Angreifer auf sechs Verteidiger. Der Hafen bildet jetzt bei mindestens sechs verfügbaren Soldaten einschließlich Passagieren ein zweites Transportboot aus. Der Rust-Kern bemisst die Gruppen nach der freien Truppenstärke. Ein Soldat bleibt als Wache zurück. Ein Angriff auf die eigene Insel unterbricht das Einschiffen. Beide Boote reservieren ihre Landeplätze in einer gemeinsamen Kopie der gefilterten Sicht, damit sie im selben Takt keine Plätze doppelt vergeben.

Nach Verlust der Stadt kann ein verbliebener Stützpunkt die Truppen zurückholen. Die KI sucht gegenüber der eigenen Siedlung oder Kaserne nach einem Abholufer. Geht auch dieser Stützpunkt verloren, prüfen beladene Boote zwei Ringe möglicher Landepunkte in 3,5 und 5,5 Metern Entfernung. Die üblichen Gelände- und Belegungsregeln entscheiden über die Landung. Gestrandete Gruppen bekämpfen lokale Kontakte und erkunden erreichbares Land. Das Verfahren verwendet weder gegnerische Startpositionen noch verborgene Einheiten.

### Vergleich für #193

Je 18.000 Takte als Obergrenze, zwei Computer, Kartengröße 0, Epoche 3 und normale Flussvorräte. Die Tabelle zeigt den Siegzeitpunkt in Takten für die kleinen Inseln. Offen bedeutet, dass es nach 30 Spielminuten noch keinen Sieger gab.

| Profil und Stufe | Vorher 42 | Flotte 42 | Flotte 73 |
|---|---:|---:|---:|
| EE leicht | offen | 3650 | 5399 |
| EE mittel | offen | 2434 | 2448 |
| EE schwer | 2267 | 2259 | 2736 |
| AoC leicht | offen | 4386 | offen |
| AoC mittel | offen | 2434 | 2448 |
| AoC schwer | offen | 2742 | 2029 |

Bei Startwert 42 blieben die Endprüfsummen auf großen Inseln in allen sechs Partien identisch. Bei 73 bleibt auf großen Inseln AoC schwer ohne Stadtschaden. Im offenen AoC-Duell auf kleinen Inseln fehlen beiden Seiten nach der Zerstörung ihrer Städte feste Stützpunkte. Die Truppen bleiben auf getrennten Inseln (#196). Insgesamt endeten 22 von 24 Partien. Keine abgewiesenen Befehle, keine Fernverfolgung von Booten und keine Abweichung der Endprüfsumme beim Replay.

[Ausgangsläufe](bench/island-targets-long.jsonl) · [42](bench/island-fleet-42.jsonl) · [73](bench/island-fleet-73.jsonl)

```sh
npm run build:kernel
ISLAND_TICKS=18000 ISLAND_SEED=42 node tools/island-duels.mjs
ISLAND_TICKS=18000 ISLAND_SEED=73 node tools/island-duels.mjs
```

## Sammelpunkte und gemeinsame Abfahrt

Ab [Transportversion 6](ernte.md#transportboote-auf-zufallskarten) prüft die Insel-KI die Ausfahrt und den Rückweg mit dem größeren Rumpf. Die Fähre kann am eigenen Anleger über die Hafenausfahrt laden. Ist die bisherige Landelinie belegt, sucht Rust weitere trockene Positionen auf demselben Strand. In den Docker-Browserpartien mit Startwert 42 wurde die erste Landung in EE auf großen Inseln in Takt 512 und in AoC auf kleinen Inseln in Takt 552 sichtbar.

Die [Inseltests](../tests/island-ai.test.js) vergleichen vollständige Partien und Replays. Das mittlere EE-Duell auf großen Inseln mit Startwert 17 endete unter Version 6 in Takt 18.739. Der Test lässt dafür 20.000 Takte zu und prüft Version 5 separat mit der bisherigen Grenze von 18.000. Zwei ältere Tests für eine Rettungsfahrt und einen Angriff auf eine Barrikade fixieren Version 5, um ihre aufgezeichnete Ausgangslage vor Einführung der Salven zu erhalten.

Seit #315 verteilt der [Rust-Kern](../crates/earth-sim/src/terrain/fleet.rs) verfügbare Einheiten auf die Fähren. Er hält die Wache zurück und koordiniert Sammelbefehle, Einschiffung, Konvois, Rückfahrten und die Abholung des letzten Soldaten. Die Landung prüft der Server in Befehlsreihenfolge auf einer Kopie der gefilterten Sicht. So reservieren zwei Fähren getrennte Plätze am selben Strand.

Im Vergleich mit `3f667f2` stimmten 9.672 Situationen beider Profile auf kleinen und großen Inseln überein, darunter 3.672 mit mehreren Fähren. Die [Inseltests](../tests/island-ai.test.js) prüfen auch den Verlust des letzten Außenpostens und das Laden während der Überfahrt.

Nach dem Verlust von Stadt, Siedlung und Kaserne kann ein ruhender Soldat zum Sammelpunkt werden (#196). Die KI wählt die niedrigste eigene Soldaten-ID. Rust prüft, ob mindestens ein zweiter Soldat auf derselben Kartenseite steht oder noch eine Ladung unterwegs ist. Der Posten bleibt beim Einschiffen zurück. Bewegt er sich, berechnet der Rust-Kern die Küstenroute neu. Die Entscheidung verwendet ausschließlich die gefilterte Sicht und benötigt keinen neuen Spielstandseintrag.

Auf kleinen Inseln bestellt die KI ab zwölf Soldaten das zweite Boot. Damit reicht die Truppenstärke rechnerisch für zwei volle Ladungen und vier Verteidiger. Ab Epoche 5 genügen sechs Soldaten, sofern nach dem Kauf genug Holz für den Wiederaufbau des Hafens und beider Boote übrig bleibt. Aktuell müssen vor dem Kauf mindestens 475 Holz verfügbar sein. Ab Epoche 5 wartet ein beladenes Boot am Hafen bei ausreichender Reserve auf ein zweites leeres Boot. Beim nächsten durch 300 teilbaren Takt oder bei einem erkannten Landangriff entfällt die Wartezeit (#197).

Das sind eigene KI-Entscheidungen. Derzeit fehlen Vergleichsdaten für die Flottenplanung der Gold Edition. Die Einteilung in zwei Kartenseiten ist auf Inselduelle beschränkt. Der Rust-Kern berechnet die Routen, Schwellen und Abfahrtsregeln. JavaScript bereitet die Spieleransicht auf, gruppiert Soldaten und erzeugt die Befehle.

### Messergebnisse

Je zwei Computer derselben Stufe auf 128-m-Karten mit Start in Epoche 3. Die Zahlen sind Takte bis zum Sieg, bei zehn Takten pro Spielsekunde. Die Messdateien enthalten pro Seite die Baufolge, die Epochenwechsel, den ersten Angriff, die Überfahrten und die Endvorräte.

| Inseln | Profil | Stufe | [42](bench/island-convoy-42.jsonl) | [73](bench/island-convoy-73.jsonl) | [137](bench/island-convoy-137.jsonl) |
|---|---|---|---:|---:|---:|
| Groß | EE | Leicht | 3650 | 6180 | 5387 |
| Groß | EE | Mittel | 2434 | 2448 | 3252 |
| Groß | EE | Schwer | 2259 | 2736 | 2593 |
| Groß | AoC | Leicht | 4386 | 8370 | 4051 |
| Groß | AoC | Mittel | 2434 | 2448 | 3252 |
| Groß | AoC | Schwer | 2742 | 2029 | 2111 |
| Klein | EE | Leicht | 7597 | 7216 | 14618 |
| Klein | EE | Mittel | 8185 | 5866 | 21994 |
| Klein | EE | Schwer | 3811 | 4292 | 3085 |
| Klein | AoC | Leicht | 10072 | 8863 | 16686 |
| Klein | AoC | Mittel | 8185 | 5866 | 21994 |
| Klein | AoC | Schwer | 3192 | 4106 | 6045 |

34 von 36 Duellen endeten innerhalb von 30 Spielminuten. Für Startwert 137 wurde die Beobachtung auf bis zu 60 Minuten verlängert. Beide mittleren Partien auf kleinen Inseln endeten nach 36 Minuten und 39,4 Sekunden. Alle Endprüfsummen stimmten beim Replay überein. Kein Befehl wurde abgewiesen. Keine Einheit erhielt einen Angriff auf ein Boot außerhalb ihrer Reichweite.

Pro Seite beträgt der Median der längsten Pause zwischen strategischen Befehlen 84 Sekunden auf großen und 51,8 Sekunden auf kleinen Inseln. Die Maxima liegen bei 424 und 213,2 Sekunden. Laufende Bewegungen, Verteidigung und Lieferungen können in solche Pausen fallen. Auf großen Inseln gaben alle 36 Seiten einen Siedlungsauftrag, auf kleinen keine. Auf kleinen Inseln blieben im Median 4.154 Holz und nur 28 Nahrung übrig. Die Arbeiterverteilung und Standortsuche bleiben unter #200 offen.

```sh
npm run build:kernel
ISLAND_TICKS=18000 ISLAND_SEED=42 node tools/island-duels.mjs
ISLAND_TICKS=18000 ISLAND_SEED=73 node tools/island-duels.mjs
ISLAND_TICKS=36000 ISLAND_SEED=137 node tools/island-duels.mjs
```

## Feldbau auf engen Inseln

Auf der kleinen Insel mit Startwert 42 verdrängt die zweite Kaserne mögliche Lagerstandorte. Beim Rückgang der Beeren findet die bisherige Suche zeitweise nur Speicherplätze mit jeweils einem Feld. Für zwei Felder reicht der Platz dort nicht. Nach der letzten Ernte fällen dann zeitweise alle sechs Bürger Holz.

Die KI prüft zuerst die bisherigen zwölf Positionen. Auf generierten Karten liefert der Rust-Kern bei Bedarf bis zu 160 weitere freie Koordinaten auf fünf Radien. Für diese Plätze verlangt die KI sichtbaren, bebaubaren Boden, eine Landverbindung zur Stadt und mindestens zwölf Meter Abstand zu sichtbaren feindlichen Soldaten. Die Maske der zwölf möglichen Feldpositionen geht zurück an Rust. Dort werden bis zu drei untereinander verträgliche Flächen gewählt. Ein neuer Speicher braucht mindestens zwei und genug Holz für den Speicher und das erste Feld. Spieler platzieren Gebäude weiterhin frei.

### Vergleich mit dem Konvoiversuch

Je 18 Duelle auf großen und kleinen Inseln mit zwei Profilen, drei Schwierigkeiten und drei Startwerten. Alle 36 Wiederholungen ergeben dieselbe Prüfsumme wie die zugehörige Partie. Kein Befehl wurde abgewiesen. Die Tabelle zeigt Mediane der 36 Spielerplätze auf kleinen Inseln, für die Dauer den Median der 18 Partien. Eine Lieferung zählt nach dem Abladen. Die Fracht enthält keine Lagerboni. Für die Rate teilen wir die Fracht jedes Platzes durch die Dauer seiner Partie in Spielminuten.

| Messwert | Vorher | Mit Standortsuche |
| --- | ---: | ---: |
| Plätze mit Feldbau | 15 | 33 |
| Plätze mit zusätzlicher Siedlung | 0 | 0 |
| Plätze in Epoche 5 oder höher | 9 | 26 |
| Nahrungsfracht je Spielminute | 255,7 | 358,3 |
| Holzfracht je Spielminute | 232,4 | 144,9 |
| Eisenfracht je Spielminute | 244,1 | 269,2 |
| Goldfracht je Spielminute | 51,1 | 35,1 |
| Nahrung am Ende | 28 | 402,5 |
| Holz am Ende | 4.154 | 4.797 |
| Spielzeit in Ticks bei 10 Hz | 7.406,5 | 20.622 |

Auf großen Inseln bleiben alle Sieger und Endzeiten gleich. In AoC, leicht, Startwert 137 beginnt eine Seite den Speicher 380 Ticks früher. Dort ändert sich die Prüfsumme. Die anderen 17 Endzustände bleiben identisch.

Über beide Inseltypen hinweg enden 23 statt 34 Partien in 30 Spielminuten. Alle enden bis Tick 30.444. Eine zusätzliche Suche für Kasernen zusammen mit einer anderen Bedarfsrechnung für eingeschiffte Truppen ließ drei Partien nach 36.000 Ticks offen. Eine erst bei höchstens 150 Nahrung erweiterte Suche erreichte 29 Siege innerhalb von 30 Minuten, aber nur 28 Plätze mit Feldbau auf kleinen Inseln. Wir priorisieren die verlässlichere Versorgung. Die Lager an Minen und der Holzüberhang bleiben unter #200 offen, die längeren Partien unter #207.

Die [Lieferungen des Ausgangsstands](bench/island-deliveries-before.jsonl) sind über das Feld `hash` mit den früheren Konvoidaten verknüpft. Das Messwerkzeug lief dafür mit der Spiellogik aus `45b1160`. Neue Daten für [42](bench/island-economy-42.jsonl), [73](bench/island-economy-73.jsonl) und [137](bench/island-economy-137.jsonl) lassen sich so reproduzieren.

```sh
npm run build:kernel
for seed in 42 73 137; do
  ISLAND_TICKS=36000 ISLAND_SEED=$seed node tools/island-duels.mjs > "build/island-economy-$seed.jsonl"
  cmp "build/island-economy-$seed.jsonl" "docs/bench/island-economy-$seed.jsonl"
done
```

## Landungen und Verstärkung

In den 13 bisherigen Duellen über 30 Spielminuten starben 3.014 von 4.089 gelandeten Soldaten innerhalb von 20 Sekunden. Bei 1.049 von 1.307 Entladungen standen auf der gegnerischen Kartenhälfte mindestens so viele Verteidiger wie Passagiere der jeweiligen Fähre. Eine gemeinsame Abfahrt allein ließ in einem Versuch eine Partie selbst nach einer Stunde offen.

Der Rust-Kern erlaubt nun ab Tick 3.000 auch in der Bronzezeit die niedrigere Mannschaftsschwelle für die zweite Fähre. Die KI muss nach dem Kauf weiterhin Hafen und beide Boote ersetzen können. Das erste Boot kann im Hafen auf Verstärkung warten, spätestens zur nächsten halben Spielminute darf es auslaufen. Ein laufender Angriff hebt die Wartepflicht auf.

Auf kleinen Inseln bewertet die angelandete Gruppe nach fünf Spielminuten mehrere sichtbare Kämpfer gemeinsam. Für jedes Ziel zählt die mittlere Entfernung aller angreifenden Einheiten zuzüglich bis zu vier Metern entsprechend dem Anteil verbleibender Trefferpunkte. Ein bereits angegriffenes Ziel erhält einen Meter Abzug. Der großste Wert gewinnt, bei Gleichstand die großere ID. Verwundete auf dem Rückzug bleiben aus der Gruppe. Die Werte sind eine KI-Entscheidung des Projekts. Schaden, Nachschub und Sichtregeln bleiben unverändert.

### Messung über 72 Kartenkonfigurationen

[Vergleichsdaten je Partie](bench/island-waves.jsonl) mit dem Ausgangsstand 81b0800. Die ersten drei Startwerte dienten der Entwicklung, drei weitere der unabhängigen Kontrolle. Je Startwert liefen zwei Kartentypen, zwei Profile und drei Schwierigkeiten bei 10 Hz. Alle 144 Läufe hatten übereinstimmende Replay-Prüfsummen und keine abgewiesenen Befehle. Die 36 großen Inselpartien blieben jeweils identisch.

| Messwert für kleine Inseln mit 42, 73 und 137 | Vorher | Jetzt |
| --- | ---: | ---: |
| Siege von Platz 0 / Platz 1 | 8 / 10 | 9 / 9 |
| Spieldauer im Median, Ticks | 20.622 | 13.008,5 |
| Längste Partie, Ticks | 30.444 | 35.843 |
| Gelandete Soldaten | 4.333 | 3.391 |
| Davon innerhalb von 200 Ticks gefallen | 3.189 | 2.413 |
| Entladungen mit mindestens gleich vielen Verteidigern | 1.096 / 1.380 | 894 / 1.168 |
| Längste Pause zwischen Landungen im Median, Sekunden | 85,5 | 85 |
| Längste Pause zwischen strategischen Befehlen im Median, Sekunden | 72,35 | 43,85 |
| Fracht je Minute für Nahrung / Holz / Eisen / Gold | 358,3 / 144,9 / 269,2 / 35,1 | 373,7 / 167,6 / 279,0 / 31,6 |

Die Pausen und Frachtraten sind Mediane über Spielerplätze. Das Messwerkzeug zählt jede Fähre getrennt und prüft Todesfälle nur bis zum Ende der Partie. Die Verteidigerzahl umfasst die ganze gegnerische Kartenhälfte ohne Passagiere. Nur das Messwerkzeug kennt diesen Wert.

Auf beiden Inseltypen zusammen endeten mit 42, 73 und 137 nun 33 statt 23 von 36 Spielen innerhalb von 30 Minuten. Mit 17, 89 und 211 waren es 27 statt 15. Dort blieben nach einer Stunde noch sieben statt zehn Spiele offen. Sechs davon betreffen große Inseln (#210). Das siebte, EE schwer auf der kleinen Insel mit 89, endete bei verlängerter Messung erst nach 64.702 Ticks. Auch AoC schwer mit 137 dauerte länger als zuvor (#211).

```sh
npm run build:kernel
mkdir -p build
for seed in 42 73 137 17 89 211; do
  ISLAND_TICKS=36000 ISLAND_SEED=$seed node tools/island-duels.mjs > "build/waves-$seed.jsonl"
done
```

## Letzte Überfahrt und späte Angriffe

Die Bezeichnungen folgen dem [Kartenmenü](../web/map-labels.js) und dem [Rust-Generator](../crates/earth-sim/src/terrain.rs). Typ 4 bezeichnet **Große Inseln** mit kürzerer Überfahrt, Typ 5 **Kleine Inseln** mit längerer Überfahrt. Frühere Berichte ab #196 hatten die Namen vertauscht. Die Messdaten behalten ihre ursprünglichen Kennungen.

Auf großen Inseln mit Startwert 17 blieb nach Verlust beider Städte je ein Soldat auf getrennten Inseln zurück. Die KI reservierte den letzten Mann als Wache, obwohl es keinen Stützpunkt mehr gab. Auf 89 blockierte dieselbe Regel die Rückkehr zur verbliebenen gegnerischen Siedlung. Die KI kann nun eine leere Fähre und einen ruhenden Soldaten zu einem gemeinsamen Ufer schicken. Sie unterbricht hierfür kein lokales Gefecht. Die Plätze wechseln sich alle zwei Spielminuten beim Beginn der Suche ab, damit beide Seiten nicht gleichzeitig die Inseln tauschen. Nach dem Einschiffen reicht der gespeicherte Landpunkt des Passagiers, um das Zielufer zu bestimmen.

Auf 211 kamen durchgehend Verstärkungen an. Beide Seiten ersetzten ihre Verluste schneller, als eine Gruppe zur Stadt vordringen konnte. Auf kurzen Überfahrten koordiniert die KI deshalb nach zehn Spielminuten ebenfalls Abfahrten und Zielwahl. Nach zwanzig Minuten darf eine Gruppe mit mindestens zwei Kämpfern Überlegenheit sichtbare Arbeiter angreifen. Bei langen Überfahrten kann dann eine dritte Fähre zwölf Soldaten gemeinsam transportieren. Dafür sind mindestens 14 Soldaten und vor dem Kauf Holz für einen Hafen und vier Fähren nötig. Die KI kennt weder verborgene Ziele noch die gegnerische Produktion. Die Schwellen sind eigene Strategieentscheidungen.

### Ergebnisse für #210 und #211

Der [neue Vergleich](bench/island-recovery.jsonl) verwendet dieselben 72 Konfigurationen und dieselbe Grenze von 36.000 Ticks wie [#207](bench/island-waves.jsonl). Die folgenden Zeilen zeigen die sieben vorher offenen Partien und den zweiten gezielt geprüften Ausreißer auf 137.

| Typ | Startwert | Profil | Stufe | Vorher | Jetzt |
| --- | ---: | --- | --- | ---: | ---: |
| 4 | 17 | EE und AoC | Mittel | offen | 3.091 |
| 4 | 89 | AoC | Leicht | offen | 7.464 |
| 4 | 211 | EE und AoC | Mittel | offen | 22.599 |
| 4 | 211 | AoC | Leicht | offen | 22.385 |
| 5 | 89 | EE | Schwer | offen | 18.298 |
| 5 | 137 | AoC | Schwer | 35.843 | 14.719 |

Alle 72 Partien endeten mit einem Sieger. 64 statt 60 endeten vor Ablauf von 30 Spielminuten. Der längste Lauf dauerte 22.810 Ticks, also 38 Minuten und eine Sekunde. Vier Partien dauerten länger als vorher, alle auf kleinen Inseln. Auf 137 stieg die Dauer auf Mittel in beiden Profilen um 302 Ticks und auf Leicht in AoC um 3.955 Ticks. Auf 89 stieg sie in AoC Leicht um 5.232 Ticks. Es gab keine abgelehnten Befehle. Der zweite Durchlauf erzeugte für alle sechs Startwerte bytegleiche Messdateien. Jede Partie überprüft die Endprüfsumme durch erneutes Abspielen der angenommenen Befehle.

## Minenlager auf kleinen Inseln

Ab Transportrevision 4 kostet das erste Boot 250 Holz. Wenn deshalb alle Bergarbeiter vorübergehend Holz schlagen, hält die KI beim Platzieren der zweiten Kaserne trotzdem den Platz für ein Minenlager frei. Den Bauauftrag erhält erst ein verfügbarer Bergarbeiter. Der [Wirtschaftstest](../tests/bot-economy.test.js) prüft in beiden Profilen die Eisenlieferung nach dem Laden.

Vier [Inselduelle](../tests/island-ai.test.js) mit Transportrevision 4 endeten mit übereinstimmenden Replay-Prüfsummen. Alle starteten in Epoche III auf Kartengröße 0 mit Flussvorräten. Die Stichprobe reicht nicht zur Bewertung des Startplatzvorteils (#218).

| Profil | Kartentyp | Startwert | Schwierigkeit | Siegerplatz | Endtakt |
| --- | ---: | ---: | --- | ---: | ---: |
| AoC | 4 | 42 | leicht | 1 | 8660 |
| EE | 5 | 42 | mittel | 2 | 7949 |
| EE | 5 | 42 | leicht | 1 | 10615 |
| EE | 4 | 17 | mittel | 2 | 6237 |

### Frühere Messungen

Beim Start mit 42 blieben nach dem Hafenbau zwei mögliche Lagerplätze an der Eisenmine. Die zweite Kaserne belegte beide. Die KI sucht jetzt auf kleinen Inseln für eine bereits bearbeitete Mine zuerst nach einem sichtbaren, sicheren Lagerplatz mit Landverbindung. Rust liefert 32 freie Positionen auf einem Kreis mit 4,25 m Radius. Nahe einem Hafen bevorzugt die KI die Außenseite und lässt zwischen Hafen und Lager mindestens 1,4 m frei. Diese Abstände sind Heuristiken der KI. Die freie Platzierung für Spieler bleibt unverändert.

Für die zweite Kaserne prüft die KI bei Bedarf 32 weitere Standorte in 10 m Entfernung zur Stadt. Findet sie keine Alternative, hat die Kaserne Vorrang. Der Bergarbeiter übernimmt den Lagerbau erst mit leeren Händen. Dafür müssen mindestens vier Arbeiter und zwei Kasernen vorhanden sein. Das Holz für die nächste erforderliche Kaserne bleibt reserviert. Sichtbare Gegner im Umkreis von 12 m um Mine oder Bauplatz verhindern das Vorhaben. Ein Kornspeicher kann beim Bau einen Soldaten aus der Reichweite der Fähre verdrängen. Daher prüft die KI die gesamte Gruppe unmittelbar vor dem Einschiffen erneut.

Vergleich mit 23b946e über 36 Duelle auf kleinen Inseln mit 17, 42, 73, 89, 137 und 211, beiden Profilen und drei Schwierigkeiten. Bestände und Lieferungen sind Mediane über die 72 Spielerplätze.

| Messwert | Vorher | Mit Minenlagerplanung |
|---|---:|---:|
| Plätze mit zusätzlicher Siedlung | 12 | 72 |
| Plätze mit Feldbau | 61 | 66 |
| Plätze mit Epoche 5 | 7 | 21 |
| Nahrung am Ende | 66,5 | 76 |
| Holz am Ende | 2.603 | 4.539,5 |
| Nahrung pro Spielminute | 373,8 | 389,2 |
| Holz pro Spielminute | 178,4 | 231,6 |
| Eisen pro Spielminute | 268,7 | 285,0 |
| Median der Siegdauer in Ticks | 11.961 | 12.088,5 |
| Längste Partie in Ticks | 22.810 | 26.594 |
| Siege von Platz 2 | 21 | 31 |

Alle 72 Plätze lieferten mindestens 670 Einheiten Erz oder Stein an die zusätzliche Siedlung. Die Messung zählt nur bestätigte Entladungen mit genau einem Lager in Reichweite, ohne Boni. Bei den ursprünglichen drei Startwerten 42, 73 und 137 sank der Median der Siegdauer von 13.008,5 auf 12.130,5 Ticks. Alle 18 Partien endeten innerhalb von 30 Spielminuten. Über beide Kartentypen blieben es 64 von 72. Die 36 Endprüfsummen auf großen Inseln blieben gleich. Alle Replays stimmten mit dem Endzustand überein.

Der höhere Holzbestand bleibt offen (#200). Auch der häufigere Sieg von Platz 2 erfordert Gegenproben mit gespiegelten Karten (#218). Die Stichprobe allein belegt keinen allgemeinen Vorteil.

Die [Messdatei](bench/island-mines.jsonl) enthält pro Partie die aktuellen Werte und den vorherigen Lauf. Die Felder in `players` und `previousPlayers` enthalten pro Platz in dieser Reihenfolge Nahrung und Holz am Ende, gelieferte Nahrung, Holz und Eisen, Mineralien am zusätzlichen Lager (vorher nicht erfasst), Siedlungsauftrag als 0 oder 1 und Tick des Aufstiegs in Epoche 5. Reproduktion mit dem oben beschriebenen Aufruf von `tools/island-duels.mjs` für alle sechs Startwerte und 36.000 Ticks.

## Holz für den Epochenwechsel

Auf kleinen Inseln blieb die KI oft in Epoche 4, obwohl sie Nahrung und Metalle für den nächsten Aufstieg hatte. Die üblichen Kasernenstandorte waren belegt. Ein Versuch mit einer festen Obergrenze für Holz ließ die Bäume auf benötigten Bauplätzen stehen. Auch mit einem verbleibenden Holzfäller erreichte in der Testreihe kein Platz Epoche 5. Die KI sucht daher gezielt nach freien Standorten.

Der Rust-Kern erlaubt die zusätzliche Suche, wenn die nächste Epoche bezahlt werden kann und kein sichtbarer Soldat die Stadt bedroht. Das Holzbudget deckt zwei Kasernen, einen Hafen, zwei Fähren, einen Kornspeicher und ein Feld ab. Zusammen sind das aktuell 1.000 Holz. Die 32 zusätzlichen Positionen liegen auf einem Kreis in 10 m Entfernung zur Stadt. Die erste äußere Kaserne soll höchstens 8 m vom Hafen entfernt stehen. Danach kommen auch weiter landeinwärts gelegene Positionen infrage. Die bisherige Ausweichsuche zum Schutz des Minenlagers bleibt unabhängig davon verfügbar.

Die KI wählt zuerst einen freien Arbeiter und dann bevorzugt einen Holzfäller nach der Ablieferung. Träger mit Ladung und aktive Feldarbeiter bleiben bei ihrer Arbeit. Die neuen Regeln betreffen nur die Auftragswahl der KI. Preise, freie Baukoordinaten, Spielstand und Replayformat bleiben unverändert.

Vergleich mit 9f56481 auf kleinen Inseln in EE und AoC, jeweils leicht, mittel und schwer. Die ersten drei Startwerte sind 42, 73 und 137. Die größere Stichprobe umfasst zusätzlich 17, 89 und 211. Vorräte und Dauer sind Mediane.

| Messwert | 18 vorher | 18 jetzt | 36 vorher | 36 jetzt |
|---|---:|---:|---:|---:|
| Holz am Ende | 4.376,5 | 3.806,5 | 4.539,5 | 4.334,5 |
| Nahrung am Ende | 105 | 240 | 76 | 240 |
| Holz pro Spielminute | 229,4 | 213,8 | 231,6 | 219,0 |
| Nahrung pro Spielminute | 377,1 | 372,7 | 389,2 | 387,6 |
| Plätze mit Mineralienlieferungen am Außenlager | 36 | 36 | 72 | 72 |
| Plätze mit Epoche 5 | 8 | 21 | 21 | 39 |
| Siegdauer in Ticks | 12.130,5 | 8.682 | 12.088,5 | 10.076 |
| Siege bis 30 Spielminuten | 18 | 15 | 31 | 28 |

Der höhere Nahrungsvorrat geht mit kürzeren Partien und leicht geringeren Lieferungen pro Minute einher. Holz bleibt reichlich vorhanden. In AoC Leicht mit 73 und in beiden Profilen auf Mittel mit 137 fällt die Entscheidung nun erst nach 30 Spielminuten. Über beide Kartentypen enden 61 von 72 Duellen bis zu dieser Marke. Alle 72 haben einen Sieger und stimmen im Replay überein. Die 36 Endprüfsummen auf großen Inseln bleiben unverändert.

## Tempo der Transportboote

[144 Simulationen mit Replay](bench/island-speed.jsonl) vergleichen Transportrevision 4 und 5 auf kleinen Inseln bei ansonsten gleichen Regeln. Die 36 Kombinationen aus sechs Startwerten, drei Schwierigkeitsgraden und zwei Profilen liefen je einmal mit normalen und vertauschten Besitzern. Kein Befehl wurde abgewiesen. Die Zeitgrenze beträgt 36.000 Takte. Das Erreichen der Grenze zählt nicht als Unentschieden.

| Revision | Siege Lager 1 / 2 | Ohne Sieger | Median der beendeten Partien in Takten |
| --- | --- | ---: | ---: |
| 4 | 24 / 48 | 0 | 11.418 |
| 5 | 22 / 41 | 9 | 9.980 |

54 der 63 beidseitig beendeten Vergleiche ergaben dasselbe Siegerlager, neun ein anderes. Unter Revision 5 gewann bei 23 von 30 vollständigen Besitzerpaaren dasselbe Lager trotz Tausch. Ein allgemeiner Startplatzvorteil lässt sich daraus noch nicht ableiten. Unter den offenen Fällen fällt die wiederholte Landung am selben Ufer auf (#231). Der Median lässt wegen der unterschiedlich vielen offenen Spiele keinen direkten Schluss auf eine Beschleunigung zu.

Reproduktion mit Commit `038b469` vor der Korrektur der Abholung nach `npm run build:kernel` in Bash.

```bash
for rev in 4 5; do
  for seed in 42 73 137 17 89 211; do
    for mode in normal swapped; do
      (unset ISLAND_BASELINE
       if [ "$rev" = 4 ]; then export ISLAND_BASELINE=3ec77cf; fi
       ISLAND_CAMPS=$mode ISLAND_SEED=$seed ISLAND_TICKS=36000 node tools/island-duels.mjs)
    done
  done > "build/speed-$rev.jsonl"
  node tools/island-pairs.mjs "build/speed-$rev.jsonl" > "build/pairs-$rev.jsonl"
done
node tools/island-speed.mjs build/pairs-{4,5}.jsonl > build/island-speed.jsonl
```

## Abholung auf der Mittelinsel

Nach Verlust aller Stützpunkte kann der letzte Soldat auf einer kleinen Insel in der Mitte stranden. Bei Startwert 73, EE, schwer, normaler Belegung wechselten Ein- und Aussteigen im Abstand von zehn Takten. Die Suchrichtung für den Hafen lieferte von dort kein Ziel. Bis Takt 36.000 zählten die beiden Seiten 628 und 638 Landungen.

Der [Rust-Kern](../crates/earth-sim/src/terrain/expedition.rs) sucht vor dem Einschiffen ein anderes Ufer. Er prüft die Wasserverbindung vom tatsächlichen Boot und verwirft Ziele, die der Soldat zu Fuß erreichen kann. Auf kleinen Inseln muss der Zielstrand außerhalb der Kartenmitte liegen. Findet die bisherige Suche kein geeignetes Ufer, prüft Rust acht Richtungen von der Mitte aus. Der Algorithmus verwendet Gelände und eigene Positionen. Nach dem Laden berechnet er das Ziel aus der mitgespeicherten Landposition des Passagiers erneut.

Die [72 Gegenproben](bench/island-rescue.jsonl) wiederholen die obige Messreihe für Revision 5 nach der Korrektur. Das betroffene Duell endet bei Takt 10.655 mit vier und zwei Landungen. Die übrigen 71 Endprüfsummen sind identisch. Alle 72 Replays stimmen überein, es gab keine abgelehnten Befehle. Acht Partien erreichten erneut die Zeitgrenze (#232). Die [Tests](../tests/island-ai.test.js) laden den Zustand direkt nach dem Einschiffen und prüfen zusätzlich einen Einzelspielstand mit einem bereits gestrandeten Passagier. Im Docker-Browsertest `tests/island-ai.mjs` wurden Landungen in EE und AoC bei Takt 522 und 552 sichtbar.

## Unerreichbarer Verteidiger

In der [Gegenprobe zu #232](bench/island-breach.jsonl) über 72 Inselduelle änderten sich gegenüber [19907b7](bench/island-rescue.jsonl) vier Endprüfsummen. Drei Partien hatten denselben Gewinner zu einem anderen Zeitpunkt. EE, leicht, Startwert 211 mit vertauschten Besitzern endete erstmals mit einem Sieg des zweiten Spielers bei Takt 9.042. Alle 72 Replays stimmten mit der Simulation überein. Kein Befehl wurde abgewiesen.

### Stillstand und Abhilfe

Vor der Änderung lebte bei Takt 36.000 auf der ersten Seite nur noch ein Soldat hinter einer Kaserne. Der Gegner sah beides. Zwischen den Gebäuden führte kein begehbarer Weg zum Soldaten. Die Stadt hatte 25 Nahrung, keinen Arbeiter und keine laufende Ausbildung. Ein Bürger hätte 50 Nahrung benötigt, die günstigste verfügbare Kaserneneinheit 30. Bis Takt 108.000 erteilten beide Seiten je 7.200 weitere Angriffsbefehle ohne Treffer.

Bei untätigen Inseltrupps prüft [Rust](../crates/earth-sim/src/terrain/expedition.rs) für den nächsten Angreifer Reichweite und Landweg zum gewählten Soldaten. Sind beide unzureichend, sucht die KI ein erreichbares und angreifbares gegnerisches Gebäude im Umkreis von zwei Metern um den Verteidiger, gemessen ab Gebäuderand. Sie berücksichtigt nur aktuelle Sichtkontakte. Eigene Gebäude und neutrale oder verbündete Ziele stehen nicht zur Auswahl. Die [Tests](../tests/island-ai.test.js) prüfen auch den Unterschied zwischen einem Bogen mit vier und einem mit fünf Metern Reichweite.

Bei Fortsetzung des alten Zustands ab Takt 36.000 fiel die Kaserne vor Takt 36.400, der Verteidiger vor 36.500. Die Partie endete bei 38.667. In einer separaten Docker-Kopie mit dem Verteidiger als menschlichem Spieler bestätigte Chromium 151 nach einem Neuladen den laufenden Angriff und bei Takt 36.385 den Verlust der Kaserne.

### Nachschub im Langlauf

Die [acht Langläufe](bench/island-overtime.jsonl) beginnen mit derselben Karte und Belegung wie die acht offenen Fälle aus #231. Bei Startwert 89 endete EE schwer mit getauschten Plätzen bei 37.174. Die übrigen sechs Fälle waren nach 108.000 Takten noch aktiv. Zwischen Takt 72.000 und 108.000 gab es je Partie 169 bis 249 Landungen und 687 bis 1.155 Ausbildungsaufträge. Die sechs Endprüfsummen entsprechen exakt den Gegenproben vor der Änderung. Das Zeitlimit ist eine Messgrenze. Es gibt keine zusätzliche Siegbedingung. Ob diese sechs Gefechte ohne Eingriff enden, bleibt offen.

Reproduktion im Projekt nach `npm run build:kernel`. Der [Prüfer](../tools/island-overtime.mjs) verifiziert jeden Lauf per Replay. Das Feld `cutoff` vergleicht den Zustand bei Takt 36.000 mit der Messung aus #231. Es bleibt bei früherem Sieg leer. Die Zähler gelten jeweils für das vergangene Intervall. Für die 72 Kurzläufe dieselben sechs Startwerte und beide Belegungen wie bei der Tempomessung ohne `ISLAND_BASELINE` verwenden.

```bash
for i in {0..7}; do
  node tools/island-overtime.mjs "$i"
done > build/island-overtime.jsonl
```

## Vertauschte Startlager

Für #218 tauscht der Prüfstand vor der ersten Sichtberechnung die Besitzer der Startgebäude und Einheiten. Die Lager behalten Positionen, Objekt-IDs, Reihenfolge und Rohstoffe. Die Anfangsbudgets müssen identisch sein. Ein dritter Lauf in einer separaten Kopie vertauscht ausschließlich die Reihenfolge der KI-Entscheidungen. Der Spielserver verwendet weiterhin die reguläre Reihenfolge. Die [Paare](bench/island-pairs.jsonl) führen für jeden Lauf Spieler-ID (`winner`) und ursprüngliches Lager (`camp`) ab null, Spielerwerte in Sitzreihenfolge, Endtick, Replay-Prüfsumme und zurückgewiesene Befehle auf.

Reproduktion aus dem Projektordner nach dem Kernel-Build, in Bash mit Node und Python 3. Die temporäre Kopie beschränkt die Änderung der Befehlsreihenfolge auf die Gegenprobe.

```bash
tmp=$(mktemp -d)
mkdir -p "$tmp/tools"
cp -r web src "$tmp/"
cp tools/island-duels.mjs "$tmp/tools/"
python3 - "$tmp/src/computers.js" <<'PY'
from pathlib import Path
import sys
path=Path(sys.argv[1])
source=path.read_text()
needle='for(const seat of game.players.keys())'
assert source.count(needle)==1
path.write_text(source.replace(needle,'for(const seat of [...game.players.keys()].reverse())'))
PY
for seed in 17 42 73 89 137 211 29 101 193; do
  for mode in normal swapped reverse; do
    script=tools/island-duels.mjs
    camps=$mode
    if [ "$mode" = reverse ]; then
      script="$tmp/$script"
      camps=normal
    fi
    ISLAND_BASELINE=3cec353 ISLAND_CAMPS=$camps ISLAND_TICKS=36000 ISLAND_SEED=$seed node "$script" > "$tmp/$mode-$seed.jsonl"
  done
done
node tools/island-pairs.mjs "$tmp"/{normal,swapped}-*.jsonl --reverse "$tmp"/reverse-*.jsonl > "$tmp/pairs.jsonl"
```

Der Tausch deckte bei AoC Leicht mit 211 einen Stillstand nach dem Verlust beider Städte auf (#220). Die letzten Landungen lagen bei Tick 16.540 und 16.450. Selbst bei Tick 108.000 gab es keinen Sieger. Ohne unbekanntes erreichbares Land erhielten die getrennten Truppen keine Suchaufträge mehr. Bei der Erprobung neuer Suchwege zeigte sich außerdem, dass ein vom letzten Soldaten aus geplanter Fährweg auf der Mittelinsel enden konnte.

Verteilte Truppen ohne Stützpunkt suchen nun nach Gegnern auf bereits erkundetem Gelände. Der Rust-Kern wechselt die erste von 16 Suchrichtungen nach 20 Spielsekunden. Nur begehbare Strecken von 11 m kommen infrage. Die KI liest keine verborgenen Einheiten aus. Nach Verlust der Stadt schließt sie bei der Wahl der Gegenküste Ziele innerhalb von 15 % der Kartenbreite um den Kartenmittelpunkt aus. Das gilt nur für kleine Inseln. Das betroffene Spiel endete bei Tick 18.614, nach rund 31 Spielminuten.

| Stichprobe | Duelle pro Variante | Siege von Platz 2 regulär | Siege von Platz 2 nach Lagertausch | Gleiches Siegerlager nach Lagertausch |
|---|---:|---:|---:|---:|
| Sechs bisherige Startwerte | 36 | 25 | 18 | 25 |
| Zusätzlich 29, 101 und 193 | 18 | 9 | 10 | 15 |

In 40 von 54 Paaren gewann dasselbe geografische Lager. Bei den übrigen 14 wechselte das Siegerlager. Der Lauf mit umgekehrter Befehlsreihenfolge und unveränderten Besitzern ergab in allen 54 Fällen dasselbe Siegerlager wie der Besitzertausch. In 53 Fällen war auch die Endzeit identisch. Nur AoC Leicht mit 211 dauerte mit umgekehrter Reihenfolge 19.494 statt 18.614 Ticks. Alle 162 Partien endeten innerhalb von 36.000 Ticks ohne abgelehnte Befehle und mit übereinstimmenden Replays.

Der Befund spricht für einen Einfluss der Reihenfolge. Die 54 Paare stammen von neun Karten, die sich je Profil und Schwierigkeit wiederholen. Um die Wirkung der Geländeausrichtung, Bauplatzsuche und Abholpunkte getrennt zu bestimmen, sind weitere Gegenproben erforderlich (#218).

### Ergebnis je Inselkarte (#218)

Die ursprüngliche Beobachtung von 31 Siegen für Platz 2 in 36 Partien lässt sich nicht auf alle Karten übertragen. In der archivierten Kontrollserie waren es 28 von 36, auf zwölf weiteren Karten 32 von 64 entschiedenen Partien. Diese Serien stammen aus der damaligen Simulation. Sie messen keine aktuelle Siegquote.

[Auswertung je Karte](../tools/island-seeds.mjs) mit `node tools/island-seeds.mjs` wiederholen. Jede Karte zählt einmal. Eine Mehrheit erfordert mindestens vier Siege in den sechs regulären Kombinationen aus EE und AoC mit je drei Schwierigkeitsgraden. Ein 3:3 setzt sechs entschiedene Spiele voraus. Offen bedeutet, dass es weder eine Mehrheit noch sechs entschiedene Partien gab.

| Versuch | Mehrheit Platz 1 / 2 auf sechs Karten | Mehrheit Platz 1 / 2 auf zwölf weiteren Karten | 3:3 auf weiteren Karten | Offen auf weiteren Karten |
| --- | ---: | ---: | ---: | ---: |
| Kontrolle | 1 / 5 | 4 / 4 | 2 | 2 |
| Zweites Lager gedreht | 2 / 2 | 3 / 3 | 3 | 3 |
| Abholseite | 4 / 2 | 2 / 4 | 0 | 6 |
| Warteposition | 2 / 3 | 2 / 5 | 0 | 5 |
| Kasernensuche | 1 / 3 | 4 / 4 | 2 | 2 |
| Minenlagersuche | 1 / 4 | 4 / 5 | 0 | 3 |
| Kombinierte Bauplatzsuche | 1 / 3 | 5 / 4 | 0 | 3 |

Beim Besitzertausch und bei umgekehrter Befehlsfolge handeln die physischen Lager in derselben Reihenfolge mit vertauschten Spielernummern. In 624 von 625 beidseitig entschiedenen Vergleichen gewann dasselbe Lager. Die Ausnahme war die Drehung auf Karte 37 in AoC Schwer. Beim Tausch gewann Lager 1 in Takt 5.302, bei umgekehrter Folge Lager 2 in Takt 4.946. Die Ursache dieses Einzelfalls ist ungeklärt.

Die [Prüfung](../tests/island-seeds.test.js) wertet 2.268 gespeicherte Läufe einschließlich ihrer Replay-Prüfvermerke aus. Die folgenden Einzelversuche dokumentieren Lieferungen, Siegdauer, Ablehnungen und die Befehle zur Neuberechnung. Die Versuche verwenden mehrfach dieselben Karten. Sie rechtfertigen weder einen Bonus nach Spielernummer noch eine Sonderregel für einzelne Startwerte. Karten und KI bleiben unverändert.

### Getrennte Faktorenanalyse über 18 Startwerte (#218)

Die [Studie](../tools/island-bias.mjs) umfasst 324 KI-Duelle in beiden Profilen und drei Schwierigkeitsstufen. Sie verwendet `startEpoch: 3`, `stock: 'river'` und ein Limit von 36.000 Takten. Zu den sechs bisherigen Startwerten (17, 42, 73, 89, 137, 211) kommen zwölf weitere (11, 23, 29, 31, 37, 53, 61, 67, 79, 97, 101, 193). Je Kombination gibt es einen regulären Lauf, einen Besitzertausch vor der ersten Sicht und einen Lauf mit umgekehrter KI-Reihenfolge bei unverändertem Besitz. Die Karten selbst bleiben gleich.

```sh
node tools/island-bias.mjs --workers 12 --limit 36000 --out docs/bench/island-bias-218.jsonl
node --test tests/island-bias.test.js
```

Die [Rohdaten](bench/island-bias-218.jsonl) melden für alle 324 Wiederholungen dieselbe Prüfsumme wie beim jeweiligen Endzustand. Für Startwert 17 wurden alle 18 Läufe nach dem Brückenport e86cdd8 separat wiederholt. Alle Messfelder einschließlich Prüfsummen stimmten überein. 294 der 324 Duelle endeten mit einem Sieger. 30 erreichten das Zeitlimit. Von 19 abgelehnten Sammelaufträgen (`gatherFull`) entfielen alle auf Startwert 29 im regulären Lauf oder 193 bei Tausch und umgekehrter Reihenfolge.

Die Spalte „Tausch = Reverse“ vergleicht Siegerlager und Endtakt jeweils nur bei zwei entschiedenen Läufen. Elf Paare erreichten beidseitig das Zeitlimit, davon vier auf bisherigen und sieben auf zusätzlichen Karten. Die Mediane beziehen sich auf entschiedene reguläre Partien.

| Stichprobe | Paare | Entschieden (Norm / Tausch / Rev) | Platz 2 normal | Platz 2 nach Tausch | Gleiches Lager (Norm vs. Tausch) | Tausch = Reverse (Lager / Takt) | Median Dauer (Norm) | Median Nahrung Sieger / Verlierer | Median Mineralien Außenlager Sieger / Verlierer |
| --- | ---: | --- | ---: | ---: | ---: | --- | ---: | --- | --- |
| 6 bisherige Startwerte | 36 | 36 / 32 / 32 | **28/36 (77,8 %)** | 11/32 (34,4 %) | 26 | 32/32 · 31/32 | 13.335 | 8.920,5 / 7.245 | 6.670 / 5.970 |
| 12 unabhängige Startwerte | 72 | 64 / 65 / 65 | **32/64 (50,0 %)** | 35/65 (53,8 %) | 44 | 65/65 · 64/65 | 15.633 | 10.875 / 8.165 | 6.120 / 6.420 |
| Alle 18 Startwerte | 108 | 100 / 97 / 97 | 60/100 (60,0 %) | 46/97 (47,4 %) | 70 | **97/97 · 95/97** | 15.349,5 | 9.725 / 7.740 | 6.350 / 6.285 |

**Befehlsreihenfolge und Spieler-ID.** Beim Tausch und bei umgekehrter Reihenfolge gewann in allen 97 entschiedenen Paaren dasselbe physische Lager. Bei zwei Paaren unterschied sich der Endtakt (EE, schwer, Startwerte 37 und 73). Zwischen regulärem Lauf und Tausch wechselte das Siegerlager in 26 von 96 beidseitig entschiedenen Paaren. Davon gewann Platz 2 beide Läufe in 16 Paaren und Platz 1 in zehn.

**Startplatz.** Auf den sechs bisherigen Karten gewann Platz 2 regulär 28 von 36 entschiedenen Partien. Auf den zwölf zusätzlichen Karten waren es 32 von 64, nach Tausch 35 von 65. Der Unterschied zwischen den Stichproben spricht dafür, weitere Karten zu untersuchen.

**Ausrichtung.** Der [Generator](../crates/earth-sim/src/terrain/resources.rs) dreht die beiden Startlager um 90° gegeneinander. Die Inseln liegen einander um 180° versetzt gegenüber. Auf allen 18 Karten steht ein Lager quer zur Richtung zur Kartenmitte. Das andere Lager weist nach außen oder innen. Über die 197 entschiedenen regulären und getauschten Partien ergibt sich folgender Zusammenhang.

| Ausrichtung des Startlagers (Bürger relativ zum Uferstrahl) | Siege (normal) | Siege (normal + swapped) | Siegquote (normal + swapped) |
| --- | ---: | ---: | ---: |
| `outward` (Bürger außen, Wald am Ufer/Hafen) | 52 / 70 | **106 / 141** | **75,2 %** |
| `inward` (Bürger Richtung Hafen) | 18 / 30 | **33 / 56** | **58,9 %** |
| `flank` (Bürger und Wald quer zum Ufer) | 30 / 100 | **58 / 197** | **29,4 %** |

**Bauplätze und Abholpunkt.** Bei allen 36 Lagern fand die Suche im ersten Versuch einen Hafen und einen Sammelpunkt. In den entschiedenen regulären Partien gewann das Lager mit der früheren zweiten Kaserne in 60 von 98 vergleichbaren Fällen, das mit dem früheren Epochenwechsel in 60 von 96 und das mit der ersten Landung in 59 von 92. Der früher fertige Hafen war in 38 von 100 Fällen auf der Siegerseite.

### Gegenprobe mit gedrehtem Startlager (#218)

In einer isolierten Kopie von `9fd10ed` dreht der Rust-Generator nur die 23 Objekte um das zweite Stadtzentrum um weitere 90°. Beide Lager stehen dadurch punktsymmetrisch zueinander. Der [Startvergleich](../tools/check-island-rotation.mjs) hat für alle 108 Konfigurationen nach Rücknahme dieser Koordinatenänderungen identische Spielzustände geprüft. Gelände, Hafen- und Abholpunkte sowie Abstände zu den nächsten Rohstoffen bleiben gleich. Wege und verfügbare Bauplätze können sich ändern.

Die 324 neu gespielten Kontrollläufe stimmen bytegenau mit den [bisherigen Messdaten](bench/island-bias-218.jsonl) überein. Alle 324 [Versuchsläufe](bench/island-rotation-218.jsonl) bestanden die Replay-Prüfung. Es gab 285 Siege, drei Unentschieden und 36 Zeitlimits. Kein Sammelauftrag wurde abgelehnt. Beim Vergleich von Besitzertausch und umgekehrter Befehlsfolge gewann in 92 von 93 beidseitig entschiedenen Paaren dasselbe Lager. Die Ausnahme war Startwert 37 in AoC auf schwer.

| Reguläre Duelle | Siege Platz 2 bisher | Siege Platz 2 gedreht | Gleiches Siegerlager | Wechsel zu 1 | Wechsel zu 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sechs bisherige Karten | 28/36 | 14/33 | 14 | 15 | 4 |
| Zwölf zusätzliche Karten | 32/64 | 32/64 | 35 | 12 | 14 |
| Gesamt | 60/100 | 46/97 | 49 | 27 | 18 |

Bei sechs Paaren gab es nur vorher einen Sieger, bei drei nur nachher und bei fünf in keinem Lauf. Bei den übrigen 94 Paaren sank die Dauer im Median der einzelnen Differenzen um 48,5 Takte. Für alle 97 entschiedenen regulären Versuchsläufe lag der Median bei 14.381 Takten. Sieger und Verlierer lieferten im Median 9.990 bzw. 7.714 Nahrung und 5.820 bzw. 5.690 Mineralien am Außenlager.

Die Rotation verändert einzelne Ergebnisse erheblich. Die zwölf zusätzlichen Karten zeigen trotz 26 Siegerwechseln dieselbe Gesamtquote. Profile und Schwierigkeitsgrade wiederholen dieselbe Geometrie. Ein allgemeiner Vorteil für Platz 2 lässt sich daraus nicht ableiten. Die Suchreihenfolge für Kasernen und Minenlager sowie alternative Abholpunkte werden nachfolgend einzeln variiert. Die produktive Kartenversion bleibt unverändert.

Zur Wiederholung den Stand `9fd10ed` im lokalen Git-Verlauf vorhalten. Das Skript meldet das isolierte Arbeitsverzeichnis als `Study directory`. Für den Startvergleich muss der reguläre Kernel denselben Regelstand haben.

```sh
npm run build:kernel
WORKERS=6 bash tools/island-rotation.sh
study=build/rotation218.XXXXXXXX  # gemeldetes Verzeichnis einsetzen
node tools/check-island-rotation.mjs "$study"
node tools/island-rotation-report.mjs docs/bench/island-bias-218.jsonl "$study/rotated.jsonl"
node --test tests/island-rotation.test.js
```

### Einzelversuche zu Bauplatzsuche und Abholpunkten (#218)

Zwei weitere isolierte Kopien von `9fd10ed` variieren jeweils genau einen KI-Faktor über dieselben 18 Startwerte und 324 Duelle (`startEpoch: 3`, `stock: 'river'`, Limit 36.000 Takte). Karte, Startlager, Rohstoffabstände und Ausrichtung bleiben für alle 216 Lager exakt identisch. Die produktive Kartenversion und die produktive KI bleiben unverändert.

1. **Gespiegelte Bauplatzsuche (`site-order`, [island-site-order-218.jsonl](bench/island-site-order-218.jsonl)):** In `crates/earth-sim/src/terrain/sites.rs` werden ausschließlich die seitlichen Startversätze (`OPENING`), die Richtungsliste (`DIRECTIONS`) sowie die beiden 32er-Suchringe für Kasernen (`Camp`) und Minenlager (`Mining`) umgekehrt. Alle 216 Hafen- und Abholpunkte bleiben identisch.
2. **Alternative Uferseite am Abholpunkt (`pickup-side`, [island-pickup-218.jsonl](bench/island-pickup-218.jsonl)):** In `crates/earth-sim/src/terrain/expedition.rs` werden ausschließlich die seitlichen Suchvorzeichen für den Hafen-/Abholstreifen (`side`) und die Warteposition (`k`) umgedreht. Bei allen 216 Lagern ändern sich sowohl der Hafen als auch der Abholpunkt. Bauplatzsuche und Karte bleiben unverändert. Die Messreihe trennt den Einfluss der beiden Punkte daher nicht. Ebenso variiert `site-order` die Bauplatzsuche für Kasernen und Minenlager gemeinsam.

Alle 648 Versuchsläufe (je 324) bestanden die Replay-Prüfung ohne Unentschieden. Beim Vergleich von Besitzertausch und umgekehrter Befehlsfolge gewann in allen beidseitig entschiedenen Paaren dasselbe physische Lager (82/82 bei `site-order`, 90/90 bei `pickup-side`).

Bei `site-order` erreichten 24 Paare beidseitig das Zeitlimit. Auf Karte 73 mit mittlerer Schwierigkeit gewann in EE und AoC bei Besitzertausch jeweils das zweite Lager in Takt 19.036. Bei umgekehrter Befehlsfolge blieben beide Spiele nach 36.000 Takten offen. Bei `pickup-side` liefen 18 Paare beidseitig ins Zeitlimit. Drei der 90 Siegerpaare endeten in unterschiedlichen Takten (Karten 17, 37 und 211).

| Reguläre Duelle (18 Startwerte) | Siege Platz 2 bisher | Siege Platz 2 nach Eingriff | Gleiches Lager | Wechsel zu 1 | Wechsel zu 2 | Zeitlimits gesamt (324) | Abgelehnte Befehle (324) | Median Taktänderung |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `site-order` · 6 bisherige Karten | 28/36 | 19/25 | 21 | 2 | 2 | 29 (vorher 8) | 354 (`build occupied`, nur Seed 211) | +694 |
| `site-order` · 12 zusätzliche Karten | 32/64 | 26/56 | 42 | 7 | 5 | 48 (vorher 22) | 0 (vorher 19) | +229,5 |
| `site-order` · Gesamt | 60/100 | 45/81 | 63 | 9 | 7 | 77 (vorher 30) | 354 (vorher 19) | +273 |
| `pickup-side` · 6 bisherige Karten | 28/36 | 12/34 | 20 | 14 | 0 | 2 (vorher 8) | 67 (`gatherFull`, Seed 17) | −1.794 |
| `pickup-side` · 12 zusätzliche Karten | 32/64 | 33/53 | 40 | 3 | 7 | 55 (vorher 22) | 56 (`gatherFull`, Seeds 29/193) | −1.243,5 |
| `pickup-side` · Gesamt | 60/100 | 45/87 | 60 | 17 | 7 | 57 (vorher 30) | 123 (vorher 19) | −1.390,5 |

- **Bauplatzsuche (`site-order`):** Die Quote von Platz 2 auf den sechs bisherigen Karten bleibt praktisch unverändert (77,8 % → 76,0 %, je 2 Wechsel in beide Richtungen). Stattdessen steigen die Zeitlimits über alle 324 Spiele von 30 auf 77 (21 zuvor entschiedene reguläre Partien liefen in das Limit, nur 2 wurden neu entschieden), und auf Startwert 211 traten 354 abgewiesene `build occupied`-Aufträge in fünf Läufen auf. Für die 81 entschiedenen regulären Läufe lagen die Mediane bei 12.448 Takten, 9.330 bzw. 7.390 Nahrung und 5.890 bzw. 5.370 Mineralien am Außenlager.
- **Abholpunkte (`pickup-side`):** Der gemeinsame Wechsel von Hafen und Abholpunkt dreht das Verhältnis auf den sechs bisherigen Karten vollständig um (28/36 → 12/34, 14 Wechsel zu Lager 1, 0 zu Lager 2) und verkürzt entschiedene Partien im Median um 1.390,5 Takte (Median 9.455 Takte, 6.420 bzw. 4.530 Nahrung, 3.660 bzw. 3.350 Mineralien). Auf den zwölf zusätzlichen Karten kippt die Quote der entschiedenen Läufe dagegen leicht in die Gegenrichtung (32/64 → 33/53, 3 Wechsel zu 1 gegenüber 7 zu 2), während die Zahl der Zeitlimits dort von 22 auf 55 steigt. Von insgesamt 123 `gatherFull`-Ablehnungen entfallen 67 auf Karte 17 und 56 auf die zusätzlichen Karten 29 und 193.

Zusammen mit der Rotationsgegenprobe zeigen beide Einzelversuche, dass der frühere Ausschlag auf den sechs ursprünglichen Karten stark von der jeweiligen Geometrie aus Startausrichtung und Ufer-/Abholseite abhängt, während die zwölf unabhängigen Karten keinen einheitlichen Sitzvorteil belegen und beide naiven Umkehrungen die Zahl der Zeitlimits (30 → 77 bzw. 57) und abgewiesenen Aufträge (19 → 354 bzw. 123) erhöhen. Deshalb bleiben Generator, Bauplatzsuche und Abholpunkte im Produktivspiel unverändert.

```sh
WORKERS=6 bash tools/island-factors.sh all
node tools/island-factors-report.mjs site-order
node tools/island-factors-report.mjs pickup-side
node --test tests/island-factors.test.js
```


### Warteposition, Kasernen und Minenlager getrennt prüfen (#218)

Die drei Gegenproben verwenden denselben Stand `9fd10ed` wie die Vergleichsreihe. Pro Variante laufen 18 Startwerte × zwei Profile × drei Schwierigkeitsstufen × drei Spielanordnungen. Die regulären 108 Duelle messen die Verteilung der Siege. Für den Vergleich von Spieler-ID und Befehlsfolge kommen jeweils 108 mit vertauschten Besitzern und 108 mit umgekehrter Befehlsfolge hinzu. Nur beidseitig entschiedene Spiele gehen in den Median der paarweisen Taktänderung ein.

- **Warteposition** (`wait-order`) prüft zuerst die andere Seite neben dem Hafen. Die Reihenfolge der Uferkandidaten bleibt gleich. Der Bericht vergleicht den ersten gültigen Hafenvorschlag, die Nummer des Versuchs und die Länge der Seestrecke für beide Lager. Das sind die im Startzustand protokollierten Vorschläge. Im weiteren Spiel kann die KI auf Hindernisse reagieren.
- **Kaserne** (`barracks-order`) spiegelt die seitlichen Anfangspositionen und kehrt die Richtungs- und Ringsuche für weitere Kasernen um. Der Stall ruft in der Versuchskopie die unveränderte Rust-Funktion über einen eigenen Export auf.
- **Minenlager** (`mine-order`) durchläuft nur den Ring der 32 Lagerstandorte in umgekehrter Reihenfolge. Die Sortierung nach Eignung bleibt stabil. Deshalb kann sich die Auswahl nur bei gleichem Rang ändern. Die Reservierung eines Minenplatzes kann anschließend den Kasernenbau beeinflussen.

So entstehen die Rohdaten in getrennten Arbeitsverzeichnissen unter `build/`. Die Ausgabe wird jeweils direkt gegen die Vergleichsreihe geprüft.

```sh
for variante in wait-order barracks-order mine-order; do
  datei="$PWD/build/island-$variante-218.jsonl"
  WORKERS=6 bash tools/island-factors.sh "$variante" "$datei"
  node tools/island-factors-report.mjs "$variante" docs/bench/island-bias-218.jsonl "$datei"
done
```

| Variante | Siege Platz 2, erste 6 Karten | Siege Platz 2, weitere 12 | Wechsel zu 1 / zu 2 | Nur vorher / nur nachher entschieden | Median Taktänderung | Zeitlimits / 324 | Ablehnungen |
|---|---:|---:|---:|---:|---:|---:|---:|
| [Ausgangslage](bench/island-bias-218.jsonl) | 28/36 | 32/64 | – | – | – | 30 | 19 |
| [Warteposition](bench/island-wait-order-218.jsonl) | 21/35 | 33/51 | 9 / 9 | 17 / 3 | −766 | 66 | 66 |
| [Kaserne](bench/island-barracks-order-218.jsonl) | 21/29 | 30/63 | 8 / 4 | 8 / 0 | 0 | 48 | 247 |
| [Minenlager](bench/island-mine-order-218.jsonl) | 25/32 | 33/59 | 5 / 10 | 14 / 5 | +113 | 63 | 4 |

Bei der Warteposition änderten sich alle 216 erfassten Wartepunkte bei unveränderten Hafenvorschlägen. Auf den ersten sechs Karten wechselten sechs Siege zu Lager 1 und keiner zu Lager 2. Auf den zusätzlichen Karten wechselten drei zu Lager 1 und neun zu Lager 2. Dort endeten zudem 16 zuvor entschiedene Duelle am Zeitlimit. Die Warteposition allein erklärt also einen Teil des Effekts aus dem kombinierten Uferwechsel. Eine pauschale Umkehr wäre durch diese Daten nicht begründet.

Die Kasernensuche allein reproduziert 238 abgewiesene Bauaufträge wegen belegter Flächen auf Karte 211. Dazu kommen neun volle Sammelstellen auf Karte 29. Beim Minenlager blieben vier Ablehnungen an vollen Sammelstellen auf Karte 17. Die Warteposition führte zu 10, 10 und 46 solchen Ablehnungen auf den Karten 17, 29 und 193. Jede Umkehr erhöht die Zahl der Zeitlimits. Die Spielregeln bleiben unverändert.

| Reguläre Siege, Median | Endtakt | Nahrung Sieger / Verlierer | Mineralien am Lager Sieger / Verlierer |
|---|---:|---:|---:|
| Ausgangslage | 15.349,5 | 9.725 / 7.740 | 6.350 / 6.285 |
| Warteposition | 10.242 | 7.385 / 4.776 | 4.135 / 3.445 |
| Kaserne | 13.132 | 8.500 / 7.015 | 5.590 / 5.310 |
| Minenlager | 14.267 | 10.570 / 8.230 | 5.980 / 6.580 |

Alle 972 Replays stimmen mit ihrem jeweiligen Lauf überein. Bei Besitzertausch und umgekehrter Befehlsfolge gewann in allen beidseitig entschiedenen Paaren dasselbe Lager (86/86, 92/92 und 85/85 in Tabellenreihenfolge). Der Endtakt war in 85, 90 und 85 dieser Paare gleich. Keine Paarung endete nur auf einer Seite am Zeitlimit. Die Ergebnisse beziehen sich auf den historischen Stand und die getesteten Karten.

### Gegenprobe auf Karte 211 (#218)

Auf Stand `b2aa41e` konnte der Server in den beiden Versuchsvarianten für mindestens einen beauftragten Bauarbeiter keinen Weg zum Ziel finden. Der Fehlercode `build occupied` umfasst auch diesen Fall. Die Bauplatzprüfung und die Prüfung des Zielpunkts waren bei allen 592 Ablehnungen erfolgreich. Die erste Messung verwendete jeweils den ursprünglich gewählten Arbeiter.

| Suche auf Karte 211 | Spiele | Zeitlimits | Abgewiesene Feldaufträge | Abgewiesene Kasernenaufträge |
|---|---:|---:|---:|---:|
| [Regulär](bench/island-211-baseline.jsonl) | 18 | 0 | 0 | 0 |
| [Nur Kaserne geändert](bench/island-211-barracks-order.jsonl) | 18 | 1 | 149 | 89 |
| [Kombinierte Bauplatzsuche](bench/island-211-site-order.jsonl) | 18 | 1 | 320 | 34 |

Die Zahlen zählen Befehle einschließlich wiederholter Versuche. In AoC Schwer mit regulärer Sitzfolge entfielen alle 149 abgewiesenen Feldaufträge der Kasernenvariante auf dieselbe Position zwischen Takt 3.270 und 4.750. Der Standort der Kaserne kann somit auch spätere Aufträge für andere Gebäudetypen betreffen. Die reguläre Suche bleibt unverändert.

`bash tools/island-factors.sh check-211` erzeugt die drei Berichte unter `build/`. Die [Diagnose](../tools/island-211-trace.mjs) ergänzt nur die archivierten Versuchskopien und fasst direkt aufeinanderfolgende Ablehnungen desselben Platzes, Gebäudetyps und Ziels im Abstand von zehn Takten zusammen. `route` bedeutet, dass weder direkter Weg noch Wegsuche erfolgreich waren. Alle 54 Replays erreichten die zugehörige Endprüfsumme. Der [Vergleichstest](../tests/island-211.test.js) prüft Sieger, Endtakt, Lieferungen, Meilensteine und Ablehnungen gegen `9fd10ed` für EE und AoC in allen drei Schwierigkeitsstufen und Spielanordnungen.

### Ersatzarbeiter auf Karte 211 (#218)

`bash tools/island-factors.sh check-211-builder` wiederholt dieselben 54 Duelle auf `b2aa41e`. Nach einer Ablehnung mit `occupied` bei Feld oder Kaserne erhält im selben Takt höchstens ein weiterer verfügbarer Bürger ohne Feldauftrag das unveränderte Ziel. Es zählt die Luftlinie, bei Gleichstand die kleinere ID. Die Auswahl kennt den internen Ablehnungsgrund nicht. Nur angenommene Aufträge gehen ins Replay ein.

| Suche (je 18 Spiele) | Ersatz erfolgreich | Erneut abgelehnt | Kein Ersatz verfügbar | Siegerwechsel | Zeitlimits vorher → nachher |
|---|---:|---:|---:|---:|---:|
| [Regulär](bench/island-211-baseline-builder.jsonl) | 0 | 0 | 0 | 0 | 0 → 0 |
| [Nur Kaserne geändert](bench/island-211-barracks-order-builder.jsonl) | 5 | 77 | 2 | 3 | 1 → 1 |
| [Kombiniert](bench/island-211-site-order-builder.jsonl) | 5 | 77 | 0 | 2 | 1 → 2 |

Alle 54 Replays stimmen mit ihrem Lauf überein. Ohne erfolgreichen Ersatz blieben alle 44 Endprüfsummen unverändert. In AoC Schwer bei regulärer Sitzfolge blieb bei geänderter Kasernensuche der Sieger gleich. Der Endtakt stieg von 6.219 auf 6.533 und die Nahrungslieferungen der beiden Plätze von 3.420/4.730 auf 3.960/4.920. Bei kombinierter Suche endete dieselbe Paarung am Zeitlimit von 36.000 statt mit einem Sieg nach 8.891 Takten. Diese zusätzliche unentschiedene Partie zählt separat von den Siegerwechseln. Die Arbeiterwahl beeinflusst den Verlauf einzelner Partien, liefert auf dieser Karte aber keinen Beleg für einen allgemeinen Ausgleich der Startplätze. Der Versuch ändert keine Spielregeln.

## Längere Inselduelle nach dem Kasernenausbau

Die Prüfsummen enthalten die Befestigungs- und Transportrevision. `ISLAND_BASELINE=3cec353` setzt ausschließlich für diese Messung beide damaligen Revisionen auf 2. Ohne die Variable verwendet der Test die aktuellen Spielregeln.

Für #222 wurden dieselben 54 Paare mit erweiterten Messfeldern aufgenommen. Die [Messdatei](bench/island-long-duels.jsonl) enthält je Paar die Läufe mit normaler und getauschter Besetzung, also 108 Spiele auf kleinen Inseln (Kartentyp 5, Größe 0) mit den neun Startwerten 17, 42, 73, 89, 137, 211, 29, 101 und 193, beiden Profilen und drei Schwierigkeitsstufen. Alle 108 Spiele endeten vor 36.000 Ticks, kein Befehl wurde abgewiesen, und Endtick, Sieger sowie die bisherigen Spielerfelder stimmen mit [island-pairs.jsonl](bench/island-pairs.jsonl) überein. Die erweiterten Felder beschreiben Arbeiter, Felder, Holz, Anlandungen und Entscheidungspausen, ohne die Spielsimulation zu verändern.

```sh
for seed in 17 42 73 89 137 211 29 101 193; do
  for mode in normal swapped; do
    ISLAND_BASELINE=3cec353 ISLAND_CAMPS=$mode ISLAND_TICKS=36000 ISLAND_SEED=$seed node tools/island-duels.mjs
  done
done > build/island-long-raw.jsonl
node tools/island-pairs.mjs build/island-long-raw.jsonl > build/island-long-duels.jsonl
cmp build/island-long-duels.jsonl docs/bench/island-long-duels.jsonl
node tools/island-long.mjs docs/bench/island-long-duels.jsonl
```

In 14 der 54 Paare lag mindestens ein Lauf über 18.000 Ticks; insgesamt waren 19 der 108 Spiele länger. Für die ursprünglichen Startwerte 42, 73 und 137 sind das weiterhin genau AoC Leicht mit 73 sowie EE und AoC Mittel mit 137. Alle Spiele der neuen Stichprobe endeten spätestens bei Tick 30.563.

| Messwert | Alle 108 Spiele | Über 18.000 Ticks (19) | Bis 18.000 Ticks (89) |
|---|---:|---:|---:|
| Spieldauer in Ticks | 9.743,5 | 19.745 | 8.682 |
| Landungen je Spiel | 41 | 98 | 35 |
| Gelandete Einheiten je Spiel | 113,5 | 308 | 105 |
| Frühe Verluste in unter 20 s je Spiel | 79,5 | 198 | 66 |
| Umkämpfte Landungen je Spiel | 31 | 68 | 23 |
| Felder am Ende je Seite | 2 | 3 | 2 |
| Größte Arbeiterzahl je Seite | 6 | 6 | 6 |
| Arbeiterverluste je Seite | 39,5 | 97 | 31 |
| Längste Entscheidungspause je Seite in Ticks | 746,5 | 1.025 | 704,5 |
| Davon nach Epoche V in Ticks | 925 | 730 | 1.010 |
| Holz bei Epoche V je Seite | 4.159,5 | 4.452,5 | 4.028 |
| Holzlieferung nach Epoche V je Seite | 284 | 470 | 75 |
| Holz am Ende je Seite | 3.804,5 | 4.906,5 | 3.105 |
| Nahrungsarbeiteranteil nach Epoche V | 39,21 % | 48,78 % | 37,71 % |
| Holzarbeiteranteil nach Epoche V | 4,63 % | 4,71 % | 4,55 % |
| Leerlaufanteil nach Epoche V | 0 % | 7,79 % | 0 % |

Epoche V wurde in 32 von 38 Spielerläufen der langen Spiele erreicht (Median Tick 10.340) und in 68 von 178 der kurzen Spiele (Median Tick 8.475). Die langen Spiele sind damit keine Stillstände vor dem Aufstieg. Ihre Wirtschaft liefert mehr (Median Nahrung 14.560 statt 4.978, Eisen 10.710 statt 3.710, Mineralien am Außenlager 10.675 statt 3.650), verliert aber auch mehr Arbeiter. Die maximale Arbeiterzahl von sechs wird in allen langen Spielen erreicht; am Ende steht auf beiden Seiten im Median kein Arbeiter mehr. Entsprechend ist die Entscheidungspause nach Epoche V in den langen Spielen mit 730 Ticks nicht länger als in den kurzen mit 1.010 Ticks. Die längere Gesamtdauer entsteht durch wiederholte Anlandungen und Verluste: lange Spiele haben im Median 98 statt 35 Landungen, 308 statt 105 gelandete Einheiten und 198 statt 66 frühe Verluste. 68 statt 23 Landungen treffen auf mindestens so viele Verteidiger wie Passagiere.

Mit `ISLAND_TRACE_ROUTES=1` schreibt der Test bei fehlender direkter Landverbindung die Wegpunktsuche auf die Standardfehlerausgabe. In sieben betroffenen Partien mit 29 und 211 blieb die Prüfsumme gegenüber der Messreihe gleich. Für alle 19 auffälligen Befehle lieferte die Rust-Wegfindung auch ohne Gebäudehindernisse keinen Pfad vom angeforderten Ausstiegspunkt zur gegnerischen Startstadt. Die tatsächliche Position einzelner Passagiere und das aktuelle Angriffsziel können abweichen.

Von 5.694 Anlandungen hatten 19 (0,33 %) keinen solchen Landweg. Elf davon erfolgten nach Verlust aller Stützpunkte, die übrigen acht bei Startwert 29 für das Lager 0, während noch ein Ersatzstützpunkt bestand. In 18 der 19 langen Spiele trat keine solche Landung auf; im verbleibenden Spiel (AoC Leicht mit 211, gespiegelt) waren es sieben nach Stützpunktverlust. Der Großteil der langen Spiele wird daher nicht durch unerreichbare Landepunkte verlängert.

Der Holzüberhang entsteht überwiegend vor Epoche V und bleibt danach liegen: Im Median stehen bei Epoche V bereits 4.452,5 Holz bereit, nach Epoche V werden nur 470 Holz geliefert, und am Ende sind es 4.906,5. Nach Epoche V arbeiten nur 4,71 % der erfassten Arbeiter an Bäumen, aber 48,78 % an Nahrung; der Leerlaufanteil liegt bei 7,79 % (kurze Spiele: 0 %). Der hohe Holzbestand nimmt also nach Epoche V keine Arbeitskraft von der Nahrung weg. Die Daten stützen keine startwertspezifische Änderung oder erzwungene Siege; eine allgemeine Änderung an Arbeiterobergrenze, Feldern oder zusätzlichen Fähren müsste eigene Vergleichsläufe gegen diese 54 Paare bestehen. Die elf Fälle ohne Stützpunkt und acht mit verbleibender Basis werden in [#226](https://github.com/flathack/Dawn-to-Orbit/issues/226) untersucht.

### Ausstiege und erreichbare Ziele

Die [Ausstiegsprotokolle](bench/island-exits.jsonl) ergänzen die 19 Landungen ohne direkten Weg zur früheren Startstadt. Für jede Einheit enthält die Datei die tatsächliche Ausstiegsposition, auf dem Gelände erreichbare sichtbare Landkontakte und eigene Basen. Der erste akzeptierte Landangriff vor einem erneuten Einsteigen wird mit Zielkennung, Zeitpunkt und Wegpunktzahl erfasst. Null Wegpunkte bedeuten eine direkte Verbindung. Der Wert `null` bedeutet, dass die Wegsuche keine Verbindung fand.

Bei zwölf Landungen erreichten alle 45 Passagiere mindestens einen sichtbaren Landkontakt. Bei sieben Landungen hatten die 19 Passagiere noch keinen sichtbaren Landgegner. Insgesamt erhielten 63 von 64 einen Landangriffsbefehl vor dem nächsten Einsteigen oder Spielende. Vom Ausstieg zur Position des Ziels zum Befehlszeitpunkt fand Rust in allen 63 Fällen einen Geländepfad. Das belegt keine tatsächliche Ankunft im Gefecht. Die Messung berücksichtigt keine dynamischen Hindernisse.

Fähren ohne festen Sammelpunkt prüfen bei sichtbaren Gegnern, ob alle probeweise ausgestiegenen Einheiten dasselbe Landziel erreichen können. Falls kein Platz am jetzigen Ufer passt, sucht Rust von einem sichtbaren Ziel aus in acht Richtungen einen verbundenen Strand mit erreichbarer Wasserposition. Die Fähre fährt dorthin und prüft beim nächsten Halt die aktuelle Sicht erneut. Ohne geeignete Alternative bleibt die bisherige Landung möglich. Der Test in `tests/island-ai.test.js` fährt den Umweg bis zum Ausstieg und vergleicht ihn mit einer bloßen Kartenerinnerung.

Zur Reproduktion den Lauf der 54 Paare oben mit `ISLAND_TRACE_ROUTES=1` ausführen und die Standardfehlerausgabe je Lauf in eine eigene Datei umleiten. Die Messreihe mit Befestigungsrevision 2 blieb nach der Änderung bytegleich, einschließlich Verlusten, Befehlsablehnungen und Replay-Prüfsummen. Kein belegter Zeitgewinn in dieser Stichprobe.

## Kriegerhelden aus Überschüssen

Die KI nutzt ab Epoche III die [reguläre Kriegerlinie](faehigkeiten.md#krieger-aufwerten) im Stadtzentrum. Voraussetzung sind die erste Forschung, mindestens drei Bürger in III und sechs ab IV sowie 60 % der Zielstärke einschließlich laufender Ausbildung und eingeschiffter Truppen. Bei einem Angriff auf das Zentrum setzt die KI keine neuen Heldenaufträge ab.

Die KI schaltet zuerst die nächste verfügbare Stufe frei. Für jede dabei oder bei der Ausbildung belastete Ressource muss der Anteil für die nächste Epoche übrig bleiben. Eine Aufwertung kostet keinen Bevölkerungsplatz. Für die Ausbildung braucht die KI einen freien Platz und darf keinen Krieger im Feld, an Bord oder in Ausbildung haben.

Die Kaufschwellen sind eigene Entscheidungen für Flusswacht. Die lokalen Tabellen zu den KI-Profilen und Übergängen beschreiben Verhalten unter Beschuss, belegen aber keine Einkaufsregel. Der [Partietest](../tests/bot-warriors.test.js) prüft EE III–IV und AoC XIV–XV mit hohen Startvorräten gegen einen untätigen Platz, einschließlich Replay. Er misst keine Spielstärke.

## Metallurgie der Skythen

Der Rust-Kaufplan verwendet bei [Metallurgie](voelker.md#metallurgie) dieselbe Aufteilung wie der Server. Jeder Auftrag verringert die echten Restbestände vor dem nächsten Kauf. Bei einer sicheren Stadt mit genug Kasernen beginnt die KI mit dem Sparen, sobald beide Vorräte zusammen den Goldpreis und ein Viertel des Eisenpreises der nächsten Epoche decken. Ist die Wache bereit, müssen nach einer militärischen Metallzahlung beide Epochenkosten zusammen übrig bleiben. Eine Inselerweiterung setzt ebenfalls die volle Summe voraus.

Die KI zählt Gold und Eisen aus Lagern und laufenden Lieferungen gemeinsam. Sie verteilt die Arbeit nach einem gemeinsamen Bedarf mit einmalig 90 Reserve. Jede Mine behält ihre eigene Grenze von sechs Arbeitskräften. Alte Partien ohne Metallurgie behalten getrennte Budgets.

### Prüfung von #331

- `node --test tests/metallurgy-ai.test.js` prüft unter anderem einen Epochenwechsel mit zwei Kasernen. Mit 1310 Gold und ohne Eisen bezahlt die KI alle drei Aufträge. Bei 1309 Gold bleibt eine Kaserne frei.
- `EARTH_METAL_TEST=1` aktiviert in [workforce-live.mjs](../tests/workforce-live.mjs) eine AoC-Partie auf einem eigenen Docker-Testserver. Setze `EARTH_URL` und `EARTH_FORT_CONTAINER` auf diesen Server. Im Test zahlt die KI ohne Eisen bei Spielstart 30 Gold zusätzlich für einen Speerträger und in Schritt 100 weitere 500 Gold für den Epochenwechsel. Nach 200 Schritten stimmen Speicherstand und Wiederholung überein.
- `node tools/duel-metallurgy.mjs` spielt auf Flusswacht beide Sitzverteilungen der Vorlagen 16 und 2 auf Schwer bis zum Sieg. Je Verteilung startet Vorlage 16 mit den üblichen Vorräten, nur Gold oder nur Eisen bei gleicher Metallmenge. In den beiden Sonderfällen zahlt die KI für Warteschlangen insgesamt 650 Gold bzw. 500 Eisen als Ersatz. Alle sechs Wiederholungen stimmen mit den Spielständen überein. Vor #332 gewann Sitzindex 1 in Schritt 1251 mit Vorlage 16 bzw. 1148 mit Vorlage 2. Mit gemeinsamen Treffern gewinnt Sitzindex 3 in Schritt 1386 bei Vorlage 16 für Platzindex 1 bzw. 2049 bei Vorlage 16 für Platzindex 3. Die drei Vorratsvarianten liefern pro Sitzverteilung denselben Endzeitpunkt. Weitere Vergleiche folgen unter #333.

## Sitznummer und Kartenposition

[72 Messläufe](bench/seats332.jsonl) mit dem [Vergleichsprogramm](../tools/duel-seats.mjs) für #332. Für jede Regel und Karte spielen die Vorlagen 2 gegen 2, 16 gegen 2 und 2 gegen 16 in AoC auf Schwer. A und B bezeichnen physische Lager. Bei getauschten Besitzern bleiben Koordinaten und ursprüngliche Objekt-IDs gleich. Zusätzlich wird die Reihenfolge der KI-Befehle umgekehrt. Jeder Lauf endet mit einer Prüfung von Spielstand und Replay.

| Karte | Siege Lager A vor der Änderung | Siege Lager A mit gemeinsamen Treffern |
| --- | ---: | ---: |
| Flusswacht | 12 von 12 | 0 von 12 |
| Ebene, Seed 42 | 8 von 12 | 8 von 12 |
| Zufallskarte Typ 1, Größe 0, Seed 42 | 8 von 12 | 12 von 12 |

Bei gleicher Zugfolge der Lager änderte die Sitznummer allein keinen Sieger. Beide Sitznummern gewannen je 18 von 36 Partien pro Regel. Bei vertauschter Zugfolge wechselte der Sieger früher in zwei von neun Paarungen, beide auf der Ebene. Mit [gemeinsamen Treffern](treffer.md#gleichzeitige-landtreffer) blieb der Sieger in allen neun Paarungen gleich. Die Dauer änderte sich in sieben davon. Diese Konfigurationen sind keine unabhängigen Zufallsstichproben.

Bei identischen Vorlagen auf Flusswacht stehen beide Wachen westlich ihrer Zentren. Nur bei A ist das die Richtung zum Gegner. Beide Lager greifen in Schritt 320 an. Bei umgekehrter Befehlsfolge weicht die Position eines Speerträgers bereits in Schritt 321 um rund 0,11 mm ab. A erleidet zuerst 22 Schaden in Schritt 331, B erstmals 66 in Schritt 341. Die erste unterschiedliche Vorratsmenge tritt mit der neuen Regel in Schritt 550 auf. Die [Gegenproben zu #333](#startlager-und-marschwege) vergleichen weitere Karten und Aufstellungen.

Im isolierten Spiegeltest entschied vorher die interne Reihenfolge der Einheiten, wer den letzten Schlag ausführen konnte. Jetzt fallen beide gleichzeitig. Damit ist dieser Fehler unabhängig von der Kartenposition nachgewiesen und behoben.

```sh
node tools/duel-seats.mjs > build/alt.jsonl
EARTH_VOLLEY=1 node tools/duel-seats.mjs > build/neu.jsonl
```

## Startlager und Marschwege

Der [Rust-Test](../crates/earth-sim/tests/start_balance.rs) untersucht für #333 zwei bis acht Plätze auf Flusswacht, der Ebene und sieben generierten Landschaften mit 128 m Seitenlänge. Die Startwerte sind 0, 17, 42, 73, 211 und 4294967295. Auf den 343 Karten mit 1.715 Lagern gab es keine überlappenden Startobjekte und keinen anfänglichen Sichtkontakt zwischen Gegnern ohne Boni. Die Abstände innerhalb der Lager unterscheiden sich um weniger als drei Millimeter. Auf den 294 generierten Karten waren alle 23.520 Wege vom jeweils nächstgelegenen Startbürger zu den 16 lokalen Rohstoffobjekten erreichbar. Gebäude blockieren den Weg in diesem Test.

Auf Flusswacht stehen die Wachen beider Nordlager westlich des Zentrums. In Richtung des Gegners hat der Mittelpunkt der ersten Wache gegenüber der zweiten 10,002 m Vorsprung. Bei den gegenüberliegenden Lagern an der Brücke ist diese Differenz null. Diese Projektion erfasst weder Umwege noch die Bewegung späterer Rekruten.

### Gegenproben mit identischen Völkern

Für die [64 Partien](bench/starts333.jsonl) nutzten beide Computer AoC-Vorlage 2 auf Schwer. A und B stehen für die physischen Lager der Sitzindizes 1 und 3. Im Brückentest liegt B stattdessen gegenüber bei (−10, 16). Jedes Kartenpaar lief mit normaler und umgekehrter Befehlsfolge. Nur die beiden Anfangswachen je Seite wurden in den Varianten versetzt. Der [Versuchsaufbau](../tools/duel-starts.mjs) sucht eine gemeinsame freie Aufstellung ohne Überschneidungen. Bei „gegenüber“ sind die Versätze um 180° zueinander gedreht. Bei „parallel A“ und „parallel B“ verwenden beide Seiten jeweils dieselbe Ausrichtung.

| Aufstellung | Siege A | Siege B | Median der Spielzeit |
| --- | ---: | ---: | ---: |
| Unverändert | 7 | 9 | 158,35 s |
| Gegenüber | 10 | 6 | 321,5 s |
| Parallel A | 11 | 5 | 368 s |
| Parallel B | 11 | 5 | 190,5 s |

Bei 9 von 16 Paaren wechselte der Sieger zwischen unveränderter und gegenüberliegender Aufstellung. Allein eine umgekehrte Befehlsfolge änderte in 9 von 32 Paaren den Sieger. Der engere Vergleich aus #332 deckte nur eine Teilmenge dieser Startlagen ab. Alle 64 Spiele endeten mit einem Sieger und bestanden die Speicher- und Wiederholungsprüfung.

- Auf dem Nordufer liegt der nächste Zugang zur Brücke 13 bzw. 27,586 m vom Zentrum entfernt. In beiden ursprünglichen Läufen betrat kein Soldat die Brücke. Beide Seiten sahen einander ab Schritt 316, nach jeweils 7,2 m Marsch ihrer Anfangswachen. Die gegenüberliegende Aufstellung änderte den Sieger bei gleicher Kontaktzeit.
- Bei gegenüberliegenden Ufern erreichten die ersten Soldaten beider Seiten die Brücke in Schritt 321. Mit den neu ausgerichteten Wachen erreichten sie sie in Schritt 320. Parallel ausgerichtet lag der Unterschied zwischen den Seiten bei vier bzw. fünf Schritten.
- Auf der Mittelmeerkarte mit Startwert 42 gewann A alle acht Spiele, obwohl der erste Kontakt mit gegenüberliegenden Wachen von Schritt 553 auf 489 vorrückte. Bei Startwert 73 gewann B beide unveränderten Partien und sah A drei Schritte früher. In 62 von 64 Partien war der erste Sichtkontakt gleichzeitig.

Die Formation beeinflusst einzelne Kämpfe. Ein allgemeiner Vorteil durch nähere Rohstoffe oder die Ausrichtung einer Wache ist aus diesen festen Paarungen nicht ableitbar. Deshalb bleiben Generator, gespeicherte Karten und Startplätze unverändert. Der separate Vergleich auf kleinen Inseln läuft unter #218.

Im Bericht sind `seen` der erste aktuelle Feindkontakt in der Spielersicht, `attack` der erste angenommene Angriffsbefehl und `hit` der erste beobachtete Verlust von Soldaten-TP des jeweiligen Lagers. `walked` misst die Marschstrecke beider Anfangswachen bis zum Kontakt. `resources` nennt die Luftlinie vom Zentrum und vom nächstgelegenen Bürger zum jeweils nächsten Vorkommen. `bridge` misst die Entfernung zum nächsten Brückenrand. Zeitangaben im Bericht sind Schritte zu 100 ms.

```sh
cargo test -p earth-sim --test start_balance -- --nocapture
npm run build:kernel
node tools/duel-starts.mjs > build/starts333.jsonl
node --test tests/duel-starts.test.js
```

## Abnahme der strategischen KI

Die [neue Messreihe](bench/ki-stufen-volley.json) zu #78 verwendet die gemeinsamen Landtreffer von d7a7fdf und dieselbe feste Flusskarte wie der historische Stufenvergleich. Die sechs Anfangszustände wurden auf identische Karten und je Profil auf identische Ausgangsbedingungen geprüft. Die Befehle entstehen aus der gefilterten Sicht des Computerplatzes. Der Server prüft Ziele und führt jeden angenommenen Befehl über die reguläre Simulation aus. Rust entscheidet unter anderem über Budgets, Bauprioritäten, Arbeit, Erkundung, Gefechte und Überfahrten. Der JavaScript-Host stellt die sichtbaren Daten zusammen, koordiniert Aufträge und schreibt das Befehlsprotokoll.

| Profil und Stufe | Erster Angriff | Erster Treffer | Sieger, Sitzindex | Ende |
| --- | ---: | ---: | ---: | ---: |
| EE leicht | 93 s | 93,7 s | 1 | 553,2 s |
| EE mittel | 62 s | 63,1 s | 1 | 209,7 s |
| EE schwer | 32 s | 33,1 s | 3 | 180,2 s |
| AoC leicht | 93 s | 93,7 s | 1 | 696,2 s |
| AoC mittel | 62 s | 63,1 s | 1 | 209,7 s |
| AoC schwer | 32 s | 33,1 s | 3 | 143,2 s |

In allen sechs Partien standen die zweite Kaserne nach 9,7 s und die erste zusätzliche Siedlung nach 21,6 s. Beide Seiten erreichten nach 37 s Epoche IV. Die längste gemeinsame Pause ohne Fortschritt betrug 4,3 s. Ein einzelner Verlierer blieb bis zu 309 s ohne Fortschritt. Bei AoC leicht behielt der Sieger 3.465 Holz, 1.125 Nahrung und 905 Eisen. Alle sechs Endstände wurden aus den aufgezeichneten Befehlen reproduziert.

Die [Sichttests](../tests/bot.test.js) prüfen verborgene Änderungen. [Inseltests](../tests/island-ai.test.js) decken Konterwahl, Verteidigung, Rückzug, Transport und Wiederaufnahme ab. Der direkte Vergleich mit der Gold Edition zur Budgetplanung bleibt unter #127 offen. Für die Flottenplanung fehlen ebenfalls Vergleichsdaten. Die Messreihe lässt sich mit den Befehlen unter [Nachvollziehen](#nachvollziehen) wiederholen.
