# Ton und Untertitel

Das Tastatursymbol oben rechts öffnet die [Steuerung](steuerung.md). **Ton und Untertitel** aufklappen, die sechs Regler einstellen und mit **Probehören** eine Bestätigung auslösen. Änderungen sind sofort hörbar. **Speichern** übernimmt sie im aktuellen Browser. **Abbrechen** und Escape stellen die bisherigen Werte wieder her. Auch bei Stummschaltung können Untertitel eingeblendet werden.

![Ton-Einstellungen mit Untertitel für ein fertiges Gebäude](bilder/ton/de.jpg)

Der Ton startet frühestens nach einer Eingabe im Browser. Das Spiel pausiert die Tonausgabe bei Fokusverlust, verborgenem Tab, Verbindungsabbruch und Spielende. Beim Zurückkehren werden verpasste Ereignisse nicht nachgeholt. Die Wiederholung bleibt stumm. Ein nicht verfügbarer Audiokontext soll die Bedienung der Partie nicht blockieren.

## Herkunft der Klänge

| Kanal | Herkunft und Verfahren |
| --- | --- |
| Musik | Eigene Aufnahme aus acht Takten in [instruments.js](../web/instruments.js), `music.ogg`, zwei gezupfte Stimmen mit Grundton und Obertönen, 80 Schläge je Minute, 24 Sekunden pro Durchlauf |
| Umgebung | Eigene Aufnahme eines lokal gefilterten Rauschens mit langsam wechselnder Lautstärke für Wind, `ambient.ogg`, 7 Sekunden Schleife |
| Arbeit und Fahrzeuge | Eigene Aufnahmen für Holzanschlag und Traglast (`work.ogg`), Wassergeräusch bei Fischerbooten (`oar.ogg`), tieferen Ruderschlag für Transportboote (`transport.ogg`), Bugwelle und Rumpfknarren für Kriegsflöße und Fregatten (`warship.ogg`), rollende Holzräder für Belagerungsgeräte und Feldgeschütze (`siege.ogg`), Hufschlag für Kavallerie und Streitwagen (`hooves.ogg`) sowie schwere Schritte für Kriegs- und Bogenschützenelefanten (`elephant.ogg`) |
| Kampf und Fähigkeiten | Eigene Aufnahmen für metallischen Treffer (`strike.ogg`), Geschützfeuer einschließlich Pak und Galeonen-/Fregatten-Breitseite (`cannon.ogg`), Rammbockstoß (`ram.ogg`), Schlachtruf (`cry.ogg`), Bekehrung (`convert.ogg`), Prophetenkatastrophen (`disaster.ogg`) und Warnton bei eigenen Verlusten (`alarm.ogg`) |
| Bedienung und Fortschritt | Eigene Aufnahmen für übermittelte Befehle (`ui.ogg`), abgeschlossene Gebäude (`complete.ogg`), abgeschlossene Forschung und Aufwertungen (`research.ogg`) sowie den eigenen Epochenwechsel (`epoch.ogg`) |
| Sprache | Eigene Aufnahmen der beiden Meldungen auf Deutsch und Englisch in `web/audio/`, erzeugt mit Piper 1.9.3, standardmäßig 0 % |

Die vierundzwanzig Instrumentaufnahmen werden aus [instruments.js](../web/instruments.js) mit [render-audio.mjs](../tools/render-audio.mjs) erzeugt und als Mono-Vorbis-Dateien in [web/audio](../web/audio/README.md) ausgeliefert. Fehlen sie im Browser, erzeugt der Client dieselben Klänge im Speicher als Rückfall. Die beiden festen Sprachmeldungen zu Angriff und Fertigstellung liegen ebenfalls als eigene Mono-Vorbis-Aufnahmen bei. Die Texte stammen aus [language.js](../web/language.js); die deutschen Aufnahmen verwenden `de_DE-thorsten-medium` (Thorsten-Voice, CC0), die englischen `en_US-ljspeech-medium` (LJSpeech, Public Domain). Die Modelldateien selbst gehören nicht zum Projekt; Herkunft, Größen und SHA-256-Prüfsummen aller achtundzwanzig Aufnahmen stehen im [Manifest](../web/audio/manifest.json). Es werden keine Aufnahmen, Samples oder Musikdateien Dritter mitgeliefert. Gesprochen werden ausschließlich diese beiden Meldungen; Chat, Spielernamen und andere Texte werden nie übergeben. Ohne Sprachkanal bleiben die Meldungen als Untertitel verfügbar. Alle derzeit spielbaren Land-, Reit-, Belagerungs-, Schiffs-, Fähigkeits- und Fortschrittsereignisse besitzen eigene Klänge; Aufnahmen für künftige Klassen wie weitere Flugzeugtypen oder Raumfahrzeuge sowie der Referenzabgleich gegen das Original bleiben offen.

Das standardmäßig mitgelieferte [Flussklang-Paket](ernte.md#flussklang) ergänzt das Basispaket um eigene Sound-Generierungen aus Textvorgaben. Das [Verzeichnis](../web/effects/index.json) ordnet 36 Effekte, 33 deutsche Antworten und vier Musikstücke ihren Einsätzen zu. Der Regler **Einheitenstimmen** steuert die fünf Rollen getrennt von **Sprache** für die beiden übersetzten Spielmeldungen. Die Untertitel beschreiben Spielereignisse, sie transkribieren keine einzelnen Einheitenantworten.

Die Titelmelodie „Horizont“ (60 s) beginnt nach der ersten Eingabe. Bei einem hörbaren Angriffsalarm wechselt die Musik zu „Belagerung“ (53 s). Ein laufendes Kampfstück beginnt bei weiteren Treffern nicht von vorn. Beide Instrumentalstücke sowie Siegel und Pergament im Menü stammen aus eigenen Textvorgaben für Sound. Stille am Ende wurde gekürzt, „Belagerung“ um 3 dB angehoben. Die Musik wird als MP3 gestreamt. Das Grundpaket oben bleibt als Rückfall verfügbar.

Im [Planetenatlas](planeten.md) antwortet der Bürger auf Aufträge. Holzeinschlag, Lieferung und Bau haben eigene Signale. Zuschauer hören keine Aufträge. Im Atlas gilt die gespeicherte Lautstärke aus dem Hauptmenü.

## Jagd-U-Boote

Alle drei Jagd-U-Boot-Stufen nutzen bei Bewegung einen pulsierenden Schraubenton (`submarine.ogg`) im Abstand von neun Takten. Beim Torpedostart folgt einem kurzen Druckimpuls ein ansteigender Ton (`torpedo.ogg`). Beide Aufnahmen stammen aus den eigenen Web-Audio-Instrumenten. Der Startton setzt Sicht auf beide Endpunkte voraus. Nach Ortungsverlust entstehen keine weiteren Geräusche aus dem verdeckten Kontakt. Bereits ausgelöste kurze Klänge laufen an ihrer letzten Position aus.

Bei Jägern vergleicht der Client Besitzer und Flugzeug-ID in zwei aufeinanderfolgenden gefilterten Ansichten. Ein bewegter Kontakt löst alle zehn Takte einen Vorbeiflug aus (`flyby.ogg`). Nur Schaden am eigenen Jäger löst Alarm aus. Für das Bordfeuer (`airburst.ogg`) muss die aktuelle Ansicht die Schussspur enthalten. Der Server entfernt Spuren mit verdecktem Ziel. Bereits gestartete Klänge klingen an der letzten hörbaren Position aus.

[Die Ereignistests](../tests/sound.test.js) prüfen unter anderem gefilterte Luftkämpfe in beiden Regelprofilen. Der [Browsertest](../tests/sound.mjs) spielt die beiden Klänge mit vorgegebenen Flugbewegungen ab und prüft das Audiosignal und die deutschen und englischen Untertitel.

## Auswahl im Gefecht

Die [Ereignisse](../web/sound-events.js) stammen aus zwei aufeinanderfolgenden, vom Server gefilterten Ansichten. Ein Schuss benötigt beide sichtbaren Endpunkte. Erinnerte Objekte, Baupläne, fehlende Schritte und gerade verschwundene Gegner lösen keine eigenen Signale aus. Ein Schadensalarm verrät nur die Position der eigenen getroffenen Einheit; Bekehrung, Schlachtruf und Katastrophen reagieren ausschließlich auf bereits sichtbare Kontakte und vom Server gefilterte Katastrophen, Fortschrittsmeldungen nur auf das eigene Spielerobjekt.

[Rust und WASM](../crates/earth-sim/src/audio.rs) berechnen die Links-Rechts-Verteilung aus dem Kamerawinkel, die Dämpfung aus Abstand und Zoom, die Prioritätsstufen (`sound_event_priority`), die Zuordnung der Fahrzeug-, Reittier- und Waffenklänge (`sound_move_kind`, `sound_move_cadence`, `sound_shot_kind`), den Katastrophentakt (`sound_disaster_cadence`) sowie den eigenen Fortschrittswechsel (`sound_player_milestone`). Außerhalb des Hörbereichs von 20 bis 70 m bleibt ein Ereignis stumm. Je Typ bleibt die lauteste Quelle. Pro Zustand kommen höchstens drei Ereignisse hinzu. Sechs kurze Geräusche dürfen gleichzeitig laufen. Höhere Prioritäten können leisere oder weniger wichtige Quellen ersetzen. Musik und Wind haben je eine eigene Quelle, die optionale Sprachausgabe belegt höchstens eine weitere Stimme.

### Vorrang bei Meldungen

„Wir werden angegriffen!“ unterbricht eine laufende Bau- oder Einheitenantwort. „Gebäude fertig.“ verdrängt gewöhnliche Untertitel. Innerhalb von 2,2 Sekunden kann nur eine wichtigere Meldung den aktuellen Hinweis ersetzen. So löst eine Salve keine Folge identischer Warnungen aus. Der Alarmton selbst bleibt ein räumliches Geräusch.

Hörweite, Kanalgrenzen und Wartezeiten sind eigene Einstellungen. Für die Gold Edition liegt keine Vergleichsmessung der Mischung vor. Bei Sichtverlust entstehen keine neuen Geräusche aus dem verlorenen Kontakt. Schon gestartete kurze Effekte klingen aus.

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

Die Tonprüfung #364 löst alle sechs Fähigkeiten mit Spielbefehlen aus und vergleicht die gefilterten Ansichten beider Spieler. Erdbeben, Wirbelstürme und Vulkane stammen aus sichtbaren Feldern. Feuer, Malaria und Pest melden sich beim Übergang eines sichtbaren Kontakts in den betroffenen Zustand. Eine sichtbare Entzündung durch einen Brandpfeil löst dasselbe Signal aus. Der Pfeil selbst verwendet den normalen Trefferklang. Bei der Browserprüfung mit Chromium 151 unter Vulkan auf der RTX 5070 Ti bestanden beide Sprachen.

Für [Flussklang im Browser](../tests/local-audio.mjs) einen eigenen Testserver starten. Die folgenden Befehle setzen einen freien Port 18086 voraus.

```sh
EARTH_PORT=18086 docker compose -p soundcheck -f compose.yaml -f compose.relaxed.yaml up -d --build --wait
EARTH_URL=http://127.0.0.1:18086 node tests/local-audio.mjs
docker compose -p soundcheck -f compose.yaml -f compose.relaxed.yaml down
```

Chromium 151 unter Vulkan am Docker-Server spielte die ersten beiden Stücke bis zum getesteten Wechsel nach einem Sprung ans Ende, startete die Liste erneut und pausierte bei Fokusverlust. Nach Auswahl und Arbeitsbefehl in der Partie prüfte der Test alle 33 Antworten mit vorgegebenen Ereignissen im Browser. Der Angriff unterbrach die letzte Antwort und blockierte eine weitere. Im Basispaket folgte auf Bordwaffenfeuer, Baufertigstellung und zwei Treffer in beiden Sprachen genau eine gesprochene Warnung mit passendem Untertitel.
