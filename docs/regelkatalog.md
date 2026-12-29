# Regelkatalog des spielbaren Stands

[Projektion](../tools/catalogue.mjs) · [Rust-Typen und Prüfung](../tools/rules/src/lib.rs) · [Fehlerfälle](../tests/catalogue.mjs)

```sh
npm ci
npm run build:kernel
node tools/check-catalogue.mjs
node tests/catalogue.mjs
```

Der native Prüfer verwendet eine eigene Cargo-Lockdatei. Dadurch bleibt der Offline-Build von `earth-sim` frei von den JSON-Abhängigkeiten des Prüfwerkzeugs. Mit dem Hafen und dem Fischerboot umfasst die Prüfung 10 Gebäude und 29 Technologien je Profil, 43 Einheiten und 14 Epochen im Grundspiel sowie 44 Einheiten und 15 Epochen in AoC. Die vier [Bootsverbesserungen](ernte.md#fischfang) prüft der Rust-Kern separat. Die Bogenschützenliste enthält auch die drei derzeit von der Ausbildung ausgeschlossenen berittenen oder fahrenden Einträge. Der Prüfer schaltet keine Einheiten frei.

## Herkunft und Veröffentlichung

| Datenfelder | Quelle im Projekt | Verwendung |
| --- | --- | --- |
| Einheiten-ID, Objekt-ID, Epochen, Preis, Dauer, Vorgänger und Aufwertung | [Infanterie](../web/infantry.js), [Bogenschützen](../web/archery.js) | Bereits veröffentlichte Spielwerte. Ausbildungsort nach Liste. |
| Bürgerpreis und Dauer | [Simulation](../src/sim.js) | Server und lokale Prüfung. Ausbildung im Zentrum ab Epoche 1 ist eine Szenarioregel. |
| Gebäude-ID, Preis und Aufstieg | [Bau](../web/construction.js), [Siedlungsstufen](../web/civic.js) | Bereits veröffentlichte Spielwerte. Zentrum und Hauptstadt entstehen durch Aufstieg. |
| Objekt-ID der Gebäude und Bürger, Zielfamilie aller Objekte | [Kampftabelle](../src/damage.js) | Server und lokale Prüfung. Getrennt von Ausbildungs-IDs. |
| Technologiekürzel, Epoche, Ort, Kosten, Dauer, Voraussetzung und Wirkung | [Forschung](../web/research.js) | Bereits veröffentlichte Spielwerte für Sammelzeit, Gebühren, Gebäudesicht und Trefferpunkte. |
| Epochenfolge, Preis und Grunddauer | [Rust-Kern](../crates/earth-sim/src/progression.rs) und [Epochen](../web/epochs.js) | Bereits veröffentlichte Spielwerte vor der Beschleunigung des Szenarios. |
| Exportdaten und Konvertierungsprotokoll | Lokale Recherche | Privat. Keine Übernahme ins Browserpaket. |

Die Projektion liest ausschließlich die benannten Module. Weder der native Prüfer noch seine Eingaben liegen in `web/`. Der Abgleich erzeugt keine Browserdateien. Das Modell lehnt unbekannte Felder, doppelte IDs und Objektbelegungen, ungültige Kosten, fehlende Ziele und Zyklen ab. Numerische Objekt-IDs und fachliche Kürzel sind je Profil getrennt. Das gleiche Kürzel in EE und AoC ist zulässig.

## Die 976 Effektverweise

Der [bisherige Befund](recherche/README.md#vertiefung-der-lokalen-analyse) bestätigt 975 Verweise. Der verbleibende Verweis gehört zum Startereignis. Im Repository gibt es weder das ursprüngliche Konvertierungsprotokoll noch dessen Einzeleinträge. Es ist offen, ob dort ein Verweis fehlt, ein anderes Ziel steht oder die Mehrfachbelegung abweicht. Die 29 spielbaren Technologien sind eine Teilmenge und können diese Frage allein nicht beantworten.

Für einen lokalen Abgleich zwei unabhängig gewonnene Listen in einer privaten JSON-Datei unter `local/` bereitstellen. Die Felder `database` und `conversion` enthalten jeweils Paare aus numerischer Ereignis-ID und Effekt-ID. Duplikate erhalten. Die Zahlen im folgenden Beispiel sind synthetisch.

```json
{"database":[[0,1],[0,1],[2,3]],"conversion":[[2,3],[0,1],[0,4]]}
```

`node tools/check-catalogue.mjs local/effects.json` zählt die gemeinsamen Vorkommen pro Paar und meldet jede Abweichung in beiden Richtungen mit Exitcode 1. Im Beispiel stimmen zwei Verweise überein, obwohl beide Listen drei Einträge haben. Ohne gepaarten Export bleibt die Originalprüfung ausdrücklich offen. Für die Erweiterung ist kein vergleichbares Protokoll dokumentiert.
