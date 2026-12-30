# Regelkatalog des spielbaren Stands

[Projektion](../tools/catalogue.mjs) · [Rust-Typen und Prüfung](../tools/rules/src/lib.rs) · [Fehlerfälle](../tests/catalogue.mjs)

```sh
npm ci
npm run build:kernel
node tools/check-catalogue.mjs
node tests/catalogue.mjs
cargo test --locked --manifest-path tools/rules/Cargo.toml
```

Der native Prüfer verwendet eine eigene Cargo-Lockdatei. Für das [Szenarioformat](szenarien.md) nutzt auch `earth-sim` die Bibliotheken `serde` und `serde_json`. Der Docker-Build lädt die Abhängigkeiten vor dem Offline-Build mit `cargo fetch --locked`. Der Katalog umfasst 25 Gebäude je Profil, 94 Technologien, 102 Einheiten und 14 Epochen im Grundspiel sowie 98 Technologien, 103 Einheiten und 15 Epochen in AoC. Die vier [Fischerbootaufwertungen](ernte.md#fischfang) werden separat geprüft. Die Version betrifft ausschließlich die Prüfeingabe. Spielstände bleiben unverändert. Alle zehn Typen des Bogenschießplatzes sind ausbildbar, einschließlich der drei Typen auf Streitwagen, Pferd und Elefant. Der Prüfer schaltet keine Einheiten frei.

Katalogversion 8 erfasst die sechs [Abfangjäger](luftfahrt.md) am Flugplatz. Der native Prüfer vergleicht die Kampfobjekte 72, 5, 77, 8, 210 und 330, Zielfamilie 5, Ausbildungs- und Aufrüstungskosten sowie Dauer und Vorgänger mit dem Rust-Kern. Die Stufen 2 und 3 sind beide ab XI möglich. Deshalb prüft Rust die konkrete Abfolge der fünf Aufrüstungen separat vom allgemeinen Stufenbaum, der strikt steigende Epochen voraussetzt.

Katalogversion 7 erfasst den [Flugplatz](luftfahrt.md) ab Epoche X. Rust prüft das Objekt 66, Zielfamilie 3 und den Preis von 425 Holz. Die lokalen Tabellen beider Profile bestätigen 11.000 Lebenspunkte, 140 Bautakte und Sichtweite 3. Der Flugplatz ist wie die Marinewerft nur in der Forschungsgruppe 50 der drei geprüften Gruppen enthalten. Die Gebäudevorschriften erhöhen seine Lebenspunkte auf 16.500.

Katalogversion 6 führt die drei [Jagd-U-Boote](ernte.md#jagd-u-boote) an der Marinewerft. Der Rust-Prüfer vergleicht `hunter-0`, `hunter-1` und `hunter-2` mit den Aufträgen des Simulationskerns. Er prüft die Kampfobjekte 250, 131 und 132, Zielfamilie 7, Verfügbarkeit ab X, XII und XIV, beide Vorgänger, Kosten und Dauer. Alle drei Rümpfe bleiben bis zum Profilende möglich, weil die Aufrüstungen freiwillig sind.

Der lokale Archivabgleich bestätigt 128 Objekt- und Familienpaare in EE und 129 in AoC. Dabei zählen die vier Fischerbootaufwertungen mit. Die drei projektinternen Befestigungs-IDs sind ausgeschlossen. Die 65 Aufrüstungspaare in EE und 66 in AoC passen zu 66 beziehungsweise 67 Verweisen.

Katalogversion 5 ergänzt für die Marinewerft (`navalYard`) das Feld `from`. Die erste verfügbare Epoche wird für beide Profile aus der WASM-Bauprüfung ermittelt. Der native Prüfer erwartet Epoche X, Objekt 65, Zielfamilie 3 und einen Grundpreis von 225 Holz.

Katalogversion 4 ersetzt das einzelne Feld `transport` durch sechs Einträge in `units`. Die Kürzel `transport` und `transport-1` bis `transport-5` gehören zu den Kampfobjekten 313, 110, 111, 112, 113 und 114 der Zielfamilie 9. Die Auftragskennung im Spiel bleibt `transport`. Das Feld `cargo` enthält Trefferpunkte (`hp`), Plätze (`capacity`) und die Geschwindigkeit in Hundertsteln eines Meters je Tabellensekunde (`speed`). Der lokale Abgleich prüft für beide Profile alle sechs Bauaufträge und fünf Aufwertungen samt Voraussetzungen, Freischaltungen, Sperren und Typwechseln. Die tatsächliche Zeitumrechnung im Original bleibt offen.

Seit Version 3 erfasst der Katalog die [elf Kriegsschiffsstufen](ernte.md#fregatten) als eigene Einheiten am Hafen. Der Rust-Prüfer vergleicht Objekt-ID, Zielfamilie, Epochen, Baukosten und Dauer jeder Stufe mit den Regeln des Simulationskerns. Für die zehn Aufwertungen prüft er zudem den direkten Vorgänger, den Preis in Holz und Eisen und die Dauer. Die erste Stufe hat keinen Vorgänger. Eine neue Epoche allein ersetzt keine Schiffe. Deshalb reicht das Zeitfenster jeder Stufe bis zur letzten Epoche des Profils.

Der lokale Abgleich bestätigt für Tempel, Priester und Prophet die Objekte 39, 1 und 216 mit den Zielfamilien 3, 6 und 23 in beiden Profilen. Der öffentliche Prüfer prüft die Ausbildung, 28 gemeinsame und zwei zusätzliche AoC-Stufen und die beiden unabhängigen Freigaben zur Bekehrung.

Beide lokalen Archive bestätigen Objekt 62 für das Hospital. Der öffentliche Prüfer verlangt Familie 3 und prüft die vier Reihen mit allen 18 Preisen und Voraussetzungen.

Die [Belagerungswerkstatt](../crates/earth-sim/src/siege.rs) gehört zur Zielfamilie 3. Der native Prüfer kontrolliert den Baupreis, die Ausbildungsorte, die Epochen IV bis XIV in EE und IV bis XV in AoC sowie Preise und Zeiten für Ausbildung und Aufwertung. In Revision 2 kommen zwei Linien von Wurfmaschinen hinzu. Revision 3 führt Geschütze ab VII ein. Revision 5 ergänzt die Belagerungstürme in IV bis VI. Der [Archivtest](../tools/rules/src/gold/workshop.rs) prüft für die Türme Kosten, Dauer, Lebenspunkte, Angriff, Geschwindigkeit und Kapazität gegen die lokalen Tabellen. Der lokale Abgleich prüft in beiden Profilen die folgenden Typwechsel und den Platzbedarf im Transportboot anhand der statischen Daten. Ein Test der Einschiffung im laufenden Referenzspiel steht noch aus.

| Grundtyp | Aufwertungen | Zielfamilie | Transportplätze je Gerät | Ab Werkstattrevision |
| --- | --- | ---: | ---: | ---: |
| Rammbock (102) | Schwerer Rammbock (287) | 30 | 1 | 1 |
| Katapult (104) | Tribok (105) | 31 | 2 | 2 |
| Steinwerfer (14) | Balliste (144) | 39 | 2 | 2 |
| Basilisk (141) | Serpentine (107) → Haubitze (602) → Paladin (603) | 31 | 2 | 3 |
| Feldschlange (106) | Bronzekanone (142) | 11 | 2 | 3 |
| Bombarde (187) | Artillerie (143) → Koloss (101) | 53 | 2 | 3 |
| 57-mm-Pak (91) | 120-mm-Pak (18) → Thor (248) → Herkules (174) | 4 | 1 | 3 |
| Belagerungsturm (103) | Schwerer Belagerungsturm (308) | 30 | 1 | 5 |

Zwei Epochenangaben erfordern noch die Gegenprobe im laufenden Spiel. Bei Feldschlange und Bronzekanone steht in beiden Profilen der rohe Endwert 8. Die Bronzekanone und ihre Aufwertung stehen im Block IX. Der Katalog lässt beide Typen vorläufig bis einschließlich IX zu. Die Paladin-Aufwertung hat den rohen Startwert 11, während die Einheit und die Aufwertung im Block XIII stehen. Im Projekt gilt XIII. Die Werkstatt erlaubt keine Ausbildung von Rammböcken, Belagerungstürmen oder Wurfmaschinen nach VI.

## Herkunft und Veröffentlichung

| Datenfelder | Quelle im Projekt | Verwendung |
| --- | --- | --- |
| Einheiten-ID, Objekt-ID, Epochen, Preis, Dauer, Vorgänger und Aufwertung | [Infanterie](../web/infantry.js), [Bogenschützen](../web/archery.js), [Belagerungsgeräte](../web/siege.js) | Bereits veröffentlichte Spielwerte. Ausbildungsort nach Liste. |
| Bürgerpreis und Dauer | [Simulation](../src/sim.js) | Server und lokale Prüfung. Ausbildung im Zentrum ab Epoche 1 ist eine Szenarioregel. |
| Gebäude-ID, Preis und Aufstieg | [Bau](../web/construction.js), [Siedlungsstufen](../web/civic.js) | Bereits veröffentlichte Spielwerte. Zentrum und Hauptstadt entstehen durch Aufstieg. |
| Objekt-ID der Gebäude und Bürger, Zielfamilie aller Objekte | [Kampftabelle](../src/damage.js) | Server und lokale Prüfung. Getrennt von Ausbildungs-IDs. |
| Technologiekürzel, Epoche, Ort, Kosten, Dauer, Voraussetzung und Wirkung | [Forschung](../web/research.js) | Bereits veröffentlichte Spielwerte für Sammelzeit, Gebühren, Gebäudesicht und Trefferpunkte. |
| Epochenfolge, Preis und Grunddauer | [Rust-Kern](../crates/earth-sim/src/progression.rs) und [Epochen](../web/epochs.js) | Bereits veröffentlichte Spielwerte vor der Beschleunigung des Szenarios. |
| Kriegsfloß und zehn Nachfolger | [Rust-Regeln](../crates/earth-sim/src/navy.rs), [Kürzel](../web/frigate-labels.js) | Der Projektexport verwendet die WASM-Werte und die IDs aus dem Hafenmenü. |
| Fischerboot, vier Rumpfstufen, Objektfolge, Lebenspunkte, Aufstiegspreise und Dauer | [Fischfang](../crates/earth-sim/src/fishing.rs) | Native Prüfung gegen die WASM-Werte des Spiels. |
| Transportboote, Kapazität, Lebenspunkte, Tempo, Preis und Dauer | [Transport](../crates/earth-sim/src/transport.rs) | [Sechs Stufen](ernte.md#transportboote-aufwerten) aus den lokalen Tabellen. Die Zeitskala ist vorläufig. |
| Exportdaten und Konvertierungsprotokoll | Lokale Recherche | Privat. Keine Übernahme ins Browserpaket. |

Die Projektion liest ausschließlich die benannten Module. Weder der native Prüfer noch seine Eingaben liegen in `web/`. Der Abgleich erzeugt keine Browserdateien. Das Modell lehnt unbekannte Felder, doppelte IDs und Objektbelegungen, ungültige Kosten, fehlende Ziele und Zyklen ab. Numerische Objekt-IDs und fachliche Kürzel sind je Profil getrennt. Das gleiche Kürzel in EE und AoC ist zulässig.

Der native Prüfer vergleicht die Kosten, Grunddauer und erforderliche Kasernenzahl je möglicher Startepoche mit den Werten des WASM-Moduls. Das sind 91 Kombinationen in EE und 105 in AoC. Die CI prüft beide Profile, 304 absichtlich fehlerhafte Kataloge und neun Rust-Tests. Für den eigenständigen Prüfer gilt die Lockdatei unter `tools/rules`.

## Abgleich mit der lokalen Gold Edition

Nach dem WASM-Build benötigt der optionale [Archivleser](../tools/audit-gold.py) Python 3.9 oder neuer mit `dclimplode==0.0.1.0`. Nur mit der eigenen, vertrauenswürdigen Installation ausführen. Den Ordner angeben, der beide Spielverzeichnisse enthält.

```sh
python3 tools/audit-gold.py "/Pfad/zu/Empire Earth Gold"
```

Der Leser gibt Ereignisse, Effekte, Objekte, Technikbäume und Gruppen beider Profile sowie das EE-Konvertierungsprotokoll über eine anonyme Pipe an den [nativen Prüfer](../tools/rules/src/gold.rs). Er schreibt keine entpackten Dateien. Die CI verwendet ausschließlich synthetische Daten und bereits veröffentlichte Spielwerte. Der private Abgleich gilt für den untersuchten Gold-Stand. Bei abweichenden Anzahlen, Referenzen oder Protokolldifferenzen schlägt der Test fehl.

| Messung am 30.12.2026 | EE | AoC |
| --- | ---: | ---: |
| Ereignisse mit Code | 280 | 317 |
| Belegte Effekte | 1.042 | 1.193 |
| Gültige Effektverweise | 976 | 1.170 |
| Unterschiedliche Effektziele | 940 | 1.091 |
| Geprüfte Objekt-IDs samt Zielfamilie des Projektkatalogs | 122 | 123 |
| Geprüfte Typwechsel mit gültiger Quelle und gültigem Ziel | 157 | 181 |
| Davon mit einer Gruppe als Quelle | 0 | 2 |
| Unterschiedliche Aufwertungspaare im Projektkatalog einschließlich Fischerboote | 60 | 61 |
| Zugehörige Verweise in den Originaltabellen | 61 | 62 |

Eine belegte Zeile und eine durch das Spiel ausgelöste Wirkung sind getrennt zu prüfen. Die Tabelle zeigt Datenverweise. Für die vollständige Spiellogik der noch fehlenden Einheiten und Forschungen gelten die jeweiligen Fachissues.

## Die 976 Effektverweise

Der [ursprüngliche Abgleich](recherche/README.md#vertiefung-der-lokalen-analyse) ist reproduziert. Der Rust-Prüfer löst jeden internen Index auf seinen externen Code auf und prüft die gespeicherte Zeilennummer. Die Ereignisse stehen in beiden Quellen in unterschiedlicher Reihenfolge. Innerhalb jedes Ereignisses vergleicht er die Einträge positionsgenau einschließlich Wiederholungen.

**975 der 976 Positionen stimmen überein.** Die einzige Ersetzung befindet sich im Startereignis mit Code 315 an Position 3. Das Protokoll nennt im nullbasierten Datensatz 294 den Effektcode 288. Die Datenbank referenziert dort den internen Index 239 mit Code 402. Derselbe Index wird außerdem in Ereignis 262 an Position 4 benutzt. In beiden Profilen fehlt ein eigener Effektdatensatz mit Code 288. Es gibt keine Lücke in der Verweisliste. Die Daten belegen weder die Ursache der Ersetzung beim Konvertieren noch eine konkrete Wirkung zur Laufzeit. Der Prüfer übernimmt deshalb keine automatische Korrektur. Für AoC liegt kein vergleichbares Protokoll vor.

## Optionaler Paarvergleich

Für einen lokalen Abgleich zwei unabhängig gewonnene Listen in einer privaten JSON-Datei unter `local/` bereitstellen. Die Felder `database` und `conversion` enthalten jeweils Paare aus numerischer Ereignis-ID und Effekt-ID. Duplikate erhalten. Die Zahlen im folgenden Beispiel sind synthetisch.

```json
{"database":[[0,1],[0,1],[2,3]],"conversion":[[2,3],[0,1],[0,4]]}
```

`node tools/check-catalogue.mjs local/effects.json` zählt die gemeinsamen Vorkommen pro Paar und meldet jede Abweichung in beiden Richtungen mit Exitcode 1. Im Beispiel stimmen zwei Verweise überein, obwohl beide Listen drei Einträge haben. Dieser Hilfsvergleich zählt Mehrfachbelegungen ohne Positionsprüfung. Für die positionsgenaue Prüfung dient der Archivleser oben.

## Kennungen für Befestigungen

Der Rust-Prüfer akzeptiert bei Gebäuden die drei internen Kennungen 65537 für Mauern, 65538 für Türme und 65539 für Tore mit der Projektfamilie 3. Die Konstanten stammen aus [forts.rs](../crates/earth-sim/src/forts.rs) und werden auch vom WASM-Export `fort_object` und vom Schadensmodell verwendet. Andere Gebäude müssen in den 16-Bit-Bereich passen. Die Projektnummern werden beim Abgleich mit den lokalen Gold-Tabellen ausgelassen. Ein Abschneiden auf 16 Bit würde sie mit anderen Objekten verwechseln. Preise, Erstattung, Schaden, Sicht, Ischtar und die Regel zur generischen Gebäudeaufwertung sind in [forts.rs](../crates/earth-sim/src/forts.rs) versioniert; für neue Partien gilt Revision 2, alte Spielstände mit Revision 1 bleiben gültig. Der Abgleich der epochenabhängigen Originalwerte und der öffentlich beschriebenen Befestigungsmodernisierung steht weiterhin aus (#177).
