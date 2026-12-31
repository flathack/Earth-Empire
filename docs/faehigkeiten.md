# Helden, Priester und Propheten

## Gilgamesch in der Kupferzeit

In neuen regulären Partien beider Profile kann ein Stadtzentrum oder eine Hauptstadt in Epoche III **Gilgamesch** ausbilden (#234). Der Auftrag kostet 530 Nahrung und 450 Eisen. Die Ausbildung dauert bei einfacher Geschwindigkeit 32 Sekunden. Der Held belegt einen Bevölkerungsplatz. Ein Abbruch erstattet die Kosten. Wer ihn auswählt, sieht den Führungskreis und die aktuelle Moral im Einheitenfenster.

![Gilgamesch mit Führungskreis im deutschen Spiel](bilder/helden/gilgamesch.jpg)

Die lokalen Objektkataloge beider Ausgaben führen den Auftrag 357 und das Kampfobjekt 160. Die Zeit von 160.000 Rohwerten ergibt auf der beschleunigten Produktionsuhr 320 Schritte. Der Held hat 1.275 LP und Angriff 41. Die Schadensrechnung berücksichtigt Familie 8, Angriffsklasse 55, Waffenklasse 5 und je zwei Punkte Schutz gegen Schlag und Stich. Die reguläre Infanteriebewegung und Sicht bleiben vorläufig. Das lokale Handbuch beschreibt auf S. 139–141 Rolle, Zuordnung und Ausbildung. Die lokale Patchbeschreibung (`readme.txt`, Abschnitt F) erlaubt insgesamt einen Helden pro Spieler, unabhängig von seiner Rolle. Sie schließt individuelle Attributverbesserungen aus und erlaubt Typwechsel. Diese neueren Angaben haben Vorrang vor dem Handbuch.

Die Moral von Zentrum und Krieger wird laut Handbuch nicht addiert. Das Spiel wählt die stärkere Quelle. Zwei Stufen im geschlossenen Kreis von acht Metern, die Wirkung auf eigene Bürger und Soldaten einschließlich des Helden und der Schutz vor Bekehrung sind vorläufige Regeln. Der [Empfängertest](recherche/laufzeit.md) bestätigt den Abzug pro Stufe und das Ende der Wirkung bei Tod. Ein eingeschiffter Held bleibt reserviert und beeinflusst keine Einheiten an Land.

Die erste Heldenrevision behält ihr Angebot in der Kupferzeit. Alte Partien ohne Heldenversion, Spielstände ohne Einstellungen und vorgegebene Szenarien erhalten keine Heldenaufträge. Die Warteschlange reserviert die Rolle in allen eigenen Zentren.

[Simulation und Spielstand](../tests/warrior.test.js) mit `node --test tests/warrior.test.js` nach `npm run build:kernel` prüfen. Der [Browsertest](../tests/warrior.mjs) läuft nach `docker compose up -d --build --wait` mit `node tests/warrior.mjs`. Er lädt während der Ausbildung neu, prüft die einmalige Zahlung, wählt den Helden aus und misst fünf Sekunden lang die WebGL-Renderaufrufe.

Am 30.12.2026 erreichten EE mit deutscher und AoC mit englischer Oberfläche jeweils 60,0 Renderaufrufe/s in dieser kleinen Siedlung (Linux, Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151.0.7922.34, Vulkan, 1920 × 1080). Der [Lasttest mit 2.048 Soldaten](grossgefecht.md) bleibt gesondert zu bewerten.

## Krieger aufwerten

Neue reguläre Partien verwenden `heroes: 2` (#235). Ein späterer Start gewährt die Stufe der Startepoche. Bei einem Epochenwechsel bleibt der bisherige Krieger verfügbar. Wähle im Stadtzentrum oder der Hauptstadt **Aufwerten**, um die nächste Stufe in sechs Spielsekunden zu erwerben. Das kostet 100 Gold, beim letzten Wechsel in AoC 125 Gold. Die Schritte müssen in Reihenfolge bezahlt werden. Die Forschung ist auch ohne lebenden Krieger möglich.

| Epoche | Krieger | Nahrung | Eisen | Ausbildungszeit |
|---|---|---:|---:|---:|
| III–IX | Gilgamesch, Hannibal, Julius Cäsar, Richard Löwenherz, Heinrich V., Oliver Cromwell, Napoleon | 530 | 450 | 32 s |
| X–XII | Manfred von Richthofen, Mara Voss, Emeka Okafor | 600 | 500 | 36 s |
| XIII–XIV | Jun Arai, Jun Arai II | 675 | 560 | 36 s |
| XV (AoC) | Kei Sato | 750 | 600 | 37 s |

Ab Epoche XI verwenden wir eigene Figuren. Alle Stufen nutzen das vorhandene Infanterierigg mit angepasster Kleidung und Ausrüstung. Die Darstellung in der Nahansicht ist noch offen. Die reguläre Kriegerlinie enthält weder den gesonderten AoC-Caesar mit Einberufung noch Strategen.

Der [Rust-Kern](../crates/earth-sim/src/warriors.rs) bestimmt Stufe, nächste Freigabe, Preise, Zeiten und Kampfwerte. Die bezahlten Wechsel stehen einmal je Spieler in `upgrades`. Eine Aufwertung erhält Kennung, Auftrag und prozentuale Gesundheit, auch an Bord. So werden 850 von 1.275 LP zu 1.200 von 1.800 LP. Beim Übergang XII → XIII sinkt das Maximum laut beiden Katalogen von 5.730 auf 5.600 LP. Ein laufender Auftrag erhält den neuen Typ und behält unter `trainedAs` die bezahlte Stufe. Restzeit und Rückzahlung bei Abbruch bleiben unverändert.

Der [lokale Abgleich](../tools/check-warriors.mjs) verglich am 30.12.2026 nach `npm run build:kernel` mit `node tools/check-warriors.mjs` die privaten Tabellen Objekte, Kampf, Upgrades und Typwechsel. EE ergab zwölf Stufen und elf Wechsel, AoC dreizehn Stufen und zwölf Wechsel. Bei der letzten Stufe ist das Ausbildungsangebot des Blocks XV ausschlaggebend. Das Epochenfeld des Kampfobjekts allein nennt XIV. Die Zeitumrechnung folgt dem bisherigen Flussszenario. Freigabe bei spätem Start, parallele Ausbildung, Schadensübernahme und Moralwerte sind noch mit laufenden Referenzpartien zu vergleichen.

Vier Spielstände aus einem separaten Build von `b27f250` ließen sich mit der neuen Version laden. In beiden Profilen ergab das Replay nach 159 und 360 Schritten dieselbe Prüfsumme wie der ältere Stand, einmal während und einmal nach der Ausbildung von Gilgamesch.

`node --test tests/warrior-line.test.js` prüft die ganze Linie, verweigerte Sprünge, Abbruch, konkurrierende Zentren, Passagiere, Speicherung und Replay. `node tests/warrior-line.mjs` prüft gegen Docker die beiden äußeren Wechsel mit Neuladen während der Aufwertung. In Chromium 151.0.7922.34 unter Linux mit Vulkan auf einer RTX 5070 Ti und Ryzen 7 7800X3D lieferten beide Szenen bei 1920 × 1080 jeweils 59,4 WebGL-Renderaufrufe pro Sekunde über fünf Sekunden. Beide Spielstände entsprachen dem Replay, in EE bis Schritt 712 und AoC bis Schritt 868.

[Hannibal in der Bronzezeit](bilder/helden/hannibal.jpg) · [Kei Sato im Weltraumzeitalter](bilder/helden/sato.jpg)

## Einberufung in AoC

Der [lokale Abgleich](../tools/check-conscription.mjs) für #249 trennt zwei Varianten mit gleichen Kampfwerten. Hannibals Aufwertung und die regulären Ausbildungsorte führen zum normalen Cäsar (171). Nur der gesonderte Cäsar (772) ist zusammen mit zwei weiteren Figuren als Anwender der Einberufung eingetragen. Sein Ausbildungsort ist eine besondere Einzelspielersiedlung. Die gemeinsame Aufwertung ist kein Beleg für eine Freischaltung im freien Spiel.

Im lokalen Technikbaum kostet die Fähigkeit 1920 im Goldfeld 25. Die Anwender sind Senator, Marius und der gesonderte Cäsar. Der Effekt 1474 verbindet Bürgergruppe 92 und Pilumwerfer 96. Die lokale AoC-Liesmichdatei ordnet die Fähigkeit dem Einzelspieler zu. In drei von sechs römischen Szenarien sprechen Missionshinweise die Einberufung an. Der erste Auftrag mit Marius bestätigt den Zieltyp. Diese Hinweise belegen keine allgemeine Verfügbarkeit für Cäsar.

Im eigenen [Szenario](szenarien/aufgebot.json) einen [Konsul auswählen](bilder/helden/aufgebot.jpg), **Einberufen** drücken und einen eigenen Bürger ohne Ladung anklicken. Ein erfolgreicher Auftrag kostet 25 Gold. Der Bürger bleibt am selben Ort, behält Identität und proportional seine Lebenspunkte, beendet seine Arbeit und wird zum Pilumwerfer. Der Platzbedarf bleibt gleich. **Esc** beendet die Zielwahl, **Anhalten** unterbricht einen laufenden Auftrag. Nach Bewegung und Bekehrung prüft der Server Zugehörigkeit, Leben, Ladung, Entfernung und Guthaben erneut.

Vorläufig gelten für ein einzelnes Ziel sieben Meter aus dem Feld F120 und zwei Takte aus dem Zeitwert 1000 bei der beschleunigten Szenariouhr. Die [Rust-Regel](../crates/earth-sim/src/conscription.rs) und der Umgang mit Aufträgen sind Spielentscheidungen. Die Laufzeitmessung, weitere Anwender und ein möglicher Flächeneffekt bleiben unter #250 offen. Die Taste D bewegt die Kamera.

Nach dem Kernel-Build prüft `node tools/check-conscription.mjs` die lokalen Verknüpfungen. `node --test tests/conscription.test.js` prüft unter anderem Abbruch, Speicherstand und Replay. `node tests/conscription.mjs` importiert den Entwurf gegen Docker und gewinnt mit zwei Aufträgen und Neuladen dazwischen. In Chromium 151 bei 1920 × 1080 stimmten beide Endstände bei Takt 47 und 48 mit ihren jeweiligen Replays überein.

## Strategen und Feldheilung

Neue reguläre Partien ab Heldenversion 3 bieten im Stadtzentrum und in der Hauptstadt eine zweite Reihe an (#237). Wer einen Strategen ausbildet, belegt denselben Platz wie ein Krieger, auch in der Warteschlange und an Bord. Beide Reihen lassen sich getrennt für jeweils 100 Gold in sechs Sekunden um eine Stufe verbessern. Der letzte Kriegerwechsel in AoC kostet abweichend 125 Gold. Ältere Spielstände behalten ihr bisheriges Angebot.

| Epoche | Strategen | Nahrung | Gold | Ausbildungszeit |
|---|---|---:|---:|---:|
| III–IX | Sargon, Alexander, Karl, Wilhelm, Isabella, Elisabeth, Bismarck | 430 | 360 | 32 s |
| X–XII | Clara Brandt, Léon Moreau, Sofia Keller | 480 | 400 | 36 s |
| XIII–XIV | Amir Nasir, Hana Ito | 540 | 450 | 36 s |
| XV (AoC) | Inés Vela | 600 | 500 | 36 s |

Ab X verwenden wir eigene Figuren. Der [lokale Vergleich](../tools/check-warriors.mjs) bestätigt die Ausbildungs- und Kampfwerte der [Rust-Tabelle](../crates/earth-sim/src/strategists.rs) sowie elf Wechsel in EE und zwölf in AoC. Das Handbuch beschreibt im Abschnitt zur Heilung die automatische Versorgung befreundeter Verletzter.

In Flusswacht heilt ein Stratege bei jedem dritten vollen Spielsekundentakt bis zu 25 LP im Umkreis von sechs Metern. Er behandelt einen anderen eigenen oder gegenseitig verbündeten Soldaten, Bürger, Hund, Priester oder Propheten. Vorrang hat das Ziel mit dem größten möglichen Heilbetrag, bei Gleichstand entscheidet die Reihenfolge der Simulation. Der Stratege kann gleichzeitig kämpfen. An Bord pausiert die Heilung. Die Werte orientieren sich am Versuchsgefecht. Reichweite, Zeitraster und Zielwahl sind noch im Original zu vermessen. Die KI rekrutiert weiterhin nur Krieger.

Die [Rust-Regeln](../crates/earth-sim/src/strategists/actions.rs) führen sowohl die gezielte als auch die automatische Feldheilung pro Takt aus. Ab Heldenversion 5 hat ein gezielter Auftrag Vorrang (#248). Einen Strategen auswählen und mit der rechten Maustaste auf eine verwundete befreundete Landeinheit klicken. Alternativ **Heilen** wählen und das Ziel anklicken. **Esc** beendet die Zielwahl, **Anhalten** den laufenden Auftrag. Der Stratege folgt dem Ziel bis auf sechs Meter und versorgt es im normalen Takt. Das Ziel erhält pro Takt höchstens eine Behandlung, auch im Bereich eines Krankenhauses. Bei voller Gesundheit, Tod, Sichtverlust oder Ende des gegenseitigen Bündnisses endet der Auftrag. Die automatische Versorgung kann danach wieder einsetzen. Das Handbuch beschreibt den Rechtsklick ausdrücklich für Sanitäter. Die Übertragung auf Strategen ist eine eigene Entscheidung.

`node --test tests/field-orders.test.js` prüft Bewegung, Priorität, Abbruch, Speicherstände und Replay. `node tests/field-orders.mjs` benötigt einen laufenden Server und prüft beide Bedienwege mit je zwei Browsern. Bei 1920 × 1080 stiegen die Lebenspunkte eines Bürgers sowohl über [Heilen in EE](bilder/helden/heilen.jpg) als auch per [Rechtsklick in AoC](bilder/helden/heal.jpg) von 35 auf 65. Die beiden Spielstände nach Schritt 390 stimmen mit ihren Replays überein.

Nach `npm run build:kernel` prüfen `node tools/check-warriors.mjs` mit lokalen Daten und `node --test tests/strategists.test.js` die Stufen, Einsätze, Spielstände und Replays. `node tests/warrior.mjs --strategists` prüft Ausbildung und Kosten. `node tests/warrior-line.mjs --strategists` prüft gegen Docker die erste und letzte Beförderung mit Neuladen während des Auftrags.

Bei 1920 × 1080 in Chromium 151.0.7922.34 unter Linux mit Vulkan auf einer RTX 5070 Ti und Ryzen 7 7800X3D ergaben fünf Sekunden nach der Beförderung von [Alexander](bilder/helden/alexander.jpg) 58,2 und von [Inés Vela](bilder/helden/vela.jpg) 44,6 Renderaufrufe pro Sekunde. Parallel liefen weitere Tests. Die Messung gilt nur für diese beiden kleinen Szenen. Die gespeicherten Zustände nach 712 und 864 Schritten stimmen mit den Replays überein. Die automatische Transparenz blendet in diesen Ansichten zu viel vom Stadtzentrum aus (#238).

## Schlachtruf

In regulären Partien ab Heldenversion 4 einen Strategen auswählen, **C** oder **Schlachtruf** drücken und eine sichtbare feindliche Landeinheit anklicken. Esc bricht die Zielwahl ab. Die Taste ist umbelegbar. Ältere Belegungen behalten ihre Tasten. Der Angreifer sieht die verbleibende Erholungszeit. Betroffene Einheiten zeigen für die Dauer der Wirkung den Zustand „Demoralisiert“ an.

Das lokale Handbuch beschreibt im Abschnitt „Battle Cry“ die Auswahl eines Gegners als Mittelpunkt. Seite 139 beschränkt die Wirkung auf Landtruppen und nennt eine Sonderregel für bisher fehlende Cybers. Außerdem dürfen sich Heilung durch Hospital und Stratege nicht addieren. Treffen beide im selben Schritt zusammen, gilt ab Version 4 der größere Heilbetrag. In der Testpartie steigt die Gesundheit von 10 auf 35 LP. Version 3 behält für Replays den alten Wert 37.

Die [Rust-Regeln](../crates/earth-sim/src/strategists/actions.rs) prüfen Auftragsfreigabe, altern Erholungs- und Demoralisierungszähler einschließlich Passagieren, wenden vorläufig 8 m Zielreichweite und 8 m Radius um die aktuelle Zielposition an und lösen den Flächenwirkungstakt vollständig in Rust aus. Nach fünf Schritten verliert jedes betroffene feindliche Landziel für 50 Schritte seine Moral. Erneute Treffer setzen die Dauer zurück. Gebäude und Schiffe bleiben verschont. Der [Adapter](../src/battle-cry.js) liefert Sichtfilterung und Tarnung; bei Sichtverlust, Tod, Wechsel der Feindbeziehung oder Überschreiten der Reichweite bricht der Auftrag ab. Auch ein Abbruch verbraucht die Erholungszeit von 100 Schritten nach der geplanten Ausführung. Reichweite, Dauer, Wirkung und Abbruchkosten sind noch mit beiden Originalausgaben abzugleichen.

`node --test tests/battle-cry.test.js` prüft das Gefecht mit Sargon gegen Gilgamesch. In beiden Profilen verliert ein Bürger bei einem Speertreffer mit zwei Moralstufen 12 LP und unter dem Schlachtruf 15 LP. Nach Ablauf wirken die zwei Stufen wieder. Der Test umfasst auch den Rand des Kreises, Kriegsnebel, Abbruch, Speicherprüfung und Replay.

`node tests/battle-cry.mjs` prüft zwei Browserplätze auf demselben Docker-Server. Beide Clients sahen die Wirkung in [EE](bilder/helden/schlachtruf.jpg) ab Schritt 347 und in [AoC](bilder/helden/battle-cry.jpg) ab Schritt 351. Die gespeicherten Zustände nach 450 und 452 Schritten entsprachen dem jeweiligen Replay. Bei 1920 × 1080 pro Client mit Chromium 151.0.7922.34 unter Linux, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D lieferte die angreifende Ansicht über fünf Sekunden 31,9 und 23,6 Renderaufrufe pro Sekunde. Parallel liefen weitere Tests. Diese Messung erreicht das Leistungsziel nicht.

## Kontrolliertes Gefecht

Das [Rust-Modell](../crates/earth-sim/src/abilities.rs) in Version 3 simuliert zwei Seiten mit zehn Schritten pro Sekunde. Es ist ein eigenständiger Versuch zu #76. Die [Live-Partie](tempel.md) ergänzt Priester, Propheten und Tempelforschung. Gezielte Heilung bleibt auf diesen Versuch beschränkt. Der Schlachtruf im Versuch ist auf den Strategen zentriert. Die Live-Partie verwendet die Position des gewählten Gegners. Das Browserbeispiel verwendet ein separat gebautes WASM-Modul.

Die [Einheitenübersicht](recherche/einheiten.md) nennt die beiden Heldenrollen ab Epoche 3, Priester und Propheten ab Epoche 1 sowie den Schutz der Universität ab Epoche 3. Die [Forschungsübersicht](recherche/forschung.md) belegt die Stufen der Universität in 4, 6, 8, 10 und 13. Die Radien von 8 bis 13 m sind im [Universitätsabgleich](epochen.md#bekehrungsschutz) belegt. Alle weiteren numerischen Wirkungen, Zeitpunkte, Einschränkungen und die konkrete Auswahl der Katastrophen sind vorläufige Szenariowerte. Messungen aus Originalpartien fehlen.

## Entscheidungen pro Schritt

- Jede aktive Einheit besitzt eine dauerhafte Kennung. Ein Ziel muss beim Start und in jedem weiteren Schritt noch leben, in Reichweite bleiben und die passende Seite und Rolle haben. Bewegung des Ausführenden, Stoppen oder Tod beenden die Vorbereitung. Ausgegebene Energie und Erholung bleiben verbraucht.
- Ein Krieger gibt in 8 m Umkreis zwei Moralstufen bis zum Maximum von zehn. Mehrere Krieger summieren sich nicht. Der Schlachtruf des Strategen unterdrückt nach fünf Schritten für 50 Schritte die Moral gegnerischer Einheiten innerhalb von 8 m. Die Heilung stellt nach zehn Schritten bis zu 25 Lebenspunkte eines anderen verbündeten Kämpfers in 6 m Entfernung wieder her. Die anschließende Erholung dauert beim Schlachtruf 100, bei der Heilung 20 Schritte.
- Der Priester bekehrt nach 30 Schritten gegnerische Infanterie in höchstens 8 m Entfernung und erholt sich 60 Schritte. Helden, Spezialisten und Gebäude sind im Versuch immun. Eine Universität der Zielseite schützt zunächst bis einschließlich 8 m, dann je Forschungsstufe 1 m weiter. Auch bestehende Universitäten verwenden die aktuelle Stufe. Die Zerstörung beendet den Schutz sofort. Eine unterbrochene Bekehrung beginnt danach nicht von selbst neu.
- Die Zielseite wechselt nur bei freiem Platz einschließlich reservierter Aufträge. Bei gleichzeitigem Abschluss entscheidet die aufsteigende Kennung der Priester. Die Einheit behält Kennung und Lebenspunkte. Jede mobile Einheit belegt im Versuch einen Platz.
- Ein Prophet startet mit 100 Energie und regeneriert alle zehn Schritte zwei Punkte bis 100. Der Zielpunkt darf höchstens 16 m entfernt sein. Der erste Impuls folgt nach zehn Schritten, weitere alle zehn Schritte. Nach dem Auslösen bleibt das Gebiet auch ohne den Propheten aktiv. Seine Erholung dauert 30 Schritte. Jeder Impuls prüft die aktuellen Positionen. Ein eigener Tempel schützt im Radius von 8 m. Gleichzeitig fällige Effekte berücksichtigen denselben Gebäudebestand. Verbündete erleiden keinen Schaden.

## Ergebnisse auf nativem Rust und in Chromium

Am 30.12.2026 mit Chromium 151.0.7922.34 verglich der [Test](../tools/check-abilities.mjs) für EE in Epoche 14 und AoC in Epoche 15 jeweils Sturm und Beben. Alle 484 Zeilen des [Beispiels](../crates/earth-sim/examples/abilities.rs) mit Schritt, Lebenspunkten, Moral, Besitzer, Energie und Katastrophenschaden stimmten zwischen beiden Ausführungen überein. Beide Profile verwenden dieselben Versuchswerte.

| Katastrophe | Energiepreis | Radius | Impulse | Schaden je Impuls | Energie nach 120 Schritten | Rest-LP mit Schutz nur beim ersten Impuls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sturm | 40 | 5 m | 4 | 6 | 84 | 82 von 100 |
| Beben | 70 | 7 m | 3 | 12 | 54 | 76 von 100 |

Ein Treffer mit Grundschaden 20 zog bei einer Grundstufe und zwei Stufen Kriegermoral 16 LP ab. Unter dem Schlachtruf waren es 20. Die Heilung erhöhte 64 auf 89 LP. Die Universität verhinderte durch die erste Radiusstufe in Schritt 29 die für Schritt 30 vorgesehene Bekehrung. Nach ihrer Zerstörung und einem neuen Auftrag in Schritt 90 wechselte das Ziel in Schritt 120 die Seite.

```sh
cargo test --locked -p earth-sim --test abilities
cargo run --locked --release -p earth-sim --example abilities
npm ci
npx playwright install chromium
node tools/check-abilities.mjs
```

[Weitere Grenzfälle](../crates/earth-sim/tests/abilities.rs) prüfen alle fünf Schutzstufen, zwei konkurrierende Bekehrungen, Abbruch, Überheilung, volle Bevölkerung, Immunität, Energieknappheit und Reichweitengrenzen. Der Vergleich prüft die Reproduzierbarkeit der Regeln. Offen sind der Abgleich der Zahlen mit beiden Ausgaben, weitere Katastrophen, religiöse Forschung, Sichtprüfung im Netzspiel und die dauerhafte Speicherung laufender Fähigkeiten.
