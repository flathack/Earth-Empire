# Ein Volk wählen

1. Im Spiel oben links den Raumnamen anklicken. Unter **Regelwerk** bietet das Grundspiel 21 Völker und The Art of Conquest weitere 24.
2. **Mein Volk wählen** öffnen, mit den Pfeilen Figuren und Boni vergleichen und **Übernehmen** drücken.
3. Das Volk für **Computer** wählen oder **Anderes Volk für den Computer auslosen** drücken. Die Auslosung lässt das eigene und das zuletzt gewählte Computervolk aus. Die Auswahl ist vor dem Start sichtbar und kann geändert werden. Für eine große Welt **Zufallskarte** und **Titanisch (1024 m)** einstellen. **Neue Partie gegen Computer** starten.
4. Im Mehrspielerbereich die Völkerwahl für die Lobby aktivieren. Jede Person wählt ihr Volk vor dem Start. Der Gastgeber verwaltet auch die Computerplätze.

[Auswahl mit aktiven Boni](bilder/figuren/auswahl.jpg) · [Spielstart auf Titanisch](bilder/figuren/titanisch.jpg) · [Sechs Varianten der Bürger im Modellvergleich](bilder/figuren/voelker.jpg)

Die historischen Namen ergänzen die bisherigen Spielvorlagen, etwa Auenbund · Ägypter und Bergstädte · Inka. Zuordnung, Farben, Schnitte und Boni sind eigene Gestaltungsentscheidungen. Die Vorschau verändert die Spielregeln nicht. Eigene Entwürfe und Partien ohne Boni sind weiterhin möglich.

## Bürger vor dem Start ansehen

Im Dialog **Volk wählen** zeigt die Vorschau drei Bürger in den Farben des gewählten Platzes. **Andere Bürger** wechselt zwischen vier Dreiergruppen. Beim Blättern bleiben Gruppe und Epoche zum Vergleich erhalten. Mit **Gewänder vergleichen** zeigt die Vorschau bei jedem Volk die erste Epoche mit eigenem Gewand. Ausschalten bringt dich zur vorherigen Vorschau zurück. Wählst du eine Epoche von Hand, endet der automatische Vergleich. Die **Vorschauepoche** startet mit der eingestellten Startepoche und lässt sich zum Vergleich wechseln. Das ändert weder die Startepoche noch die Boni. Die Vorschau ist auch in der Lobby für die selbst verwalteten Plätze verfügbar. Freie Entwürfe ohne feste Vorlage behalten den Bonus-Editor.

[Gewänder vergleichen](bilder/figuren/vergleich358.jpg) · [Deutsche Ansicht](bilder/figuren/auswahl350.jpg) · [Englische Ansicht auf schmalem Bildschirm](bilder/figuren/mobil350.jpg)

Die Standbilder entstehen lokal bei einem Wechsel der Auswahl. Der Browser nutzt die Spielmodelle und den vorhandenen WebGL-Kontext. Eine eigene Kopie des Stoffmaterials hält die Vorschau vom Kriegsnebel der laufenden Partie unabhängig. Rust ordnet beiden Ansichten dieselben Vorlagen zu. Es werden keine neuen Daten zwischen den Spielern ausgetauscht.

## Darstellung und Grenzen

Die eigene Vorlage kombiniert acht Stofffarben und sechs Schnittvarianten. In frühen Epochen unterscheiden sich Kragen, Schulterüberwurf, Gürtel und Saum. Spätere Mäntel greifen die Farben auf. Rust kombiniert zwölf Gesichtsformen, zwölf Farbvarianten und sechs Frisuren mit oder ohne Bart pro Vorlage anders. Alle Völker haben Zugriff auf die gesamte Palette. Pro Volk gibt es zwölf feste Kombinationen. Die Zuordnung bleibt beim Zoomen und Arbeiten erhalten. Die sechs Körperformen stehen allen Völkern offen. Für alle 45 Vorlagen gibt es [eigene Gewänder](gewaender.md) in ausgewählten Epochen. Diese sind in der Vorschauepoche mit **Gewand** markiert. Außerhalb dieser Epochen teilen sich die Vorlagen allgemeine Schnitte.

Die Spielansicht bekommt nur die eigene vollständige Vorlage. Gegnerische Kontakte behalten die neutralen Figuren mit Teamfarben. So bleiben die gegnerischen Boni verborgen. Auch eigene Entwürfe und Partien ohne Vorlage verwenden die Standardmodelle.

## Prüfung

Chromium mit Vulkan auf einer RTX 5070 Ti, 1920 × 1080 Pixel, Mittelmeer 1024 m, Startwert 42, Ägypter gegen Inka. Nach 30 Bildern Aufwärmzeit ergaben 120 Bildintervalle rund 60 Bilder pro Sekunde in der Startansicht. Die Messung erfasst die Browser-Bildfolge vor einer großen Schlacht. Der Modellvergleich zeigt sechs einzelne Spielfiguren in einer separaten Testszene.

`node --test tests/wardrobe.test.js` prüft die Namen und Vorlagen gegen Rust sowie den Modellwechsel. Mit laufendem Server prüfen `node tests/solo-civ.mjs` und `node tests/civilizations.mjs` die Auswahl und das erneute Laden.

## Prüfung der Vorschau (#324)

`node tests/solo-civ.mjs` prüft alle 45 Vorlagen in der Renaissance, einen Epochenvergleich, alle vier Dreiergruppen und unveränderte Starteinstellungen. Der Test zählt Farbabstufungen in jedem Bilddrittel. So fällt ein Kriegsnebel auf, der beim ursprünglichen Versuch zwei der drei Bürger als einfarbige Silhouetten darstellte. Die Ansicht wurde in Chromium mit 390 × 800, 960 × 660, 1280 × 660 und 1280 × 800 Pixeln geprüft.

`node tests/civilizations.mjs` prüft zwei Clients mit Entwurf und Vorlage, den Wechsel der Vorschauepoche und das Neuladen. Bei 1280 × 800 Pixeln meldete der kurze Test nach dem Neuladen auf der RTX 5070 Ti in beiden Partien 60 FPS. Die Vorschau selbst ist ein Standbild. `node tests/person-epochs-live.mjs` prüft fremde und eigene Figuren in beiden Regelwerken.

## Metallurgie

Wähle unter **The Art of Conquest** die Vorlage **Grenzmark · Skythen**. In neuen Partien deckt Eisen fehlendes Gold beim Bezahlen und umgekehrt. Der Bonus gilt ab der ersten Epoche. Die [Völkerwahl](bilder/figuren/metallurgie.jpg) erklärt die Regel. Im Spiel zeigt der Tooltip die tatsächliche Zahlung. Kostet ein Prophet 200 Gold und du hast 100 Gold, nimmt die Ausbildung zusätzlich zu den Nahrungskosten 100 Gold und 100 Eisen. Fehlt insgesamt Metall, wird nichts abgezogen.

Die Warteschlange merkt sich die Aufteilung für den Abbruch. Beim Abriss einer Baustelle erhältst du den unverbauten Anteil je Rohstoff abgerundet zurück. Tribute bleiben unverändert. Alte Partien ohne das Merkmal `metallurgy: 1` behalten ihre bisherigen Kosten. Die [KI](ki.md#metallurgie-der-skythen) berücksichtigt den Ersatz auch bei Einkauf, Abbau und Expansion.

Die lokale Gold-Edition beschreibt den automatischen Ersatz in `readme_aoc.txt` (Zeilen 324–326) für das Königreich Italien. Die Zuordnung zur AoC-Vorlage 16 folgt unserer Projekttabelle. Der Kurs 1:1 ist eine eigene Entscheidung bis zum Vergleich im laufenden Original. Das Feld F108 der lokalen Spezialkräftetabelle belegt keinen Wechselkurs.

Nach dem Kernel-Build prüft `node --test tests/metallurgy.test.js` beide Richtungen, Profilgrenzen, Abbruch, Speicherstände und Replay. Mit laufendem Server prüft `EARTH_URL=http://127.0.0.1:8081 node tests/metallurgy.mjs` die Völkerwahl und Zahlung in Chromium auf Deutsch und Englisch einschließlich Neuladen.

## Fortgeschrittener Bergbau

Wähle unter **The Art of Conquest** die Vorlage **Steilküste · Portugiesen**. Ab Epoche I passen sieben Bürger an dieselbe Gold-, Eisen- oder Steinmine und an jede Beerenstelle. Für die anderen Völker gilt in neuen freien Partien die Grenze von sechs. [Völkerwahl mit Hinweis](bilder/figuren/bergbau.jpg). Während der Partie erklären das Zivilisationsfenster und die Hinweise an den Rohstoffen die Kraft.

Jeder Auftrag reserviert den Platz auch für den Weg zum Lager. Überschreitet eine Gruppe die Grenze, bleibt ihr bisheriger Auftrag erhalten. Bei einer erneuten Zuweisung zählen die ausgewählten Bürger nur einmal. Die Suche nach der nächsten Quelle und die KI beachten die Grenze. An gemeinsam genutzten Stellen zählen alle bereits zugewiesenen Bürger. Ob noch ein Platz frei ist, bestimmt die Kraft des auftraggebenden Spielers. Diese Regel für gemischte Gruppen muss noch im Original verglichen werden.

Das lokale Grundspielhandbuch nennt auf den PDF-Seiten 71 und 81 die Grenze von sechs. Das Erweiterungshandbuch auf S. 21 und `readme_aoc.txt` in den Zeilen 352–354 nennen Russland und alle Epochen. Die lokale Tabelle der Spezialkräfte bestätigt sieben Plätze. Die Zuordnung zu den Portugiesen folgt der bereits vorhandenen Projekttabelle für Vorlage 21. Das separate [Orbit-Szenario](weltraum.md) behält seine zeitlich begrenzte Variante.

Neue freie Partien speichern `harvest: 2`. Bei alten Ständen und Szenarien bleiben sechs Plätze an Minen und die bisher unbegrenzte Zuweisung an Beeren erhalten. Die Revision muss mit dem Beginn der Wiederholung übereinstimmen. `node --test tests/mining.test.js` prüft Gruppen, KI, Sicht, erschöpfte Quellen, Spielstände und Replay. `node tests/mining.mjs` prüft mit Docker und Chromium die Wahl, acht Bürger, den abgewiesenen Zusatzauftrag und den Wiederbeitritt.

## Expansionismus

Wähle unter **The Art of Conquest** die Vorlage **Freihäfen · Suaheli**. Ab Epoche I können Bürger direkt ein Stadtzentrum gründen. Die [Bauvorschau](bilder/figuren/expansion-vorschau.jpg) zeigt das Gebäude am frei gewählten Ort. Nach der Fertigstellung kannst du im [Stadtzentrum](bilder/figuren/expansion-zentrum.jpg) sofort Bürger ausbilden. Auch die KI nutzt den Direktbau für ein zusätzliches Lager an der Mine.

Die lokale Datei `readme_aoc.txt` nennt in Zeilen 328–330 das Osmanische Reich und alle Epochen. Die Zuordnung zu den Suaheli folgt der Projekttabelle für Vorlage 19. Laut lokaler Gebäudetabelle kosten Siedlung und Stadtzentrum jeweils 100 Holz und haben dieselbe Grundbauzeit von 45 000 Tabelleneinheiten (90 Simulationsschritte vor Modifikatoren). Das Zentrum hat 4 000 statt 2 000 Basistrefferpunkte. Die Startbesetzung von fünf Plätzen ohne Verbrauch von Bürgern folgt dem Mindestwert des eigenen Stadtzentrumsmodells. Ein Vergleich dieser Besetzung im laufenden Original steht aus.

Neue freie Partien mit dieser Vorlage verwenden `construction: 3`. Der Server bestimmt für jeden Bauherrn über den Rust-Kern die Gebäudestufe des Siedlungsauftrags. Ältere Spielstände und Wiederholungen behalten die bisherige Regel. Das separate [Orbit-Szenario](weltraum.md) bleibt unverändert.

`node --test tests/expansionism.test.js` prüft unter anderem Bau, Abbruch, KI, Speicherung und Wiederholung. `node tests/expansionism.mjs` prüft die Völkerwahl und den Bau im Browser auf Deutsch und Englisch einschließlich eines Gegenversuchs im Grundspiel.

## Erkundung

Wähle unter **The Art of Conquest** die Vorlage **Hügelland · Zapoteken**. In Epoche VI bis X genügt der fünfte Bürger in der Siedlung oder der fünfzehnte im Stadtzentrum. Der Aufstieg kartiert einmalig das Gelände im Umkreis von 50 m. Das Startzentrum löst die Fähigkeit nicht aus. Ein späterer Epochenwechsel deckt keine weiteren Flächen auf.

| Siedlung vor dem fünften Bürger | Stadtzentrum nach dem Aufstieg |
| --- | --- |
| ![Ufer im unerforschten Gebiet](bilder/figuren/erkundung-vorher.jpg) | ![Erkundeter Flusslauf im Kriegsnebel](bilder/figuren/erkundung-nachher.jpg) |

Die Aufdeckung gilt für den Besitzer. Die erkundeten Flächen bleiben auf seiner Karte, auch nach einem Wiederbeitritt. Der Rust-Kern markiert unbekanntes Gelände als erkundet und lässt aktuell sichtbares Gelände unverändert. Die Fähigkeit liefert weder neue Feindkontakte noch Angriffsziele. Für neue Partien trägt der Spieler die Regelversion `exploration: 1`. Alte Spielstände und Wiederholungen behalten ihre bisherige Sicht.

Die lokale Datei `readme_aoc.txt` nennt unter „Exploration“ England, die Epochen VI–X und den Bau von Stadtzentren und Hauptstädten. Vorlage 8 gehört im Projekt zu den Zapoteken. Den Wert 50 aus Feld F132 der lokalen Spezialkräftetabelle interpretieren wir vorläufig als Radius in Metern. Die Maßeinheit, die Aufdeckung beim Aufstieg und die Sicht auf Kontakte müssen noch im laufenden Original verglichen werden. Das [Orbit-Szenario](weltraum.md) behält seine eigenen Zeit- und Sichtregeln.

`node --test tests/exploration.test.js` prüft beide Aufstiege, Epochen, Sichtrechte, Kompatibilität und Wiederholungen. `node tests/exploration.mjs` prüft Wahl, Stadtgründung und Neuladen mit Chromium gegen Docker, einschließlich des Grundspiels als Kontrolle.

## Versicherung

Wähle unter **The Art of Conquest** die Vorlage [Südhang · Georgier](bilder/figuren/versicherung.jpg). Die Versicherung gilt ab Epoche I. Stirbt ein ausgebildeter Bürger für 50 Nahrung, kommen fünf Nahrung zurück. Ein zerstörtes Haus für 50 Holz und 40 Stein bringt fünf Holz und vier Stein. Rust rundet jeden Rohstoff pro Verlust ab. Beim Untergang einer Fähre werden Schiff und bezahlte Passagiere einzeln abgerechnet.

Die ursprüngliche Bestellung bestimmt den Preis, auch bei einer Aufwertung während der Ausbildung oder beim kostenlosen Umbau von Mauer zu Tor. Reparaturen und Aufwertungen erhöhen die Entschädigung nicht. Startobjekte, das Besetzen eines Gebäudes, Abbruch, eigener Abriss und Aufgabe bringen keine Versicherungszahlung. Eine Bekehrung beendet den Anspruch. Bei einem abgebrochenen Bau gilt die reguläre Rückzahlung.

Neue freie Partien speichern die Regelversion `insurance: 1` am Spieler und den ursprünglich gekauften Typ an versicherten Objekten. Der Server bestimmt den Preis aus dem Katalog. Alte Spielstände und Wiederholungen behalten ihre Regeln.

Die lokale Datei `readme_aoc.txt` nennt in Zeilen 300–302 das Byzantinische Reich und alle Epochen. Die Zuordnung zu den Georgiern folgt der Projektvorlage 5. Wir interpretieren F132 der lokalen Spezialkräftetabelle als zehn Prozent. Quote, Rundung, Startobjekte und Sonderfälle sind im laufenden Original noch zu prüfen. Das [Orbit-Szenario](weltraum.md) behält seine eigenen Zeitfenster.

`node --test tests/insurance.test.js` prüft Verlustarten, Kosten, Profiltrennung, Spielstände und Replay. `node tests/insurance.mjs` prüft im Browser die Völkerwahl und den Verlust eines ausgebildeten Bürgers gegen die KI mit Wiederbeitritt vor und nach dem Gefecht.

## Gesandte

Wähle unter **The Art of Conquest** das **Mühlental · Babylonier**. Die Priester dieses Volkes bleiben beim Gehen und Bekehren getarnt. Gegnerische Einheiten und Gebäude entdecken sie im Umkreis von zwei Metern. Wenn der letzte Entdecker außer Reichweite gerät, verlieren direkte Angriffe und gezielte Zauber ihr Ziel. Flächenwirkungen wie ein Vulkanausbruch treffen weiterhin. Eine Universität schützt wie gewohnt vor Bekehrung.

In neuen freien Partien gilt die Kraft ab Epoche I. Sie verändert weder Propheten noch die Tempel anderer Völker. Gegenseitige Verbündete teilen die Sicht und die Entdeckung. Zuschauer sehen öffentliche Kontakte. Ein aufgedecktes Gelände verrät keine Gesandten. Die Gegneransicht und die Computergegner erhalten dieselbe gefilterte Kontaktliste. Bei einem Besitzerwechsel gilt die Fähigkeit des neuen Besitzers. Die Kennung `emissaries: 1` muss in Spielstand und Replay-Start übereinstimmen. Ältere Partien laufen ohne die neue Kraft weiter.

### Quellen und offene Fragen

Das lokale Erweiterungshandbuch auf S. 18–19 und die Datei `readme_aoc.txt` in den Zeilen 308–310 beschreiben die Tarnung und nennen das Königreich Israel. Im Projekt verwendet die freie Partie die Zuordnung der eigenen AoC-Vorlage 15. Das [Orbitalszenario](weltraum.md) hat eigene Laufzeiten und Satelliten. Die privaten Tabellen zu Typwechseln und Effekten bestätigen, dass der Gesandte an die Stelle des Priesters tritt. Die 15 gemeinsamen Forschungswirkungen betreffen Lebenspunkte, Tempo, Bekehrungsreichweite, Zielgruppen und Erholung. Die fünfte Lebenspunkte-Stufe nennt nur den gewöhnlichen Priester. Deshalb entfällt sie im Tempel der Babylonier. Die Verfügbarkeit im Original und der vorläufige Entdeckungsradius müssen in Vergleichspartien geprüft werden (#353).

### Tests

- `node --test tests/emissaries.test.js` prüft unter anderem Sicht auf kleinen und großen Karten, Wachbefehle, Türme, Tempelforschung, Flächenschaden, alte Spielstände und Wiederholungen.
- `EMISSARIES=1 node tests/conversion.mjs` prüft im Docker-Spiel mit zwei Browsern eine verdeckte Bekehrung, Entdeckung und erneute Tarnung.
- `EMISSARIES=1 node tests/space-temple.mjs` prüft das Forschungsangebot in Epoche XV auf Deutsch und Englisch.
- `node tools/check-research.mjs` benötigt die lokalen Forschungsdaten.

## Tarnung

Wähle **The Art of Conquest → Basaltplateau · Azteken**. Ab der Renaissance kannst du die Fähigkeit direkt mit den beiden Arkebusieren der Startarmee ausprobieren. Lass sie zehn Sekunden Spielzeit stehen. Bei Einzelauswahl wechselt die Anzeige zum Status **Getarnt**. Eine Wache ohne Ziel kann sich ebenfalls tarnen.

Gegner innerhalb von zwei Metern und deren wechselseitige Verbündete erkennen die Truppe. Der Status beschreibt die aktive Tarnung und verrät keine nahen Feinde. Sobald sich die Truppe bewegt oder angreift, läuft die Tarnung auch bei sofortigem Halt nach fünf Takten aus. Danach beginnt die Ruhezeit erneut. Beim Einschiffen, Wechsel des Einheitentyps oder Bekehrung geht die Tarnung verloren.

[Getarnter Arkebusier im Spiel](bilder/figuren/tarnung354.jpg)

### Zuordnung und Prüfung

Die AoC-Readme der lokalen Installation nennt in Zeilen 336–338 alle Epochen, zehn Sekunden und eine kurze Verzögerung bis zur Sichtbarkeit. Das Erweiterungshandbuch auf S. 20 beschreibt die automatische Aktivierung. Die Referenz nennt Frankreich. Die freie Partie verwendet die eigene Zuordnung der Vorlage 9. Die Dauer von 0,5 Sekunden und die zwei Meter Naherkennung sind vorläufig (#356). Für das Orbitalszenario gelten weiterhin dessen separate Regeln.

- Der Abgleich mit den sieben verknüpften Gruppen der lokalen Tabellen ergibt 37 von 99 Einträgen des aktuellen AoC-Landkatalogs. Dazu zählen Schleuderer, Fußbogenschützen, Fernkampfinfanterie und ausgewählte Geschütze. Berittene Bogenschützen, Rammböcke und Belagerungstürme gehören nicht dazu. Mit lokalen Exporten prüft `node tools/check-camouflage.mjs` jeden Katalogeintrag.
- `camouflage: 1` am Spieler aktiviert die Regel nur in neuen Partien. Der private Zähler `cover` bleibt in Speicherständen erhalten. Der Gegner bekommt weder den Zähler noch verborgene Ziele in der Schussanzeige. `node --test tests/camouflage.test.js` prüft auch alte Spielstände und Replays.
- `node tests/camouflage.mjs` prüft zwei Browser an einem Docker-Server, den Countdown, die Naherkennung und die Rückkehr in den Kampf. Für die [Lastmessung](bench/README.md#zielwahl-bei-tarnung) gibt es einen getrennten Versuch.

## Brandpfeile

In einer neuen freien Partie mit **The Art of Conquest** und **Hochland · Äthiopier** einen oder mehrere einfache Bogenschützen (ab III), Kompositbogenschützen (ab V) oder Langbogenschützen (VI) auswählen. **Brandpfeile** drücken und ein brennbares feindliches Gebäude anklicken. Ein normaler Angriff verwendet weiter gewöhnliche Pfeile. [Brennende Kaserne im Spiel](bilder/figuren/brandpfeile.jpg)

Ein abgeschossener Brandpfeil bleibt auch nach einem Stoppbefehl unterwegs. Der Treffer verursacht normalen Pfeilschaden und kann einen Brand auslösen. Wie beim bestehenden Gebäudefeuer schützen Tempel vor dem Brand. Feuer kann auf nahe Bauten übergreifen. Weitere Treffer verlängern ein laufendes Feuer nicht. Befestigungen, Tempel und Schiffe sind keine gültigen Ziele. Die Materialauswahl folgt vorerst der bestehenden Gebäudeklasse für Feuer.

Das lokale AoC-Handbuch (S. 17) nennt Griechenland und III–VI. Die Readme (Zeilen 288–290) nennt III–VII. Das Projekt verwendet für die Fähigkeit die eigene AoC-Vorlage 1 und vorläufig III–VI entsprechend den Ausbildungsgrenzen. Die Fluggeschwindigkeit folgt der Szenarioregel von zwei Metern pro Takt. Der Wert 0,05 aus Feld F104 der Katastrophe 23 wird versuchsweise als fünf Prozent pro Treffer interpretiert. Epoche VII, Zündchance, Materialien, Schutz und Ausbreitung sind im Original noch zu messen (#359).

- Nach dem WASM-Build vergleicht `node tools/check-flaming.mjs` die drei Typwechsel mit den privaten Kampftabellen und liest den möglichen Wahrscheinlichkeitswert.
- `node --test tests/flaming.test.js` prüft unter anderem Flugzeit, Tempelschutz, Folgeschäden, beschädigte Spielstände und Replay. Bestehende Partien ohne das Spielermerkmal `flaming` behalten das bisherige Verhalten.
- `node tests/flaming.mjs` prüft im Docker-Spiel mit zwei Browsern die Auswahl, Ausbildung, Wiederverbindung, den Angriff und den Brand.

## Palisaden

In neuen freien AoC-Partien mit **Hochwald · Slawen** (Vorlage 12) eine fertige Siedlung, ein Stadtzentrum, eine Hauptstadt oder einen Wachturm auswählen und **Palisaden** drücken. Das einzelne Gebäude erhält in Epoche I bis VI für 120 Takte +4 Rüstung. Bei normalem Tempo sind das zwölf Sekunden. Belagerungswaffen und laufender Brandschaden umgehen den Schutz. Ab Epoche VII entfällt der Bonus.

Nach 100 Takten kann der Spieler erneut ein Gebäude schützen. Zwei Gebäude können daher 20 Takte gleichzeitig geschützt sein. Erneutes Aktivieren am selben Gebäude verlängert den Schutz ohne zusätzlichen Rüstungsbonus. Die Auswahl zeigt den aktiven Bonus. Gegner sehen weder die Vorlage noch die Aktivierungszeiten.

[Dauer und Abklingzeit](../crates/earth-sim/src/orbit/powers.rs) und [Rüstungswirkung](../crates/earth-sim/src/orbit.rs) stammen aus dem eigenen [AoC-Szenario](weltraum.md). Die Zuordnung zu den Slawen, die Einbeziehung der Siedlung und die Zahlenwerte sind vorläufig. Der Vergleich mit der Gold Edition steht aus. Die Fähigkeit errichtet keine Mauer.

Der Befehl `palisades` in Version 1 setzt die Spielerrevision `palisades: 1` voraus. Alte Partien bleiben ohne diese Fähigkeit. Beim Laden prüft der Server die letzten beiden Aktivierungen gegen die aufgezeichneten Befehle. [Simulationstests](../tests/palisades.test.js) vergleichen direkte Treffer, Rammbock, Katapult und Brand sowie Spielstand und Replay. [Chromium](../tests/palisades.mjs) prüft den gespeicherten Aktivierungszeitpunkt und das Gebäude nach sofortigem Neuladen auf Deutsch und nach Ablauf auf Englisch. Anschließend muss der Schutz verschwinden und erneut auslösbar sein. Das Grundspiel dient als Gegenprobe.

## Berittene Aufklärung

Wähle in einer neuen AoC-Partie **Kastilien · Spanier** (Vorlage 24) oder **Bergpässe · Tibeter** (Vorlage 22). In den Epochen VII bis IX haben königliche und kaiserliche Kürassiere, Karabiniere und Dragoner 22 m Sicht. Kaiserliche Kürassiere und Dragoner sind erst in IX verfügbar. Wähle einen einzelnen Reiter und drücke **Fernblick**. Für 10 Spielsekunden sieht er 32 m weit. Die Aufladung dauert ab Aktivierung 12 Spielsekunden und gilt für alle Reiter des Spielers. Die Auswahl zeigt den Radius in Metern und auf der Minikarte.

Verbündete teilen die Sicht, solange das Bündnis beidseitig gilt. Tod oder Einschiffung des Reiters entfernen seinen Sichtkreis. Die Fähigkeit wirkt weder als Sonar noch als allgemeine Tarnaufdeckung. Bei einer Bekehrung geht die aktive Fähigkeit nicht auf den neuen Besitzer über. Der Spielstand speichert die letzte Aktivierung auf Spielerebene. Der Server prüft Spielerrevision, Profil, Vorlage, Befehl und Zeitabstand beim Laden. Ältere Partien ohne `recon: 1` bleiben unverändert.

### Herkunft und vorläufige Werte

Die lokale AoC-Readme ordnet die Fähigkeit **Spanien** zu und nennt die Epochen VII–IX. Die ältere Zuordnung folgt der eigenen [Vorlagenliste im Rust-Szenario](weltraum.md#alle-23-zivilisationskräfte). Die Kennzahl 22 ist die Projektvorlage, keine Original-ID. Die vier Ziele mit Objektkennungen 236, 311, 312 und 2 stehen in der lokal ausgewerteten Gruppe 156 und beim Zauber 7020. Die Kette 649 zur Technik 1039 enthält unter anderem Effekt 1565 mit Sichtwert 10 und Effekt 1547 mit dem Zauber. Für das Freispiel interpretieren wir 10 als zusätzlichen Radius in Metern zur normalen Sicht von 12 m.

Der zweite Zuschlag von 10 m ist vorläufig. Die 100 Takte Dauer und 120 Takte Abklingzeit stammen aus dem eigenen Szenario. Die Originalwirkung, die Bedeutung des Aufladewerts 4 in Effekt 1546 und die Frage nach getrennter Aufladung einzelner Reiter müssen im laufenden Original geprüft werden. Der isolierte Weltraumversuch verwendet weiterhin eigene Regeln.

### Prüfung

- `node --test tests/recon.test.js` prüft alle vier Reitertypen, Ablauf, erneute Aktivierung, alte Spielstände und Replays. Der Kontinentaltest prüft die exakte Sichtgrenze bei 22 und 32 m sowie jeweils einen Millimeter außerhalb, die gemeinsame Sicht und ihren Verlust.
- `EARTH_IMAGE=$(docker compose images -q earth) GPU=1 node tests/recon.mjs` startet zwei Chromium-Profile mit einer vorbereiteten Partie. Für die englische Bedienung zusätzlich `LANG_RECON=en` setzen. Der Test stellt einen ausgebildeten Karabinier 26 m von einem Gegner entfernt auf, aktiviert den Fernblick und lädt die Seite während der Wirkung neu. Er prüft Sichtverlust, Aufladung und das gespeicherte Replay.

[Aufnahme mit aktivem Fernblick](bilder/fernblick.jpg). Bei 1.280 × 800 auf der RTX 5070 Ti mit Vulkan erreichten beide Sprachfassungen in der kleinen Szene rund 60 Animationsaufrufe pro Sekunde, gemessen über jeweils eine Sekunde. Die Messung im Original verfolgt [#479](https://github.com/flathack/Dawn-to-Orbit/issues/479).
