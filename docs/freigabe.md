# Freigabeprüfung

Der [CI-Job `matches`](../.github/workflows/verify.yml) führt die Browserfälle gegen das aktuelle Compose-Image aus. Der [Bericht](../tools/match-report.mjs) steht in der Zusammenfassung des Laufs und im Artefakt `matches` als `match-report.md`. Er enthält eine Auswahl aus den Funktionstests. Die [Lastmessung für 2.048 Soldaten](grossgefecht.md#messmatrix-für-die-freigabe) wertet Bildzeiten und Serverlast getrennt aus.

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
