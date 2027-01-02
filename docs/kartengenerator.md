# Gelände für neue Szenarien

Der Rust-Kern in `earth-sim::terrain` erzeugt Höhen, Startflächen und Rohstoffplätze für sieben Landschaften. Alle sieben Landschaften sind über den Kartenatlas und den Spielraum mit zwei bis acht Plätzen spielbar. Die bisherigen Szenarien Fluss und Ebene behalten ihr eigenes Format.

## Lebendige Landschaften

Neue freie Karten **Kontinental** und **Welt** verwenden Geländeversion 7. Ältere Spielstände und Replays behalten ihre Karte. [Bilder je Klima](bilder/landschaften-640.jpg) (Startwerte 40, 43, 42 und 47) und [Jahreszeiten](bilder/jahreszeiten-640.jpg).

- **Wahrzeichen**: Der [Rust-Kern](../crates/earth-sim/src/terrain/features.rs) setzt Berge, Vulkane und Tafelberge mit Klippen. Zwei Rampen führen auf jeden Tafelberg, von manchen stürzt ein Wasserfall in einen Teich. Steile Wände und Krater sind für Einheiten gesperrt. Jedes Wahrzeichen liegt auf trockenem Land und ist ganz umgehbar.
- **Klima**: gemäßigt, Winter, Wüste mit Dünen und neu Dschungel (Kennung 3). Wälder bilden große zusammenhängende Flächen mit Lichtungen, Hirsche ziehen in Herden.
- **Stadtviertel**: Von jeder Stadt aus bleibt in Richtung Kartenmitte ein 134 m langer und 60 m breiter Streifen frei von Wald, Erz, Dünen und Wahrzeichen.
- **Waldboden**: Laub, Erde, Wurzeln, Äste, Moos, Stümpfe, Farn und Gestrüpp liegen unter den Bäumen. Sie sind reine Darstellung. Holz liefern nur die Bäume der Simulation.
- **Tageszeit, Jahreszeit und Wetter**: [world-clock.js](../web/world-clock.js) berechnet sie aus Startwert und Spielzeit. Ein Tag dauert 16 Minuten, ein Jahr sechs Tage. Alle Spieler und Replays sehen dasselbe. Schnee sammelt sich auf Boden, Bäumen und Dächern und taut bei Wärme fleckenweise ab. Die Spielregeln ändern sich dadurch nicht. Die Schaltfläche mit Jahres- und Uhrzeit schaltet den Wechsel lokal aus.
- **Tiere ohne Spielwirkung**: Vogelschwärme je Klima sowie Delfine und Wale.

`node --test tests/landmarks.test.js tests/world-clock.test.js` prüft Netz, Rampen, Wasserfälle, Sonnenstand und Schneeschmelze. `cargo test -p earth-sim terrain` prüft Wege und Startplätze.

## Flusstäler

Geländeversion 6 führte auf **Kontinental** und **Welt** Flusstäler ein. Version 7 behält sie. Auf Kontinent und Mittelmeer schneiden sich gewundene [Flüsse](bilder/fluss-506.jpg) mit flachen Übergängen in die Landschaft. Die Höhen bestimmen auch Bau und Wegfindung. Die Feldwege sind optisch und gewähren keinen Geschwindigkeitsbonus. Die Kamera lädt niedrige Sträucher, Gräser und Steine in der Umgebung nach. Holz liefern die Bäume aus der Simulation.

Der Generator plant einen zusätzlichen Standort je 4.600 m². Größere Haine wechseln sich mit Stein, Eisen und Gold ab. Beim Kontinent mit zwei Spielern, 2.048 m und Startwert 42 gibt es einschließlich Startausstattung 461 statt 3.152 Mineralvorkommen und 10.561 statt 8.560 Bäume. Spielstände der Version 5 behalten das bisherige Gelände und alle Vorkommen.

[Die Sicht](bilder/sicht-505.jpg) verwendet eine weiche Kreismaske auf Gelände und Minikarte. Bei exakter Sicht ab 1.024 m Kartenbreite tragen eigene Einheiten und Gebäude ihren Radius in Metern bei. Bereits erkundete Flächen und verbündete Sicht beruhen weiter auf der Servermaske. Die Zielauswahl bleibt serverseitig.

## Kartenatlas

Nach dem Compose-Start den [Atlas](http://127.0.0.1:8080/atlas.html?atlas=1&kind=1&size=2&seats=4&seed=42) öffnen. Landschaft, Größe, Spielerzahl und Startwert werden in der Adresse gespeichert. Bei gleichem Build erzeugt der Link dieselbe Karte. Die Ansicht zeigt die Höhen des Rust-Kerns als schattiertes Relief. Die Zahlen markieren Stadtzentren. Ab zwei Spielern zeigt der Atlas unter der Karte das nächste Paar mit der Luftlinie in Metern. Bei Gleichstand erscheint ein Paar. Die Legende zählt die Vorkommen auf der gesamten Karte. Der Mauszeiger zeigt Weltkoordinaten und Höhe. Mit **Lobby mit dieser Karte öffnen** startet ein neuer Raum. Den Einladungslink an die anderen Spieler weitergeben. Bei nur einem Startplatz zeigt der Atlas eine Vorschau. Die Einzelspieleroption im Spiel nutzt zwei Plätze mit einem Computergegner.

### Hafenvorschläge

Unter der Karte einen Startplatz auswählen. Der goldene Ring markiert einen möglichen Hafen, der hellblaue einen erreichbaren Fischgrund. Angezeigt werden die Weltkoordinaten des Hafens und der direkte Abstand zum Fisch. Die Länge der tatsächlichen Bootsroute kann abweichen. Die Auswahl „Aus“ entfernt die Markierung. Auf Hochland und Ebene entfällt die Auswahl.

Der [Rust-Kern](../crates/earth-sim/src/terrain/harbor.rs) sucht vom Stadtzentrum aus in Richtung der Fischgründe und auf seitlich versetzten Linien. Er prüft Abstände zu den Startobjekten, den Weg des ersten Bürgers um die Gebäude, die trockene Uferseite, die Bootsausfahrt und die Wasserroute zum Fisch. Unter den ersten 16 geeigneten Standorten bevorzugt der Atlas einen mit Motorausfahrt, Fang- und Rückroute um das Hafenfundament. Der Atlas bevorzugt dabei einen Hafen mit zusätzlichem Transportliegeplatz. Gibt es keinen Treffer, bleibt der erste Vorschlag für Motorboote oder zuletzt für kleine Boote erhalten. Die Suche ist eine Stichprobe. Sie kann weitere geeignete Flächen übersehen. Jeder Vorschlag gilt einzeln für die unberührte Karte. Er reserviert keinen Platz und ändert weder die Startobjekte noch die freie Platzierung. Im Spiel können andere Gebäude, Einheiten oder fehlende Sicht einen Bau verhindern.

`cargo test -p earth-sim --test terrain_access` und `node --test tests/harbor.test.js` prüfen alle sieben Landschaften und zehn Größen. Bei zwei Plätzen wird Startwert 0 verwendet, bei fünf Plätzen 42 und bei acht Plätzen 4294967295. Alle 750 Küstenstarts bestanden den Bauauftrag mit ungerundeten Koordinaten. Auch die auf zwei Nachkommastellen angezeigten Positionen bestanden die Platzprüfung. Der Atlas prüft beide Koordinatenpaare, weil an schrägen Ufern schon die Rundung auf Zentimeter einen ungültigen Bauplatz ergeben kann. Die freie Platzierung im Spiel bleibt davon unabhängig. Für 300 Binnenstarts gab es keinen Vorschlag. Auf jeder der fünf Wasserlandschaften hat ein Bürger auf der kleinsten Karte mit Startwert 42 einen Hafen gebaut. Ein dort ausgebildetes Boot hat Fisch abgeliefert. Die Messung betrifft die eigene Simulation. Der Vergleich von Klima, Höhen, Bauflächen und Ressourcen mit Referenzpartien steht aus.

## Spielbetrieb

Der erste Beitritt legt die Karte fest. Abweichende Einstellungen späterer Teilnehmer ändern den Raum nicht. Beim Laden prüft der Server Kartentyp, Größe, Platzzahl, Startwert und die Versionen von Gelände und Vorkommen gegen die gespeicherte Karte und den Anfangszustand der Wiederholung. Die Oberfläche zeigt beim Beitritt die tatsächliche Karte des Raums.

Der Rust-Kern prüft Küste, Baufläche und Steigung am exakten Klickpunkt und an acht Punkten des Gebäudeumfangs. Der Höhenunterschied zum Mittelpunkt darf an diesen Punkten höchstens 60 Prozent des Radius betragen. Für Häfen sucht der Kern in acht Richtungen einen Auslauf 3,5 Meter vor der Baustelle und einen trockenen Zugang auf der Gegenseite. Die Bauposition bleibt frei. Die Wegsuche prüft direkte Segmente und verwendet bei Hindernissen A* mit zwei Metern Abstand zwischen Hilfspunkten. Die Prüfung der Küstenlinie tastet Segmente höchstens alle 0,5 Meter ab. Sehr schmale Durchgänge können dadurch unzugänglich sein. Diese Maße sind vorläufige Spielparameter.

Kamera, Mauszeiger und Minikarte verwenden die Weltbreite der Partie. Der Boden folgt im Spiel der kontinuierlichen Höhe des Rust-Kerns, das 3D-Netz nähert sich der Fläche über Dreiecke an. Auf generierten Karten passen sich [Sockel und Stege](#bau-am-hang-und-am-ufer) dem Gelände an. Der Landgegner erkundet erreichbare Gebiete, beherrscht aber noch keine Invasion über See. Ohne Truppentransport können Partien auf getrennten Inseln festlaufen. Die Grafik ist weiterhin ein Zwischenstand.

## Küstenfahrt der Motorboote

Neue freie Partien auf Zufallskarten mit Wasser verwenden `fishing: 6` für alle fünf Fischerbootstufen, auch bei einer Endepoche vor XI. Version 5 berücksichtigt [eigene Anleger](ernte.md#abstand-zu-eigenen-anlegern). Version 2 führte die Prüfung für manuelle Fahrbefehle ein. Version 4 prüft den Liegeplatz bereits bei Bauvorschau und Bestellung. Version 3 ergänzt [Fang, Hafenwahl und Rückfahrt](ernte.md#liegeplätze-für-motorboote). Bei einem Fahrbefehl an ein Fischerboot ab Version 6 oder ein Motorboot ab Version 2 prüft [Rust](../crates/earth-sim/src/terrain/travel.rs) zusätzlich die Breite und den Platz für Drehungen. Ein zu enger Zielpunkt wird abgewiesen. Der bisherige Auftrag bleibt für alle ausgewählten Boote bestehen. Die Fahrziele bleiben frei wählbar. Ältere Spielstände und Wiederholungen mit `fishing: 1` verwenden die bisherige Route.

Beispiel auf der Mittelmeerkarte mit zwei Plätzen, 208 m Breite und Startwert 42. Die alte Prüfung erlaubte die Fahrt von (−4, −49) nach (6, −49). Dort liegt die Oberfläche 16 cm unter Wasser. Am Bug bei (7,4, −49) ragt der Boden bereits 5 cm aus dem Wasser. Das Motorboot kann stattdessen (3,125, −49) ansteuern.

- Auf geraden Strecken liegen die seitlichen Messpunkte 67 cm von der Mittellinie entfernt. Der Längsabstand beträgt höchstens 50 cm. Am Ziel und an jedem neuen Wegpunkt prüft der Kern zwei Ringe mit 67 und 166 cm Radius. Die getrennten Zwischenspeicher für Land, gewöhnliche Wasserwege, Motorboote und Transporter verhindern, dass die Wegsuche schmale Passagen ungeprüft übernimmt. Die zusätzliche Ebene benötigt auf 2.048 m Kartenbreite bei Bedarf 2 MiB pro Geländemodell.
- Ein Boot darf vom bisherigen Liegeplatz ausfahren, auch wenn dort kein voller Wendekreis frei ist. Der erste Startpunkt behält deshalb die bisherige 40-cm-Prüfung. Das Verfahren prüft Geländestichproben. Die [Transporter](ernte.md#transportboote-auf-zufallskarten) und [Fregatten](ernte.md#wendekreis-und-schussposition) nutzen eine breitere Fahrspur. [Jagd-U-Boote](ernte.md#jagd-u-boote) prüfen ihre eigene Spur mit 2 m Wenderadius oder 6,65 m bei der [kontinentalen Werft](bauen.md#marinewerft-auf-kontinentalkarten). Kollisionen mit weiteren Gebäuden und anderen Schiffen bleiben in [#467](https://github.com/flathack/Dawn-to-Orbit/issues/467) offen.
- `node --test tests/generated-match.test.js` prüft in EE und AoC Hafenbau, Fang, Ablieferung und eine separate Motorbootfahrt nach vier Aufwertungen. Laden mitten im Umweg und Wiederholung müssen denselben Endzustand liefern.
- `EARTH_URL=http://127.0.0.1:32812 node tests/motor-route.mjs` vergleicht jeden Wegpunkt im Browser mit dem lokalen WASM-Kern. Die Serveradresse dem laufenden Docker-Container anpassen. Auf der Turnierkarte mit zwei Plätzen und Startwert 42 benötigte Chromium 151 für 37 Wegpunkte auf 208 m zunächst 1,3 ms und für 362 Wegpunkte auf 2.048 m zunächst 23 ms. Der Median der jeweils zehn Wiederholungen lag bei 0,1 und 2,95 ms. Die Messung umfasst die Wegsuche ohne Zeichnen und Netzwerkübertragung. Der erweiterte Test verglich außerdem in Chromium 161 und Node alle fünf Wegpunkte um den schrägen Anleger und die Endpunkte von 200 kurzen Fahrten auf 2.048-m-Karten. Vorbereitung des Fundaments, Ausfahrt, Fangroute und Rückroute zusammen dauerten im Browser rund 10 ms für die 200 Fälle. Die Zeit umfasst weder die vorherige Atlas-Suche noch die Fahrtaktung. Das ist keine Messung einer Flottenschlacht.

## Bau am Hang und am Ufer

Vorschau und fertiges Gebäude verwenden denselben Unterbau. Der Renderer tastet die Grundfläche in Abständen bis 20 cm ab und berücksichtigt die Eckpunkte der überlappenden Geländedreiecke. Die Auflage liegt 5,5 cm über dem größten ermittelten Wert. Die Mauer und die Pfähle reichen 20 cm unter den kleinsten Wert. Der Steg zeigt zur vom Rust-Kern geprüften Ausfahrt, der Zugang zur gegenüberliegenden Landseite. Diese Geometrie ist rein grafisch. Stufen und Steg verlängern die Kollisionsfläche nicht. Auf starkem Gefälle können die Aufbauten hoch ausfallen.

Messung für #137 auf Mittelmeer, Größe 2, zwei Plätze, Startwert 42, Geländeversion 3. Höhen in Metern über dem Wasserspiegel, jeweils 201 Messpunkte je Kante. Die Koordinaten bleiben beim Bauen, Speichern, Laden und im Replay unverändert.

| Bauplatz (x, z) | Mitte | Rand min. bis max. | Auflage |
| --- | ---: | ---: | ---: |
| Wohnhaus (−56,281 / 10,107) | 3,859 | 3,016 bis 4,399 | 4,532 |
| Hafen (−52,65 / 4,78) | 1,654 | 0,127 bis 4,092 | 4,285 |

Die Hafenausfahrt bei x = −49,15 liegt 0,180 m unter Wasser, der Landzugang bei x = −56,15 liegt 4,468 m darüber. Beide haben z = 4,78. Im alten Bild verschwand der landseitige Teil des Stegs im Ufer. Im neuen Bild ist der Übergang vom Zugang zum Deck frei.

| Objekt | Vor Änderung (60115ef) | Vorschau | Gebaut |
| --- | --- | --- | --- |
| Haus | [Nah](bilder/fundamente/house-before.jpg) | [Nah](bilder/fundamente/house-preview-near.jpg) · [Strategie](bilder/fundamente/house-preview-strategy.jpg) | [Nah](bilder/fundamente/house-built-near.jpg) · [Strategie](bilder/fundamente/house-built-strategy.jpg) |
| Hafen | [Nah](bilder/fundamente/dock-before.jpg) | [Nah](bilder/fundamente/dock-preview-near.jpg) · [Strategie](bilder/fundamente/dock-preview-strategy.jpg) | [Nah](bilder/fundamente/dock-built-near.jpg) · [Strategie](bilder/fundamente/dock-built-strategy.jpg) |

Nach `npm ci`, `npm run build:kernel` und dem Compose-Start prüfen `node --test tests/generated-match.test.js` und `node tests/foundations.mjs` beide Stellen. Das Browser-Skript rendert die gefilterte Spielersicht ohne HUD und speichert acht Bilder in `build/foundations/`. Chromium 161, Vulkan, RTX 4090, Ryzen 9 9900X3D, 1280 × 800. Jeweils rund 60 Bilder/s über 30 Bildintervalle nach dem Kamerastopp. Die Messung gilt für diese zwei Ausschnitte.

## Quellen und Grenzen

Das mitgelieferte Grundspielhandbuch, gedruckte Seite 28, beschreibt unter „Map Type“ und „Map Size“ die Landschaften und Größen. Die Spielerzahlen sind Empfehlungen. Die Ausnahme bei kleinsten Turnierinseln erlaubt Kontakt zum Kartenrand. Eine Häufigkeit für Winter und Wüste oder exakte Abmessungen lassen sich daraus nicht ableiten. Im Erweiterungshandbuch liegt noch kein unabhängiger Nachweis für dieselben Parameter vor.

| ID | Landschaft | Höhenfunktion der Versionen 3 und 4 |
| --- | --- | --- |
| 0 | Kontinent | Land mit umgebender Küste |
| 1 | Mittelmeer | Binnenmeer mit geschlossenem Landring |
| 2 | Hochland | Starke Höhenunterschiede ohne Wasser |
| 3 | Ebene | Flache Hügel ohne Wasser |
| 4 | Große Inseln | Breite Inseln um die Startorte |
| 5 | Kleine Inseln | Schmalere Inseln und eine freie Insel in der Mitte |
| 6 | Turnierinseln | Wasser am Rand ab Small, Randkontakt bei Tiny |

Für die Größen Tiny bis Gigantic verwenden wir vorläufig 128, 160, 208, 272, 352 und 448 Meter Seitenlänge. Die [Großkarten](grosskarten.md) ergänzen 768, 1024, 2048 und 3072 Meter. Die Klimakennungen 0, 1 und 2 stehen für gemäßigt, Winter und Wüste. Die acht möglichen Startrichtungen sind eine eigene Entscheidung.

## Klima und Bauflächen

Neue Karten bis 1.024 m verwenden Geländeversion 4. Die [lokalen Kartenskripte](recherche/kartenskripte.md) prüfen zuerst 55 für gemäßigt und anschließend 45 für Winter. Rust zieht für die zweite Prüfung unabhängig. Bei den Startwerten 0 bis 99.999 ergibt das 54.949 gemäßigte, 20.183 winterliche und 24.868 trockene Karten. Die tatsächliche Verteilung im Original bleibt unter #334 offen. [Wald nach Klima](modelle.md#wald-nach-klima) zeigt die drei unterschiedlichen Baumformen (#335).

Spielstände und Replays mit Version 3 behalten die Gewichtung 80/10/10. Alte Atlaslinks ohne Versionsangabe öffnen die aktuelle Fassung und können ein anderes Klima anzeigen. Geländeform und Rohstoffpositionen bleiben gleich. Ein gespeicherter AoC-Lauf der Vorversion mit Startwert 2 bestand die Wiederholung über 100 Ticks.

Der [Messbericht](bench/terrain66.json) trennt sechs Grundgrößen, zwei Großkarten sowie Kontinental und Welt je Landschaft. Pro Größe liefen die Paare (Plätze, Startwert) (1, 0), (2, 42) und (8, 4294967295). Die 60.690 Höhenproben reichen von −6 bis 20 m. Von 53.760 Hauspositionen waren 29.253 vom Gelände her geeignet und 26.838 auch mit Startobjekten frei. Die 16 × 16 Messpunkte pro Karte liegen bei 37 und 63 Prozent der jeweiligen Zellbreite und -tiefe. Gebäude bleiben frei platzierbar. Der Bericht zählt Rohstoffobjekte einschließlich neutraler Vorkommen.

Alle 550 Küstenplätze erhielten einen Hafenvorschlag, alle 220 Binnenplätze blieben ohne Vorschlag. Die größte Abweichung der Hafenkoordinaten zwischen Rust und Chromium betrug 1,42 × 10⁻¹⁴ m bei einer Toleranz von 10⁻¹⁰ m. Höhen, Startobjekte und Bauentscheidungen stimmten exakt überein. Der separate Klimatest über 1.024 Startwerte ergab 549 gemäßigte, 207 winterliche und 268 trockene Karten.

Nach dem Kernel-Build und Compose-Start erzeugt `node tests/kernel.mjs` den Bericht unter `build/terrain66.json`. Mit `cargo test -p earth-sim climate_streams -- --nocapture` lässt sich der größere Klimatest wiederholen. `node --test tests/climate.test.js` prüft den Versionswechsel für beide Profile. Die Browserläufe `MAP_SEED=2 node tests/generated-match.mjs` und `MAP_SEED=7 node tests/generated-match.mjs` prüfen Winter und Wüste mit jeweils zwei Clients.

## Verteilung

Jeder Platz erhält dieselbe Startausstattung wie auf der bisherigen Ebene mit Stadt, Kaserne, vier Bürgern, zwei Soldaten, Beeren, je einem Vorkommen von Stein, Eisen und Gold, zwölf Bäumen sowie Wild. Eine Fläche von 11,5 Metern Radius bleibt eben. Auf neuen Kontinentalkarten beträgt der Radius 26 m. Dort beginnen zusätzliche Zufallsvorkommen und Mittelpunkte von Baumgruppen frühestens bei 36 m (Version 5 bei 32 m). Das lässt auch Platz für die Ausläufer der Baumgruppen. Die Abstände der Startvorräte sind für alle Plätze einer Karte gleich. Zusätzliche Vorkommen und Baumgruppen hängen von Gelände und Größe ab. Die Zufallsströme für Waldformen, Startwald und Vorkommen sind getrennt. Die Verteilung außerhalb der Startorte ist asymmetrisch. Für jeden Start an einer Wasserkarte sucht der Generator in acht Richtungen einen Fischgrund mit mindestens einem halben Meter Tiefe und acht untergetauchten Nachbarpunkten.

Vorschau und Spiel verwenden Ressourcenfassung 2. Neue freie Kontinentalkarten verwenden Geländefassung 5 mit dem Klima der Fassung 4. Andere Größen verwenden weiterhin Fassung 4. Die alten Fluss- und Ebenenpartien behalten ihre bisherigen Regeln. Der Vergleich mit den Startmengen und Laufwegen der Gold Edition steht noch aus.

## Schnittstelle und Prüfung

`terrain_open(kind, size, seats, seed)` liefert die Breite oder 0 bei ungültigen Parametern. `terrain_open_revision(kind, size, seats, seed, revision)` unterstützt Version 3 und 4 sowie Version 5 bis 7 für Größe 8 und 9. `terrain_version_for(size)` liefert die Vorgabe für neue freie Karten. Pro WASM-Instanz ist eine Landschaft aktiv. `terrain_start(player, axis)` liefert die Koordinaten x und z über Achse 0 und 1. `terrain_climate()` liefert die Klimakennung. `terrain_height(x, z)` wertet beliebige Weltkoordinaten relativ zur Kartenmitte aus. Negative Höhen liegen unter Wasser. Ungültige Positionen liefern NaN. Das Abtasten für Tests schränkt die freie Gebäudeplatzierung nicht ein.

`terrain_rows()` erzeugt die Objektliste und gibt die Länge in 64-Bit-Gleitkommazahlen zurück. `terrain_ptr()` liefert den Zeiger auf Tripel aus Typnummer, x und z. Vor der nächsten Anfrage auslesen. Die ersten 24 Tripel pro Platz folgen der Reihenfolge des bisherigen Szenarios. Danach kommen die zusätzlichen Vorkommen, das Wild und gegebenenfalls Fisch.

`cargo test -p earth-sim --test supplies` prüft für 1.512 Konfigurationen Wiederholbarkeit, Abstände, Land- und Wasserflächen sowie Startmengen. `node tests/atlas.mjs` prüft die Ansicht auf Deutsch und Englisch, einen Sprachwechsel mit identischer Karte, den größten Startwert und das erneute Öffnen eines Links.

`cargo test -p earth-sim terrain` prüft Startumgebungen für 1 bis 8 Plätze, trockene Inlandskarten und Turniergrenzen. Nach dem Compose-Build vergleicht `node tests/kernel.mjs` für alle 63 Kombinationen je drei Startszenarien in Chromium und nativem Rust. Der Test vergleicht 54.621 Höhen sowie Klimakennungen und Startkoordinaten. Der zusätzliche Test `cargo test -p earth-sim --test terrain_access` prüft für zwei, fünf und acht Spieler die Landverbindungen, die Trennung der Startinseln und den Zugang zur Küste. In 189 Fällen sind die erwarteten Flächen auf jeweils 101 × 101 Höhenproben verbunden. Diese Stichprobe berücksichtigt noch keine Steigungsgrenzen, Einheitenradien oder Hafenabmessungen.


## Integrationstests

- `node --test tests/generated-match.test.js tests/generated-vision.test.js tests/map-view.test.js` prüft unter anderem die freie Bauposition jenseits der alten Grenze, Bewegungen um das Binnenmeer, Fang und Ablieferung nach dem Laden, Sicht und Geländeklicks.
- `node tests/generated-match.mjs` startet eine Mittelmeer-Lobby mit zwei Browserprofilen. Der Gast verlangt eine andere Karte. Beide erhalten die Karte des Hosts und können nach Forschung und Wiederverbindung weiterspielen.
- `EARTH_IMAGE=$(docker compose images -q earth) node tests/save-restart.mjs` prüft zusätzlich die Wiederaufnahme einer Turnierinsel-Partie in einem neuen Container und den Endzustand der Wiederholung.
- Im lokalen Test mit einem Ryzen 7 7800X3D, einer RTX 5070 Ti und Chromium 151 erreichten drei isolierte Ansichten mit einem Stadtzentrum bei 980 × 680 Pixeln rund 60 FPS über jeweils 31 Bildintervalle. Die Messung belegt keine Bildrate für große Schlachten.
