# Belagerungswerkstatt

In einer neuen freien Partie ab Epoche IV Bürger auswählen und die **Belagerungswerkstatt** für 275 Holz auf freiem Land platzieren. Die Vorschau und der Server verwenden die Weltkoordinaten ohne Raster. Die Werkstatt hat 1.250 Grund-LP und benötigt 110 Arbeitstakte. Mehrere Bürger können gleichzeitig bauen.

Bis einschließlich VI in der fertigen Werkstatt einen Rammbock ausbilden, anschließend das Gerät auswählen und ein gegnerisches Gebäude rechts anklicken. Einheiten und andere Rammböcke sind keine gültigen Ziele. Beim Angriff misst die Simulation die Entfernung bis zum Rand des Ziels. Der Balken trifft direkt. Pfeile der einfachen Bogenschützen wirken gegen die Zielfamilie 30 mit zehn Prozent des Grundschadens. Die Waffengattung, Rüstung und Moral fließen zusätzlich in die Berechnung ein.

| Gerät | Ab Epoche | Holz | Gold | Ausbildung | LP | Angriff | Reichweite |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Rammbock](bilder/belagerung/EE-close.jpg) | IV | 80 | 80 | 8 s | 275 | 125 | 0,7 m |
| [Schwerer Rammbock](bilder/belagerung/AoC-close.jpg) | VI | 80 | 80 | 8 s | 325 | 200 | 1,1 m |
| [Katapult](bilder/belagerung/catapult-close.jpg) | IV | 150 | 150 | 10 s | 160 | 85 | 7 m |
| [Tribok](bilder/belagerung/trebuchet-close.jpg) | VI | 150 | 150 | 11 s | 215 | 150 | 8 m |
| [Steinwerfer](bilder/belagerung/stone-thrower-close.jpg) | IV | 160 | 160 | 10 s | 180 | 65 | 5 m |
| [Balliste](bilder/belagerung/ballista-close.jpg) | VI | 160 | 160 | 10 s | 200 | 75 | 6 m |

Wer vor VI startet, bezahlt in VI einmalig 50 Holz und 50 Gold für den Wechsel. Nach 120 Takten wechseln vorhandene Geräte, Passagiere und ausstehende Bestellungen zur schweren Variante. Der relative Gesundheitszustand und [gekaufte Ränge](attribute.md#berittene-bogenschützen-und-rammböcke) bleiben erhalten. Bei einem Start in VI ist die schwere Variante bereits verfügbar. Jeder Rammbock belegt einen Bevölkerungs- und einen Transportplatz.

## Wurfmaschinen

Wer in IV oder V anfängt, kann in VI das Katapult für je 70 Holz und Gold in 16 Sekunden zum Tribok aufwerten. Beim Steinwerfer kostet der Wechsel zur Balliste je 80 Holz und Gold und dauert 15 Sekunden. Bei einem Start in VI stehen beide Nachfolger direkt bereit. Ein bereits bezahlter Auftrag behält seine ursprüngliche Dauer. Alle vier Geräte brauchen je einen Bevölkerungsplatz und zwei Transportplätze.

Ein Gerät auswählen und ein feindliches Gebäude oder eine gegnerische Truppe rechts anklicken. Ein Katapult trifft eine Mauer für 298 LP, ein Tribok für 525 LP. Gegen gewöhnliche Gebäude beträgt der Faktor 1,5, gegen Türme 3 und gegen Mauern und Tore 3,5. Steinwerfer und Balliste haben diesen Bonus nicht.

Die lokalen Kampfwerte in EE und AoC ordnen die Objekte 104 und 105 der Angriffsklasse 6 zu, die Objekte 14 und 144 der Klasse 10. Alle vier verwenden Geschoss 710. Der Spielserver speichert Zielpunkt und Angriffsstufe beim Abschuss. Der Stein fliegt mit vorläufig 2 m je Takt. Ein Ziel kann ausweichen. Feindliche Nachbarn erhalten bis 1,5 m vom Rand ihrer Standfläche halben Schaden. Eigene Einheiten bleiben verschont. Flugtempo, Radius, Fahrt und Nachladezeit sind noch im laufenden Referenzspiel zu überprüfen. Auf Gefällen kann der sichtbare Abschusspunkt vom Wurfarm abweichen.

## Abgleich und Grenzen

Die lokale Gold Edition liefert in beiden Profilen die Werkstatt 63, Geräte 102 und 287, die Aufwertung 737, Angriffsklasse 19 und Verbesserungsprofil 12. Der [Rust-Kern](../crates/earth-sim/src/siege.rs) verwendet den beschleunigten Spieltakt. Auf eine Mauer mit 450 LP entfallen ohne Reparatur vier beziehungsweise drei Treffer im Abstand von acht Takten. Die Zeitwerte, 0,25 m Fahrt je Takt und die Sicht gemäß Flussregeln sind noch im laufenden Original abzugleichen.

Neue freie Partien nutzen `siege` in Version 5 mit 21 Werkstattgeräten. Version 4 behält die 19 Geräte ohne Belagerungstürme. Seit Version 4 fahren sie ab dem ersten Auftrag mit dem jeweiligen Grundtempo. So legen Rammböcke vor einer Verbesserung 0,25 m pro Takt zurück. In Version 1 bis 3 gelten für alte Replays weiterhin 0,45 m pro Takt bis zum ersten Attributkauf des Spielers. Version 3 enthält bereits die Geschütze. Version 2 behält das Angebot mit Wurfmaschinen bis VI, Version 1 die zwei Rammböcke. Ältere Spielstände und Kapitel bleiben unverändert. Ab VII endet die Ausbildung von Rammböcken. Die Werkstatt bleibt bis XIV in EE und bis XV in AoC baubar. Vorhandene Geräte bleiben steuerbar.

## Reproduzieren

Nach `npm run build:kernel` prüfen `node --test tests/siege-speed.test.js tests/siege-tower-model.test.js tests/tower-*.test.js tests/ram.test.js tests/launchers.test.js tests/launcher-*.test.js tests/gun*.test.js tests/ram-*.test.js tests/bodies.test.js tests/siege-workshop.test.js` beide Profile. Die Versuche umfassen Mauern, Tore, Türme, Aufwertungen, Erstattungen und Spielstände. Der lokale Abgleich mit `node tools/check-damage.mjs` vergleicht 4.650 beziehungsweise 4.788 Angriffs- und Zielpaare mit den privaten Tabellen. Der [Katalogtest](regelkatalog.md) prüft zusätzlich die Typwechsel.

`node tests/ram-live.mjs` startet gegen Docker zwei Chromium-Clients je Partie. Die erste Seite lädt während der Ausbildung neu. Die zweite Seite baut eine Mauer. Nach deren Zerstörung zoomt die erste Seite auf die Werkstatt und zählt drei Sekunden lang die Renderaufrufe. Unter Linux mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D bei 1920 × 1080 ergaben sich 59,7 Aufrufe/s in [EE](bilder/belagerung/EE-strike.jpg) und 58,9 in [AoC](bilder/belagerung/AoC-strike.jpg). Die beiden kleinen Szenen geben keine Auskunft über große Schlachten. Die Spielstände bei Takt 266 und 262 stimmten mit den jeweiligen Replays überein.

Mit `node tests/ram-live.mjs --launchers` fahren die vier Geräte vor dem Schuss auf freie Fläche. In vier weiteren Zwei-Client-Partien auf derselben Hardware ergaben sich bei 1920 × 1080 für Katapult, Tribok, Steinwerfer und Balliste 51,3 / 40,6 / 60,0 / 57,8 Renderaufrufe pro Sekunde. Parallel liefen zeitweise weitere Tests. Die Mauer fiel nach 2 / 1 / 7 / 6 Treffern. Alle vier Serverstände stimmten bei Takt 289 / 280 / 414 / 359 mit dem Replay überein. Die Aufnahmen zeigen den aktuellen Entwicklungsstand. Vor allem die Figuren und Gebäudeflächen erreichen das angestrebte realistische Aussehen noch nicht.

## Geschützlinien ab VII

In der Werkstatt eine Linie auswählen. Bei einem späten Spielstart steht die zur Epoche passende Stufe direkt bereit. Wer im laufenden Spiel aufsteigt, kauft die Schritte der Reihe nach. So muss vor der Haubitze erst die Serpentine freigeschaltet werden. Eine zweite Werkstatt kann währenddessen ausbilden. Aufträge behalten ihre ursprüngliche Zahlung und Dauer, auch wenn sie mehrere Aufwertungen überdauern.

| Linie | Erster Eintrag | Spätere Einträge |
| --- | --- | --- |
| Belagerung | VII Basilisk | IX Serpentine, X Haubitze, XIII Paladin |
| Feldgeschütze | VII Feldschlange | IX Bronzekanone |
| Artillerie | VIII Bombarde | X Artillerie, XIII Koloss |
| Panzerabwehr | X 57 mm | XII 120 mm, XIII Thor, XIV Herkules |

| Linie | Ausbildung | Dauer | Kosten pro Aufwertung in Reihenfolge | Dauer je Stufe |
| --- | --- | ---: | --- | ---: |
| Belagerung | 170 Holz, 170 Eisen | 11 s | je 85, 65, 160 Holz und Eisen | 16 s |
| Feldgeschütze | 200 Holz, 175 Eisen | 11 s | 105 Holz, 105 Eisen | 16 s |
| Artillerie | 200 Holz, 200 Eisen | 12 s | je 85, 145 Holz und Eisen | 18 s |
| Panzerabwehr | 70 Holz, 55 Gold | 8 s | je 160, 115, 120 Nahrung und Gold | 12 s |

Feldschlange, Bronzekanone, Bombarde und Artillerie haben Flächenschaden. Die beiden ersten Panzerabwehrkanonen treffen sofort. Die übrigen Geschütze feuern auf einen festen Punkt und treffen nur das anvisierte Ziel, wenn es bei der Ankunft noch dort steht. Der Koloss verschießt einen Impuls, Thor und Herkules Raketen. Auf dem Transportboot belegen Panzerabwehrgeschütze einen Platz, alle anderen Geschütze zwei.

Die [statischen Daten](regelkatalog.md) enthalten widersprüchliche Epochenangaben. Feldschlange und Bronzekanone bleiben vorläufig bis einschließlich IX verfügbar, der Paladin beginnt in XIII. #257 verfolgt die Gegenprobe im Original einschließlich Flugtempo und Flächenwirkung. Die Modelle verwenden drei Detailstufen und animierten Rückstoß. Der Mündungsversatz am Hang ist angenähert.

Der [Skorpion](#skorpion-und-belagerungstürme) bleibt im freien Spiel gesperrt.

## Docker-Prüfung der Geschütze

`node tests/ram-live.mjs --guns` startet je Partie zwei Clients, baut die Werkstatt per Maus und lädt den ersten Client während der Ausbildung neu. Nach einer Fahrt auf freie Fläche beschießt das Geschütz eine gegnerische Mauer mit 450 LP. Beide Clients müssen deren Zerstörung bestätigen. Der Test prüft Anzahl und zeitlichen Abstand der Schüsse. Die gespeicherten Zustände wurden zusätzlich per Replay bis zum angegebenen Takt nachgerechnet.

| Aufnahme | Profil | Epoche | Schüsse | Renderaufrufe/s | Replay-Takt |
| --- | --- | --- | ---: | ---: | ---: |
| [Basilisk](bilder/belagerung/basilisk-close.jpg) | EE | VII | 1 | 57,3 | 271 |
| [Bronzekanone](bilder/belagerung/bronze-cannon-close.jpg) | AoC | IX | 5 | 59,4 | 370 |
| [Artillerie](bilder/belagerung/artillery-close.jpg) | EE | X | 1 | 57,9 | 285 |
| [Herkules](bilder/belagerung/hercules-close.jpg) | AoC | XV | 15 | 58,2 | 356 |
| [Paladin](bilder/belagerung/paladin-close.jpg) | EE | XIII | 1 | 60,0 | 279 |

Linux, Chromium 151 mit Vulkan, RTX 5070 Ti, Ryzen 7 7800X3D, 1920 × 1080. Messdauer je drei Sekunden nach dem Gefecht, zeitweise parallel zu weiteren Tests. Die Aufnahmen der Geschütze stammen noch aus der Zeit vor dem Wechsel der Werkstattmodelle (#258).

`EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/gun-restart.mjs` prüft zusätzlich einen vollständigen Rust-Serverneustart während der Ausbildung des Basilisken und des Herkules. Bei beiden blieben Restzeit, Kosten und Replay erhalten.

## Werkstattmodelle

Die Werkstatt entwickelt sich beim Epochenwechsel am selben Standort weiter. Der Bauplatz bleibt frei wählbar und hat weiter zwei Meter Radius. Die neuen Hallen verwenden drei Bauphasen, Teamfarben, Arbeitsleuchten und Schatten. Das [Fundament mit teils errichtetem Aufbau](bilder/werkstatt/7-build.jpg) und die [Industriehalle aus strategischer Entfernung](bilder/werkstatt/9-far.jpg) zeigen zwei Ansichten neben den Nahaufnahmen.

Die sechs Varianten haben jetzt eine durchgehende Rampe und eine freie Einfahrt. Der Werkstattwagen steht hinten, die Kranlasten hängen über der Fahrspur. Der [Geometrietest](../tests/siege-workshop.test.js) misst die Breite und Höhe von 13 Geschützmodellen und prüft das umschließende Rechteck gegen die Dreiecke beider Detailstufen von der Auffahrt bis zur Hallenmitte. Die breiteste Waffe misst rund 1,87 m, die höchste 2,39 m. Ein weiterer Test tastet je Rampe die mittlere Spur und beide Radspuren ab.

Die Prüfung beschreibt den Einfahrtsquerschnitt. Einige Geschütze sind länger als die Halle. Komplette Belagerungstürme und Rammböcke samt Mannschaft passen nicht durch alle Öffnungen. Die Einheiten erscheinen nach der Ausbildung wie bisher im Freien. Für eine durchgehende Ausfahranimation sind größere Grundstücke und angepasste Produktionswege erforderlich.

| Epochen | Modell und Full-HD-Aufnahme | Dreiecke nah | Dreiecke fern | Renderaufrufe/s nah |
| --- | --- | ---: | ---: | ---: |
| VII–VIII | [Gießerei mit Ofen, Hebezeug und Bronzeguss](bilder/werkstatt/7-close.jpg) | 5.128 | 932 | 54,4 |
| IX–XI | [Industriehalle mit verglastem Sheddach und Laufkran](bilder/werkstatt/9-close.jpg) | 4.372 | 940 | 60,0 |
| XII–XIII | [Montagehalle mit geripptem Bogendach](bilder/werkstatt/12-close.jpg) | 4.916 | 904 | 53,0 |
| XIV–XV | [Fahrzeughalle mit außenliegenden Tragprofilen](bilder/werkstatt/15-close.jpg) | 3.248 | 1.108 | 42,7 |

[Rust](../crates/earth-sim/src/workshop.rs) bestimmt die Modellstufe für Bestand, Vorschau und Vorladen. Ab 25 m Kameradistanz wechselt das Gebäude zur vereinfachten Geometrie, unter 22 m zurück. Diese Differenz verhindert ständiges Umschalten. Im reduzierten Grafikmodus bleibt die Fernstufe aktiv. Die Geometriepuffer werden je Modell geteilt. Die Sichtbarkeit der Bauteile folgt dem Baufortschritt jedes einzelnen Gebäudes.

Die Stahlflächen nutzen in Rust erzeugte, kachelbare 256 × 256 Texturen für Grundfarbe, Normalen, Umgebungsverdeckung, Rauheit und Metallanteil. Die Arbeitsleuchten haben selbstleuchtende Oberflächen. Sie werfen keine eigenen dynamischen Schatten. Die Modelle erreichen noch keine fotorealistische Detailqualität.

Nach dem Docker-Start prüft `node tests/workshop-live.mjs` vier freie Partien mit derselben Bauposition (−19,79166 m, 7,61284 m). Der Test zeichnet Bauphasen und beide Detailstufen auf und prüft die Schatteneinstellungen. Die Tabelle zeigt Messungen im Nahbereich über jeweils drei Sekunden mit Chromium 151, Vulkan auf RTX 5070 Ti, Ryzen 7 7800X3D, Linux und 1920 × 1080. Weitere Tests liefen zeitweise parallel. Die Zahlen gelten für diese kleinen Szenen. `node tests/epoch-switch-live.mjs` prüft zusätzlich in beiden Profilen die Vorschau und den Modellwechsel bis XIV.

## Bedienmannschaft

Zwei Bediener bewegen sich mit jedem Rammbock. Sie gehören zum Modell und benötigen keine eigenen Befehle oder Bevölkerungsplätze. Beim Verlust des Geräts fallen Räder, Balken, Beschläge und Holzsplitter auseinander. Die Trümmer verschwinden nach 6,05 Sekunden Spielzeit. Die Teile folgen der lokalen Ebene des Fahrgestells. Einzelne Bodenstöße an steilen Hängen werden noch nicht simuliert. Kleidung und Gesichter wirken aus der Nähe noch stilisiert.

| Marsch | Treffer | Zerfall | Trümmer |
| --- | --- | --- | --- |
| [EE](bilder/belagerung/crew/EE-march.jpg) | [AoC](bilder/belagerung/crew/AoC-strike.jpg) | [EE](bilder/belagerung/crew/EE-collapse.jpg) | [AoC](bilder/belagerung/crew/AoC-wreck.jpg) |

Der Browser-Test `node tests/ram-crew-live.mjs` erzeugt diese Nahaufnahmen bei 1920 × 1080 ohne HUD unter `build/crew/`. Er spielt eine vorbereitete Kampfsituation mit einem beschädigten Rammbock ab, prüft die Prüfsumme nach dem Gegenangriff und kontrolliert die Trümmer beim Abspielen und beim Zeitsprung. `node tests/bodies-live.mjs` prüft zusätzlich die Sichtregeln. Für beide Tests kann `EARTH_URL` auf den laufenden Docker-Server zeigen.

## Skorpion und Belagerungstürme

Der [Rust-Prüfer](../tools/rules/src/gold/workshop.rs) liest über den [lokalen Archivabgleich](regelkatalog.md#abgleich-mit-der-lokalen-gold-edition) die Technikbäume und Ereignisse beider Profile. Er unterscheidet Tabellenpositionen von Ereigniscodes. Die Zahl der Werkstatteinträge umfasst auch derzeit nicht spielbare Einheiten.

### Skorpion (#255)

In der mitgelieferten englischen Gold-Installation ordnet `readme_aoc.txt` den Skorpion in Abschnitt H dem Einzelspieler zu. Unter den 22 AoC-Ausbildungseinträgen der Werkstatt ist nur bei Technik 4094 das Byte an Offset 245 gesetzt. Die 21 EE-Einträge haben dort eine Null. Die Bedeutung dieses Bytes ist nicht abschließend geklärt. Objekt 738 hat 180 LP und Angriff 75. In EE fehlt es.

Die römische AoC-Kampagne liefert konkrete Einsatzorte. In `AOCRoman.ssa` nennt der Szenariohinweis von *Restoring the Republic* die Werkstatt in Etrurien. Der Ereignisblock von *The Gallic Wars* enthält einen Bauhinweis. In *Rome’s Pharaoh* beschreiben zwei Ereignismeldungen die Umrüstung vorhandener Werkstätten. Das belegt einen vorgesehenen Szenarioeinsatz. Welche Auslöser in einer konkreten Partie feuern, ist noch offen.

Es gibt keine direkte Freischaltung oder Sperre für 4094 in den ausgewerteten Effektketten und keinen direkten Typwechsel von oder zu 738. Technik 6088 führt in beiden Profilen über Ereignisposition 409 (Code 477) von Steinwerfer 14 zu Balliste 144. Eine allgemeine Ersetzung durch den Skorpion ist damit nicht belegt. Der [Regressionstest](../tests/launchers.test.js) prüft in IV, V und VI über alle vier Werkstattversionen Angebot, abgelehnte Aufträge, unveränderte Spielzustände, manipulierte Replays und Warteschlangen. Für den Originalvergleich sind freie Partien mit römischer und anderer Zivilisation sowie ein Vergleich vor und nach der Umrüstung in der Kampagne vorgesehen.

### Belagerungstürme (#256)

Das EE-Handbuch nennt auf PDF-Seite 60 den Transport und auf Seite 226 die Produktion über T in der Werkstatt. Der EE-Technikbaum beschreibt auf PDF-Seite 2 beide Stufen als Transport über Mauern. Die folgenden statischen Werte stimmen in EE und AoC überein.

| Stufe | Technik | Objekt | LP | Holz | Gold | Kapazitätsfeld |
| --- | --- | --- | --- | --- | --- | --- |
| IV | 4022 | 103 | 675 | 80 | 25 | 8 |
| VI | 6091 | 308 | 720 | 80 | 25 | 12 |

Technik 6092 ist die Voraussetzung für 6091. Ereignisposition 419 (Code 487) schaltet 6091 frei, sperrt 4022 und wandelt 103 in 308 um. Im Original sind noch die erreichbaren Ladeplätze, zulässige Passagiere, das Aussteigen an beiden Mauerseiten und eine Aufwertung mit Besatzung zu testen.

### Bedienung der Belagerungstürme

1. In IV oder V in der Werkstatt einen Belagerungsturm ausbilden. Die Ausbildung dauert sechs Sekunden. Bei Spielstart in VI steht der schwere Turm sofort zur Wahl. Andernfalls kostet die Aufwertung in VI 40 Holz und 40 Gold und dauert acht Sekunden. Die Besatzung bleibt an Bord.
2. Den Turm anhalten. Eigene Bürger oder Fußsoldaten in bis zu drei Metern Entfernung auswählen und den Turm rechts anklicken. Ein freier Zugang ist erforderlich. Das Porträt zeigt die Belegung. Andere Spieler sehen keine Passagierliste.
3. Zur Mauer fahren und anhalten. Die Brücke senkt sich an der nächsten sichtbaren Mauer. **Ausladen** wählen und auf freie Fläche in höchstens vier Metern Entfernung klicken. Türkise Ringe zeigen die vorgesehenen Plätze, ein rotes Kreuz markiert ein blockiertes Ziel. Mit Esc abbrechen.

Der [Rust-Kern](../crates/earth-sim/src/tower_transfer.rs) sucht Plätze für die gesamte Gruppe. Fehlt Platz, bleibt sie an Bord. Bei Bedarf prüft er engere Reihen hinter einer durchgehenden Mauer. Über Wasser und durch Gebäude ist kein Übergang möglich. Ein leerer Turm kann selbst mit einem Transportboot reisen. Ein besetzter Turm kann weder verschifft noch bekehrt werden. Türme haben keinen Angriff.

Die Distanzen, die Einschränkung auf Bürger und unberittene Soldaten, der Schutz vor Bekehrung und die Anordnung der Passagiere sind vorläufige Spielregeln. Es gibt noch keine sichtbare Laufanimation der Besatzung über die Brücke. Sie erscheint beim Entladen direkt an den bestätigten Positionen.

`node tests/ram-live.mjs --towers` prüft gegen Docker beide Profile mit je zwei Browsern. Der zweite Spieler baut die Mauer. Der erste bildet den Turm aus, lädt per Rechtsklick einen Bürger ein, verbindet sich neu und setzt ihn über die Ausladevorschau hinter der Mauer ab. Der Test kontrolliert zusätzlich, dass die zweite Seite keine Passagierdaten erhält. `tests/gun-restart.mjs` prüft einen Serverneustart mit besetztem Turm.

| Profil | Full-HD-Aufnahme | Renderaufrufe/s |
| --- | --- | ---: |
| EE, IV | [Ausladevorschau](bilder/belagerung/tuerme/EE-preview.jpg) | 59,2 |
| AoC, VI | [Bürger hinter der Mauer](bilder/belagerung/tuerme/AoC-exit.jpg) | 57,9 |

Linux, Chromium 151 über Vulkan, Ryzen 7 7800X3D, RTX 5070 Ti, 1920 × 1080. Je drei Sekunden in der Nahansicht vor dem Einsteigen, zwei Clients auf demselben Rechner. Der Test misst die kleine Szene am Fluss. Die beiden Docker-Spielstände stimmten bei Takt 302 und 273 mit den Replays überein.
