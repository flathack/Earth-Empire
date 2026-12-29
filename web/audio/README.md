# Eigene Aufnahmen

Dieses Verzeichnis enthält die eigenen Aufnahmen des Clients. Die zehn Instrumente werden aus [instruments.js](../instruments.js) mit [render-audio.mjs](../../tools/render-audio.mjs) erzeugt und als Mono-Vorbis (22.050 Hz) mit festem Ogg-Serienoffset gespeichert. Die vier Sprachaufnahmen der beiden festen Spielmeldungen auf Deutsch und Englisch wurden lokal mit Piper 1.9.3 aus den unten genannten Modellen erzeugt und mit FFmpeg kodiert. Die Texte stammen aus [language.js](../language.js). Es werden keine Modelldateien oder fremden Aufnahmen ausgeliefert.

## Instrumente

| Datei | Verwendung | Herkunft |
| --- | --- | --- |
| `music.ogg` | Musik, 24 Sekunden pro Durchlauf | Eigene acht Takte in [instruments.js](../instruments.js), zwei gezupfte Stimmen, 80 Schläge je Minute |
| `ambient.ogg` | Umgebung, 7 Sekunden Schleife | Lokal gefiltertes Rauschen für Wind und Wasser |
| `work.ogg` | Arbeit und Traglast | Kurzer Holz- und Werkzeuganschlag |
| `strike.ogg` | Kampf | Metallischer Treffer mit Nachhall |
| `cannon.ogg` | Kampf, Geschützfeuer | Tiefer Impuls mit Rauschen |
| `alarm.ogg` | Eigener Schaden | Warnton, Glocke bei 330 Hz |
| `complete.ogg` | Gebäude fertig | Glocke bei 988 Hz |
| `oar.ogg` | Fahrzeug, Ruderschlag | Wasserrauschen am Fischerboot |
| `transport.ogg` | Fahrzeug, Transportboot | Tieferer Ruderschlag mit Wasserrauschen und Holzton |
| `ui.ogg` | Bedienung | Kurzer Bestätigungston, Glocke bei 740 Hz |

Sind die Aufnahmen im Browser nicht verfügbar, erzeugt [audio.js](../audio.js) dieselben Klänge mit [instruments.js](../instruments.js) als Rückfall im Speicher.

## Sprachaufnahmen

| Datei | Sprache | Ereignis | Text | Modell | Modelllizenz |
| --- | --- | --- | --- | --- | --- |
| `voice-de-alarm.ogg` | Deutsch | Angriff | Wir werden angegriffen! | `de_DE-thorsten-medium` | CC0 (Thorsten-Voice) |
| `voice-de-complete.ogg` | Deutsch | Fertigstellung | Gebäude fertig. | `de_DE-thorsten-medium` | CC0 (Thorsten-Voice) |
| `voice-en-alarm.ogg` | Englisch | Angriff | We are under attack! | `en_US-ljspeech-medium` | Public Domain (LJSpeech) |
| `voice-en-complete.ogg` | Englisch | Fertigstellung | Building complete. | `en_US-ljspeech-medium` | Public Domain (LJSpeech) |

Die Herkunft der Modelle steht in den [Piper-Modellkarten](https://huggingface.co/rhasspy/piper-voices). Dateigrößen und SHA-256-Prüfsummen aller vierzehn Aufnahmen stehen in [manifest.json](manifest.json) und werden von `tests/sound.test.js` geprüft. Gesprochen werden nur die beiden festen Meldungen; Chat, Spielernamen und andere Texte werden nicht gesprochen.
