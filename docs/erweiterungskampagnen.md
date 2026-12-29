# Erweiterungskampagnen und AoC-Lernmissionen

Die [Kampagnenauswahl](http://127.0.0.1:8080/campaigns.html) ergänzt die fünf Grundspielreihen ([37 EE-Kapitel](kampagnen.md)) um vier eigenständige Erweiterungsreihen im Profil **AoC**: eine achtteilige AoC-Lernkampagne (`schule-aoc`) sowie drei sechsteilige Erweiterungskampagnen mit insgesamt **18 Szenarien** (`tiber`, `atoll`, `stern`). Alle neun Reihen tragen eine Profilkennzeichnung (`EE` / `AoC`), vollständige deutsche und englische Texte und getrennte Browser-Spielstände (`earth:story:1:<id>`). Vergleichsbilder in Deutsch und Englisch schreibt `tests/expansion-campaigns.mjs` nach `build/expansion-campaigns/`.

## Szenarioformat v3 im Rust-Kern

[crates/earth-sim/src/scenario.rs](../crates/earth-sim/src/scenario.rs) und [Component::Scenario](../crates/earth-protocol/src/save.rs) in Version `3` erweitern das bisherige Format (`v1`, `v2` bleiben unverändert kompatibel und werden nicht hochgestuft):

- **Startvorräte und Lieferungen**: Optional `gold` und `iron` je Spieler (`≤ 50.000`, in `v1`/`v2` gesperrt) sowie zeitgesteuerte Lieferungen `then: "gold" | "iron"`.
- **Zusätzliche Auslöser (`v3`)**: `priests`, `prophets`, `universities`, `docks`, `boats` sowie `expansionTech` (zählt erforschte AoC-Epoche-XV-Tempelstufen `priestHp5` und `prophetHp4`).
- **Profilisolation**: `expansionTech` und `age: 15` werden von `Scenario::check()` im Grundprofil `EE` strikt abgewiesen. Spielstände sichern `format.components.scenario: 3` und `format.components.faith: 2` getrennt von EE (`scenario: 2`, `faith: 1`).
- **KI-Stabilität**: [src/bot.js](../src/bot.js) ergänzt `priest`, `prophet`, `temple`, `hospital`, `dock` und `boat` in der Prioritätstabelle (`threat[e.type] ?? 5`), damit Computergegner beim Angriff auf Lager mit Tempeln, Hospitälern oder Häfen fehlerfrei zielen.

## Vergleich der beiden Lernkampagnen (EE vs. AoC)

Die [Bestandszählung](recherche/spielumfang.md#kampagnenbestand) weist fünf bytegleiche Lernmissionen und drei abweichende Archiveinträge aus (`Building Up` 68 612 vs. 74 952 B, `Combat and Defense` 141 739 vs. 146 244 B, `Priests and Prophets` 115 915 vs. 121 551 B). [tests/expansion-campaigns.test.js](../tests/expansion-campaigns.test.js) trennt deshalb gemeinsame und profilspezifische Prüfungen strikt:

- **Fünf gemeinsame Lernmissionen** (Kapitel 1, 2, 3, 4 und 6): Identische Karte, Startwerte, Vorräte, Gebiete, Objekte und Regeln (einziger Unterschied ist `profile: "AoC"` bzw. `faith: 2`). Gemeinsamer Test bestätigt identische Sieg- und Zeitverlusttakte (`57/1200`, `8/1200`, `60/1500`, `38/1500`, `81/1200`).
- **Drei abweichende Lernmissionen** (Kapitel 5, 7 und 8): Getrennte Tests für EE (`v2`, `faith: 1`) und AoC (`v3`, `faith: 2`):

| Position | Grundspiel (`schule`, EE v2) | Sieg / Verlust EE | Erweiterung (`schule-aoc`, AoC v3) | Sieg / Verlust AoC |
| --- | --- | ---: | --- | ---: |
| 5 · Aufbau (`Building Up`) | Ebene · 81004 · Epoche 3 · `houses1` | 37 / 1500 | Ebene · 82004 · Epoche 4 · `houses1`, `universities1`, Holz-Hilfe | 94 / 1800 |
| 7 · Kampf & Verteidigung (`Combat and Defense`) | Hochland · 81006 · Epoche 3 · `soldiers4`, `enter2` | 136 / 1500 | Hochland · 82006 · Epoche 6 · `defeated1`, `soldiers4`, `enter2`, Überfall (Takt 65), Verstärkung | 84 / 2100 |
| 8 · Priester & Propheten (`Priests and Prophets`) | Ebene · 81007 · Epoche 3 · `defeated1`, `granaries1`, `citizens5` | 105 / 2100 | Ebene · 82007 · **Epoche 15** · `temples1`, `priests1`, `prophets1`, `expansionTech1`, Gold-Hilfe | 323 / 2600 |

## Prüfliste der 18 Erweiterungsszenarien (AoC v3)

Alle 18 Kapitel laufen im Profil `AoC` mit aktiver Computergegenseite, Nebelprüfung (`canTarget`), Speichern/Laden (`checkSave`), Replay-Prüfsumme und separatem Zeitverlusttest ohne Eingaben.

### Die Brücken des Südens (`tiber`, Antike · AoC)

| Kapitel | Karte, Startwert, Epoche | Teilziele | Ereignis / Hilfe | Sieg | Verlust | Folge |
| --- | --- | --- | --- | ---: | ---: | --- |
| 1 · Meilenstein eins | Mittelmeer · 82100 · 3 | 5 Bürger · 1 Kornspeicher | – | 88 | 1700 | 2 |
| 2 · Die Furt im Schilf | Kontinent · 82101 · 3 | 2 Wohnhäuser · 2 Einheiten im Zielkreis | 125 Holz | 87 | 1800 | 3 |
| 3 · Das Archiv am Hang | Hochland · 82102 · 4 | 1 Universität · 1 Forschung | 125 Eisen | 137 | 2000 | 4 |
| 4 · Fackeln an der Brücke | Mittelmeer · 82103 · 4 | Angreifer ausschalten · 2 Kasernen · 4 Soldaten | Überfall (70) · 1 Soldat | 129 | 2000 | 5 |
| 5 · Der Schwur im Heiligtum | Ebene · 82104 · 5 | 1 Tempel · 1 Priester · 2 Einheiten im Zielkreis | 125 Gold | 197 | 2300 | 6 |
| 6 · Die letzte Brücke | Kontinent · 82105 · 5 | Angreifer ausschalten · 1 Universität · 1 Hospital | Überfall (80) · 1 Soldat | 189 | 2500 | Ende |

### Die Leuchtfeuer der Lagune (`atoll`, Inselkrieg · AoC)

| Kapitel | Karte, Startwert, Epoche | Teilziele | Ereignis / Hilfe | Sieg | Verlust | Folge |
| --- | --- | --- | --- | ---: | ---: | --- |
| 1 · Der erste Kai | Große Inseln · 82200 · 10 | 1 Hafen · 1 Boot | – | 160 | 2000 | 2 |
| 2 · Signale im Nebel | Kleine Inseln · 82201 · 10 | 1 Hafen · 4 Soldaten · 2 Einheiten im Zielkreis | 125 Holz | 228 | 2100 | 3 |
| 3 · Krankenstation am Riff | Große Inseln · 82202 · 11 | 1 Hospital · 5 Bürger · Nahrung +30 | 125 Nahrung | 161 | 2200 | 4 |
| 4 · Wache am Durchbruch | Mittelmeer · 82203 · 11 | Angreifer ausschalten · 1 Hafen · 1 Boot | Überfall (75) · 1 Soldat | 205 | 2300 | 5 |
| 5 · Sturm über den Inseln | Turnierinseln · 82204 · 12 | 1 Universität · 1 Forschung · 4 Soldaten | 125 Eisen | 299 | 2300 | 6 |
| 6 · Das sechste Leuchtfeuer | Kleine Inseln · 82205 · 12 | Angreifer ausschalten · 1 Hafen · 1 Hospital | Überfall (80) · 1 Soldat | 219 | 2500 | Ende |

### Die Werften der Morgenröte (`stern`, Zukunft & Weltraum · AoC)

| Kapitel | Karte, Startwert, Epoche | Teilziele | Ereignis / Hilfe | Sieg | Verlust | Folge |
| --- | --- | --- | --- | ---: | ---: | --- |
| 1 · Daten am Kamm | Hochland · 82300 · 13 | 1 Universität · 6 Bürger | – | 172 | 2100 | 2 |
| 2 · Kühlung im Tal | Kontinent · 82301 · 13 | 1 Hospital · 1 Kornspeicher · Holz +30 | 125 Holz | 288 | 2200 | 3 |
| 3 · Alarm im Sektor | Ebene · 82302 · 14 | Angreifer ausschalten · 4 Soldaten · 2 Einheiten im Zielkreis | Überfall (75) · 1 Soldat | 109 | 2200 | 4 |
| 4 · Das leise Netz | Mittelmeer · 82303 · 14 | 1 Tempel · 1 Priester · 1 Universität | 125 Gold | 249 | 2400 | 5 |
| 5 · Schwelle zur Bahn | Kontinent · 82304 · 15 | 1 Tempel · 1 Prophet · 1 AoC-Epoche-XV-Tempelstufe | 125 Gold | 231 | 2600 | 6 |
| 6 · Startfenster Morgenröte | Ebene · 82305 · 15 | Angreifer ausschalten · 1 Tempel · 1 Priester · 2 AoC-Epoche-XV-Tempelstufen | Überfall (85) · 1 Soldat | 284 | 2800 | Ende |

## Reproduktion und Browsermessung

```sh
cargo test --locked -p earth-sim --lib scenario
npm run build:kernel
cargo build --locked -p earth-server --bin earth-web
EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/expansion-campaigns.test.js tests/stories.test.js tests/scenario-language.test.js
EARTH_URL=http://127.0.0.1:8080 GPU=1 node tests/expansion-campaigns.mjs
EARTH_URL=http://127.0.0.1:8080 GPU=1 node tests/scenario-language.mjs
```

- **Simulation & `earth-web`-Neustart**: Alle 18 AoC-Szenarien, alle 8 AoC-Lernmissionen, der EE/AoC-Vergleich, die 37 EE-Kapitel, alle 63 DE/EN-Übersetzungen sowie der vollständige Prozessneustart von `earth-web` für EE (`scenario: 2, faith: 1`) und AoC Epoche XV (`scenario: 3, faith: 2`) samt Replay-Prüfsumme bestanden (68/68 Tests grün).
- **Browserprüfung (29.12.2026)**: Linux, AMD Ryzen 9 9900X3D, NVIDIA GeForce RTX 4090, Chromium 161.0.8219.4 über Vulkan gegen das native `earth-web`-Binary bei 1280 × 800 und 390 × 844: `tests/expansion-campaigns.mjs` und alle vier Durchläufe von `tests/scenario-language.mjs` (DE/EN, Desktop/Mobil) erreichten **60,0 Bilder/s** über 60 Bildintervalle ohne Konsolenfehler oder horizontalen Überlauf. Unter Software-Rendering (SwiftShader) liefen `tests/expansion-campaigns.mjs` und `tests/stories.mjs` funktional mit 2,9 bzw. 3,5 FPS durch.

### Docker-Prüfung bei der Integration von #174

Am 29.12.2026 lief der Stand `98276cb` mit Docker Compose auf Port 18974. In `tests/expansion-campaigns.mjs` blieben die Lernfortschritte der beiden Profile getrennt. Das zweite Kapitel ließ sich nach dem Neuladen fortsetzen. Die [deutsche Kampagnenansicht](bilder/steuerung/kampagnen-aoc.jpg) und die englische Fassung funktionierten auch beim Wechsel auf 390 × 844. Bei 1280 × 800 meldete der Test 60 Browser-Bildintervalle pro Sekunde auf einem Ryzen 7 7800X3D mit RTX 5070 Ti, Chromium 151 und Vulkan. Die Serverprüfung mit dem Rust-Binary aus dem Image bestätigte für EE v2 und AoC v3 in Epoche XV die Wiederherstellung und identische Replay-Prüfsummen.

## Offene Abweichungen zur Referenz

- **Binärvergleich der drei Original-Lernmissionen**: Die privaten Gold-Edition-Archive (`Data/Campaigns/*.scn` unter `local/`) liegen auf diesem Entwicklungsrechner nicht vor. Ob die dokumentierten Längenunterschiede in `Building Up` (68 612 vs. 74 952 B), `Combat and Defense` (141 739 vs. 146 244 B) und `Priests and Prophets` (115 915 vs. 121 551 B) aus Kompressions-/Metadaten oder aus zusätzlichen Originalauslösern, Startobjekten und Dialogen stammen, bleibt als offene lokale Prüfung an der Gold Edition bestehen.
- **Eigene Inhalte statt Originalmissionen**: Alle 26 AoC-Kapitel sind eigene Projektgeschichten auf Basis des Rust-Geländegenerators und Szenarioformats v3. Gesprochene Dialoge, Zwischensequenzen sowie Live-Weltraumkarten und Live-Zivilisationskräfte (siehe [weltraum.md](weltraum.md)) stehen noch aus.
