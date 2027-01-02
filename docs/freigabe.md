# Freigabeprüfung

Der [CI-Job `matches`](../.github/workflows/verify.yml) führt die Browserfälle gegen das aktuelle Compose-Image aus. Der [Bericht](../tools/match-report.mjs) steht in der Zusammenfassung des Laufs und im Artefakt `matches` als `match-report.md`. Er enthält eine Auswahl aus den Funktionstests. Die [Lastmessung für 2.048 Soldaten](grossgefecht.md#messmatrix-für-die-freigabe) wertet Bildzeiten und Serverlast getrennt aus.

## Serverwechsel bei laufender Jägerausbildung

Der CI-Job `river` baut zusätzlich [7269ce4](https://github.com/flathack/Dawn-to-Orbit/commit/7269ce40b862a86c72295212074d74eb03601596) mit Luftfahrtregel 2. Der [Chromium-Test](../tests/server-upgrade.mjs) startet je einen isolierten Rust-Host pro Stand. Nur das temporäre Speicherverzeichnis wird weiterverwendet. Zum Wiederholen unter Linux den alten Stand separat auschecken und in beiden Verzeichnissen diese Befehle ausführen.

```sh
npm ci
npm run build:kernel
cargo build --locked -p earth-server --bin earth-web
```

Im aktuellen Verzeichnis anschließend `npx playwright install chromium` und `EARTH_PREVIOUS=/pfad/zum/alten/stand node tests/server-upgrade.mjs` ausführen.

Lokal mit 6ac9cae und Chromium 161.0.8219.4 bestanden beide Fälle auf der Flusskarte im Deathmatch (EE XIV und AoC XV). Der alte Server speicherte nach Flugplatzbau und Ausbildungsbeginn beim regulären Stopp. Auf dem neuen Server übernahm derselbe Sitz den Auftrag mit Regel 2. Der dritte Befehl schickte den fertigen Jäger erfolgreich auf Patrouille. Neue Räume nutzten Regel 3. Alle sechs Speicherstände bestanden die Validierung und ergaben beim Nachspielen dieselbe Prüfsumme wie beim Speichern.

### Wiederherstellung im neuen Docker-Volume

Der Job `river` wiederholt denselben Test mit zwei unterschiedlichen Docker-Images. Der [Docker-Test](../tests/helpers/upgrade-volume.js) erstellt zwei eigene Volumes und verwendet freie Loopback-Ports. Nach dem geordneten Stopp des alten Servers liest ein Hilfscontainer das erste Volume schreibgeschützt. Ein zweiter entpackt das Archiv in das leere Zielvolume. Der Test vergleicht die SHA-256-Prüfsummen aller JSON-Dateien vor dem Start des neuen Servers und prüft nach dem Weiterspielen erneut die Quelle. Der neue Spielserver sieht nur die Kopie.

Lokal wird der alte Commit im Git-Verlauf benötigt. Nach der oben beschriebenen Installation der Node-Abhängigkeiten, des WASM-Kerns und von Chromium im aktuellen Projektordner ausführen.

```sh
git archive 7269ce40b862a86c72295212074d74eb03601596 Dockerfile .dockerignore Cargo.toml Cargo.lock crates src web package.json package-lock.json | docker build -t earth-upgrade:aviation2 -
docker build -t earth-upgrade:current .
EARTH_PREVIOUS_IMAGE=earth-upgrade:aviation2 EARTH_IMAGE=earth-upgrade:current node tests/server-upgrade.mjs
```

Der lokale Lauf auf dem Stand von `1d19556` mit Chromium 151.0.7922.34 bestand nativ und mit Docker für EE XIV und AoC XV. Beide Sitzungen behielten Spielerplatz und letzten Befehlszähler. Die Ausbildung aus dem alten Spielstand endete erfolgreich, der dritte Befehl schickte den Jäger auf Patrouille. Beide neuen Räume verwendeten Luftfahrtregel 3. Je Lauf stimmten sechs Spielstände mit ihren Replays überein.

Die Tests verwenden die WebSocket-Schnittstelle im Browser. Sie prüfen einen geordneten Stopp und die Rücksicherung dieses Versionspaars. Ein Absturz während des Schreibens, eine Sicherung im laufenden Betrieb und die grafische Darstellung sind damit nicht geprüft. Das temporäre Archiv bleibt im Speicher und ist auf 64 MiB begrenzt.

## Browserfälle

Zum Wiederholen nach `npm ci`, `npx playwright install chromium`, `docker compose up -d --build --wait` und `docker compose cp earth:/app/web/earth_sim.wasm web/earth_sim.wasm` die folgenden Aufrufe im Projektverzeichnis ausführen. Für einen abweichenden Server `EARTH_URL` setzen.

| Job-Schritt | Befehl | Geprüftes Verhalten |
|---|---|---|
| generated | `LITE=1 node tests/generated-match.mjs` | EE III, Mittelmeer mit Seed 42, Kartenauswahl der Lobby, Startsichten und Wiederbeitritt |
| drafts | `node tests/civ-drafts.mjs` | EE und AoC III, Fluss, drei Entwürfe je Profil im selben Browser |
| tribute | `LITE=1 node tests/tribute.mjs` | AoC V, Fluss, Handelsrecht und Gebühr nach Wiederbeitritt |
| foraging | `LITE=1 node tests/foraging.mjs` | EE und AoC III, Fluss, Forschung für Jagd und Sammeln |
| yard | `LITE=1 node tests/naval-yard.mjs` | EE X und AoC XIV, Fluss, freie Platzierung der Marinewerft und Wiederbeitritt |
| sound | `LITE=1 node tests/sound.mjs` | EE III, Fluss, Fokus, Stummschaltung, Untertitel und Alarmvorrang in DE und EN |
| space | `LITE=1 node tests/space-hospital.mjs` | AoC XV, Fluss, Deathmatch, Weltraumhafen-Reparatur in beiden Sprachen |
| fortEE | `LITE=1 PROFILE=EE node tests/forts.mjs` | EE XIV, Fluss, Deathmatch, Torumbau und Wiederbeitritt |
| fortAoC | `LITE=1 PROFILE=AoC node tests/forts.mjs` | AoC XIV, Fluss, Deathmatch, Torumbau und Wiederbeitritt |
| pack | `EARTH_URL=http://127.0.0.1:8080 CHECK_FLUSSKLANG=1 LITE=1 node tests/local-audio.mjs` | EE III, Fluss, 250 ms pro Schritt, zwei Stücke, 33 Einheitenantworten und Alarmvorrang |

Vor dem letzten Fall wechselt der CI-Job mit `docker compose -f compose.yaml -f compose.relaxed.yaml up -d --no-build --wait` zum ruhigen Profil. Dieser Befehl startet den Testserver mit demselben Image und demselben Datenvolume neu. Den Wechsel nur auf einem Testsystem ausführen. Die Prüfung kontrolliert die vom Server gemeldete Schrittweite und die Wiedergabe im Browser. Einen Versionswechsel oder die Wiederherstellung einzelner Partien deckt sie nicht ab.

Der Bericht übernimmt für jeden dieser Schritte das ursprüngliche Ergebnis aus GitHub Actions. Jeder Fall ohne Erfolg zählt einmal als offen. Fehlgeschlagene, abgebrochene und übersprungene Schritte erscheinen getrennt. Leere oder unbekannte Ergebnisse zählen als fehlend. Bei offenen Fällen schreibt der Bericht zuerst die Tabelle und endet mit Fehlerstatus. Wenn der Runner selbst ausfällt, kann der ganze Bericht fehlen.

Die Referenz ist jeweils die Erwartung im genannten Projekt-Test. Ein grüner Bericht belegt nur diese zehn Chromium-Fälle. Für die Freigabe unter [#88](https://github.com/flathack/Dawn-to-Orbit/issues/88) bleiben weitere Karten, Spielmodi und Browser, Lastfälle für See- und Luftkampf, Versionswechsel und die Grafikabnahme gesondert nachzuweisen.

## Gemischtes Gefecht mit acht Plätzen

Der [Lasttest](../tools/bench-mixed.mjs) startet unter Linux pro Profil einen eigenen Rust-Server und zwei Chromium-Clients. Sechs KI-Spieler ergänzen das Feld. Auf der generierten Karte (Geländetyp 1, Größe 2, Seed 42, Deathmatch) beginnen EE in XIV und AoC in XV. Die vorbereitete Stellung enthält zwei Flugplätze mit je einem ausgebildeten Jäger und zwei Jagd-U-Boote. Beide Clients schicken ihre Jäger zum selben Punkt und befehlen den U-Booten, einander zu beschießen. Der Test verlangt für beide Spieler gleichzeitig beschädigte eigene Jäger und U-Boote in mindestens einem ihrer Sichtstände. Alle sechs KI-Spieler müssen im Messfenster angenommene Befehle erteilen. Nach der Trennung prüft der Test den gespeicherten Stand und die Endprüfsumme des Replays.

```sh
npm ci
npm run build:kernel
npx playwright install chromium
cargo build --release --bin earth-web
GPU=1 node tools/bench-mixed.mjs
```

Ohne `GPU=1` läuft Chromium mit SwiftShader. Jede JSON-Zeile enthält 60 aufeinanderfolgende Takte. `tickMs` misst die Arbeit des Simulationsprozesses einschließlich KI, Sicht, Serialisierung und Übergabe an den Rust-Server. `views` enthält pro Client die empfangenen WebSocket-Nutzbytes für Spielzustände, die Rate in Byte/s sowie die Abstände der Renderaufrufe in Millisekunden. `memory` nennt den residenten Speicher von Gateway und Simulationsprozess in MiB zu Beginn und dann alle zehn Takte. Die Prozesswerte können gemeinsam genutzte Seiten enthalten.

[Je drei Läufe](bench/mixed-88.jsonl) auf `6ac9cae`, Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4 mit Vulkan, 1280 × 800 je Client am lokalen Release-Server. Die Bereiche umfassen die drei Läufe bzw. sechs Clientmessungen pro Profil. Das 95. Perzentil wird für jeden Lauf einzeln berechnet.

| Profil | Takt p95 (ms) | Zustand je Client (Byte/s) | Bildabstand p95 (ms) | Längster Abstand (ms) | Gateway / Simulation (MiB) |
|---|---:|---:|---:|---:|---:|
| EE | 2,733–3,213 | 158.760–162.629 | 17,1–17,3 | 49,2 | 7,68–8,26 / 91,05–107,28 |
| AoC | 2,642–3,170 | 159.764–163.599 | 17,2–17,4 | 69,8 | 7,70–7,92 / 91,11–105,48 |

Alle sechs Replays erreichten dieselbe Prüfsumme wie der jeweilige Spielstand in Takt 167. Die rund sechs Sekunden pro Lauf erfassen die Startansicht beider Clients und einen kurzen Kampf. Für dauerhaft stabile Bildzeiten, den Speicherbedarf langer Partien, größere Flotten und das Verhalten über externe Netze sind weitere Messungen nötig.
