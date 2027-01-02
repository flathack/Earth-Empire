# Epochen und Wirtschaft in Flusswacht

[Sammeln und Abliefern](ernte.md) beschreibt den automatischen Quellenwechsel und die Erträge nach 60 und 300 Spielsekunden.

Neue Räume wählen im Dialog Grundspiel oder Erweiterung. Das Grundspiel umfasst Vorzeit bis Nanozeit, die Erweiterung zusätzlich die Weltraumzeit. Start und Ende dürfen gleich sein. Die Eröffnung eines bestehenden Raums übernimmt dessen gespeicherte Optionen. Ältere Spielstände ohne Regelprofil behalten das bisherige Kupfer- bis Bronzezeit-Szenario.

Die Auswahl steuert Zeitabschnitt, Voraussetzungen, Forschung und [Infanterie](infanterie.md). Für viele Gebäude, Boote und Menschen fasst der [Renderer](../web/epoch-style.js) die Epochen in vier Stilgruppen zusammen (I–V, VI–VIII, IX–XI, XII–XV). Ein Epochenwechsel innerhalb einer Gruppe ändert daher nicht jedes Modell. [#69](https://github.com/flathack/Dawn-to-Orbit/issues/69) verfolgt die verbleibenden Regel- und Vergleichsfragen. Die [Kugelpartie](planeten.md#kugelpartie-zu-zweit) unterstützt separat alle 14 Aufstiege bis zum Mondflug mit denselben Preisen und Kasernenzahlen. Der Wechsel aus einer laufenden rechteckigen Partie auf einen Planeten ist noch offen.

## Quellen und Vergleich

- Das [Handbuch](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922) beschreibt Start- und Endepoche auf S. 29, Aufstieg und Produktionsvorrang auf S. 64 und 75–77, Sammlung und Landwirtschaft auf S. 82–83 sowie den Kornspeicher im Gebäudekapitel.
- Mit den lokalen Exporten prüfen `node tools/check-epochs.mjs` und `node tools/check-research.mjs` beide Profile. Die Epochenprüfung erfasst 116 Zahlenwerte und prüft zusätzlich, dass die Aufstiege weder Holz noch Stein kosten. Die Technikprüfung vergleicht Kosten, Epochen, Ausbildungsort, Wirkung und Freischaltungsfolge der 27 Wirtschaftstechnologien, der sechs [Gebäudeaufwertungen](gebaeudeforschung.md), der drei Stufen [Schiffsreparatur](#schiffsreparatur) und von [Handelsrecht](tribut.md) pro Profil.
- Die Szenariozeit beträgt ein Fünftel der nominellen Datenbankzeit. Das beschleunigt unter anderem die Aufstiege auf 25 bis 38 Spielsekunden. Die Handaxt verkürzt die Arbeitszeit pro Holzeinheit um 15 Prozent. Mehrere Effekte derselben Reihe werden vorläufig nacheinander multipliziert. Ob die Referenz so rundet, ist offen.
- Bei Start in einer späteren Epoche sind die Wirtschaftstechnologien früherer Epochen abgeschlossen. Forschung der gewählten Startstufe bleibt zu bezahlen. Die 27 Optionen verteilen sich auf Holz, Stein, Eisen, Gold, Feldarbeit sowie Jagd und Sammeln. Forschung am Kornspeicher wirkt auf Feldarbeit, nicht auf das Sammeln von Beeren.
- Das Szenario zählt aktuell zwei zusätzliche fertige Kasernen je Aufstieg. Die bisher vorhandene Kaserne zählt beim ersten Aufstieg mit. Ob zerstörte Bauten noch zählen, bleibt offen. Der Aufstieg folgt dem bereits laufenden Auftrag und hat Vorrang vor den übrigen. Der Abbruch des laufenden Auftrags erstattet im Szenario die Kosten vollständig. Das genaue Erstattungsverhalten der Referenz ist offen.
- Die Tabellen beider Profile nennen beim Deathmatch 15.000 Nahrung und Holz, 5.000 Stein und je 10.000 Gold und Eisen. Die kleineren Vorräte der Flusswacht sind eigene Szenariowerte. Als vorläufige Kapazitäten dienen 500 je Baum, 2.500 je Busch und 300.000 je Mine aus den lokalen Objektfeldern. Die Referenzwerte sind noch nicht in vollständigen Partien vermessen.
- Pro Mine sind höchstens sechs Bergleute vorgesehen. Jeder Kornspeicher versorgt bis zu acht Felder, jedes Feld beschäftigt einen Bürger. Die Feldreichweite beträgt bei großen Speichern ab Version 6 maximal 13,50 m, in Version 4 und 5 maximal 10,35 m und bei kleinen Speichern 6 m. Solange Feld und Kornspeicher bestehen, verbraucht eine Ernte keine Gebäudetrefferpunkte.

## Stand der Prüfung

- Die lokalen Tabellenprüfungen decken 14/14 und 15/15 Epochen mit 116 Zahlenfeldern ab. Der Verlaufstest prüft zusätzlich die reale Reihenfolge, die Kosten und das Laden vor dem Wechsel.
- `node tools/check-progression.mjs --local` ordnet im Grundspiel 88 Forschungsstufen, 63 Freischaltungen und 105 Attributzeilen zu. Bei den Typwechseln erfasst der Prüfer 82 von 157 Referenzzeilen einschließlich der Befestigungen. Die übrigen 75 Zeilen sind durch diesen Vergleich nicht belegt. Die Quote beschreibt nur die Abdeckung dieser Tabelle.
- Die Prüfung des Forschungsstands mit `node tools/check-research.mjs` umfasst 42 Technologien je Profil. Für Flugplatz, Marinewerft, Stall, Belagerungswerkstatt, Tempel und Krankenhaus fehlen dort noch Laufzeitproben der Gebäudeforschung. Die Weltraumreparatur ist in der Erweiterung noch offen.

## Reproduzierbare Tests

`node --test tests/progression.test.js` prüft beide Reihen mit zusätzlich bereitgestellten Testressourcen, einschließlich Speicherung einen Schritt vor jedem Aufstieg. `node --test tests/economy.test.js` verwendet ausschließlich normale Spielerbefehle und die regulären Deathmatch-Vorräte. Ein Testspieler baut 27 weitere Kasernen, einen Kornspeicher und ein Feld, erforscht Bewässerung und steigt von der Vorzeit bis zur Weltraumzeit auf. Der zweite Spieler bleibt passiv. Der erste Lauf benötigte 30.608 Schritte.

Der Linux-Test `node tests/farming.mjs` verwendet Chromium mit Vulkan und setzt eine laufende Partie-Instanz voraus. Er zieht einen Auswahlrahmen um vier Bürger, erteilt beide Bauaufträge per Maus und prüft die erste Nahrungslieferung. Mit `CHROMIUM_PATH` lässt sich ein vorhandener Browser wählen.

## Bevölkerungsgrenze

Flusswacht behält ohne weitere Einstellung 200 Plätze pro Spieler. Bei einem neuen Raum lässt sich optional ein Weltlimit festlegen, etwa mit `?room=Vier&count=4&worldLimit=800`. Alle vier Sitze erhalten dann je 200 Plätze wie im Beispiel des Handbuchs auf Seite 88. Die Zahl der verbundenen Browser ändert die Verteilung nicht. Die angebotenen Gesamtwerte und das Abrunden bei ungleichmäßiger Verteilung sind vorläufige Szenarioentscheidungen.

Die Anzeige „6 +1/200“ bedeutet sechs aktive Plätze und eine Reservierung. Einheiten in Ausbildung reservieren Kapazität in allen Produktionsgebäuden. Abbruch und Zerstörung geben reservierte Plätze frei. Forschung und Aufwertungen verbrauchen keine weiteren Plätze. In einer Achtspielerpartie mit Weltlimit 100 blockierte die Simulation wie erwartet den siebten zusätzlichen Auftrag nach sechs anfänglichen Einheiten und sechs reservierten Plätzen. Rohstoffe blieben unverändert.

Das Handbuch beschreibt ein mögliches geringfügiges Überschreiten. In Flusswacht gilt vorerst eine strikte Reservierung einschließlich mehrplatziger Einheiten. Die genaue Referenzregel, Krankenhausforschung und Kolosseum sind offen. Die Tests stehen in `tests/population.test.js` und `tests/browser.mjs`.

## Siedlungen und Besetzung

Eine Siedlung kostet 100 Holz und benötigt bei einem Arbeiter 90 Schritte ab Arbeitsbeginn. Ein Bürger oder eine Gruppe kann mit „Besiedeln“ und anschließendem Klick auf ein eigenes fertiges Gebäude dauerhaft eintreten. Der Eintritt gibt jeweils einen Bevölkerungsplatz frei. Bei voller Besetzung bleiben weitere Bürger draußen. Die nächstgelegene fertige Siedlung, das Stadtzentrum oder die Hauptstadt nehmen Rohstoffe an. Felder bleiben ihrem Kornspeicher zugeordnet.

| Stufe | Dauerhafte Besetzung | Trefferpunkte | Zusätzlicher Ertrag je weiterem Bürger |
| --- | --- | --- | --- |
| Siedlung | 0 bis zum Ausbau bei 5 | 2.000 | 5 % für Erz und Stein |
| Stadtzentrum | 5 bis zum Ausbau bei 15 | 4.000 | 2,5 % für Erz und Stein |
| Hauptstadt | 15 bis 50 | 5.000 | 1,5 % für Erz und Stein |
| Kornspeicher | 0 bis 8 | 2.000 | 3 % für Felder |

Die Beiträge der früheren Stufen bleiben erhalten. Gold, Eisen und Stein erhalten bei fünf Bürgern insgesamt 25 %, bei 15 Bürgern 50 % und bei 50 Bürgern 102,5 % zusätzlich. Der verbesserte Kornspeicher erreicht mit acht Bürgern 24 %. In der Simulation entspricht eine Karteneinheit einer Referenzeinheit. Für [große Stadtzentren](bauen.md#stadtzentrum-auf-kontinentalkarten) ab Wohnhausversion 5 gilt für Minen eine Entfernung von √20 + 3 m, für zugeordnete Felder 10,35 m in Version 5 und 13,50 m ab Version 6. Diese Maße sind eine eigene Anpassung. Auf früheren Karten gilt der Bonus für eine quadrierte Entfernung von höchstens 20 zwischen Quelle und Abgabestelle. Im Test liefert eine Ladung von zehn Gold bei zwei Beschäftigten und einem Versatz von vier und zwei Einheiten elf Gold. Bei vier und 2,1 Einheiten bleibt es bei zehn.

### Nachweise und Grenzen

- Das [Handbuch](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=58) beschreibt die dauerhafte Besetzung auf S. 57–58, die Entwicklung auf S. 98 und die Gebäude auf S. 164–165. Flusswacht beginnt als Szenario mit einem Stadtzentrum und fünf bereits zugewiesenen Beschäftigten. Das Handbuch beschreibt für Zufallskarten eine Hauptstadt.
- `PYTHON=/pfad/zur/python-umgebung/bin/python node tools/check-civic.mjs "/pfad/zur/Empire Earth Gold"` benötigt den privaten Archivleser in `local/recherche`, die dortigen Tabellen und dclimplode. Der Abgleich verifiziert je Version fünf Gebäudedatensätze, drei Übergänge und 62 Besetzungswerte einschließlich der Stufengrenzen. Die veröffentlichten Tests verwenden keine Originaldateien.
- Die Entfernungsprüfung und die Addition der Beiträge stammen aus dem lokalen Ablieferungspfad beider Versionen. 648 isolierte Prüfungen je Version wurden mit Rundung zur nächsten geraden Zahl bei Gleichstand durchgeführt. Der tatsächlich aktive Rundungsmodus einer vollständigen Referenzpartie und der Kartenmaßstab müssen noch überprüft werden. Die Datenprüfung allein verifiziert diese Laufzeitwerte nicht.
- Der Ausbau übernimmt den relativen Schaden, den Sammelpunkt und laufende Aufträge. Der Umgang mit Schaden und gemischten Ladungen ist vorläufig. Frühere Spielstände ohne Besetzungsdaten behalten bis zum ersten Eintritt die bisherige Abrechnung. Die verbesserte Kornspeichervariante nutzt noch das gleiche Modell. Die [Moral durch Häuser](moral.md) schützt mobile Einheiten. Der Einfluss auf Türme bleibt offen.
- `node --test tests/civic.test.js tests/civic-models.test.js` prüft unter anderem die vollständige Entwicklung, identische Wiederholung, Erträge, Modellabmessungen und parallele Aufträge. `node tests/civic.mjs` prüft Bau, Besetzung, Wechsel des Modells und erneute Produktion nach dem Neuladen in Chromium.

## Aufstieg und Freischaltungen in Rust (#69)

[earth-sim](../crates/earth-sim/src/progression.rs) liefert Kosten, Grunddauer und die erforderliche Kasernenzahl für die gewählte Start- und Endepoche. In der Flusswacht summieren sich die 13 Aufstiege des Grundspiels auf 22.625 Nahrung, je 10.975 Gold und Eisen und 4030 Arbeitsschritte im Zentrum. Bau, Rohstoffgewinnung und Wartezeiten kommen hinzu. Der bisherige Zeitfaktor und die Voraussetzung von zwei Kasernen je Stufe bleiben Szenarioregeln.

Für die veröffentlichten Forschungsketten und Typwechsel muss jeder Vorgänger im selben Katalog enthalten sein und früher freigeschaltet werden. Fehlende Ziele, Zyklen, ungültige Epochen und doppelte Kürzel verhindern das Einlesen. Der Browser und der Server nutzen dieselben WASM-Funktionen. In einem Vergleich mit `eb91d4a` stimmten alle 15 Epochenzeilen, 1240 Kombinationen aus Start-, aktueller und Endepoche, 1361 Ausbildungs- und Aufwertungslisten sowie 6525 Forschungsentscheidungen überein.

In beiden Profilen wurde ein verwundeter Keulenkämpfer vor dem Aufstieg ausgebildet. Während des nächsten Aufstiegs liefen Aufwertung und Ausbildung parallel. Der Epochenwechsel allein ließ den Truppentyp unverändert. Beim Abschluss der Aufwertung wechselten der Veteran, der inzwischen ausgebildete Kämpfer und der nächste laufende Auftrag zum Streitkolbenkämpfer. Der bezahlte Preis blieb erhalten. Ein Spielstand unmittelbar vor dem Abschluss ergab nach weiteren 101 Schritten denselben Zustand wie die durchlaufende Partie.

### Katalogabdeckung

`node tools/check-progression.mjs` vergleicht Ort, Wirkung und Epoche mit den [88 dokumentierten Stufen](recherche/forschung.md). Die Tabelle zeigt die regulären Forschungsstufen des Grundspiels. Hinzu kommen [sechs Befestigungsstufen in EE und sieben in AoC](bauen.md#befestigungen-modernisieren). Damit hat EE 94 Stufen. Mit den zwei zusätzlichen [Tempelstufen der Epoche XV](tempel.md#erweiterung-und-offene-abweichungen) und der AoC-Hospitalforschung [Weltraumhafen-Reparatur](hospital.md#weltraumhafen-reparatur-in-aoc) erreicht AoC 98 Stufen.

| Ort | An den spielbaren Katalog angebunden | Dokumentiert |
|---|---:|---:|
| Zentrum | 22 | 22 |
| Kornspeicher | 5 | 5 |
| [Hospital](hospital.md) | 18 | 18 |
| Universität | 15 | 15 |
| [Tempel](tempel.md) | 28 | 28 |
| Gesamt | 88 | 88 |

Der lokale Abgleich mit `node tools/check-progression.mjs --local` ordnet alle 88 aktiven Einträge über Bauort, Epoche und Wirkungsart den dokumentierten Stufen zu. Er prüft 105 Attributzeilen und 63 Freischaltungen mit dem Rust-Graphprüfer. Für die Bekehrung von Priestern und von Gebäuden ist zwischen den Stufen VII und VIII keine direkte Freischaltung eingetragen. Weitere Laufzeitbedingungen sind noch zu prüfen.

Die Preise und Zeiten der 18 Hospitalstufen stimmen in beiden Profilen mit den lokalen Tabellen überein. Für einige [Wirkungen](hospital.md#offene-vergleiche) fehlen noch Vergleichspartien. Bei den 28 [Tempelstufen](tempel.md) stimmen Preise, Dauer, Wirkungsziele und Freischaltungen in den gemeinsamen Reihen überein. Die Wirkung im Originalspiel bleibt zu messen.

Die 157 Typwechsel im Grundspiel enthalten 156 verschiedene Paare. Zwei Ereignisse betreffen dieselbe Aufwertung vom Frontsoldaten zum Marineinfanteristen. Der lokale Test liest die Tabellen `EE/Typwechsel.csv` und `EE/Kampf.csv` unter `local/recherche/` und zählt beide Verweise.

| Geprüfte Gruppe | Zusätzliche Tabellenzeilen | Insgesamt von 157 |
| --- | ---: | ---: |
| 34 Aufwertungen für Landeinheiten | 35 | 35 |
| 10 [Flottenaufwertungen](ernte.md#fregatten) | 10 | 45 |
| 5 [Transportbootaufwertungen](ernte.md#transportboote-aufwerten) | 5 | 50 |
| 4 Aufwertungen für Fischerboote | 4 | 54 |
| Reguläre Befestigungsreihe | 16 | 70 |

Diese frühere Messung ließ 87 Tabellenzeilen offen. Der aktuelle Projektkatalog enthält 39 Landpaare einschließlich fünf Stallaufwertungen, zehn Fregatten-, fünf Transportboot-, zwei Jagd-U-Boot- und fünf Jägerpaare. Die beiden Jägerstufen in XI folgen direkt aufeinander. Der Prüfer verlangt für den Flugplatz exakt die Folge X, XI, XI, XII, XIII, XIV einschließlich der Vorgänger. Für andere Gebäude gilt weiterhin der streng aufsteigende Epochentest.

`node tools/check-progression.mjs --local` prüft auch die zusätzlichen Paare gegen die privaten Tabellen. Ohne diese Tabellen zählt der Befehl ohne `--local` nur die Projektpaare. Die Zeilenzahlen oben bleiben bis zur erneuten Messung unverändert.

Der [native Abgleich](regelkatalog.md#abgleich-mit-der-lokalen-gold-edition) prüft zusätzlich die Objekt-IDs, Zielklassen und Aufwertungspaare beider Profile. Er zählt die Befestigungen separat vom Einheitenkatalog. Übereinstimmende Namen allein bestätigen weder Kosten noch Dauer oder Auslöser.

[Attributverbesserungen](attribute.md) gelten für die eigene Aufwertungslinie. Die Tests trennen diese Käufe von Gebäudeforschung und Typwechseln. Preise, Dauer, Grenzen und Rundung sind vorläufig.

```sh
npm run build:kernel
node tools/check-progression.mjs
node tests/catalogue.mjs
node --test tests/progression.test.js tests/army.test.js tests/archery.test.js
```

## Jagd und Sammeln

Neue Partien verwenden in beiden Profilen die Komponente `foraging` in Version 1. Ältere Spielstände und Wiederholungen ohne diese Komponente behalten ihre bisherigen Optionen. Im Stadtzentrum oder in der Hauptstadt belegt eine Stufe 50 Ticks (5 Spielsekunden). Jede Stufe setzt die vorige voraus.

| Epoche | Forschung | Nahrung | Zeitersparnis je Stufe |
|---|---|---:|---:|
| III | Feuersteinmesser | 75 | 15 % |
| V | Falknerei | 100 | 12 % |
| VIII | Landschaftspflege | 125 | 9 % |
| XI | Naturschutzrecht | 150 | 6 % |
| XIII | Selbstversorgung | 175 | 5 % |

Die lokalen Effektketten ändern je Stufe die Attribute 31 und 32 der Gruppe 92 um denselben Anteil. Im Szenario gilt die Verkürzung einmal für das Pflücken von Beeren und einmal für das Ausnehmen von Wild. Jagdschaden, Felder und Fischfang bleiben unverändert. Die Multiplikation und Rundung je Stufe sind vorläufig. Der erste Abschluss verkürzt das Intervall von 2.000 auf 1.700 Arbeitseinheiten. Ein Bürger mit bereits 1.000 Einheiten behält beim nächsten Arbeitsschritt 300 als Rest.

`node tests/foraging.mjs` prüft gegen Docker die deutsche und englische Oberfläche, Kosten und Abschluss. Die Tests für Ernte, Epochen und Spielstände prüfen laufende Arbeit, späten Einstieg, Laden und Replay.

## Bekehrungsschutz

In `tests/faith.test.js` errichten zwei Spieler per regulärem Bauauftrag einen Tempel und eine Universität. Der ausgebildete Priester läuft zur Gegenseite. Sein Bekehrungsversuch scheitert unter Universitätsschutz. Nach dem [Abriss](bauen.md) gelingt er noch im selben Takt als neuer Auftrag. Der Besitzer wechselt 30 Takte später. In beiden Profilen stimmen die Prüfsummen nach Laden und Replay. `GPU=1 node tests/demolition.mjs` prüft die Bestätigung und das Zurücknehmen der Auswahl in beiden Sprachen.

Eine fertige eigene Universität schützt Infanterie im Umkreis von 8 m. Die Anzeige an der Universität nennt den Radius, die Auswahl eines Soldaten zeigt den Schutz innerhalb des Kreises an. Eine Baustelle oder ein zerstörtes Gebäude zählt nicht. Im [Hauptspiel](tempel.md) und im [kontrollierten Gefecht](faehigkeiten.md) bricht eine laufende Bekehrung ab, sobald das Ziel geschützt ist.

| Forschung | Epoche | Holz | Eisen | Radius |
|---|---:|---:|---:|---:|
| Philosophie | 4 | 125 | 25 | 9 m |
| Rechtsschulen | 6 | 150 | 50 | 10 m |
| Wissenschaftliche Methode | 8 | 175 | 75 | 11 m |
| Bürgerfreiheit | 10 | 200 | 100 | 12 m |
| Digitale Bibliothek | 13 | 200 | 125 | 13 m |

Beide Profile verwenden 80 Schritte pro Stufe. Bei spätem Start sind frühere Stufen bereits freigeschaltet. Die Komponente `ward` in Version 1 hält diese Reihe aus alten Partien heraus. Der [lokale Abgleich](../tools/check-research.mjs) prüft Kosten, Epochen, Zeitwerte, Nachfolger und Radien. Die inklusive Kreisgrenze, Beschränkung auf den Eigentümer und Umrechnung in Spielzeit sind Szenarioregeln bis zum Vergleich mit laufenden Referenzpartien.

`node --test tests/ward.test.js` prüft alle Stufen, Grenzwerte, Gebäudeverlust, Speichern und Replay. Nach dem Bau von `earth-web` prüft `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` einen Serverneustart während der Forschung mit freier Platzierung. `node tests/university.mjs` prüft beide Sprachen im Browser gegen Docker. Am 29.12.2026 bestätigte Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1280 × 800 den bezahlten Wechsel von 8 auf 9 m nach dem Neuladen in beiden Profilen. Die kurze Bildratenmessung während der Sicht- und Stabilitätstests ergab rund 60 FPS.

## Schiffsreparatur

Neue Partien verwenden `shipyard` in Version 1. Ein fertiger Hafen repariert beschädigte Fischer- und Transportboote der eigenen Seite und verbündeter Spieler automatisch. Im Hafenfenster stehen Stärke und Radius. Forschung an einer Universität gilt für alle Häfen des Besitzers. Beim Start in einer späteren Epoche gelten die vorherigen Stufen als abgeschlossen.

| Epoche | Forschung | Kosten | TP pro Impuls |
|---|---|---|---:|
| II | Grundwirkung des Hafens | keine Zusatzkosten | 1 |
| V | Fangdamm | 100 Holz, 50 Gold | 2 |
| VIII | Trockendock | 100 Holz, 75 Gold | 5 |
| XI | Tauchausrüstung | 250 Holz, 100 Eisen | 9 |

Die drei Aufwertungen bauen aufeinander auf. Jede dauert im Szenario 50 Ticks. Die [Rust-Regeln](../crates/earth-sim/src/shipyard.rs) prüfen die Entfernung zwischen den Mittelpunkten einschließlich der Grenze von 6 m. Jeder zehnte Tick berücksichtigt nach Bewegung und Kampf die stärkste verfügbare Wirkung. Die Besatzung und der Fischvorrat bleiben unverändert. Gesunkene Schiffe und Baustellen sind ausgeschlossen. Ältere Spielstände erhalten keine neue Hafenwirkung.

Das Grundspielhandbuch beschreibt auf S. 98 und 113 eigene und verbündete Schiffe, automatische Reparatur und Forschung. `node tools/check-research.mjs` prüft lokal in beiden Profilen die Kosten, Zeiten, Verkettung und Bereichseffekte am Hafen. Die Einträge 32, 40, 41 und 42 haben jeweils Radius 6. Feld F140 steigt von 1 auf 2, 5 und 9. Die Interpretation als TP je Spielsekunde, die Entfernungsmessung und die Auswahl des stärksten Hafens bei Überschneidungen sind vorläufige Szenarioregeln. Für den Raumhafen gelten eigene Werte.

`node --test tests/shipyard.test.js` prüft beide Profile, konkurrierende Bereiche, Besatzung, Laden und Wiederholung. Mit `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` wurden am 29.12.2026 alle drei Aufträge in beiden Profilen während der Forschung durch einen Serverneustart unterbrochen. Restzeit, einmalige Abbuchung und Replay-Prüfsumme stimmten nach dem Wiederbeitritt. `node tests/university.mjs` deckt die Forschung im Browser ab.

[Der Hafen zeigt den Reparaturbereich](steuerung.md#reparaturbereich-im-hafen). Die Anzeige am Schiff nutzt dieselbe Rust-Entfernungsprüfung wie der Server und schließt erinnerte, unfertige und zerstörte Häfen aus. Bei einem Bündnis müssen beide Seiten zustimmen. Der Test in `tests/shipyard.test.js` prüft die Grenze von 6 m, eine Überschreitung um 0,00001 m und einen Bündnisbruch für beide Bootstypen und Profile. Die Forschung verbündeter Spieler bleibt privat.

Am 29.12.2026 prüften `node tests/fishing.mjs` (EE, Deutsch) und `UI_LANG=en PROFILE=AoC node tests/transport.mjs` (Englisch) den Bereich gegen Docker Compose. Beim Auslaufen des Transportboots verschwand der Hinweis und der Passagier blieb nach dem Wiederverbinden an Bord. Chromium mit Vulkan auf Ryzen 7 7800X3D und RTX 5070 Ti zeigte am ausgewählten Hafen bei 1280 × 800 kurzzeitig 60 FPS.
