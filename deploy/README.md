# Compose für die Rust-Migration

Der Compose-Aufbau für [#62](https://github.com/flathack/Dawn-to-Orbit/issues/62) verwendet das Spielserver-Image aus dem [bestehenden Dockerfile](../Dockerfile) als Build-Kontext für das Browserpaket. Damit liefert Caddy genau den Rust-Kern aus, den Node.js für Karten und freie Bauplätze lädt. Caddy bedient die statischen Dateien selbst und leitet `/health`, `/ws`, die Kugelpartien unter `/planet-match` und den temporären Bauplaner `/district` an den Spielserver weiter.

Beim Build erhält die HTML-Seite die SHA-256-Prüfsumme von `earth_sim.wasm`. Der Browser gleicht sie mit `X-Kernel-Integrity` aus `/health` ab und prüft beim Laden des Moduls die tatsächlichen Bytes über Subresource Integrity. Bei einer Abweichung öffnet der Browser keine WebSocket-Verbindung. Diese Prüfung erkennt unterschiedliche Stände des Kerns. Sie ersetzt keine Versionierung von Regeln, Nachrichten oder Spielständen.

Der Rust-Server `earth-web` übernimmt WebSocket-Verbindungen und Speicherung. Die Simulation läuft im Node.js-Worker mit dem gemeinsamen Rust-Kern. Der Browser rendert mit Three.js.

## Lokal starten

Docker Compose mit BuildKit und Unterstützung für `additional_contexts` wird benötigt. Alle Befehle im Projektstamm ausführen. Falls der Prototyp bereits läuft, zuerst mit `docker compose down` stoppen. Beide Varianten verwenden den gleichen Compose-Projektnamen und das Volume `matches` für `/data`. Bei einem benutzerdefinierten Projektnamen für alle Befehle denselben Wert in `COMPOSE_PROJECT_NAME` setzen. Immer nur einen Dienst auf die Spielstände schreiben lassen.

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

Für den Integrationstest werden Docker mit Compose und BuildKit, [Rust](../docs/rust.md), Node.js 24 und Chromium benötigt. Er verwendet einen zufälligen Projektnamen, freie lokale Ports und eigene Volumes. Beim Aufräumen entfernt er nur sein Testprojekt. Für ein bereits installiertes Chromium kann `CHROMIUM_PATH` gesetzt werden. Meldet Docker `all predefined address pools have been fully subnetted`, legt `EARTH_TEST_SUBNET=10.213.77.0/24` das Testnetz auf einen freien Bereich.

```sh
npm ci
npm test
npx playwright install chromium
node tests/compose-rust.mjs
```

Der Test prüft beide Healthchecks, die Logrotation nach 34 MiB Ausgabe, den MIME-Typ `application/wasm` und den Start in Chromium. Sowohl bei einer fremden Serverversion als auch bei einem ausgetauschten WASM-Modul muss der Browser vor dem ersten WebSocket anhalten. Unveränderte Dateien liefern für einen passenden ETag 304. Nach einer Änderung des Browserpakets prüft der Test den neuen ETag und den SHA-256-Wert in `X-Client-Version`.

Über WSS mit Zertifikatsprüfung wird ein Bürger in Auftrag gegeben. Nach Dienstneustart, einem neuen Browserpaket und der Rückkehr zum Prototyp müssen Platz und gezahlte 50 Nahrung erhalten bleiben. Der Test verwendet dabei denselben Platzschlüssel über WS und WSS. Zusätzlich startet er über WSS eine Kugelpartie gegen den Computer.

Für den Vergleich mit nativem Rust den Aufbau wie oben starten und nach `npm test` im Projektstamm ausführen.

```sh
EARTH_URL="http://127.0.0.1:${EARTH_PORT:-8080}" node tests/kernel.mjs
```

Der [Vergleich](../tests/kernel.mjs) prüft 32 Karten des nativen Kerns gegen das WASM-Modul in Chromium und 64 Spielstarts in den Profilen EE und AoC bei Tick 0.
