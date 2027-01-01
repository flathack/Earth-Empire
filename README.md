# Earth Empire · 2027 Edition

Historisches 3D-Echtzeitstrategiespiel für den Browser. Baue eine Siedlung auf, erforsche Technologien und führe deine Armee allein oder mit bis zu acht Spielern. Gebäude lassen sich ohne Raster frei platzieren.

Für viel Baufläche im Raumdialog **Zufallskarte** wählen. Die Standardgröße [Kontinental](docs/bauen.md#maßstab-und-bauflächen) bietet 2.048 × 2.048 Meter (4,19 km²). Für längere Aufbauphasen bietet **Welt** 3.072 × 3.072 Meter (9,44 km²). Der Atlas zeigt den Abstand zwischen den beiden nächstgelegenen Startstädten. Der [Kartenvergleich](docs/grosskarten.md#vergleich-mit-empire-earth) zeigt Größen und Marschzeiten. Kleinere Größen bleiben wählbar. Auf Kontinental und Welt haben neue freie Partien [Wohnhäuser](docs/bauen.md#wohnhaus-auf-kontinentalkarten) und [Felder](docs/bauen.md#felder-auf-kontinentalkarten) mit 4 m sowie [Siedlungen, Stadtzentren, Hauptstädte](docs/bauen.md#stadtzentrum-auf-kontinentalkarten), [Kasernen](docs/bauen.md#kaserne-auf-kontinentalkarten), [Schießplätze](docs/bauen.md#schießplatz-auf-kontinentalkarten), [Ställe und Belagerungswerkstätten](docs/bauen.md#stall-und-belagerungswerkstatt-auf-kontinentalkarten), [Kornspeicher](docs/bauen.md#kornspeicher-auf-kontinentalkarten), [Tempel, Hospitäler und Universitäten](docs/bauen.md#tempel-hospital-und-universität) mit 6 m Bauradius. Auf beiden Karten hat der [Flugplatz](docs/luftfahrt.md#kontinentale-startbahn) in neuen freien Partien ab Epoche X eine 100 × 8 m große Piste. Beim Platzieren vom Hangar aus in die gewünschte Bahnrichtung ziehen. Das [Kolosseum](docs/bauen.md#kolosseum-auf-kontinentalkarten) benötigt dort 12 m freien Radius und hat drei Arkadenebenen. Die [Marinewerft](docs/bauen.md#marinewerft-auf-kontinentalkarten) zeigt beim Platzieren den Wendeplatz für bis zu 12 m lange Jagd-U-Boote.

Auf Zufallskarten mit Wasser zeigt die [Hafenvorschau](docs/ernte.md#liegeplätze-für-motorboote) in Gelb an, wenn der Platz für Motorboote zu eng ist. Auch benachbarte eigene Anleger können die Ausfahrt versperren. Für [Transportboote](docs/ernte.md#transportboote-auf-zufallskarten) zeigt das Hafenmenü separat an, ob der Rumpf am Anleger wenden kann.

Mit den AoC-Vorlagen Kastilien und Bergpässe erhalten vier Reitertypen in VII–IX [Fernblick](docs/voelker.md#berittene-aufklärung).

Ab Epoche XII schützen [Stinger-Schützen](docs/luftabwehr.md#stinger-im-freispiel) im Stand automatisch vor feindlichen Jägern.

## Lokal spielen

Im Projektordner mit Docker Compose starten.

```sh
docker compose up -d --build --wait
```

[Spiel öffnen](http://127.0.0.1:8080/) · [Ebene mit Startwert 42](http://127.0.0.1:8080/?room=Ebene42&mapType=plains&seed=42) · [Kartenatlas](http://127.0.0.1:8080/atlas.html)

Für ein ruhigeres Spiel mit vier statt zehn Schritten pro Sekunde genügt `EARTH_PACE=relaxed docker compose up -d --build --wait`. Für ruhiges Tempo mit fünf deutschen Einheitenstimmen, neuen Effekten und Musik starte `docker compose -f compose.yaml -f compose.relaxed.yaml up -d --build --wait`. [Tempo und Klangpaket](docs/ernte.md#ruhiges-spieltempo)

Ist Port 8080 belegt, wähle einen freien Port, etwa mit `EARTH_PORT=8090 docker compose up -d --build --wait` und öffne [Port 8090](http://127.0.0.1:8090/). Der Server lauscht lokal. Für eine gemeinsame Testpartie denselben Raum in zwei getrennten Browserprofilen öffnen.

Mit `docker compose down` beenden. [Spielstände und Replays](docs/spielserver.md#spielstände-und-wiederholung) bleiben im Docker-Volume erhalten. Der [Speichertest](docs/grossgefecht.md#speicherzeiten-unter-dauerbeschuss) prüft zwei automatische Sicherungen mit acht verbundenen Plätzen. Vor dem Wechsel auf Speicherformat v2 das Volume sichern.

## Spiel und Inhalte

- [Spielübersicht](docs/spieluebersicht.md) · [Steuerung](docs/steuerung.md) · [Lobby und Anzeigegröße](docs/steuerung.md#lobby-kampagnen-und-editor) · [Befehlssymbole](docs/steuerung.md#befehlssymbole-und-zielwahl) · [Flugplatz](docs/luftfahrt.md) · [Marinewerft und Jagd-U-Boote](docs/ernte.md#marinewerft) · [Völker](docs/voelker.md) · [Teamspiel](docs/teamspiel.md)
- [Karten](docs/kartengenerator.md) · [Kampagnen](docs/kampagnen.md) · [Erweiterungskampagnen](docs/erweiterungskampagnen.md) · [Szenarioeditor](docs/szenarien.md)
- [Modellkatalog mit Einzelbildern](docs/modelle/README.md) · [Externe Modelle einreichen](docs/modelle/lieferung.md) · [Hände und Werkzeuggriff](docs/figuren.md#hände-und-werkzeuggriff)

Für die Rust-Migration gibt es einen [separaten Compose-Start mit WASM-Versionsprüfung, lokalem TLS und Anleitung zur Rückkehr](deploy/README.md).

## Entwicklung

Der [Rust-Server](docs/spielserver.md) nutzt Axum für HTTP und WebSockets. `earth-store` verwaltet Zugänge, Teams und Spielstände. Der Rust-Kern liefert [Einheitenwerte und Grundangriffe](docs/treffer.md#grundangriffe-und-ausbildung) und berechnet [Schaden und Brandwirkung](docs/treffer.md#kampfprofile-und-brandwirkung), [Geschossankünfte](docs/treffer.md#gleichzeitige-einschläge) und [gleichzeitige Landtreffer](docs/treffer.md#gemeinsame-schadensberechnung-in-rust). Der Browser rendert mit Three.js. Die Simulation läuft noch in einem Node.js-Prozess mit JavaScript und dem Rust-Kern als WebAssembly. Der [vollständige Rust-Port](https://github.com/flathack/Earth-Empire/issues/141) ist in Arbeit.

[Rust bauen und testen](docs/rust.md) · [Lasttest mit acht Städten und 2.048 Soldaten unter Dauerbeschuss](docs/grossgefecht.md#dauerbeschuss-am-stadtrand) · [WASM-Speicher bei großen Gruppen](docs/rust.md#speicherwachstum-bei-großen-gruppen) · [Mitarbeiten](AGENTS.md) · [Roadmap](ROADMAP.md) · [GitHub #55](https://github.com/flathack/Earth-Empire/issues/55) · [Regelkatalog](docs/regelkatalog.md) · [Recherche](docs/recherche/README.md)
