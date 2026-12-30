# Earth Empire · 2027 Edition

Ein historisches 3D-Echtzeitstrategiespiel für den Browser. Das Ziel sind 15 Epochen, große Schlachten und eine möglichst fotorealistische Welt mit eigenen Modellen, Texturen und Kampagnen.

**Stand** · Rust erzeugt sieben Landschaften in sechs Größen sowie die bisherigen Szenarien Fluss und Ebene und prüft [freie Bauplätze](docs/bauen.md) in Browser und Server. Der Rust-Kern berechnet auch [Jagd und Verderb](docs/jagd.md), [Hospitalforschung, Heilung und AoC-Weltraumhafen-Reparatur](docs/hospital.md), [Tempelforschung mit 28 Stufen in EE und 30 in AoC](docs/tempel.md), [Tempelschutz bei der Zielwahl](docs/tempel.md#tempelschutz-bei-der-zielwahl), [Feuersturm mit Ausbreitung, Erdbeben, Hurrikan, Vulkan, Malaria und Pest](docs/tempel.md#katastrophen-im-gefecht), [Bekehrungsschutz](docs/epochen.md#bekehrungsschutz), [Angriff, Nachladen und Moral](docs/treffer.md), [Kriegerhelden und ihre Aufwertungen](docs/faehigkeiten.md#krieger-aufwerten), [Strategen mit automatischer und gezielter Feldheilung](docs/faehigkeiten.md#strategen-und-feldheilung), [Schlachtruf](docs/faehigkeiten.md#schlachtruf), [Aufgebot am Fluss](docs/szenarien.md#aufgebot-am-fluss), [KI-Rekrutierung](docs/ki.md#kriegerhelden-aus-überschüssen), [Fischfang und Rohstoffarbeit](docs/ernte.md#fischfang), Baufortschritt, Reparaturen, Gebäudebesetzung und Produktionszeiten pro Schritt. Rust prüft [Platzwechsel, Startrechte und die Trennung des Zuschauerchats](docs/teamspiel.md#platzrechte-im-rust-kern). In Docker übernimmt [Rust mit Axum](docs/spielserver.md#verbindungen-in-docker) HTTP und WebSockets. Der Rust-Server verwaltet mit `earth-store` Zugänge, Teams und Spielstände. Sein Node.js-Kindprozess führt die Simulation mit WebAssembly und JavaScript aus. Three.js rendert die Welt. [Messwerte für 2.048 Soldaten](docs/grossgefecht.md) umfassen Serverzeit, [Zustandsversand](docs/grossgefecht.md#zustandsversand-unter-last), Datenmenge, Bildrate und Bildintervalle bis Full HD. Separate Lasttests messen die [räumliche Zielwahl bei 2.048 Soldaten](docs/bewegung.md#zielwahl-im-gefecht), [256 Einschläge](docs/treffer.md#gleichzeitige-einschläge) und [128 Wachtürme](docs/bauen.md#automatisches-turmfeuer).

Ein fertiger gerader Mauerabschnitt lässt sich [kostenlos in ein Tor umwandeln](docs/bauen.md#mauer-in-ein-tor-umwandeln). Die [Maueranschlüsse](docs/bauen.md#freie-maueranschlüsse) folgen der frei gewählten Richtung ohne Raster. [Turmbau und Befestigungen](docs/bauen.md#befestigungen-modernisieren) lassen sich am Stadtzentrum und an der Hauptstadt erforschen. Beim Torumbau prüft Rust die Mauerreihe und den Durchgang. Die Schaltfläche erklärt, was den Umbau verhindert.

Ab Epoche II kann der Hafen in freien Partien [Kriegsflöße](docs/ernte.md#kriegsfloß) bauen. Sie greifen auf Befehl sichtbare feindliche Boote an. Ab III lassen sich alle eigenen Kriegsflöße im Hafen in zehn Stufen bis zur [Juggernaut](docs/ernte.md#fregatten) aufwerten.

[Bäume und Beerensträucher](docs/modelle.md#bäume-und-beerensträucher) wechseln beim Zoomen die Detailstufe. Rust erzeugt die Rinde (#261). [Gewölbte Baumkronen](docs/modelle.md#baumkronen) verwenden eine eigene Rust-Blatttextur (#262).
Rust erzeugt [unregelmäßige Bodenfarben für die Fernansicht](docs/modelle.md#bodenfarben-aus-der-distanz) (#263).

Stadtzentrum und Kaserne zeigen in den Epochen VI bis VIII [Sandsteintürme mit Schießscharten und Teamwappen](docs/modelle.md#mittelalterliche-gebäudetürme).

Ab Epoche IV bauen Bürger die [Belagerungswerkstatt](docs/belagerung.md). [Belagerungstürme](docs/belagerung.md#bedienung-der-belagerungstürme) bringen acht oder zwölf Bürger und Fußsoldaten über Mauern. Rammböcke greifen Gebäude an. Die [Bedienmannschaft](docs/belagerung.md#bedienmannschaft) geht am Balken mit und stemmt sich beim Stoß gegen die Griffe. Katapulte und Steinwerfer beschießen auch Truppen. Ab VI gibt es schwere Rammböcke, Triboke und Ballisten. Ab VII wechseln die Gebäude von der [Gießerei zur Montagehalle](docs/belagerung.md#werkstattmodelle). Es folgen vier [Geschützlinien](docs/belagerung.md#geschützlinien-ab-vii) mit 13 Modellen bis zur letzten Epoche. [Typverbesserungen](docs/attribute.md#berittene-bogenschützen-und-rammböcke) gelten auch für die berittenen Bogenschützen.

Am [Bogenschießplatz](docs/infanterie.md#bogenschießplatz) lassen sich alle zehn regulären Typen ausbilden, darunter [Bogenschützen auf Streitwagen, Pferden und Elefanten](docs/modelle.md#reitermodelle). Der [Bogenauszug](docs/modelle.md#bogenauszug-und-pfeilflug) folgt dem Nachladeintervall. Die [Reichweite](docs/treffer.md#berittene-bogenschützen) im HUD gilt bis zum Rand des Ziels. Beim Zoomen wechseln [Detailstufe](docs/modelle.md#detailstufen-und-instancing) und [Materialien](docs/modelle.md#materialien-der-reitermodelle). Am Hang richten sich [Tiere und Wagen](docs/modelle.md#bodenkontakt-am-hang) nach der Bodenhöhe.

In [Inselduellen](docs/ki.md#sammelpunkte-und-gemeinsame-abfahrt) plant die KI [Minenlager](docs/ki.md#minenlager-auf-kleinen-inseln) und [Kasernen am Hafen](docs/ki.md#holz-für-den-epochenwechsel), koordiniert zwei Transportboote und sammelt nach dem Verlust ihrer Stadt verstreute Soldaten. Vor der [Abholung des letzten Soldaten](docs/ki.md#abholung-auf-der-mittelinsel) prüft die KI die Überfahrt. Blockiert ein Gebäude den Weg zum Verteidiger, prüft die KI [erreichbare Angriffsziele](docs/ki.md#unerreichbarer-verteidiger). Fähren ohne Sammelpunkt suchen [erreichbare Küsten](docs/ki.md#ausstiege-und-erreichbare-ziele) für sichtbare Gegner.

Im [Einzelspieler](docs/zivilisationen.md#einzelspieler) kannst du für dich und den Computer getrennte Zivilisationen wählen. Im [Teamspiel](docs/zivilisationen.md#teamspiel) kann der Gastgeber feste Zivilisationen oder eigene Entwürfe mit 100 Punkten erlauben. Das [Säulensymbol](docs/steuerung.md#eigene-zivilisation) oben links zeigt während der Partie die eigenen Boni. Die Waage öffnet [Bündnisse und Tribute](docs/teamspiel.md#bündnisse-und-tribute). Mit **Bild auf** öffnest du die [bisherigen Nachrichten](docs/steuerung.md#nachrichten-und-missionsziele).

Eigene [Fischerboote](docs/modelle.md#bootsrefits) wechseln beim Ausbau vom Segelboot zum Motorboot. Die elf Kriegsschiffstufen hinterlassen bei sichtbarem Untergang [eigene Wracks](docs/modelle.md#wracks-der-kriegsschiffe). Der [Regelkatalog](docs/regelkatalog.md) prüft alle zehn Flottenaufwertungen und die fünf [Transportbootaufwertungen](docs/ernte.md#transportboote-aufwerten) für beide Spielprofile. Das [Modellinventar](docs/modelle.md) ordnet jedes Objekt je Epoche einer Modellfamilie zu und meldet fehlende Bau-, Schadens-, Zerstörungs- und Epochenvarianten mit `node tools/check-models.mjs`.

Mit Bürgern kannst du [Mauern ziehen, Tore setzen und Wachtürme bauen](docs/bauen.md#befestigungen). Wähle Bürger und öffne **Weltwunder** in der Bauleiste. Die [sechs Wunder](docs/wunder-effekte.md) wirken auch bei ausgeschaltetem Wundersieg. Die Lobby legt Anzahl und Haltezeit für den Teamsieg fest.

Der [Szenarioeditor](docs/szenarien.md) verbindet eigene Karten, Ziele und zeitgesteuerte Ereignisse zu Einzelspielerkampagnen.

[Acht Lernmissionen und vier historische Kampagnen](docs/kampagnen.md) bieten 37 eigene EE-Kapitel; die [Erweiterungskampagnen](docs/erweiterungskampagnen.md) ergänzen acht AoC-Lernmissionen und 18 AoC-Szenarien mit Szenarioformat v3 und getrennten Spielständen.

Die [Spielansicht](docs/steuerung.md) bündelt Vorräte und Befehle unten. Die [Sichtautomatik](docs/steuerung.md#verdeckte-einheiten) öffnet kleine Sichtfenster für Einheiten hinter Gebäuden und Bäumen. Auswahl und Ausbildung zeigen [Porträts](docs/steuerung.md#porträts-für-auswahl-und-ausbildung) der jeweiligen Typen. Bei Soldaten öffnet **B** die [Haltung](docs/steuerung.md#soldaten-führen) und **M** die Formation. Die [Warteschlange](docs/steuerung.md#forschung-und-warteschlange) zeigt den laufenden Auftrag und die nächsten Einheiten und Forschungen. Die [Bauleiste](docs/bilder/steuerung/bauen.jpg) zeigt Kosten bei Mauszeiger oder Tastaturfokus. Unter der Minikarte lassen sich untätige Bürger auswählen, Gebäude und Bäume durchsichtig schalten und [Treffpunkte für Verbündete markieren](docs/teamspiel.md#signal-auf-der-minikarte). Umschalt + Klick auf eine Gruppenziffer speichert die Auswahl. Links lassen sich [Gruppenmitglieder auswählen und Passagiere anzeigen](docs/steuerung.md#gruppen-und-passagiere). Transportboote haben [zehn bis vierzehn Frachtplätze](docs/ernte.md#transportboote-aufwerten). **Ausladen** zeigt die [Landeplätze](docs/ernte.md#vorschau-der-landeplätze) und schickt das Transportboot [zum gewählten Ufer](docs/ernte.md#automatische-uferanfahrt).

## Lokal spielen

Mit Docker Compose im Projektordner starten.

```sh
docker compose up -d --build --wait
```

[Spiel öffnen](http://127.0.0.1:8080/) · [Ebene mit Startwert 42](http://127.0.0.1:8080/?room=Ebene42&mapType=plains&seed=42) · [Kartenatlas](http://127.0.0.1:8080/atlas.html) · [Steuerung](docs/steuerung.md) · [Mehrspieler](docs/prototyp.md#teamspiel)

Auf Wasserkarten zeigt der Atlas auf Wunsch [Hafenvorschläge](docs/kartengenerator.md#hafenvorschläge) mit erreichbaren Fischgründen. Im Kartenatlas eine Landschaft und mindestens zwei Plätze wählen, dann **Lobby mit dieser Karte öffnen** anklicken. Für eine gemeinsame Partie denselben Raum in zwei Browserprofilen öffnen. Zum Beenden `docker compose down` ausführen. [Spielstände](docs/spielserver.md#spielstände-und-wiederholung) bleiben im Volume erhalten. Vor dem Wechsel auf Speicherformat v2 das Volume sichern.

## Entwicklung

[Rust-Plan](ROADMAP.md) · [Regelkatalog](docs/regelkatalog.md) · [Einheiten verbessern](docs/attribute.md) · [Roadmap #55](https://github.com/flathack/Earth-Empire/issues/55) · [Mitarbeiten](AGENTS.md) · [Recherche](docs/recherche/README.md)

[Rust lokal bauen und testen](docs/rust.md). Zum Spielen genügt Docker Compose.
