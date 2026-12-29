# Teamspiel in Flusswacht

## Gemeinsamer Start

1. Im Raumdialog einen neuen Namen, zwei bis acht Plätze, Regelprofil, Epochen und Startbedingungen wählen. Die Teamwahl aktivieren und beitreten. In bestehenden Räumen gelten die gespeicherten Regeln.
2. Den Einladungslink in unabhängigen Browserprofilen auf demselben Rechner öffnen. Der Link enthält nur Raumname, Anzahl der Plätze und Lobbymodus. Ein weiterer Tab desselben Profils übernimmt den bisherigen Platz.
3. Über den Raumchat die Teams absprechen. Eine Änderung der Teams hebt alle Bereitschaftsmeldungen auf. Wer schon bereit ist, nimmt die eigene Meldung vor dem Wechsel zurück.
4. Sobald alle Plätze online und bereit sind und mindestens zwei Teams bestehen, kann Spieler 1 die Partie starten.

![Gemeinsamer Start am Fluss](bilder/teams/waiting.jpg)

## Im Spiel

Die Sicht der verbündeten Einheiten deckt die Karte für das ganze Team auf. Gegner verschwinden beim Verlassen der gemeinsamen Sicht. Gebäude und Bodenschätze bleiben mit dem zuletzt beobachteten Zustand auf der Karte. Vorräte, Befehle, Ladung und Produktionswarteschlangen bleiben privat. Ein Rechtsklick auf Verbündete bewegt die Auswahl dorthin. Auch auf einem Angriffsmarsch greifen Soldaten nur Gegner an.

Mit der Eingabetaste den Chat öffnen. In einer Teamrunde ist zunächst das eigene Team ausgewählt. Vor dem Senden die Empfänger prüfen. Möglich sind Verbündete, Gegner, alle aktiven Spieler oder einzelne Plätze. Der Server bestätigt dem Absender die Nachricht und übermittelt keine Liste der ausgewählten Empfänger. Pro Nachricht sind bis zu 240 Zeichen möglich. Der Server speichert keine Chatverläufe.

![Nachricht an das eigene Team](bilder/teams/chat.jpg)

Im Raumdialog lässt sich die Partie nach Bestätigung aufgeben. Die eigenen Gebäude und Einheiten verschwinden im nächsten Simulationsschritt. Wer aufgibt, verliert und kann mit vollständiger Kartensicht zuschauen. Der Beobachterchat erreicht ausschließlich andere Beobachter. Die verbleibenden Mitglieder eines Teams können gemeinsam gewinnen.

## Referenz und Grenzen

Das lokale Grundspielhandbuch beschreibt auf den gedruckten Seiten 25–26 den Raumchat, die Bereitschaft, Verbündete und Beobachter. Seite 32 regelt den Start durch den Gastgeber, Seite 49 die Aufgabe und Seiten 126–127 die Empfängerauswahl. Diese Vorgaben bilden die Grundlage der Umsetzung. Ein Vergleich mit einer laufenden Originalpartie und eine getrennte Abnahme für die Erweiterung stehen aus.

Aktuell gibt es die Flusskarte mit festen Teams. Der Direkteinstieg ohne Lobby bleibt für bestehende Räume verfügbar. Ein Platz bleibt beim Verbindungsabbruch für das bisherige Browserprofil reserviert. Fehlt vor dem Start der zugehörige lokale Schlüssel, muss die Gruppe einen neuen Raum wählen. Freie Beobachterplätze, Gastgeberwechsel, das Ersetzen von Spielern und veränderliche diplomatische Beziehungen sind noch offen.

## Technische Prüfung

Der Server hält die Simulation bis zum Start bei Schritt null. Die Teamzuordnung wird im Spielstand gespeichert. Bereitschaft gilt nur für die aktuelle Verbindung. Beim Start speichert der Server die gemeinsame Sicht und die Teams auch im Ausgangszustand der Wiederholung. Eine fehlerhafte Speicherung verhindert den Start.

```sh
npm test
docker compose up -d --build --wait
node tests/team-browser.mjs
```

Der Browsertest öffnet drei getrennte Profile, wählt Teams, prüft den Raumchat und startet per Gastgeber. Ein Spieler beauftragt die Handaxt und lädt neu. Der Test kontrolliert die verbleibende Nahrung, die Chatempfänger und nach Aufgabe des Gegners die deutsche und englische Ergebnisanzeige. Die Aufnahmen liegen in `build/teams`. Den Spielstand des ausgegebenen Raums kann man wie in der [Serveranleitung](spielserver.md) prüfen.

Der dokumentierte Drei-Browser-Lauf mit Docker, Chromium und Vulkan endete durch Aufgabe bei Schritt 34. Das Protokoll enthält zwei Befehle, den Forschungsauftrag und die Aufgabe. Die Wiederholung lieferte dieselbe SHA-256-Prüfsumme `86ff8ebd654472577e88c0d243d0b2ed35830bbc3cde8dbb7462f3a335e8816d`. Der kurze Test überprüft den Teamablauf. Für eine vollständige Eroberung gelten die zusätzlichen Anforderungen aus [#32](https://github.com/flathack/Earth-Empire/issues/32).

[Servertests](../tests/lobby.test.js) verwenden bis zu acht WebSocket-Verbindungen und einen weiteren Beitrittsversuch im vollen Raum. Sie prüfen außerdem veraltete Befehlsnummern, Verbindungswechsel, Serverneustart und den getrennten Beobachterchat. [Regeltests](../tests/team-rules.test.js) prüfen die gemeinsame Sicht und Zielwahl. Die [Platzverwaltung](https://github.com/flathack/Earth-Empire/issues/40) wird separat erweitert.
