# Dawn to Orbit · 2027 Edition

Ein historisches 3D-Echtzeitstrategiespiel für den Browser. Baue eine Siedlung auf, platziere Gebäude frei und führe dein Volk durch die Epochen. Spiele allein oder mit bis zu acht Spielern.

Das Projekt hieß bis zum 2. Januar 2027 „Earth Empire“. Spielstände funktionieren weiter. GitHub leitet die alte Adresse um, einzelne alte Issue-Links ohne Anmeldung aber nicht. Wer das Repository unter dem früheren Namen geklont hat, kann den Ordner behalten: Docker leitet daraus den Namen des Volumes mit den lokalen Spielständen ab.

[Entwicklungsplan](ENTWICKLUNGSPLAN.md) · [Mitarbeiten](AGENTS.md) · [Claude Code](CLAUDE.md) · [Offene Aufgaben](https://github.com/flathack/Dawn-to-Orbit/issues) · [Spielanleitung](docs/spieluebersicht.md)

[Kugel und Rechteck](docs/planeten.md) teilen sich Regelwerk-Auswahl, Startepoche, Startressourcen, Solotempo, Grundzeiten beim Sammeln und die Infanterie der Kaserne. Kugelplaneten haben [Klimazonen, Tag und Nacht, Jahreszeiten, Wetter, Berge und Vulkane](docs/planeten.md#klima-wetter-und-landschaft-640). Die Kugel unterstützt derzeit zwei Plätze und eine kleinere Auswahl an Einheiten und Gebäuden.

## Lokal spielen

Zum Spielen genügt Docker mit Compose. Falls du das Repository noch nicht lokal hast, hole es zuerst mit Git.

```sh
git clone https://github.com/flathack/Dawn-to-Orbit.git
cd Dawn-to-Orbit
```

Im Projektordner starten.

```sh
docker compose up -d --build --wait
```

[Spiel öffnen](http://127.0.0.1:8080/) · [Karteneditor](http://127.0.0.1:8080/editor.html) · [Server prüfen](http://127.0.0.1:8080/health)

- **Lokale Gebäudemodelle** lassen sich mit der [automatischen Docker-Vorschau](docs/modelle/lieferung.md#automatische-docker-vorschau) auf beiden Kartenformen testen.
- **Port 8080 belegt?** Mit `EARTH_PORT=8090 docker compose up -d --build --wait` starten und [Port 8090](http://127.0.0.1:8090/) öffnen.
- **Testpartie zu zweit** – Erstelle einen Raum und öffne den Einladungslink in einem zweiten Browserprofil. Compose bindet den Server nur lokal.
- **Spieltempo** – Docker Compose und Hermes verwenden `reference` mit zwei Schritten pro Sekunde. Eine Kaserne benötigt mit einem Bürger 45 Sekunden reine Bauzeit. Für schnellere Partien stehen `EARTH_PACE=relaxed` mit vier und `EARTH_PACE=standard` mit zehn Schritten pro Sekunde zur Wahl. [Messwerte und Grenzen](docs/planeten.md#spieltempo)
- **Beenden** – `docker compose down` erhält die [Spielstände und Replays](docs/spielserver.md#spielstände-und-wiederholung) im Volume. Vor einer Migration des Speicherformats das Volume sichern.

## Hauptmenü

![Startbildschirm](docs/bilder/hauptmenue.jpg)

- **Einzelspieler** öffnet die Einstellungen für eine Partie gegen den Computer. Wähle Schwierigkeit, Tempo, Volk und Karte.
  In freien Solopartien findest du **Cheats** unter **Steuerung** oder auf Planeten im Partiemenü. Schnellbau wirkt ab Ankunft des Arbeiters bei vollen Kosten. Der Rohstoffknopf gibt pro Sorte 5.000 bis zum Limit von einer Million. Der Spielstand merkt sich die Nutzung.
- **Mehrspieler** öffnet einen Raum für zwei bis acht Plätze. Übernimm den vorgeschlagenen Namen oder gib den eines bestehenden Raums ein. Für eine gemeinsame Vorbereitung aktiviere die Teamwahl.
- **Karteneditor** öffnet den eigenen Entwurf. Mit **Neues Szenario** beginnst du eine einzelne Karte mit einem veränderbaren Siegziel. Wähle eine Landschaft mit passenden Startplätzen, setze Einheiten, Ressourcen und Gebiete und passe die Regeln an. Exportiere einen bestehenden Entwurf, bevor du ihn durch Speichern oder Spielen ersetzt. Unter **Kartenform** wechselst du zum Kugelplaneten: Radius und Startwert wählen, Startplätze, Rohstoffe und Gebäude frei setzen und direkt gegen den Computer spielen.
- **Steuerung und Ton** enthält getrennte Regler für Musik, Effekte und Einheitenstimmen. [Flussklang](docs/ton.md) startet mit der ersten Eingabe.
- **[Lebendige Landschaften](docs/kartengenerator.md#lebendige-landschaften)** mit Bergen, Vulkanen, Wasserfällen, Dschungel, Wetter, Tageszeiten und Jahreszeiten gibt es auf **Zufallskarte → Kontinental**.
- Für die neuen [Flusstäler](docs/kartengenerator.md#flusstäler) wähle **Zufallskarte → Kontinent → Kontinental** und Startwert **42**.

## Spiel und Inhalte

**Rechteckige Karten** sind im Einzelspieler und Mehrspieler verfügbar. Wähle im Raumdialog **Kartenform → Rechteckige Karte** und dann **Zufallskarte** und eine von sieben Landschaften. Die Standardgröße **Kontinental** misst 2.048 × 2.048 m. **Welt** bietet 3.072 × 3.072 m. Der Atlas zeigt die Startabstände.

Unter **Einzelspieler → Kartenform** kannst du auf einem [Kugelplaneten gegen eine defensive KI](docs/planeten.md#kugelpartie-gegen-den-computer) spielen. Wähle Startwert, Epoche und Planetenradius. Im Solo und Duell haben beide Planeten wahlweise 2.048, 4.096 oder 12.000 m Radius. Die größte Stufe bietet rund 1.810 km² Oberfläche pro Planet einschließlich Wasser. Bei Start in I bis XIV sammelt der Computer Rohstoffe, baut Kasernen und steigt durch die Epochen auf. In Epoche XV kann er zuerst den Mond und anschließend den zweiten Planeten besiedeln. Mindestens zwei Soldaten bleiben beim Start einer Expedition zu Hause.

**[Kugelplaneten](docs/planeten.md)** sind beim ersten Start einer freien Partie voreingestellt. Die letzte Kartenwahl wird getrennt für Einzelspieler und Mehrspieler gespeichert. In den letzten Epochen sollen mehrere Planeten und Monde gleichzeitig bespielbar sein. Im [Atlas](docs/planeten.md#gelände-erkunden) kannst du bereits einen Planeten drehen, bis zu acht Startflächen erkunden und mit zwei Klicks Landwege bis zur Küste prüfen. Unter **Startplätze erkunden → Baufläche planen** kannst du [Wohnhäuser und Flugplätze frei platzieren](docs/planeten.md#bauplaner) und mit **Holz sammeln** einem Bürger einen [Ernteauftrag](docs/planeten.md#holztransport) geben. Wähle **[3D-Ansicht](docs/planeten.md#3d-siedlung)** und drücke **F**, um dem Bürger zu folgen. Über **Zuschauerlink** kann ein zweiter Browser die Lieferung mitverfolgen. Zwei [Testrouten über Sektorgrenzen](docs/planeten.md#sektorwechsel) zeigen die Holzlieferung am Äquator und in Polnähe. In der 3D-Ansicht kann ein freier Bürger [über einen Pol marschieren](docs/planeten.md#erkundung-über-den-pol). Mit [Fernziel und Rückruf](docs/planeten.md#fernziel-und-rückruf) kannst du ihn über die Siedlung hinaus schicken und unterwegs sein Ziel ändern. Unter **Mehrspieler → Kartenform → Kugelplanet** oder im Atlas unter **[Kugelpartie · 2 Spieler](docs/planeten.md#kugelpartie-zu-zweit)** kannst du eine zweite Person einladen und die Startepoche von I bis XV wählen. Zoome mit dem Mausrad von der Übersicht bis zu den [3D-Modellen](docs/bilder/kugel-modelle-557.jpg). Baue Kasernen, sammle Rohstoffe und steige bis zur Mondlandung auf. Mit **Ziehen mit der linken Maustaste** wählst du bis zu zwölf Einheiten aus. Klicke mit der rechten Maustaste für einen gemeinsamen Angriff auf einen sichtbaren Gegner oder für einen Formationsmarsch auf den Boden. **Umschalt + Ziffer (1–9 oder 0)** speichert die Gruppe auf dem aktuellen Himmelskörper. Wähle für den [Gruppenflug](docs/bilder/gruppenflug-563.jpg) bis zu acht Passagiere aus. Den [Start der Raumfähre](docs/bilder/kugel-start-560.jpg) siehst du im Nahzoom an der Rampe. Mit **Anflug ansehen** begleitest du sie bis zur [Landung](docs/bilder/kugel-landung-561.jpg). Über **Hauptmenü → Kugelpartie fortsetzen** kehrst du im selben Tab zurück. Nach einem Verbindungsabbruch oder Serverneustart kannst du auch neu laden. **Partie verlassen** löscht deinen lokalen Zugang.

[Steuerung](docs/steuerung.md) · [Startoptionen](docs/startoptionen.md) · [Teamspiel](docs/teamspiel.md) · [Tipps für freie Partien](docs/spieluebersicht.md#tipps-für-freie-partien) · [Völker](docs/voelker.md) · [Kampagnen](docs/kampagnen.md) · [Szenarioeditor](docs/szenarien.md)

## Erster Beitrag

Für die Geländeanalyse gibt es den [Kartenatlas](http://127.0.0.1:8080/atlas.html?atlas=1) und den [Planetenatlas](http://127.0.0.1:8080/planet.html?atlas=1&seed=42). Ohne `atlas=1` führen alte Vorschau-Links direkt in die Einzelspielereinstellungen.

Für einen schnellen Einstieg öffne nach dem Docker-Start die [Testsiedlung mit acht Startplätzen](http://127.0.0.1:8080/planet.html?atlas=1&seed=42&body=0&radius=2048&seats=8). Passe den Port bei Bedarf an. Wähle die vier Bürger nacheinander aus, starte jeweils die [Holzernte](docs/planeten.md#holztransport) und öffne den Zuschauerlink in einem zweiten Browserprofil. Beide Ansichten sollten dieselbe Lieferung zeigen. Nur der Besitzer kann Aufträge geben.

| Du möchtest … | Hier geht es los |
| --- | --- |
| Spielregeln ändern | [Rust-Simulation](crates/earth-sim/src/lib.rs) und [Tests](docs/rust.md) |
| Die 3D-Siedlung verbessern | [Renderer](web/district-view.js) und [Bildvergleich](AGENTS.md#änderungen-prüfen) |
| Gebäude für alle 15 Epochen planen | [Gebäudeliste mit Bildern](docs/modelle/gebaeude.md) und [CSV für die Produktion](docs/modelle/gebaeude.csv) |
| Neue Modelle beisteuern | [Modellkatalog](docs/modelle/README.md) und [Lieferumfang](docs/modelle/lieferung.md) |

## Entwicklung

Der native Rust-Server liefert HTTP und WebSockets mit Axum. Der Spielprozess kombiniert noch Node.js und Rust über WebAssembly. Der Browser rendert mit Three.js. Die [Migration der Spielräume](https://github.com/flathack/Dawn-to-Orbit/issues/141) läuft.

1. Lies den [Entwicklungsplan](ENTWICKLUNGSPLAN.md) und die [Regeln zur Mitarbeit](AGENTS.md). Prüfe vor dem Start die Zuweisung und verknüpfte Pull Requests.
2. Richte Rustup, Node.js 24 und npm nach der [Bauanleitung](docs/rust.md) ein.
3. Hinterlege Tests und offene Punkte im Issue. Die [Roadmap](ROADMAP.md) dokumentiert bisherige Änderungen und die [Release-Übersicht](https://github.com/flathack/Dawn-to-Orbit/issues/55) verbindet die Aufgaben.

[Spielserver](docs/spielserver.md) · [Deployment und TLS](deploy/README.md) · [Messungen mit zwei Browsern](docs/welt-live.md) · [Regelkatalog](docs/regelkatalog.md) · [Recherche](docs/recherche/README.md)
