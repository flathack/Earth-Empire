# Compose für die Rust-Migration

Dieser Aufbau prüft die Auslieferung für [#62](https://github.com/flathack/Earth-Empire/issues/62). Caddy liefert die statischen Dateien aus und leitet nur `/health` und `/ws` an den nativen Rust-Dienst weiter. Dieser prüft die Erreichbarkeit des Spielservers und reicht die WebSocket-Verbindung an ihn durch. Vor dem Beitritt vergleicht ein in Rust gebautes WASM-Modul die eigene Version mit dem vom Dienst unterstützten Bereich.

Die Simulation und Speicherung laufen weiterhin in Node.js, die Grafik in Three.js. Der separate Cargo-Build unter `deploy/` lässt den geplanten Workspace frei. Sobald [der Browser-Client](https://github.com/flathack/Earth-Empire/issues/58) und [der Spielserver](https://github.com/flathack/Earth-Empire/issues/61) vorliegen, müssen sie die Übergangskomponenten ersetzen und dieselben Prüfungen bestehen. Die Versionsprüfung hier gilt nur für den Start des Clients. Regeln, Nachrichten und Spielstände haben eigene Versionen.

## Lokal starten

Alle Befehle im Projektstamm ausführen. Falls der Prototyp bereits läuft, zuerst mit `docker compose down` stoppen. Beide Varianten verwenden den gleichen Compose-Projektnamen und das Volume `matches` für `/data`. Bei einem benutzerdefinierten Projektnamen für alle Befehle denselben Wert in `COMPOSE_PROJECT_NAME` setzen. Immer nur einen Dienst auf die Spielstände schreiben lassen.

```sh
docker compose -f compose.rust.yaml up --build --wait -d
```

[Spiel öffnen](http://127.0.0.1:8080/) oder die Ports mit `EARTH_PORT` und `EARTH_TLS_PORT` ändern. Nur Caddy veröffentlicht Ports, beide auf der Loopback-Adresse. Jeder Container hat einen Healthcheck und speichert höchstens drei Logdateien mit je 10 MiB. Die Basisimages sind über Digests festgelegt. Cargo und npm verwenden die eingecheckten Lockdateien.

### Lokales TLS prüfen

Caddy erstellt für `localhost` und `127.0.0.1` lokale Zertifikate. Das Volume `certificates` enthält auch private Schlüssel. Für den Test nur das öffentliche Stammzertifikat exportieren und gezielt für den Aufruf verwenden.

```sh
mkdir -p build
docker compose -f compose.rust.yaml exec -T proxy cat /data/caddy/pki/authorities/local/root.crt > build/earth-local.crt
curl --fail --cacert build/earth-local.crt "https://127.0.0.1:${EARTH_TLS_PORT:-8443}/health"
```

Diese Konfiguration ist für den lokalen Test vorgesehen. Für einen öffentlichen Betrieb müssen Domain, Portfreigaben und ein öffentlich vertrauenswürdiges Zertifikat separat eingerichtet und geprüft werden.

## Zurück zum Prototyp

Vor dem Wechsel laufende Partien beenden und das Volume sichern. Spielstände können private Zugangsdaten enthalten. Das aktuelle Format ist in beiden Varianten identisch. Bei einer künftigen Formatänderung ist vor der Rückkehr die passende Sicherung erforderlich.

```sh
docker compose -f compose.rust.yaml down
docker compose up --build --wait -d
```

**Kein `down -v` verwenden.** Damit würden auch die Spielstände gelöscht. Den Raum mit demselben Browserprofil und derselben Adresse öffnen. HTTP und HTTPS haben getrennte Browserspeicher für die Platzschlüssel.

## Reproduzieren

Für den Integrationstest werden Docker mit Compose und BuildKit, Node.js 24 und Chromium benötigt. Er verwendet einen zufälligen Projektnamen, freie lokale Ports und eigene Volumes. Beim Aufräumen entfernt er nur sein Testprojekt. Für ein bereits installiertes Chromium kann `CHROMIUM_PATH` gesetzt werden.

```sh
npm ci
npm test
npx playwright install chromium
node tests/compose-rust.mjs
```

Der Test prüft die drei Healthchecks, die Logrotation nach 34 MiB Ausgabe, den MIME-Typ `application/wasm` und den Start in Chromium. Bei einer unverträglichen Version muss der Browser vor dem Laden des Spiels und vor dem ersten WebSocket anhalten. Unveränderte Dateien liefern für einen passenden ETag 304. Nach einer Änderung des Browserpakets prüft der Test den neuen ETag und den SHA-256-Wert in `X-Client-Version`.

Über WSS mit Zertifikatsprüfung wird ein Bürger in Auftrag gegeben. Nach Dienstneustart, einem neuen Browserpaket und der Rückkehr zum Prototyp müssen Platz und gezahlte 50 Nahrung erhalten bleiben. Der Test verwendet dabei denselben Platzschlüssel über WS und WSS.

Für den separaten Cargo-Build werden Rust und das Ziel `wasm32-unknown-unknown` benötigt.

```sh
cd deploy
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo test --locked --workspace
cargo build --locked --release --lib --target wasm32-unknown-unknown
```
