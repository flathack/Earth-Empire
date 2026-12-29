# Ton und Untertitel

Das Tastatursymbol oben rechts öffnet die [Steuerung](steuerung.md). **Ton und Untertitel** aufklappen, die fünf Regler einstellen und mit **Probehören** eine Bestätigung auslösen. Änderungen sind sofort hörbar. **Speichern** übernimmt sie im aktuellen Browser. **Abbrechen** und Escape stellen die bisherigen Werte wieder her. Auch bei Stummschaltung können Untertitel eingeblendet werden.

![Ton-Einstellungen mit Untertitel für ein fertiges Gebäude](bilder/ton/de.jpg)

Der Ton startet frühestens nach einer Eingabe im Browser. Das Spiel pausiert die Tonausgabe bei Fokusverlust, verborgenem Tab, Verbindungsabbruch und Spielende. Beim Zurückkehren werden verpasste Ereignisse nicht nachgeholt. Die Wiederholung bleibt stumm. Ein nicht verfügbarer Audiokontext soll die Bedienung der Partie nicht blockieren.

## Herkunft der Klänge

| Kanal | Herkunft und Verfahren |
| --- | --- |
| Musik | Eigene Folge aus acht Takten in [instruments.js](../web/instruments.js), zwei gezupfte Stimmen mit Grundton und Obertönen, 80 Schläge je Minute, 24 Sekunden pro Durchlauf |
| Umgebung | Lokal gefiltertes Rauschen mit langsam wechselnder Lautstärke für Wind |
| Arbeit und Fahrzeuge | Kurzer Holzanschlag bei Baufortschritt und wachsender Traglast, Wassergeräusch bei bewegten Booten |
| Kampf | Metallischer Treffer, tiefer Impuls für Geschützfeuer und Warnton bei eigenen Verlusten an Lebenspunkten |
| Bedienung | Abklingende Töne für übermittelte Befehle und abgeschlossene Gebäude |
| Sprache | Eigene Meldungstexte auf Deutsch und Englisch, gesprochen von einer passenden lokalen Browserstimme, standardmäßig 0 % |

Alle Instrumente werden beim Start im Browser berechnet. Es werden keine Aufnahmen, Samples, Sprachmodelle oder Musikdateien Dritter mitgeliefert. Die Stimme bleibt Bestandteil des jeweiligen Geräts. Nur Stimmen mit `localService` und passender Sprache kommen infrage. Gesprochen werden ausschließlich die beiden festen Meldungen zu Angriff und Fertigstellung. Chat, Spielernamen und andere Texte werden nie übergeben. Ohne lokale Stimme sind die Meldungen als Untertitel verfügbar. Eigene Sprecheraufnahmen mit Veröffentlichungserlaubnis und Geräusche für weitere Fahrzeugklassen fehlen noch.

## Auswahl im Gefecht

Die [Ereignisse](../web/sound-events.js) stammen aus zwei aufeinanderfolgenden, vom Server gefilterten Ansichten. Ein Schuss benötigt beide sichtbaren Endpunkte. Erinnerte Objekte, Baupläne, fehlende Schritte und gerade verschwundene Gegner lösen keine eigenen Signale aus. Ein Schadensalarm verrät nur die Position der eigenen getroffenen Einheit.

[Rust und WASM](../crates/earth-sim/src/audio.rs) berechnen die Links-Rechts-Verteilung aus dem Kamerawinkel und die Dämpfung aus Abstand und Zoom. Außerhalb des Hörbereichs von 20 bis 70 m bleibt ein Ereignis stumm. Je Typ bleibt die lauteste Quelle. Pro Zustand kommen höchstens drei Ereignisse hinzu. Sechs kurze Geräusche dürfen gleichzeitig laufen. Höhere Prioritäten können leisere oder weniger wichtige Quellen ersetzen. Musik und Wind haben je eine eigene Quelle, die optionale Sprachausgabe belegt höchstens eine weitere Stimme.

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

Der [Browser-Test](../tests/sound.mjs) prüft in Deutsch und Englisch die erste Eingabe, Signalpegel, Stummschaltung, Untertitel, Speichern, Verwerfen, Neuladen und Fokusereignisse. Für die Auswahl zwischen lokaler und entfernter Stimme verwendet er Testobjekte. Er bewertet keine Aussprache. Der [Ereignistest](../tests/sound.test.js) löst in EE und AoC je 2.048 gleichzeitige Schüsse aus. Alarm und Treffer bleiben als zwei getrennte Geräusche erhalten. Außerdem prüft er die Grenze von sechs Kurzklängen, die Ersetzung bei höherer Priorität sowie Pegel und Übergänge der lokal erzeugten Signale.

Am 29.12.2026 auf Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4 und Vulkan unter Linux geprüft. Die Oberfläche blieb bei 1280 × 800, 1024 × 640, 800 × 600 und 640 × 480 in beiden Sprachen innerhalb der Fensterbreite. Der zusätzliche Live-Test mit 2.048 Soldaten bei 1280 × 800 und sieben weiteren Clients erreichte in EE und AoC je 60 FPS bei p95 von 16,8 bzw. 16,7 ms.
