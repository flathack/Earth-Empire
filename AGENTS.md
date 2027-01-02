# Mitarbeit an Dawn to Orbit

Diese Regeln gelten für Menschen und ihre Coding-Agenten. [README](README.md) erklärt den Start, der [Entwicklungsplan](ENTWICKLUNGSPLAN.md) die nächsten Schritte und die [Roadmap](ROADMAP.md) den bisherigen Stand. GitHub zeigt, wer gerade woran arbeitet.

## Bevor du loslegst

1. Prüfe den Arbeitsbaum mit `git status -sb` und aktualisiere die Remote-Referenzen mit `git fetch origin`. Lies das [Issue](https://github.com/flathack/Dawn-to-Orbit/issues) samt letzten Kommentaren und die [offenen PRs](https://github.com/flathack/Dawn-to-Orbit/pulls). Erhalte fremde lokale Änderungen.
2. Übernimm ein freies, konkret prüfbares Arbeitspaket. Weise es dem ausführenden Konto zu und notiere kurz Ziel, betroffene Bereiche und Abnahmetest. Codex unter `flathack` verwendet zusätzlich `codex-aktiv`. Andere Mitwirkende nutzen ihr eigenes Konto. Übernimm keine bereits zugewiesene Aufgabe ohne Absprache.
3. Bei Überschneidungen mit Nekura oder einem anderen Agenten die Schnittstelle im Issue vereinbaren. Trenne unabhängige Arbeiten in verlinkte Teilaufgaben. Berichte neue Fehler mit Reproduktionsschritten.
4. Für einen Beitrag über Pull Request vom aktuellen `origin/main` abzweigen, zum Beispiel mit `git switch -c feature/486-kugelwege origin/main`. Die Nummer ist ein Beispiel. Prüfe vor dem Zusammenführen den aktuellen Zielbranch und die Tests gemeinsam mit den inzwischen übernommenen Änderungen.

## Was wohin gehört

| Bereich | Einstieg | Regel |
| --- | --- | --- |
| Simulation | [earth-sim](crates/earth-sim/src/lib.rs) | Neue Spiellogik in Rust. Feste Zeitschritte, reproduzierbare Ergebnisse und identisches Verhalten in nativem Rust und WASM. |
| Server und Daten | [earth-server](crates/earth-server/), [earth-protocol](crates/earth-protocol/), [earth-store](crates/earth-store/) | Serverseitig Eingaben prüfen und Sicht filtern. Regeln, Nachrichten und Speicherformate versionieren. Alte Spielstände und Replays testen. |
| Laufende Migration | [src](src/) | Vor Änderungen den tatsächlich aktiven Spielprozess verfolgen. Keine zweite Regelimplementierung in JavaScript einführen. |
| Spielansicht | [web](web/) | UI auf Deutsch und Englisch pflegen. Vorschau und Auswahl folgen den Regeln des Servers. |
| Inhalte | [Modellkatalog](docs/modelle/README.md), [Recherche](docs/recherche/README.md) | Eigene oder veröffentlichungsfähige Assets mit Herkunft und Lizenz. Quellen, Messwerte und ungeklärte Abweichungen dokumentieren. |

Originalspieldateien, private Extrakte aus `local/`, Zugangsdaten und Schlüssel bleiben lokal. Generierte Dateien wie `web/earth_sim.wasm` und `web/near-worker.bundle.js` nicht einchecken.

## Welt, Gebäude und Figuren

- Release 1 umfasst [Kugelplaneten](docs/planeten.md) als Standard für neue freie Partien und eine rechteckige Alternative vor dem Start. Bestehende Spielstände und Szenarien behalten ihre Form. Beim Entwickeln von Bewegung, Sicht, Bau, Kampf und KI Himmelskörper trennen und Wege über Pole und Sektorgrenzen prüfen. In den letzten Epochen mehrere Planeten und Monde gleichzeitig simulieren.
- Gebäude frei auf den angeklickten Weltkoordinaten platzieren. Kein Bauraster und keine Rundung auf Felder. Diese bewusste Abweichung zur Referenz gilt für Vorschau, Simulation, Spielstand und Replay. Siehe [Bau](docs/bauen.md).
- Menschen und Gebäude müssen im selben glaubwürdigen Maßstab stehen. Prüfe Körperhöhe, Türen, Fenster, Stockwerke, Tore und Zufahrten am tatsächlich gerenderten Modell einschließlich aller Skalierungen und Detailstufen. Miss bei Treppen auch Steigung, Auftritt und freie Kopfhöhe. Vergleiche Menschen direkt am Eingang in Nah- und Strategieansicht. Richte Fundamente, Kollision, Bauvorschau und fertiges Gebäude an der realen Form aus, etwa beim Flugplatz mit langer Startbahn.
- Prüfe bei jedem Gebäude auch den nutzbaren Grundriss in Metern. Eine passende Tür allein genügt nicht. Belege je nach Nutzung Platz für Schlafstätten, Arbeitsbereiche, Fahrzeuge und Verkehrswege. Vergleiche Tür und größte anwesende Figur gemeinsam im Renderer.
- Eine Welteinheit entspricht einem Meter. Prüfe nach dem Kernel-Build mit laufendem Server und gesetzter `EARTH_URL` über `node tests/settlement-scale.mjs` die Vergleichsszene. Dokumentiere Maße und Aufnahmen für geänderte Modelle in [Bau](docs/bauen.md). Prüfe auf der 2.048 × 2.048 m großen Kontinentalkarte alle acht Startplätze mit `node --test tests/generated-match.test.js`.
- Dimensioniere die Karten nach dem Flächenbedarf der maßstäblichen Gebäude. Plane riesige Karten mit ausreichend nutzbarer Fläche für vollständige Städte, Straßen, Häfen, Flugplätze und große Armeen von bis zu acht Spielern. Prüfe auf der Kontinentalebene mit Seed 42 gleichzeitig je Startplatz mindestens 16 zusätzliche Wohnhäuser mit freier Straßentrasse und einen Flugplatz samt Startbahn. Verkleinere keine Figuren oder Gebäude, um Platzmangel zu kaschieren. Prüfe Baufläche, Laufwege, Sicht, Speicherbedarf und Bildrate auf großen Karten. Erhalte bestehende Spielstände und kleine Szenarien.

## Änderungen prüfen

GitHub Actions prüft Pull Requests, Pushes auf `main` und Tags automatisch. Bei neuen PR-Commits ersetzt der aktuelle Lauf den vorherigen. Auf `main` läuft die aktive Prüfung zu Ende, danach folgt der neueste wartende Stand. Für einen veröffentlichten Feature-Branch vor dem PR kannst du die fünf Jobs mit `gh workflow run verify.yml --ref <branch>` starten, sofern der Branch diesen Workflow enthält. Manuelle Läufe und Tags laufen unabhängig.

Im Projektordner mit Rustup und Node.js 24 arbeiten. Die [Toolchain](rust-toolchain.toml) legt Rust-Version, Komponenten und WASM-Ziel fest.

```sh
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo clippy --locked -p earth-sim --target wasm32-unknown-unknown -- -D warnings
cargo test --locked --workspace
npm ci
npm test
```

`npm test` baut den Kernel. Vor einzelnen Node-Tests nach Rust-Änderungen zuerst `npm run build:kernel` ausführen. Für geänderte Spielabläufe zusätzlich mit Docker und echten Browsern testen. [Rust-Tests](docs/rust.md) und [CI](.github/workflows/verify.yml) enthalten die zugehörigen Befehle.

Beispiel für einen Browserdurchlauf mit zwei getrennten Profilen auf dem Ausweichport. `EARTH_PORT` steuert die Portfreigabe von Compose. `EARTH_URL` sagt den Tests, welchen Server sie erreichen sollen.

```sh
npx playwright install chromium
EARTH_PORT=8090 docker compose up -d --build --wait
export EARTH_URL=http://127.0.0.1:8090
node tests/home.mjs
node tests/local-audio.mjs
node tests/globe-browser.mjs
node tests/planet-atlas.mjs
node tests/district.mjs
node tests/district-logging.mjs
node tests/district-crew.mjs
node tests/district-walk.mjs
node tests/district-recall.mjs
node tests/district-planning.mjs
node tests/district-sectors.mjs
SMOKE=1 node tests/district-view.mjs
MAP_SIZE=9 node tests/generated-match.mjs
```

Für die vollständige Prüfung der 3D-Siedlung mit Besitzer und Zuschauer führe `node tests/district-view.mjs` ohne `SMOKE` aus. Die Kurzprüfung verwendet 960 × 540 Pixel und endet vor dem Zuschauertest. Der vollständige Lauf erzeugt Bilder in `build/planet-atlas/` bei 1920 × 1080 Pixeln, Startwert 42 und Radius 2.048 m. Vergleiche bei Grafikänderungen dieselben Kamerapositionen.

Für [freie Laufziele](docs/planeten.md#freie-bewegung-im-lager) prüft `GPU=1 node tests/district-walk.mjs` zusätzlich die 3D-Bodenwahl mit einem zweiten Browserprofil.

Für `district-recall.mjs`, `district-patrol.mjs` und `district-travel.mjs` wählt `SCOUT=1` bis `SCOUT=4` den Reisenden. Fehlt die Variable, reist Bürger 1. Prüfe [Auswahl und Rückkehr](docs/planeten.md#auswahl-während-der-reise) auch mit einem anderen Bürger. Mit `GPU=1 node tests/district-orders.mjs` den Wechsel zwischen Lager und entferntem Gelände in getrennten Browserprofilen prüfen.

Für die Erkundung auf dem Mond prüfe mit `GPU=1 node tests/district-patrol.mjs` den Nordpol und eine Würfelkante. `SOUTH=1 GPU=1 node tests/district-patrol.mjs` prüft den Südpol. Siehe [Teststrecken](docs/planeten.md#erkundung-über-den-pol).

Für Änderungen am Erscheinungsbild der Kugelsiedlung mit gesetzter `EARTH_URL` und Vulkan über `GPU=1 node tests/district-materials.mjs` die [vier Referenzansichten](docs/planeten.md#materialien-und-horizont) vergleichen.

Für Änderungen am Wald im [Fernbereich](docs/planeten.md#wald-im-fernbereich) den Test mit `GROVE_SAMPLE=1 GPU=1 node tests/district-travel.mjs` bis zum zweiten Geländewechsel ausführen. Mit `NVIDIA=1` zusätzlich den Speicher des GPU-Prozesses messen.

Für [Fernziele](docs/planeten.md#fernziel-und-rückruf) bei Standardtempo `GPU=1 node tests/district-travel.mjs` ausführen. Die Messung umfasst Zielwechsel, Halt, Rückruf und erneute Holzernte. Mit `node tests/district-live-planning.mjs` den Fortschritt im selben Lager während der Suche prüfen.

Der Großkartentest läuft standardmäßig mit Software-Rendering und kann länger dauern. Auf einem Rechner mit Vulkan-Unterstützung lässt er sich mit `GPU=1 MAP_SIZE=9 node tests/generated-match.mjs` beschleunigen.

- Grafikänderungen mit vergleichbaren Screenshots vor und nach der Änderung prüfen. Hardware, Auflösung, Kameraposition, Startwert und Bildrate nennen. Laufende und angehaltene Partien getrennt ausweisen.
- Änderungen an Server, Sicht oder Multiplayer mit getrennten Browserprofilen, Wiederbeitritt und passenden Speicher- oder Replaytests prüfen.
- Bei reinen Textänderungen Dateipfade, Links, beschriebene Befehle und den aktuellen Implementierungsstand abgleichen.

## Übergabe und Abschluss

Gezielt zusammengehörige Dateien committen, Issue im Commit oder PR verlinken und Dokumentation mitführen. Veröffentliche den Stand im vereinbarten Branch. Ein anderer Agent muss im Issue ohne Chatverlauf anknüpfen können.

> **Stand** – Branch, Commit oder PR und beobachtbares Ergebnis
>
> **Geprüft** – Befehle, Testumgebung und Ergebnis, bei Grafik der Bildvergleich
>
> **Offen** – Abweichungen, Blocker und nächster konkreter Schritt

Ein Issue erst nach erfolgreicher Abnahme schließen. Bei Pause oder Abschluss die eigene Zuweisung und das eigene Aktivitätslabel sofort entfernen. Andere Zuweisungen bleiben bestehen. Teilfortschritt am übergeordneten Issue vermerken.

## Laufende Testversion auf hermes-srv

Wichtige geprüfte Änderungen an Spielablauf, Karten, Darstellung, Bedienung, Netzwerk oder Speicherung im selben Arbeitsgang auf hermes-srv ausliefern und dort im Browser prüfen. Reine Dokumentationsänderungen benötigen kein Deployment. Das [Updateverfahren](deploy/hermes.md) beschreibt den privaten Docker-Dienst, den Erhalt der Modellvorschau und die Sicherung der Spielstände. Bei aktiver Partie das Update nach dem Ende der Verbindung erneut versuchen. Im Issue zwischen veröffentlichtem Code und tatsächlich live geprüftem Stand unterscheiden.
