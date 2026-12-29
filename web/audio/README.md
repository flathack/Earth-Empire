# Eigene Sprachaufnahmen

Die vier Dateien in diesem Verzeichnis sind eigene Aufnahmen der beiden festen Spielmeldungen auf Deutsch und Englisch. Die Texte stammen aus [language.js](../language.js); die Sprachmodelle wurden lokal mit Piper 1.9.3 ausgeführt und die resultierenden Wellenformen mit FFmpeg als Mono-Vorbis (22.050 Hz) gespeichert. Es werden keine Modelldateien ausgeliefert.

| Datei | Sprache | Ereignis | Text | Modell | Modelllizenz |
| --- | --- | --- | --- | --- | --- |
| `voice-de-alarm.ogg` | Deutsch | Angriff | Wir werden angegriffen! | `de_DE-thorsten-medium` | CC0 (Thorsten-Voice) |
| `voice-de-complete.ogg` | Deutsch | Fertigstellung | Gebäude fertig. | `de_DE-thorsten-medium` | CC0 (Thorsten-Voice) |
| `voice-en-alarm.ogg` | Englisch | Angriff | We are under attack! | `en_US-ljspeech-medium` | Public Domain (LJSpeech) |
| `voice-en-complete.ogg` | Englisch | Fertigstellung | Building complete. | `en_US-ljspeech-medium` | Public Domain (LJSpeech) |

Die Herkunft der Modelle steht in den [Piper-Modellkarten](https://huggingface.co/rhasspy/piper-voices); die Dateigrößen und SHA-256-Prüfsummen stehen in [manifest.json](manifest.json) und werden von `tests/sound.test.js` geprüft. Die Aufnahmen werden nur für die beiden festen Meldungen abgespielt; Chat, Spielernamen und andere Texte werden nicht gesprochen.
