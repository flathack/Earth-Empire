# Rust entwickeln

Für das Spiel genügt `docker compose up -d --build --wait`. Das Build-Image kompiliert den Kern. Im laufenden Container werden weder Cargo noch ein Editor benötigt.

Für die Entwicklung außerhalb von Docker werden Rustup, Node.js 24 und npm benötigt. [rust-toolchain.toml](../rust-toolchain.toml) legt Rust 1.100.1, rustfmt, Clippy und das WASM-Ziel fest. Im Projektordner ausführen.

```sh
rustup show active-toolchain
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo test --locked --workspace
npm ci
npm test
cargo build --locked -p earth-server --bin earth-web
EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/lobby.test.js tests/slots.test.js tests/civilizations.test.js tests/scenarios.test.js
npx playwright install chromium
docker compose up -d --build --wait
EARTH_IMAGE=$(docker compose images -q earth) node tests/save-restart.mjs
node tests/kernel.mjs
node tests/atlas.mjs
node tests/scenarios.mjs
node tests/generated-match.mjs
node tests/command-stream.mjs
node tests/spear.mjs
node tests/hunt.mjs
node tests/fishing.mjs
```

`npm test` und `npm start` bauen das Modul vor dem Start. Wer einzelne Node-Tests oder Messwerkzeuge direkt aufruft, muss nach dem Checkout und nach Rust-Änderungen zuerst `npm run build:kernel` ausführen. Der Befehl erzeugt `web/earth_sim.wasm` und bündelt mit esbuild den [Web Worker](../web/near-worker.js) für die Nahmodelle als `web/near-worker.bundle.js`. Beide Dateien bleiben im lokalen Build. Nach Änderungen an den Figurenmodulen genügt `npm run build:worker`, sofern der Rust-Kern aktuell ist. Docker erzeugt das Worker-Modul in einer eigenen Build-Stufe. Der Laufzeitcontainer benötigt keine Entwicklungsabhängigkeiten. Für `tests/plains.mjs` wird ein Vulkan-fähiger Chromium benötigt.

## Nativer Webserver

Docker startet den [Rust-Endpunkt](spielserver.md#verbindungen-in-docker) automatisch. Unter Linux kann nach dem obigen Build auch `target/debug/earth-web` verwendet werden. Für einen lokalen Vergleich bleibt `npm start` der Vergleichslauf mit dem alten HTTP- und WebSocket-Transport. Beide Varianten verwenden dieselben Spielregeln. Das separate Programm `earth-server` verarbeitet weiterhin binäre Produktionsbefehle.

Die Tests mit `EARTH_TEST_WEB` starten pro Test einen eigenen Prozess mit dynamischem Port und temporärem Spielverzeichnis. Sie prüfen insbesondere den neunten Beitrittsversuch bei acht belegten Plätzen, Teamchat, abgelaufene Befehle, Sichtfilter, Aufgabe und die erste Ansicht nach Neustart. Die Prüfung nach 52 Schritten sendet einen verspäteten Produktionsauftrag, einen Auftrag mit fremder Platznummer und danach einen gültigen Auftrag. Nur der letzte darf im Spielstand stehen.

Unter Linux bindet der Host die Lebensdauer des Simulationsprozesses an seinen eigenen Prozess. Bei regulärem SIGTERM beendet er zuerst die laufenden Partien und wartet auf die Speicherung. Bei einem abrupten Ausfall kann der Worker keine weiteren Daten an den Host übergeben und wird vom Kernel beendet. Nach dem Build prüft `node --test tests/worker-lifetime.mjs` beide Fälle mit echten Prozessen.

## Lobby und gespeicherte Plätze

[Die Lobbyregeln in Rust](../crates/earth-sim/src/lobby.rs) prüfen vor dem Start gegnerische Teams, offene Plätze und die Zivilisationswahl für Menschen und KI. Der Server leitet für den Chat die Rolle aus dem angemeldeten Platz ab. Rust prüft Spielphase, Kanal und Empfängerliste und trennt Zuschauer von aktiven Spielern. Die Aufbereitung der Nachrichten und die Ermittlung der Bündnisse bleiben in [lobby.js](../src/lobby.js).

Beim Laden übergibt [saves.js](../src/saves.js) Rollen, Teams und die Belegung der Plätze an Rust. In Solopartien mit gespeicherten Rollen muss der erste Platz belegt und der zweite als Computer markiert sein. Alte Spielstände ohne Rollen durchlaufen weiterhin die bisherige Kompatibilitätsprüfung. Nach dem WASM-Build prüft `node --test tests/lobby-policy-parity.test.js tests/lobby-save.test.js tests/legacy-replay.test.js` diese Schnittstelle.

## Sicht für mehrere Plätze

Bei exakter Sicht übergibt der [Server](../src/visibility.js) die Objektpositionen, Eigentümer und Bauflächen einmal pro Sichtaktualisierung und einmal pro gemeinsamem Versand. [Rust](../crates/earth-sim/src/vision/contacts.rs) klassifiziert die Liste für jeden aktiven Platz separat anhand der ungerundeten Sichtkreise. Eine Änderung der Raumzuordnung lädt den zugehörigen Positionssatz neu. Der Server kopiert die Antwort vor weiteren WASM-Aufrufen, die den Speicher vergrößern können.

Nur der Besitzer erhält private Befehle und geplante Baustellen. Wundereffekte, Tarnung, Erinnerungen, Zielbefehle und Zuschauer bleiben getrennte Prüfungen. Der [Vergleichstest](../tests/generated-vision.test.js) wechselt zwischen zwei Räumen, vier Rollenplätzen und verschieden langen Listen und vergleicht jeden Versand mit der Einzelabfrage. Den Lastfall beschreibt der [Kontinentaltest](grossgefecht.md#acht-städte-auf-der-kontinentalkarte).

## Sicht bei Zielbefehlen

Der [Rust-Kern](../crates/earth-sim/src/vision/targets.rs) entscheidet für Server und Replay, wann ein Objekt sichtbar sein muss. Der [Adapter](../src/visibility.js) liefert den aktuellen Sichtkontakt, Tarnung und zusätzliche Sicht durch Weltwunder. Tarnung hat Vorrang. Ein gespeicherter Kontakt allein reicht nie aus.

| Befehl | Beim Erteilen | Bei Sichtverlust |
|---|---|---|
| Angriff, Einberufung, Heilung, Schlachtruf, Bekehrung | Sichtbares Ziel | Auftrag endet |
| Sammeln | Sichtbares Ziel | Nur die Jagd auf ein lebendes Reh endet |
| Sammelpunkt | Sicht bei Objektziel, freie Koordinaten möglich | Sammelpunkt bleibt |
| Pest, Sturm ab Glaubensrevision 7 | Sichtbares Ziel | Auftrag endet |
| Frühere Stürme und andere Flächenwirkungen | Position | Kein Objekt zu verfolgen |

Ab Glaubensrevision 8 kann ein bekannter Tempel das Erteilen verhindern. Bei der Ausführung prüft die Simulation auch verborgene Tempel. So verrät eine Ablehnung beim Anklicken keine versteckte Stellung. Die Oberfläche nutzt für die Wahl zwischen Position und Objekt dieselbe Rust-Funktion wie die Simulation. Die [Tests](../tests/target-vision.test.js) decken sowohl die frühere Sichtmaske als auch die genaue Entfernungsmessung ab.

## Auswahl und Besitz bei Befehlen

Der [Rust-Kern](../crates/earth-sim/src/selection.rs) löst die Auswahl für jeden Objektbefehl gegen die aktuelle Karte auf. Der Sitz stammt aus der Spielverbindung. Leere Listen und mehr als 200 Einträge führen zu `invalid`. Erst danach fasst der Kern gleiche IDs zusammen. Fehlende, mehrdeutige oder fremde Einheiten führen zu `ownership` für die gesamte Gruppe. Der Befehl verändert dabei keine Spielobjekte.

Die Kartenreihenfolge bleibt maßgeblich für Formationen und Warteschlangen. Ein Ziel kann einem anderen Spieler gehören. Wild und Fischbestände tragen negative IDs und bleiben als Ziele erreichbar. Sicht, Tarnung und die Eignung des Ziels prüft die Simulation anschließend. Diplomatie, Tribut und Aufgabe benötigen keine Objektauswahl.

Der [Adapter](../src/selection.js) kopiert die ausgewählten Objektverweise, bevor etwa eine Mauerlinie oder eine Fünferausbildung weitere Befehle auslöst. Damit darf die nächste Auswahl den WASM-Puffer wiederverwenden. Der Kern entscheidet anhand der enthaltenen Einheitentypen über Land- und Seebefehle, Arbeitsaufträge, Jagd und Einschiffen.

`node --test tests/selection.test.js` prüft acht Plätze, 4.096 Objekte und Raumwechsel. `EARTH_URL=http://127.0.0.1:8081 node tests/selection-live.mjs` prüft gemischte Besitzverhältnisse und doppelte Eingaben mit zwei Verbindungen je Profil.

## Schnittstellen

- [earth-protocol](../crates/earth-protocol/src/lib.rs) prüft Platzanzahl und Startwert. Die binäre Kartenanfrage ist separat versioniert. Das Netzwerkprotokoll des bisherigen Servers bleibt JSON.
- [earth-sim](../crates/earth-sim/src/lib.rs) erzeugt die Kartenobjekte beider Startaufstellungen in fester Reihenfolge. Die [Node-Anbindung](../src/plains.js) liest die Daten vor dem nächsten Aufruf aus dem WASM-Speicher. Eigentümer, Profilwerte und Ausrüstung weist derzeit die JavaScript-Simulation zu.
- [Vergleichsdaten](../tests/map-compat.test.js) aus a41feea sichern 112 Startzustände und 4096 Ebenenlayouts. Prüfsummen nur bei beabsichtigten, versionierten Änderungen ersetzen. [Browservergleich](../tests/kernel.mjs) prüft den ersten Zustand bei Tick 0 nativ, im ausgelieferten WASM und in beiden Serverprofilen. Spätere Schritte sind noch kein nativer Rust-Lauf.
- [Freie Platzierung](../crates/earth-sim/src/placement.rs) prüft Geländegrenzen und Überlappungen mit kontinuierlichen Koordinaten. [Der gemeinsame Loader](../web/kernel.js) lädt im Browser per HTTP und im Node-Prozess direkt aus der Datei. Sichtfilter, Besitzverhältnisse und das Ausweichen eigener Arbeiter liegen weiter im bisherigen Spielcode. `node --test tests/free-placement.test.js` prüft beide Karten mit Baufolge, Speichern und Replay. `node tests/morale.mjs` vergleicht drei echte Klickbefehle mit den gebauten Häusern vor und nach dem Neuladen.

Der [Versuch zu Helden, Priestern und Propheten](faehigkeiten.md) vergleicht ein separates Gefecht auf nativem Rust und WASM. Die [Erweiterungsregeln für Epoche XV, Weltraum und 23 Zivilisationskräfte](weltraum.md) prüfen den deterministischen Sektor mit `node tools/check-orbit.mjs` ebenfalls nativ und in Chromium-WASM.

## Regeln während der Partie

| Rust-Modul | Zuständigkeit |
| --- | --- |
| [troops](../crates/earth-sim/src/troops.rs) | [Grundangriffe und Ausbildung](treffer.md#grundangriffe-und-ausbildung) für Kaserne und Bogenschießplatz |
| [damage::profile](../crates/earth-sim/src/damage/profile.rs) und [ballistics::impact](../crates/earth-sim/src/ballistics/impact.rs) | [Kampfprofile, Rüstungsstufen und Brandwirkung](treffer.md#kampfprofile-und-brandwirkung) |
| [ballistics::salvo](../crates/earth-sim/src/ballistics/salvo.rs) | [Flugwarteschlange und räumliche Vorauswahl bei Einschlägen](treffer.md#gleichzeitige-einschläge) |
| [ballistics::volley](../crates/earth-sim/src/ballistics/volley.rs) | [Gleichzeitige Landtreffer](treffer.md#gemeinsame-schadensberechnung-in-rust), Verluste und Auswahl des Gegenangriffsziels |
| [construction](../crates/earth-sim/src/construction.rs) | Beitrag pro Bürger, Korrektur bei Personalwechsel, Restbauzeit, Erstattung, Materialbedarf für Reparaturen sowie [Gruppentakte und Bauwarteschlangen](../crates/earth-sim/src/construction/crew.rs) (Bauabschluss, Farmübergabe, Reparaturabbruch, Metallurgie und Auftragswechsel) |
| [civic](../crates/earth-sim/src/civic.rs) | Besetzungsgrenzen, Gebäudeaufstieg, Übernahme von Schaden und Ertrag pro Ablieferung |
| [production](../crates/earth-sim/src/production.rs) | Abbuchung der fünf Rohstoffe, Einfügeposition, Wartezeit bei blockiertem Ausgang und Bevölkerungslimit |
| [limestone](../crates/earth-sim/src/limestone.rs) | Kachelbare Steinoberflächen für Mauer, Tor und Turm. Getrennt vom Zufall der Simulation. |
| [forts](../crates/earth-sim/src/forts.rs) | Versionierte Preise, Erstattung, Sicht, Turmwirkung, Aufwertungsgrenze, Ischtar-Skalierung und Freigaben für Mauern, Tore und Türme |

Die WASM-Funktionen für Arbeit und Zahlung liefern kurzlebige Ergebnisse. Die Anbindung liest die Werte unmittelbar aus. Der Server verwaltet weiterhin Objektlisten, Auftragsverweise, Bewegungen, Sammelziele und die Reihenfolge der Simulationsschritte in JavaScript. Diese Trennung lässt alte Spielstände verwendbar.

`node --test tests/production-parity.test.js` vergleicht auf Fluss und Ebene beide Regelprofile mit 468a97c. Die Prüfsumme über je 400 Schritte erfasst Aufträge, Baufortschritt, Belegung, Trefferpunkte, Warteschlangen, Nahrung, Holz und Stein. Diese Messung prüft die Migration. Für einen Abgleich mit den Referenzspielen sind weitere kontrollierte Partien nötig.

### Speicherwachstum bei großen Gruppen

Rust kann beim Reservieren eines größeren Gruppenpuffers den linearen WASM-Speicher erweitern. Der bisherige `ArrayBuffer` wird dabei ungültig. JavaScript wertet Argumente von links nach rechts aus. Wer im Konstruktor zuerst `kernel.memory.buffer` und dann die reservierende Funktion aufruft, kann dadurch eine bereits ungültige Ansicht anlegen.

Für Feldheilung, Schlachtruf, Bau, Reparatur und Propheteneffekte löst [floatView](../web/kernel.js) die Adresse vor dem Speicherzugriff auf. Nach dem Simulationstakt werden die Ergebnisse aus einer frischen Ansicht gelesen. Bei mehreren Puffern alle Adressen vor der ersten gemeinsamen Ansicht reservieren oder die erste Ansicht vor der nächsten Reservierung vollständig verarbeiten.

```sh
npm run build:kernel
node --test tests/group-memory.test.js tests/faith-memory.test.js
```

Der [Gruppentest](../tests/group-memory.test.js) startet jeden Vorgang mit einer eigenen WASM-Instanz. Die Eingabe ist größer als der gesamte Anfangsspeicher. Geprüft werden der letzte Eintrag, der zweite Takt und bei Reparatur auch der Holzverbrauch. Die Gruppengrößen erzwingen Speicherwachstum und sind kein Leistungstest.

Bei der gesonderten Docker-Prüfung mit 2.048 Einheiten (#477) wuchs der Speicher im ersten Heilungstakt von 1.179.648 auf 1.507.328 Byte. Die letzte Einheit erhielt erst 25 und dann 20 Trefferpunkte zurück (20 → 45 → 65). Der Auftrag endete ohne weitere Speichererweiterung. Spielregeln und Speicherformat blieben unverändert.

## Spielstände nach Containerwechsel

`tests/save-restart.mjs` startet unter Linux isolierte Container mit einem temporären Verzeichnis und prüft über Chromium Sitzplatz, Auftrag und Abbuchung nach Neustarts. Für einen echten Versionswechsel zusätzlich `EARTH_V1_IMAGE` auf die lokale Image-ID des vorherigen Servers setzen. Ohne diese Variable erzeugt der Test das v1-Format aus einem aktuellen Spielstand. Fehlerfälle prüfen bytegenau, dass die Datei unverändert bleibt.

Bei lokalem Rootless Docker verwendet der Neustarttest die Container-ID 0, die dort dem unprivilegierten Benutzer des Daemons entspricht. Bei regulärem Docker verwendet er UID und GID des aufrufenden Prozesses. Das temporäre Verzeichnis bleibt privat.

## Nativer Raumspeicher unter Linux

Docker startet `earth-web` als Hauptprozess. Für den lokalen Betrieb im Projektordner nach der Einrichtung oben ausführen.

```sh
npm run build:kernel
cargo build --locked -p earth-server --bin earth-web
node tests/host-lifecycle.mjs
target/debug/earth-web
```

Der Linux-Test prüft beide Profile mit einem im Flug gespeicherten Geschoss, die Übereinstimmung mit dem Replay, einen fehlgeschlagenen Schreibvorgang beim Beenden und den unerwarteten Ausfall des Kindprozesses.

Nach dem Compose-Start prüft `EARTH_IMAGE=$(docker compose images -q earth) node tests/room-restart.mjs` beide Profile in getrennten temporären Verzeichnissen. Der Test belegt acht Plätze, erzwingt einen Schreibfehler und einen Prozessabbruch und prüft Wiederbeitritt, Replay und reguläres Herunterfahren.

Mit `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node tools/audit-saves.mjs VERZEICHNIS` lassen sich vorhandene Spielstände und Sicherungen prüfen. Das Werkzeug schreibt nur in ein temporäres Verzeichnis und vergleicht die v2-Dateien beider Implementierungen byteweise. Die Ausgabe enthält nur Zähler.

## Parallele CI-Prüfungen

Der [Workflow](../.github/workflows/verify.yml) prüft in drei getrennten Jobs. `graphics` baut und prüft die eigenständigen Grafikwerkzeuge. `river` prüft den Rust-Workspace, die Simulation, Spielstände, den Server unter Last, die Modelle und den Vergleich des nativen Befehlsstroms mit WebAssembly. `matches` startet auf einem eigenen Runner einen frischen Docker-Server für die Browserpartien. Die beiden Docker-Jobs haben jeweils 35 Minuten Zeit. Alle drei Ergebnisse prüfen.

Der Kartenvergleich in `matches` importiert auch außerhalb des Containers die Simulation. Damit er denselben Kern wie der Browser verwendet, kopiert `docker compose cp earth:/app/web/earth_sim.wasm web/earth_sim.wasm` das Modul aus dem gestarteten Container in den temporären CI-Checkout. Die Artefakte `river` und `matches` enthalten getrennt die Lastberichte und Modellvergleiche beziehungsweise die Spielszenen und HUD-Aufnahmen.
