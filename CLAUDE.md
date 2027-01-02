# Dawn to Orbit für Claude Code

@AGENTS.md

## Beim Einstieg

- Lies den [Entwicklungsplan](ENTWICKLUNGSPLAN.md) und überprüfe im zugehörigen GitHub-Issue den letzten Stand. Die [README](README.md) enthält den lokalen Start. Die [Roadmap](ROADMAP.md) liefert Details zu früheren Änderungen.
- Prüfe mit `git status -sb` und `git fetch origin` den Checkout. Mit GitHub CLI helfen `gh auth status`, `gh issue view NUMMER --comments` und `gh pr list`. Ersetze `NUMMER` durch die aktuelle Issue-Nummer.
- Nutze das Konto der Person, für die du arbeitest. Das Label `codex-aktiv` kennzeichnet laufende Arbeit von Codex. Prüfe bei paralleler Arbeit die vorhandenen Branches und vereinbarten Schnittstellen, bevor du dieselben Dateien änderst.

## Während der Arbeit

Verfolge den aktiven Pfad vom Browser über den Server bis zum Rust-Kern. Teile der Simulation laufen noch in [src](src/). Eine neue Funktion im Kernel allein macht sie im Spiel noch nicht verfügbar. Prüfe die passende Integration nach [docs/rust.md](docs/rust.md).

Bei Kartenänderungen zuerst den [Stand der Planetenentwicklung](docs/planeten.md) prüfen. Die Testsiedlung im Atlas hat einen eigenen Ablauf. Verfolge den [Holzauftrag](web/district.js) über den [Server](crates/earth-server/src/district.rs) bis zur [Ernte in Rust](crates/earth-sim/src/globe/district/logging.rs). Die [3D-Ansicht](web/district-view.js) zeigt den vom Server gelieferten Zustand. Der [Browsertest](tests/district-view.mjs) prüft im vollständigen Durchlauf auch den Zuschauer. Für Änderungen an laufenden Partien zusätzlich den Spielraum mit zwei Browserprofilen testen.

Bei einer Übergabe im Issue Commit, ausgeführte Tests und den nächsten offenen Schritt hinterlegen. Eigene Zuweisung bei einer Pause oder nach Abschluss freigeben. Die gemeinsamen Regeln stehen in [AGENTS.md](AGENTS.md).
