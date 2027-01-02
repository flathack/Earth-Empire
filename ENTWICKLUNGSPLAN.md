# Entwicklungsplan für Dawn to Orbit · 2027 Edition

**Nächster gemeinsamer Schritt** ist die Integration der [Fernziele](docs/planeten.md#fernziel-und-rückruf) in eine laufende Partie. Im Planetenatlas können vier Bürger unabhängig ihre Ziele wechseln, um Küsten und Gebäude gehen und auf Befehl ins Lager zurückkehren. Die lokale [Erkundung mit automatischer Rückkehr](docs/planeten.md#erkundung-über-den-pol) bleibt eine eigene Option.

[Startanleitung](README.md) · [Regeln für Beiträge](AGENTS.md) · [Offene Issues](https://github.com/flathack/Dawn-to-Orbit/issues) · [Pull Requests](https://github.com/flathack/Dawn-to-Orbit/pulls) · [Technische Roadmap](ROADMAP.md)

## So findest du eine Aufgabe

Die [Gesamtplanung #55](https://github.com/flathack/Dawn-to-Orbit/issues/55) bündelt das Projekt. Dieser Plan beschreibt Abhängigkeiten und Abnahme. Die Roadmap dokumentiert Implementierungsdetails und frühere Messungen. Für aktuelle Zuständigkeiten und Übergaben gilt das jeweilige GitHub-Issue.

1. Wähle unten einen Bereich. Lies die letzten Kommentare und prüfe auf laufende PRs. Weise dir nur tatsächlich bearbeitete Aufgaben zu.
2. Benenne bei großen Issues ein kleines Ergebnis mit einem reproduzierbaren Test. Lege für unabhängige Arbeiten ein verlinktes Teil-Issue an.
3. Stimme gemeinsam genutzte Datenstrukturen vor parallelen Änderungen ab. Wenn zwei Personen an derselben Funktion arbeiten, kann eine den Rust-Pfad und die andere die Browserabnahme übernehmen.
4. Aktualisiere das Issue beim Arbeitswechsel. Nenne Commit oder Branch, bestandene und fehlgeschlagene Prüfungen sowie den nächsten Schritt. Gib die Zuweisung bei einer Pause frei.

## Wo das Projekt steht

| Bereich | Bereits vorhanden | Nächste Abnahme |
| --- | --- | --- |
| Spiel und Server | Browser mit Three.js, Rust mit Axum, WebSockets, Docker, Spielstände und Wiederbeitritt. Ein Teil der Simulation verwendet Node.js und Rust über WASM. | [#141](https://github.com/flathack/Dawn-to-Orbit/issues/141) Spielräume und Persistenz weiter in den nativen Server verlagern. Bestehende Replays und Speicherstände vergleichen. |
| Karten | Rechteckige Karten, sieben Landschaften, zehn Größen bis 3.072 m Seitenlänge, freie Gebäudeplatzierung. | [#484](https://github.com/flathack/Dawn-to-Orbit/issues/484) Kugelwelten und Kartenwahl vor dem Start. |
| Planeten | [#485](https://github.com/flathack/Dawn-to-Orbit/issues/485) berechnet Wege auf einer Kugel. 48 Routen und 144 Geländeproben stimmen nativ und im Browser überein. Im [Planetenatlas](docs/planeten.md#gelände-erkunden) sind Küsten und direkte Wege prüfbar. Die [Kugelregeln](crates/earth-sim/src/globe/field.rs) und die [Simulation mehrerer Himmelskörper](crates/earth-sim/src/globe/system.rs) teilen die Abstandsprüfung beim Bauen. | Kugelpartien unterstützen zwei Personen (#548) oder eine Person gegen die defensive KI (#603). Wirtschaft und Aufstieg auf der Heimatwelt sind spielbar (#604). In XV kann die KI eine Mondkolonie gründen (#605). Nach der Mondgründung folgt eine zweite Expedition zum anderen Planeten (#618). Neue freie Partien bieten zuerst die Kugel an (#488). |
| Grafik und Leistung | [Vergleichsbilder und Live-Messungen](docs/welt-live.md) für drei rechteckige Karten. | [#483](https://github.com/flathack/Dawn-to-Orbit/issues/483) Bildzeiten bei laufender Simulation verbessern. Planeten gesondert messen. |

## Aktuelle Arbeiten an der Testsiedlung

Die [gleichzeitige Holzernte mit vier Bürgern](docs/planeten.md#holztransport), der bewachsene Fernbereich und die [Wegsuche in Abschnitten](docs/planeten.md#wegsuche-in-abschnitten) funktionieren in der [3D-Ansicht](docs/planeten.md#3d-siedlung). Die [Vergleichsbilder aus vier Blickwinkeln](docs/planeten.md#materialien-und-horizont) dienen als Referenz für Änderungen an Vegetation, Himmel und Gebäuden.

[Freie Bewegungsbefehle im Startlager #510](docs/planeten.md#freie-bewegung-im-lager) funktionieren auch während der Ernte. Für [Erkundungen und Fernziele #512](docs/planeten.md#auswahl-während-der-reise) lässt sich jeder der vier Bürger einzeln auswählen. Seit [#515](https://github.com/flathack/Dawn-to-Orbit/issues/515) laufen bestehende Ernte- und Laufaufträge während der Reise weiter. Mit [#517](https://github.com/flathack/Dawn-to-Orbit/issues/517) wählen Besitzer und Zuschauer unabhängig einen Bürger. Der Besitzer kann auch während einer Reise neue Lageraufträge geben. Die lokalen Aufträge laufen auch während der [Wegsuche #518](docs/planeten.md#wegsuche-in-abschnitten) weiter. Mit [#519](https://github.com/flathack/Dawn-to-Orbit/issues/519) können alle vier Bürger gleichzeitig reisen. Für [#486](https://github.com/flathack/Dawn-to-Orbit/issues/486) steht die Integration in reguläre Partien aus. Prüfe vor dem Start die Zuweisung und stimme das Nachrichtenformat im Issue ab.

Gemeinsamer Test ist der [vollständige Browserdurchlauf](AGENTS.md#änderungen-prüfen). Bei Änderungen am Format der Serverdaten zuerst ein Beispiel im Issue hinterlegen, damit beide Beiträge zusammenpassen.

## Release 1 · Reihenfolge für die Planeten

Die [Anforderungen an Planeten und Monde](docs/planeten.md) gehören zum ersten Release. Die bisherigen Szenarien und klassische rechteckige Karten bleiben spielbar.

### 1. Gemeinsame Weltkoordinaten und Gelände

**[Simulation #486](https://github.com/flathack/Dawn-to-Orbit/issues/486)** baut auf der [Rust-Geometrie](crates/earth-sim/src/globe.rs) auf. [Gelände und Küstengrenzen #491](https://github.com/flathack/Dawn-to-Orbit/issues/491) sind im [Planetenatlas #492](https://github.com/flathack/Dawn-to-Orbit/issues/492) prüfbar. [Startgebiete #493](docs/planeten.md#startgebiete) bieten trockene Flächen und Rohstoffe für bis zu acht Spieler. Der [Bauplaner #494](docs/planeten.md#bauplaner) prüft freie Fundamente und Zugänge. Ein Bürger kann in einer temporären Sitzung [Holz einlagern #495](docs/planeten.md#holztransport). Die [3D-Nahansicht #496](docs/planeten.md#3d-siedlung) zeigt dieselben Aufträge und Serverdaten. Beim [Holztransport #497](docs/planeten.md#sektorwechsel) überquert der Bürger eine Sektorgrenze innerhalb des Startgebiets. Bei der Integration müssen Simulation, Netzwerk und Renderer jede Position eindeutig einem Himmelskörper zuordnen.

**Abnahme** – Ein Weg über die Datumsgrenze nutzt die kurze Strecke. Am Pol bleibt die Marschrichtung erhalten. Eine Straße und ein frei ausgerichtetes Gebäude lassen sich über Sektorgrenzen hinweg platzieren. Kollision, Reichweite, Sicht und KI verwenden dieselben Entfernungen. Einheiten auf einem anderen Himmelskörper bleiben außer Reichweite.

### 2. Kamera, Auswahl und spielbare Siedlung

**[Browser #487](https://github.com/flathack/Dawn-to-Orbit/issues/487)** kann parallel zu Schritt 1 beginnen, sobald Koordinaten und Geländedaten vereinbart sind. Die Oberfläche soll vom Boden bis zur Planetenübersicht durchgängig bedienbar sein.

**Abnahme** – Die Kamera umrundet den Planeten ohne Sprung. Ein Klick trifft die sichtbare Oberfläche. Die Rückseite bleibt verdeckt. Zwei Browser prüfen Ernte, Bau, Forschung, Epochenwechsel, Kampf und erneute Verbindung. Nahansicht, Strategieansicht und Horizont mit Screenshots belegen.

### 3. Vor dem Start zwischen beiden Formen wählen

**[Lobby #488](https://github.com/flathack/Dawn-to-Orbit/issues/488)** bietet im Solo und Duell beide Formen an. [#611](https://github.com/flathack/Dawn-to-Orbit/issues/611) ergänzt drei Planetenradien bis 12 km. Ohne gespeicherte Auswahl ist der Kugelplanet voreingestellt. Ältere Spielstände ohne Kartenform bleiben rechteckig.

**Abnahme** – Neue freie Partien bieten standardmäßig **Kugelplanet** und alternativ **Rechteckige Karte**. Größe und Landschaft sind getrennte Optionen. Vorschau, Einladung und Server verwenden dieselbe Auswahl. Alte Daten ohne Kartenform bleiben rechteckig. Beide Varianten auf Deutsch und Englisch mit Speichern, Laden und Replay prüfen.

### 4. Mehrere Planeten und Monde in derselben Partie

**[Mehrere Welten #489](https://github.com/flathack/Dawn-to-Orbit/issues/489)** verbindet die Oberfläche mit [Weltraum und Zivilisationskräften #83](https://github.com/flathack/Dawn-to-Orbit/issues/83). Lokale Bodenbefehle bleiben von Reisen zwischen Himmelskörpern getrennt.

**Abnahme** – In den späten Epochen einen weiteren Planeten und einen Mond erkunden, besiedeln, versorgen und verteidigen. Produktion und KI laufen auf allen Welten weiter. Während eines Transfers speichern, erneut verbinden und den Transfer im Replay prüfen. Die Partie muss auch über mehrere Himmelskörper hinweg einen eindeutigen Sieger ermitteln.

## Parallel mögliche Beiträge

| Bereich | Einstieg | Erwarteter Nachweis |
| --- | --- | --- |
| Wirtschaft und Epochen | [Bürger und Ressourcen #67](https://github.com/flathack/Dawn-to-Orbit/issues/67), [Forschung #69](https://github.com/flathack/Dawn-to-Orbit/issues/69), [Völker #70](https://github.com/flathack/Dawn-to-Orbit/issues/70) | Regelprofil, Epoche, Kosten, Dauer und Effekt vor und nach dem Auftrag. Vergleichsdaten in der [Recherche](docs/recherche/README.md) festhalten. |
| Kampf und KI | [Land #74](https://github.com/flathack/Dawn-to-Orbit/issues/74), [See und Luft #75](https://github.com/flathack/Dawn-to-Orbit/issues/75), [KI](docs/ki.md) | Reproduzierbare Partie mit Gegenwehr, Sichtverlust, Wiederbeitritt und geprüftem Ergebnis. |
| 3D und Animation | [Modellbestand #366](https://github.com/flathack/Dawn-to-Orbit/issues/366), [Maßstab #465](https://github.com/flathack/Dawn-to-Orbit/issues/465), [Produktion #85](https://github.com/flathack/Dawn-to-Orbit/issues/85) | [Lieferumfang](docs/modelle/lieferung.md), Herkunft, Nutzungsrechte, Größenvergleich mit Menschen und Bilder aus drei Entfernungen. |
| Kampagnen und Editoren | [Eigene Missionen #84](https://github.com/flathack/Dawn-to-Orbit/issues/84), [Szenarien](docs/szenarien.md), [Kampagnen](docs/kampagnen.md) | Szenario erstellen, speichern und bis Sieg oder Niederlage spielen. Deutsche und englische Texte prüfen. |
| Oberfläche und Audio | [Steuerung](docs/steuerung.md), [Ton](docs/ton.md) | Befehle mit Maus und Tastatur testen. Eigene oder lizenzierte Stimmen, Effekte und Musik mit Herkunft dokumentieren. |

## Wann ist Release 1 fertig?

Die [Releaseprüfung #88](https://github.com/flathack/Dawn-to-Orbit/issues/88) sammelt die Belege. Ein funktionierendes Einzelmodul oder ein isolierter Benchmark bestätigt nur den geprüften Teil.

- [ ] Frischer Checkout startet per Docker Compose. Installation, Upgrade, Sicherung und Wiederherstellung sind getestet.
- [ ] Beide Kartenformen funktionieren einschließlich großer Welten, freier Platzierung und plausibler Gebäudegrößen. Mehrere Planeten und Monde sind in einer Partie spielbar.
- [ ] Vollständige Einzel- und Mehrspielerpartien belegen die Regeln beider Profile, 14 Grundepochen und die 15. Erweiterungsepoche, Wirtschaft, Forschung, Diplomatie, KI und alle Kampfbereiche.
- [ ] Lobby, Wiederbeitritt, Speichern, Replay und Sichtrechte bestehen Tests bis acht Plätze. Kampagnen und Editoren sind mit eigenen Inhalten geprüft.
- [ ] Realistische Modelle, Materialien, Animationen, Ton und Bedienung bestehen die visuelle und spielerische Abnahme. Beide Sprachen sind vollständig nutzbar.
- [ ] Große Schlachten mit mehreren tausend Einheiten sind vermessen. Zielwerte sind 60 FPS auf Gaming-Hardware und mindestens 30 FPS auf dokumentierter Mittelklasse-Hardware. Hardware, Auflösung, Bildzeiten, Ladezeiten und Speicher mit angeben.
- [ ] [CI](.github/workflows/verify.yml) und die relevanten Browserprüfungen bestehen auf dem Release-Stand. Alle erforderlichen Issues sind abgenommen. Verbleibende Einschränkungen sind dokumentiert.
