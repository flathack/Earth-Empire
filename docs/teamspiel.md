# Teamspiel in Flusswacht

## Gemeinsamer Start

1. Im Raumdialog einen neuen Namen, zwei bis acht Plätze, Regelprofil, Epochen und Startbedingungen wählen. Die Teamwahl aktivieren und beitreten. In bestehenden Räumen gelten die gespeicherten Regeln.
2. Den Einladungslink in unabhängigen Browserprofilen auf demselben Rechner öffnen. Der Link enthält nur Raumname, Anzahl der Plätze und Lobbymodus. Ein weiterer Tab desselben Profils übernimmt den bisherigen Platz.
3. Über den Raumchat die Teams absprechen. Eine Änderung der Teams hebt alle Bereitschaftsmeldungen auf. Wer schon bereit ist, nimmt die eigene Meldung vor dem Wechsel zurück.
4. Der Gastgeber auf Platz 1 schließt überzählige Plätze oder weist sie dem Computer und einem Team zu. Mindestens zwei Personen müssen verbunden und bereit sein. Mindestens zwei aktive Seiten müssen gegeneinander spielen. Der Gastgeber startet die Partie.

![Platzvergabe mit Beobachter, menschlichem Spieler, KI und geschlossenem Platz](bilder/teams/slots.jpg)

## Platzvergabe vor dem Start

| Auswahl | Wirkung |
|---|---|
| Offen | Der nächste neue Teilnehmer erhält den ersten offenen Platz. Offene Plätze verhindern den Start. |
| Spieler | Der Browser behält den Zugang auch nach einer Unterbrechung. |
| Computer | Die KI bekommt ein eigenes Team oder kämpft als Verbündeter. Sie braucht keine Bereitschaftsmeldung. |
| Geschlossen | Dieser Platz lässt sich nicht belegen und hat keine Armee. |
| Beobachter | Die eigene Rolle lässt sich beim Beitritt oder vor der Bereitschaft wählen. Auch der Gastgeber darf zuschauen. |

Um einen belegten Platz freizugeben, wählt der Gastgeber **Offen** und bestätigt die Änderung. Auch beim Schließen oder Ersetzen durch eine KI ist eine Bestätigung erforderlich. Erst nach erfolgreichem Speichern wird die alte Verbindung getrennt. Der bisherige Schlüssel verliert seine Gültigkeit. Ein zuvor offline gewesenes Profil kann über den Raumdialog erneut einen freien Platz wählen. Die Bereitschaft wird bei Änderungen zurückgesetzt.

Die Gastgeberrechte bleiben auf Platz 1. Bei Verbindungsverlust genügt das erneute Öffnen im bisherigen Profil. Geht dessen lokaler Schlüssel verloren, muss die Gruppe einen neuen Raum anlegen. Eine automatische Übergabe an einen anderen Browser gibt es nicht.

Im gezeigten Beispiel teilen sich Spieler und KI das Weltbevölkerungslimit von 400. Beide erhalten 200 Plätze. Der Beobachter und der geschlossene Platz erhalten keine Armee und verbrauchen kein Bevölkerungskontingent. Die neutralen Rohstoffe der Flusskarte bleiben erhalten.

![Blick des Gastgebers auf die Partie mit getrenntem Beobachterchat](bilder/teams/observer.jpg)

## Im Spiel

Die Sicht der verbündeten Einheiten deckt die Karte für das ganze Team auf. Gegner verschwinden beim Verlassen der gemeinsamen Sicht. Gebäude und Bodenschätze bleiben mit dem zuletzt beobachteten Zustand auf der Karte. Vorräte, Befehle, Ladung und Produktionswarteschlangen bleiben privat. Ein Rechtsklick auf Verbündete bewegt die Auswahl dorthin. Auch auf einem Angriffsmarsch greifen Soldaten nur Gegner an.

Mit der Eingabetaste den Chat öffnen. In einer Teamrunde ist zunächst das eigene Team ausgewählt. Vor dem Senden die Empfänger prüfen. Möglich sind Verbündete, Gegner, alle aktiven Spieler oder einzelne Plätze. Der Server bestätigt dem Absender die Nachricht und übermittelt keine Liste der ausgewählten Empfänger. Pro Nachricht sind bis zu 240 Zeichen möglich. Der Server speichert keine Chatverläufe.

![Nachricht an das eigene Team](bilder/teams/chat.jpg)

Im Raumdialog lässt sich die Partie nach Bestätigung aufgeben. Die eigenen Gebäude und Einheiten verschwinden im nächsten Simulationsschritt. Wer aufgibt, verliert und kann mit vollständiger Kartensicht zuschauen. Der Beobachterchat erreicht ausschließlich andere Beobachter. Die verbleibenden Mitglieder eines Teams können gemeinsam gewinnen.

## Referenz und Grenzen

Das lokale Grundspielhandbuch beschreibt auf den gedruckten Seiten 25–26 den Raumchat, die Bereitschaft, Verbündete und Beobachter. Seite 32 regelt den Start durch den Gastgeber, Seite 49 die Aufgabe und Seiten 126–127 die Empfängerauswahl. Diese Vorgaben bilden die Grundlage der Umsetzung. Für die Regelprofile EE und AoC verwenden wir dieselbe Platzvergabe. Beide lokalen Auszüge `Spielmodi.csv` stimmen byteweise überein. Sie liefern keine eigenständige Beschreibung der Platzvergabe. Im Zusatzhandbuch wurde keine abweichende Rollenregel gefunden. Der Vergleich mit laufenden Originalpartien steht aus.

Für die Startprüfung zählen auch Zuschauer zu den verbundenen Personen. Dadurch können zwei Menschen einer reinen KI-Partie zusehen. Das ist unsere Auslegung der Mindestzahl auf Seite 32. Die Originalregel für diesen Sonderfall ist noch zu prüfen. Die Flusskarte verwendet feste Teams. Direkteinstieg und Einzelspiel ohne Teamlobby bleiben verfügbar.

Die AoC-Datei `readme_aoc.txt` beschreibt im Abschnitt „Difficulty Settings“ eine gemeinsame Schwierigkeitsstufe für die Computergegner sowie 66 % Schaden auf leicht und 150 % auf schwer. Der Raum verwendet die beim Anlegen gewählte [Schwierigkeit](ki.md). Die tatsächliche Stufe steht in der Lobby und während der Partie unter der Epoche.

## Technische Prüfung

Der Server hält die Simulation bis zum Start bei Schritt null. Die Teamzuordnung wird im Spielstand gespeichert. Bereitschaft gilt nur für die aktuelle Verbindung. Beim Start speichert der Server die gemeinsame Sicht und die Teams auch im Ausgangszustand der Wiederholung. Eine fehlerhafte Speicherung verhindert den Start.

```sh
npm test
docker compose up -d --build --wait
node tests/team-browser.mjs
node tests/slot-browser.mjs
```

Der Browsertest öffnet drei getrennte Profile, wählt Teams, prüft den Raumchat und startet per Gastgeber. Ein Spieler beauftragt die Handaxt und lädt neu. Der Test kontrolliert die verbleibende Nahrung, die Chatempfänger und nach Aufgabe des Gegners die deutsche und englische Ergebnisanzeige. Die Aufnahmen liegen in `build/teams`. Den Spielstand des ausgegebenen Raums kann man wie in der [Serveranleitung](spielserver.md) prüfen.

Der dokumentierte Drei-Browser-Lauf mit Docker, Chromium und Vulkan endete durch Aufgabe bei Schritt 34. Das Protokoll enthält zwei Befehle, den Forschungsauftrag und die Aufgabe. Die Wiederholung lieferte dieselbe SHA-256-Prüfsumme `86ff8ebd654472577e88c0d243d0b2ed35830bbc3cde8dbb7462f3a335e8816d`. Der kurze Test überprüft den Teamablauf. Für eine vollständige Eroberung gelten die zusätzlichen Anforderungen aus [#32](https://github.com/flathack/Earth-Empire/issues/32).

[Servertests](../tests/lobby.test.js) verwenden bis zu acht WebSocket-Verbindungen und einen weiteren Beitrittsversuch im vollen Raum. Sie prüfen außerdem veraltete Befehlsnummern, Verbindungswechsel, Serverneustart und den getrennten Beobachterchat. [Regeltests](../tests/team-rules.test.js) prüfen die gemeinsame Sicht und Zielwahl.

### Prüfläufe für Platzvergabe und KI

Der [Browsertest](../tests/slot-browser.mjs) läuft zweimal mit getrennten Chromium-Profilen gegen Docker. In beiden Durchläufen erfolgten eine abgebrochene und eine bestätigte Platzfreigabe, der erneute Beitritt, die Zuteilung des KI-Teams, ein Neuladen beim Gastgeber sowie der Start mit getrennten Chatkanälen. Die kurzen Partien endeten jeweils durch Aufgabe des menschlichen Spielers. Die Wiederholungen stimmten mit den gespeicherten Zuständen überein.

| Profil | Letzte Epoche in der Lobby | Schritte bis zur Aufgabe | Befehle |
|---|---|---:|---:|
| EE | Nanozeitalter | 7 | 7 |
| AoC | Weltraumzeitalter | 8 | 7 |

Vor der Erweiterung der KI um neue Siedlungen simulierte der [Eroberungstest](../tests/slot-duel.test.js) auf der Flusskarte zwei Computer mit zwei Zuschauern und einem geschlossenen Platz. Beide Computer erreichten in beiden Profilen die Bronzezeit. Platz 2 gewann jeweils bei Schritt 1.863 mit 106 protokollierten Befehlen insgesamt. Der Test prüft den Endzustand nach dem erneuten Abspielen. Die aktuellen Vergleichsläufe stehen im [KI-Bericht](ki.md). Er läuft ohne Browser und erlaubt keine Aussage zur Grafikleistung.

Die [WebSocket-Tests](../tests/slots.test.js) prüfen zusätzlich die Rechte bei unterbrochener Gastgeberverbindung, ungültige Schlüssel, Serverneustart, Rollenverteilung und den Schutz privater Produktionsdaten in beiden Profilen.
