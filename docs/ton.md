# Ton und Untertitel

Das Tastatursymbol oben rechts öffnet die [Steuerung](steuerung.md). **Ton und Untertitel** aufklappen, die fünf Regler einstellen und mit **Probehören** eine Bestätigung auslösen. Änderungen sind sofort hörbar. **Speichern** übernimmt sie im aktuellen Browser. **Abbrechen** und Escape stellen die bisherigen Werte wieder her. Auch bei Stummschaltung können Untertitel eingeblendet werden.

![Ton-Einstellungen mit Untertitel für ein fertiges Gebäude](bilder/ton/de.jpg)

Der Ton startet frühestens nach einer Eingabe im Browser. Das Spiel pausiert die Tonausgabe bei Fokusverlust, verborgenem Tab, Verbindungsabbruch und Spielende. Beim Zurückkehren werden verpasste Ereignisse nicht nachgeholt. Die Wiederholung bleibt stumm. Ein nicht verfügbarer Audiokontext soll die Bedienung der Partie nicht blockieren.

## Herkunft der Klänge

| Kanal | Herkunft und Verfahren |
| --- | --- |
| Musik | Eigene Aufnahme aus acht Takten in [instruments.js](../web/instruments.js), `music.ogg`, zwei gezupfte Stimmen mit Grundton und Obertönen, 80 Schläge je Minute, 24 Sekunden pro Durchlauf |
| Umgebung | Eigene Aufnahme eines lokal gefilterten Rauschens mit langsam wechselnder Lautstärke für Wind, `ambient.ogg`, 7 Sekunden Schleife |
| Arbeit und Fahrzeuge | Eigene Aufnahmen für Holzanschlag und Traglast (`work.ogg`), Wassergeräusch bei Fischerbooten (`oar.ogg`), tieferen Ruderschlag für Transportboote (`transport.ogg`), Bugwelle und Rumpfknarren für Kriegsflöße und Fregatten (`warship.ogg`), rollende Holzräder für Belagerungsgeräte und Feldgeschütze (`siege.ogg`), Hufschlag für Kavallerie und Streitwagen (`hooves.ogg`) sowie schwere Schritte für Kriegs- und Bogenschützenelefanten (`elephant.ogg`) |
| Kampf | Eigene Aufnahmen für metallischen Treffer (`strike.ogg`), Geschützfeuer einschließlich Pak und Galeonen-/Fregatten-Breitseite (`cannon.ogg`), Rammbockstoß (`ram.ogg`) und Warnton bei eigenen Verlusten (`alarm.ogg`) |
| Bedienung | Eigene Aufnahmen für übermittelte Befehle (`ui.ogg`) und abgeschlossene Gebäude (`complete.ogg`) |
| Sprache | Eigene Aufnahmen der beiden Meldungen auf Deutsch und Englisch in `web/audio/`, erzeugt mit Piper 1.9.3, standardmäßig 0 % |

Die fünfzehn Instrumentaufnahmen werden aus [instruments.js](../web/instruments.js) mit [render-audio.mjs](../tools/render-audio.mjs) erzeugt und als Mono-Vorbis-Dateien in [web/audio](../web/audio/README.md) ausgeliefert. Fehlen sie im Browser, erzeugt der Client dieselben Klänge im Speicher als Rückfall. Die beiden festen Sprachmeldungen zu Angriff und Fertigstellung liegen ebenfalls als eigene Mono-Vorbis-Aufnahmen bei. Die Texte stammen aus [language.js](../web/language.js); die deutschen Aufnahmen verwenden `de_DE-thorsten-medium` (Thorsten-Voice, CC0), die englischen `en_US-ljspeech-medium` (LJSpeech, Public Domain). Die Modelldateien selbst gehören nicht zum Projekt; Herkunft, Größen und SHA-256-Prüfsummen aller neunzehn Aufnahmen stehen im [Manifest](../web/audio/manifest.json). Es werden keine Aufnahmen, Samples oder Musikdateien Dritter mitgeliefert. Gesprochen werden ausschließlich diese beiden Meldungen; Chat, Spielernamen und andere Texte werden nie übergeben. Ohne Sprachkanal bleiben die Meldungen als Untertitel verfügbar. Alle derzeit spielbaren Land-, Reit-, Belagerungs- und Schiffsklassen besitzen eigene Bewegungs- bzw. Trefferklänge; Aufnahmen für künftige Klassen wie Luft- oder Raumfahrzeuge sowie der Referenzabgleich gegen das Original bleiben offen.

## Auswahl im Gefecht

Die [Ereignisse](../web/sound-events.js) stammen aus zwei aufeinanderfolgenden, vom Server gefilterten Ansichten. Ein Schuss benötigt beide sichtbaren Endpunkte. Erinnerte Objekte, Baupläne, fehlende Schritte und gerade verschwundene Gegner lösen keine eigenen Signale aus. Ein Schadensalarm verrät nur die Position der eigenen getroffenen Einheit.

[Rust und WASM](../crates/earth-sim/src/audio.rs) berechnen die Links-Rechts-Verteilung aus dem Kamerawinkel, die Dämpfung aus Abstand und Zoom sowie die Zuordnung der Fahrzeug-, Reittier- und Waffenklänge (`sound_move_kind`, `sound_move_cadence`, `sound_shot_kind`). Außerhalb des Hörbereichs von 20 bis 70 m bleibt ein Ereignis stumm. Je Typ bleibt die lauteste Quelle. Pro Zustand kommen höchstens drei Ereignisse hinzu. Sechs kurze Geräusche dürfen gleichzeitig laufen. Höhere Prioritäten können leisere oder weniger wichtige Quellen ersetzen. Musik und Wind haben je eine eigene Quelle, die optionale Sprachausgabe belegt höchstens eine weitere Stimme.

## Prüfung

```sh
npm run build:kernel
node --test tests/sound.test.js
docker compose up -d --build --wait
node tests/sound.mjs
LITE=1 node tests/sound.mjs
node tests/controls.mjs
EARTH_IMAGE=$(docker compose images -q earth) ARMY_BROWSER=1 node tests/army-load.mjs
```

Der [Browser-Test](../tests/sound.mjs) prüft in Deutsch und Englisch die erste Eingabe, Signalpegel, die geladene Sprachaufnahme, Stummschaltung, Untertitel, Speichern, Verwerfen, Neuladen und Fokusereignisse. Er bewertet keine Aussprache. Der [Ereignistest](../tests/sound.test.js) löst in EE und AoC je 2.048 gleichzeitige Schüsse aus. Alarm und Treffer bleiben als zwei getrennte Geräusche erhalten. Außerdem prüft er die Grenze von sechs Kurzklängen, die Ersetzung bei höherer Priorität, Pegel und Übergänge der Instrumentsignale sowie Größe, Ogg-Kopf und SHA-256-Prüfsummen aller Instrument- und Sprachaufnahmen gegen das Herkunftsmanifest.

Am 29.12.2026 auf Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4 und Vulkan unter Linux geprüft. Die Oberfläche blieb bei 1280 × 800, 1024 × 640, 800 × 600 und 640 × 480 in beiden Sprachen innerhalb der Fensterbreite. Der zusätzliche Live-Test mit 2.048 Soldaten bei 1280 × 800 und sieben weiteren Clients erreichte in EE und AoC je 60 FPS bei p95 von 16,8 bzw. 16,7 ms.
