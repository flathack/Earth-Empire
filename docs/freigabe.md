# Freigabeprüfung

Der [CI-Job `matches`](../.github/workflows/verify.yml) führt die Browserfälle gegen das aktuelle Compose-Image aus. Der [Bericht](../tools/match-report.mjs) steht in der Zusammenfassung des Laufs und im Artefakt `matches` als `match-report.md`. Er enthält eine Auswahl aus den Funktionstests. Die [Lastmessung für 2.048 Soldaten](grossgefecht.md#messmatrix-für-die-freigabe) wertet Bildzeiten und Serverlast getrennt aus.

## Serverwechsel bei laufender Jägerausbildung

Der CI-Job `river` baut zusätzlich [7269ce4](https://github.com/flathack/Earth-Empire/commit/7269ce40b862a86c72295212074d74eb03601596) mit Luftfahrtregel 2. Der [Chromium-Test](../tests/server-upgrade.mjs) startet je einen isolierten Rust-Host pro Stand. Nur das temporäre Speicherverzeichnis wird weiterverwendet. Zum Wiederholen unter Linux den alten Stand separat auschecken und in beiden Verzeichnissen diese Befehle ausführen.

```sh
npm ci
npm run build:kernel
cargo build --locked -p earth-server --bin earth-web
```

Im aktuellen Verzeichnis anschließend `npx playwright install chromium` und `EARTH_PREVIOUS=/pfad/zum/alten/stand node tests/server-upgrade.mjs` ausführen.

Lokal mit 6ac9cae und Chromium 161.0.8219.4 bestanden beide Fälle auf der Flusskarte im Deathmatch (EE XIV und AoC XV). Der alte Server speicherte nach Flugplatzbau und Ausbildungsbeginn beim regulären Stopp. Auf dem neuen Server übernahm derselbe Sitz den Auftrag mit Regel 2. Der dritte Befehl schickte den fertigen Jäger erfolgreich auf Patrouille. Neue Räume nutzten Regel 3. Alle sechs Speicherstände bestanden die Validierung und ergaben beim Nachspielen dieselbe Prüfsumme wie beim Speichern.

Der Test nutzt die WebSocket-Schnittstelle im Browser. Er deckt weder die Grafikabnahme noch den Wechsel von Docker-Volumes ab.

## Browserfälle

Zum Wiederholen nach `npm ci`, `npx playwright install chromium`, `docker compose up -d --build --wait` und `docker compose cp earth:/app/web/earth_sim.wasm web/earth_sim.wasm` die folgenden Aufrufe im Projektverzeichnis ausführen. Für einen abweichenden Server `EARTH_URL` setzen.

| Job-Schritt | Befehl | Geprüftes Verhalten |
|---|---|---|
| generated | `LITE=1 node tests/generated-match.mjs` | EE III, Mittelmeer mit Seed 42, Kartenauswahl der Lobby, Startsichten und Wiederbeitritt |
| drafts | `node tests/civ-drafts.mjs` | EE und AoC III, Fluss, drei Entwürfe je Profil im selben Browser |
| tribute | `LITE=1 node tests/tribute.mjs` | AoC V, Fluss, Handelsrecht und Gebühr nach Wiederbeitritt |
| space | `LITE=1 node tests/space-hospital.mjs` | AoC XV, Fluss, Deathmatch, Weltraumhafen-Reparatur in beiden Sprachen |
| fortEE | `LITE=1 PROFILE=EE node tests/forts.mjs` | EE XIV, Fluss, Deathmatch, Torumbau und Wiederbeitritt |
| fortAoC | `LITE=1 PROFILE=AoC node tests/forts.mjs` | AoC XIV, Fluss, Deathmatch, Torumbau und Wiederbeitritt |

Der Bericht übernimmt für jeden dieser Schritte das ursprüngliche Ergebnis aus GitHub Actions. Jeder Fall ohne Erfolg zählt einmal als offen. Fehlgeschlagene, abgebrochene und übersprungene Schritte erscheinen getrennt. Leere oder unbekannte Ergebnisse zählen als fehlend. Bei offenen Fällen schreibt der Bericht zuerst die Tabelle und endet mit Fehlerstatus. Wenn der Runner selbst ausfällt, kann der ganze Bericht fehlen.

Die Referenz ist jeweils die Erwartung im genannten Projekt-Test. Ein grüner Bericht belegt nur diese sechs Chromium-Fälle. Für die Freigabe unter [#88](https://github.com/flathack/Earth-Empire/issues/88) bleiben weitere Karten, Spielmodi und Browser, Lastfälle für See- und Luftkampf, Versionswechsel und die Grafikabnahme gesondert nachzuweisen.
