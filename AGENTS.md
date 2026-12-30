# Mitarbeit an Earth Empire

- Lies [README.md](README.md) und [ROADMAP.md](ROADMAP.md). Prüfe offene Issues, Zuweisungen, PRs und lokale Änderungen. Übernimm nur Aufgaben, an denen du arbeitest. Codex nutzt `flathack` mit `codex-aktiv`. Andere Zuweisungen und laufende Arbeiten respektieren.
- Gib pausierte und abgeschlossene Aufgaben sofort frei. Entferne nur deine eigene Zuweisung und dein Aktivitätslabel. Halte den Stand und offene Schritte im Issue fest.
- Gebäude frei auf den angeklickten Weltkoordinaten platzieren. Kein Bauraster und keine Rundung auf Felder. Diese bewusste Abweichung zur Referenz gilt für Vorschau, Simulation, Spielstand und Replay. Siehe [Bau](docs/bauen.md).
- Implementiere neue Spiellogik in Rust. Halte den Kern deterministisch. Versioniere Regeländerungen, Nachrichten und Speicherformate. Der Server validiert Eingaben und filtert die Sicht.
- Nutze [Recherche](docs/recherche/README.md) und dokumentiere Quellen, Messwerte und offene Abweichungen. Eigene oder veröffentlichungsfähige Assets verwenden. Originaldateien, Rohdaten aus `local/`, Schlüssel und Zugangsdaten bleiben lokal.
- Prüfe den Prototyp mit `npm ci` und `npm test`. Zusätzlich `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings` und `cargo test --workspace` ausführen. Vor direkten Node-Aufrufen nach Rust-Änderungen `npm run build:kernel` ausführen. Siehe [Rust-Tests](docs/rust.md).
- Prüfe geänderte Spielabläufe mit Docker und echten Browsern. Bei Grafikänderungen Screenshots vergleichen und Hardware, Auflösung und Bildrate angeben. Keine ungeprüften Qualitätsversprechen.
- Dokumentation und Issues aktualisieren. Zusammengehörige Änderungen gezielt committen. Tests und offene Punkte im Issue festhalten. Erst nach geprüfter Abnahme schließen.
