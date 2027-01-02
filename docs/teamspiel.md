# Teamspiel in Flusswacht

## Gemeinsamer Start
Bei der Raumgründung kann der Gastgeber [Zivilisationen](zivilisationen.md) einschalten. Dann wählt jeder vor der Bereitschaft seine Boni. Der Gastgeber übernimmt die Computerplätze.


1. Im Raumdialog einen neuen Namen, zwei bis acht Plätze, Regelprofil, Epochen und Startbedingungen wählen. Die Teamwahl aktivieren und beitreten. In bestehenden Räumen gelten die gespeicherten Regeln.
2. Den Einladungslink in unabhängigen Browserprofilen auf demselben Rechner öffnen. Der Link enthält nur Raumname, Anzahl der Plätze und Lobbymodus. Ein weiterer Tab desselben Profils übernimmt den bisherigen Platz.
3. Über den Raumchat die Teams absprechen. Eine Änderung der Teams hebt alle Bereitschaftsmeldungen auf. Wer schon bereit ist, nimmt die eigene Meldung vor dem Wechsel zurück.
4. Der Gastgeber auf Platz 1 schließt überzählige Plätze oder weist sie dem Computer und einem Team zu. Mindestens zwei Personen müssen verbunden und bereit sein. Mindestens zwei aktive Seiten müssen gegeneinander spielen. Der Gastgeber startet die Partie.

![Platzvergabe mit Beobachter, menschlichem Spieler, KI und geschlossenem Platz](bilder/teams/slots.jpg)

## Signal auf der Minikarte

Sobald mindestens ein aktiver menschlicher Verbündeter online ist, erscheint neben **Untätig** eine Flagge. Die Flagge anklicken und dann mit der linken Maustaste einen Punkt auf der Welt oder der Minikarte markieren. Esc, Rechtsklick oder ein erneuter Klick auf die Flagge bricht die Zielwahl ab. Die Auswahl der eigenen Einheiten bleibt erhalten.

Beim Absender und seinen aktiven menschlichen Verbündeten pulsiert vier Sekunden lang ein Ring auf der Minikarte. Eine Meldung nennt den Absender. Die Markierung hebt den Kriegsnebel nicht auf. Jeder Spieler kann alle 20 Simulationstakte ein Signal senden. Ein neues Signal desselben Spielers ersetzt das vorherige. Markierungen sind flüchtig und fehlen nach einem erneuten Beitritt sowie in Spielständen und Wiederholungen.

Das Paket `flare` in Version 1 enthält genau Nachrichtentyp, Version und Weltkoordinaten X und Z. Der Server bezieht Absender und Teams aus dem Raum. Der Rust-Kern prüft Kartengrenzen, Abstand zwischen zwei Signalen und die Empfänger unter den aktiven menschlichen Plätzen. Die Antwort enthält zusätzlich die Platznummer des Absenders. Gegner und Beobachter bekommen das Paket nicht.

`node --test tests/lobby.test.js` prüft unter anderem die Empfänger, ungültige Pakete, Abklingzeit, Wiederbeitritt und gespeicherte Befehle. Mit `EARTH_TEST_WEB="$PWD/target/debug/earth-web"` läuft derselbe Test über den Rust-Host. `GPU=1 node tests/team-browser.mjs` vergleicht die Nachrichten dreier Browser gegen Docker und prüft, dass die beiden Zielklicks keine Einheitenbefehle senden.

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

Gegenseitig verbündete Plätze teilen ihre Sicht direkt miteinander. Gegner verschwinden beim Verlassen der gemeinsamen Sicht. Gebäude und Bodenschätze bleiben mit dem zuletzt beobachteten Zustand auf der Karte. Vorräte, Befehle, Ladung und Produktionswarteschlangen bleiben privat. Ein Rechtsklick auf Verbündete bewegt die Auswahl dorthin. Auch auf einem Angriffsmarsch greifen Soldaten nur Gegner an.

Mit der Eingabetaste den Chat öffnen. In einer Teamrunde ist zunächst das eigene Team ausgewählt. Vor dem Senden die Empfänger prüfen. Möglich sind Verbündete, Gegner, alle aktiven Spieler oder einzelne Plätze. Der Server bestätigt dem Absender die Nachricht und übermittelt keine Liste der ausgewählten Empfänger. Pro Nachricht sind bis zu 240 Zeichen möglich. Der Server speichert keine Chatverläufe. Der [Verlauf](steuerung.md#nachrichten-und-missionsziele) im Browser wird beim Wechsel zum Beobachter geleert.

![Nachricht an das eigene Team](bilder/teams/chat.jpg)

Im Raumdialog lässt sich die Partie nach Bestätigung aufgeben. Die eigenen Gebäude und Einheiten verschwinden im nächsten Simulationsschritt. Wer aufgibt, verliert und kann mit vollständiger Kartensicht zuschauen. Der Beobachterchat erreicht ausschließlich andere Beobachter. Die verbleibenden Mitglieder eines Teams können gemeinsam gewinnen.

## Bündnisse und Tribute

In neuen Partien mit Teamlobby öffnet die Waage oben links die Übersicht. **Zu dir** zeigt, wie die andere Seite dich behandelt. Mit **Verbünden** legst du nur die Haltung deiner eigenen Truppen fest. Ist der Haken gesetzt, greifen sie diesen Spieler auch dann nicht an, wenn er auf sie feuert. Bei einem Bruch kann er den eigenen Haken entfernen und zurückschlagen. Eine Kampfanweisung gegen einen neu befreundeten Spieler endet im nächsten Simulationsschritt.

![Bündnisänderung und Holzlieferung](bilder/teams/diplomatie.jpg)

Ein Linksklick erhöht die Zahlung um 100, ein Rechtsklick senkt sie um 100. Die Gebühr kommt hinzu. **Bestätigen** übermittelt alle geänderten Beziehungen und ausgewählten Zahlungen als einen Befehl. Fehlen Vorräte oder ist eine Änderung unzulässig, bleibt beides unverändert. **Abbrechen** verwirft den Entwurf. Andere Spieler erfahren die Änderung im Nachrichtenverlauf. Auch ein Gegner kann Tribut erhalten.

Der [Rust-Kern für Spielerbefehle](../crates/earth-sim/src/player_orders.rs) prüft zuerst die gewünschte Haltung, dann die [Kosten und Empfänger](../crates/earth-sim/src/tribute.rs). Erst nach einer vollständigen Buchung ändert er die Bündniszeile. Wer 100 Nahrung an zwei Plätze sendet, benötigt insgesamt 280 Nahrung oder 250 mit Handelsrecht. Hat ein Empfänger bereits im selben Takt aufgegeben, werden beide Zahlungen abgelehnt. Eine gesperrte Teamwahl erlaubt weiterhin reine Zahlungen.

Der [Adapter](../web/tribute.js) liest für eine Zahlung nur die Vorräte der beteiligten Plätze und übernimmt die Ergebnisse nach erfolgreicher Prüfung. Die Vorschau berechnet nur Gebühren und Gesamtpreis. Die Sitznummer stammt aus der Spielverbindung. [Integrationstests](../tests/diplomacy.test.js) prüfen unter anderem Platz 8 als Absender, fehlende Deckung, ungültige Empfänger, Wiederbeitritt und den gemeinsamen Sieg.

Die Startteams bleiben als Herkunft der Beziehungen gespeichert. Die [Rust-Regeln](../crates/earth-sim/src/diplomacy.rs) führen pro Platz eine eigene Zeile mit höchstens sieben Verbündeten. Die Teamsperre blockiert Änderungen. Direkteinstieg, Einzelspiel und bereits laufende ältere Partien behalten ihre festen Beziehungen. Computer wechseln ihre Haltung bislang nicht selbständig.

Wir folgen der einseitigen Angriffssperre aus dem lokalen Grundspielhandbuch, S. 124–125. Für folgende Punkte steht der Vergleich mit einer kontrollierten Originalpartie aus.

- Beide Seiten müssen einander als Verbündete betrachten, um Sicht, Hafenreparatur, Verbündetenchat und Signale zu teilen. Das gilt paarweise. Gemeinsame Freunde geben keine fremden Informationen weiter.
- Die Eroberung endet, sobald alle überlebenden Plätze paarweise gegenseitig verbündet sind. Das Ergebnis enthält den niedrigsten überlebenden Platz als `winner` und die überlebenden Gewinner als Bitmaske `victors`. Die Auswertung erfolgt nach den Befehlen des Schritts.
- Die neue Speicherkomponente `diplomacy:1` enthält die gerichteten Zeilen in `stances`. Der Server prüft die gespeicherten Zeilen gegen die Startteams und protokollierten Befehle. Der Befehl `diplomacy` trägt Version 1, die eigene neue Zeile und eine optionale Zahlungsliste. Das Replay spielt ihn in der ursprünglichen Reihenfolge ab.

[Automatische Tests](../tests/diplomacy.test.js) prüfen beide Profile, gesperrte Teams, private Nachrichten und Signale nach einem Bruch sowie Serverneustart und Replay nach Zahlung mit anschließendem Bündnissieg. Der [Browsertest](../tests/team-browser.mjs) prüft drei Plätze, einen offenen Zahlungsentwurf auf der Gegenseite, Neuladen und Wiederherstellung des Bündnisses. Bei 1366 × 768 erreichte die kleine Testpartie nach der Versöhnung 60 FPS in Chromium 151 mit Vulkan auf einer RTX 5070 Ti und einem Ryzen 7 7800X3D. Der Dialog wurde zusätzlich bei 390 × 844 geprüft.

## Referenz und Grenzen

Das lokale Grundspielhandbuch beschreibt auf den gedruckten Seiten 25–26 den Raumchat, die Bereitschaft, Verbündete und Beobachter. Seite 32 regelt den Start durch den Gastgeber, Seite 49 die Aufgabe und Seiten 126–127 die Empfängerauswahl. Diese Vorgaben bilden die Grundlage der Umsetzung. Für die Regelprofile EE und AoC verwenden wir dieselbe Platzvergabe. Beide lokalen Auszüge `Spielmodi.csv` stimmen byteweise überein. Sie liefern keine eigenständige Beschreibung der Platzvergabe. Im Zusatzhandbuch wurde keine abweichende Rollenregel gefunden. Der Vergleich mit laufenden Originalpartien steht aus.

Für die Startprüfung zählen auch Zuschauer zu den verbundenen Personen. Dadurch können zwei Menschen einer reinen KI-Partie zusehen. Das ist unsere Auslegung der Mindestzahl auf Seite 32. Die Originalregel für diesen Sonderfall ist noch zu prüfen. Die Teamwahl legt die Ausgangsbeziehungen fest. Direkteinstieg und Einzelspiel ohne Teamlobby bleiben verfügbar.

Die AoC-Datei `readme_aoc.txt` beschreibt im Abschnitt „Difficulty Settings“ eine gemeinsame Schwierigkeitsstufe für die Computergegner sowie 66 % Schaden auf leicht und 150 % auf schwer. Der Raum verwendet die beim Anlegen gewählte [Schwierigkeit](ki.md). Die tatsächliche Stufe steht in der Lobby und während der Partie unter der Epoche.

## Platzrechte im Rust-Kern

In Docker ordnet [earth-store](../crates/earth-store/src/lib.rs) jedem belegten Platz höchstens eine aktive Verbindungs-ID zu. Beim Wiederbeitritt ersetzt die neue ID die alte. Eine verspätete Abmeldung der alten Verbindung kann die neue Sitzung nicht trennen. Der [Adapter](../src/room-store.js) hält die zugehörigen Streams. Rust übernimmt geänderte Teams und Zugänge erst nach erfolgreichem Ersetzen der Spielstanddatei.

[earth-sim](../crates/earth-sim/src/lobby.rs) prüft den ersten offenen Platz, bestätigte Ersetzungen, Rollenwechsel, die Startfreigabe und die Trennung der Chatempfänger nach dem Start. Bis zum Start teilen alle Teilnehmer den Raumchat. Für den Start müssen alle menschlichen Teilnehmer einschließlich der Beobachter gleichzeitig online und bereit sein. Eine gültige gespeicherte Platzbelegung allein reicht dafür nicht.

Der Spielprozess ruft diese Regeln über WASM auf. Er ermittelt den Absender aus der aktuellen Verbindung und verwaltet Zugangsschlüssel, Teamwahl, Nachrichtenversand und Speicherung. Die Rollen im Spielstand und das Nachrichtenformat bleiben unverändert. Im Container übernimmt [Axum](spielserver.md#verbindungen-in-docker) HTTP, WebSockets und die Prüfung der Sitzungswechsel.

Der native Produktionsprozess akzeptiert optional eine endgültige Rollenliste vom vertrauenswürdigen Host. Beispiel für vier Plätze mit einem zuschauenden Gastgeber, einem Spieler, einer KI und einem geschlossenen Platz.

```sh
cargo run -p earth-server -- 4 --roles=observer,human,computer,closed --fast
```

Der Prozess liest binäre [Befehle](befehlsstrom.md) von der Standardeingabe. Ohne Liste gelten wie bisher alle Plätze als menschlich. Mit Liste lässt der Prozess externe Befehle nur für menschliche Spieler durch. Die Liste steuert den Eingang von Befehlen. Die native Produktionssimulation baut derzeit noch keine vollständigen Armeen oder KI-Partien auf. Der [Prozesstest](../crates/earth-server/tests/roles.rs) vergleicht den Endzustand nach vier gültig codierten Befehlen mit dem Zustand nach dem einzigen zulässigen Befehl.

## Technische Prüfung

Der Server hält die Simulation bis zum Start bei Schritt null. Die Teamzuordnung wird im Spielstand gespeichert. Bereitschaft gilt nur für die aktuelle Verbindung. Beim Start speichert der Server die gemeinsame Sicht und die Teams auch im Ausgangszustand der Wiederholung. Eine fehlerhafte Speicherung verhindert den Start.

```sh
npm test
docker compose up -d --build --wait
node tests/team-browser.mjs
node tests/slot-browser.mjs
```

Der Browsertest öffnet drei getrennte Profile, wählt Teams, prüft den Raumchat und startet per Gastgeber. Ein Spieler beauftragt die Handaxt und lädt neu. Der Test kontrolliert die verbleibende Nahrung, die Chatempfänger und nach Aufgabe des Gegners die deutsche und englische Ergebnisanzeige. Die Aufnahmen liegen in `build/teams`. Den Spielstand des ausgegebenen Raums kann man wie in der [Serveranleitung](spielserver.md) prüfen.

Der dokumentierte Drei-Browser-Lauf mit Docker, Chromium und Vulkan endete durch Aufgabe bei Schritt 34. Das Protokoll enthält zwei Befehle, den Forschungsauftrag und die Aufgabe. Die Wiederholung lieferte dieselbe SHA-256-Prüfsumme `86ff8ebd654472577e88c0d243d0b2ed35830bbc3cde8dbb7462f3a335e8816d`. Der kurze Test überprüft den Teamablauf. Für eine vollständige Eroberung gelten die zusätzlichen Anforderungen aus [#32](https://github.com/flathack/Dawn-to-Orbit/issues/32).

[Servertests](../tests/lobby.test.js) verwenden bis zu acht WebSocket-Verbindungen und einen weiteren Beitrittsversuch im vollen Raum. Sie prüfen außerdem veraltete Befehlsnummern, Verbindungswechsel, Serverneustart und den getrennten Beobachterchat. [Regeltests](../tests/team-rules.test.js) prüfen die gemeinsame Sicht und Zielwahl.

### Prüfläufe für Platzvergabe und KI

Der [Browsertest](../tests/slot-browser.mjs) läuft zweimal mit getrennten Chromium-Profilen gegen Docker. In beiden Durchläufen erfolgten eine abgebrochene und eine bestätigte Platzfreigabe, der erneute Beitritt, die Zuteilung des KI-Teams, ein Neuladen beim Gastgeber sowie der Start mit getrennten Chatkanälen. Die kurzen Partien endeten jeweils durch Aufgabe des menschlichen Spielers. Die Wiederholungen stimmten mit den gespeicherten Zuständen überein.

| Profil | Letzte Epoche in der Lobby | Schritte bis zur Aufgabe | Befehle |
|---|---|---:|---:|
| EE | Nanozeitalter | 7 | 7 |
| AoC | Weltraumzeitalter | 8 | 7 |

Vor der Erweiterung der KI um neue Siedlungen simulierte der [Eroberungstest](../tests/slot-duel.test.js) auf der Flusskarte zwei Computer mit zwei Zuschauern und einem geschlossenen Platz. Beide Computer erreichten in beiden Profilen die Bronzezeit. Platz 2 gewann jeweils bei Schritt 1.863 mit 106 protokollierten Befehlen insgesamt. Der Test prüft den Endzustand nach dem erneuten Abspielen. Die aktuellen Vergleichsläufe stehen im [KI-Bericht](ki.md). Er läuft ohne Browser und erlaubt keine Aussage zur Grafikleistung.

Die [WebSocket-Tests](../tests/slots.test.js) prüfen zusätzlich die Rechte bei unterbrochener Gastgeberverbindung, ungültige Schlüssel, Serverneustart, Rollenverteilung und den Schutz privater Produktionsdaten in beiden Profilen.

## Sichtfeld im Rust-Kern

Für Fluss und Ebene berechnet [earth-sim](../crates/earth-sim/src/vision.rs) die Kreisflächen und Zielgrenzen in demselben 100 × 100 m großen Sichtfeld. Eine Zelle entspricht einem Meter. Das gilt nur für die Sicht. Gebäude behalten die angeklickten Weltkoordinaten. [earth-protocol](../crates/earth-protocol/src/vision.rs) entscheidet für jede Position zwischen verborgenem Kontakt, eigenen Daten, öffentlichem Kontakt und Erinnerung. Der Server ruft beide Module über WASM auf. Die Zuordnung lebender Sichtquellen zu Teams, die Feldliste der öffentlichen Kontakte und der WebSocket-Versand bleiben im Node-Host.

Auf generierten Karten projiziert Rust die Sichtweite in Metern auf 100 × 100 Zellen. Je nach Kartengröße entspricht eine Zelle 1,28 bis 4,48 Metern. Sicht und Zielprüfung verwenden dieselbe Projektionsregel. Die Bauposition wird davon unabhängig geprüft.

Das bisherige JSON-Format mit 10.000 ASCII-Ziffern bleibt erhalten. `0` steht für unbekanntes Gelände, `1` für erkundetes Gelände und `2` für aktuelle Sicht. Nur auf erkundetem Gelände darf ein früher beobachtetes stationäres Objekt als Erinnerung erscheinen. Sein Zustand stammt aus der letzten Sichtung. Aufgedecktes Gelände erweitert die Sicht auf Gegner nicht. Vor der Berechnung für den nächsten Platz wird der gesamte Arbeitsbereich aus dessen eigenem Spielstand befüllt oder neu initialisiert. Unvollständige Masken werden abgewiesen.

### Messung gegen eb91d4a

In EE und AoC deckt ein Bürger abseits des Kartenrands 441 Zellen auf. Am Übergang und über den Fluss hinweg liegt ein Gegner bei zwölf Zellen Abstand noch im Sichtfeld, bei 13 außerhalb. Mit dem Tod des letzten verbündeten Spähers verschwinden Verfolgungsziel und aktueller Schuss im selben Schritt. Der Wechsel eines Verbündeten gibt nur die aktuell sichtbaren Kontakte frei. Nach Auflösung des Bündnisses bleibt der letzte beobachtete Gebäudestand erhalten. Ein Höhen- oder Deckungsabzug ist in diesen Szenarien nicht vorgesehen. Vergleichsmessungen im Originalspiel und die Anbindung der neuen Landschaften aus #132 stehen aus.

Der Vergleich umfasst zwei Profile, zwei Karten und je drei Plätze bei Schritt 0 bis 400. Ein Bürger zieht zur Flussmitte und wieder zurück. Das Bündnis wechselt bei Schritt 100 und 300. Die Sicht wird bei 250 über JSON neu geladen. Die vier Prüfsummen über alle 4812 Sichtstände und Spieleransichten stimmen mit dem bisherigen Filter überein. Zur Wiederholung mit dem aktuellen Spielkern nur die Sichtimplementierung wechseln.

```sh
npm run build:kernel
mkdir -p build
git show eb91d4a:src/visibility.js > build/previous72.js
sed 's|../src/visibility.js|./previous72.js|' tools/check-vision.mjs > build/compare72.mjs
node build/compare72.mjs > build/old72.txt
node tools/check-vision.mjs > build/new72.txt
diff -u build/old72.txt build/new72.txt
node --test tests/visibility.test.js tests/team-rules.test.js tests/slot-rules.test.js
```

Mit laufendem Docker-Container prüft `node tests/contact.mjs` einen ausgewählten gegnerischen Bürger in zwei Chromium-Profilen. Nach dem Rückzug verschwindet er aus der Nachricht, der Auswahl und der Minikarte und bleibt nach dem Wiedereinstieg verborgen. `GPU=1 node tests/reveal.mjs` prüft zusätzlich die Geländeaufdeckung. Beide Läufe bestanden bei 1280 × 800 auf der RTX 4090.

## Eroberung und gleichzeitige Befehle

Der [Rust-Kern](../crates/earth-sim/src/victory/participants.rs) ermittelt für bis zu acht Plätze, wer Befehle erteilen darf und wer noch um den Sieg spielt. Menschen und Computer können bis zur Aufgabe interne Befehle erteilen. Eingaben aus dem Netzwerk erfordern zusätzlich eine gültige menschliche Verbindung. Im eingeschränkten Blick der KI bleiben die privaten Daten anderer Plätze ausgeblendet.

Jede Aufgabe wirkt bereits auf den nächsten Befehl im selben Takt. Ein Spieler kann nur aufgeben, solange er selbst aktiv ist und mindestens ein anderer aktiver Platz außerhalb seiner Verbündeten steht. Eine einseitige Freundschaft reicht für ein Bündnis nicht aus. Die [Tests mit acht Plätzen](../tests/victory.test.js) prüfen unter anderem sechs aufeinanderfolgende Aufgaben und den gemeinsamen Sieg der Plätze 1 und 8.

Ein beladenes Transportschiff hält seinen Platz im Spiel. Ein leerer Rumpf oder ein bloßer Bauplan in einer Partie mit Bauplanung genügt dafür nicht. Nach einem gleichzeitigen Verlust der letzten Truppen durch eine Salve kann das Ergebnis unentschieden sein. Solange weder Eroberung noch Unentschieden feststehen, prüft die Simulation gegebenenfalls den Weltwundersieg.

In älteren Partien wertet der Server die festen Seiten, die verbleibenden Truppen und die Eroberung mit [earth-sim](../crates/earth-sim/src/victory.rs) aus. Ohne Lobby ist jeder Platz eine eigene Seite. Eine gesperrte Teamwahl behält die ursprünglichen Einzelteams bei. Bei einer Eroberung bezeichnet das Feld `winner` weiterhin den niedrigsten überlebenden Platz des siegreichen Teams. Allein im Übungsraum oder ohne überlebende Seite wird kein Gewinner eingetragen.

1. Der Server verarbeitet bestätigte Befehle in Eingangsreihenfolge. Eine Aufgabe entfernt den Platz sofort aus der Menge gültiger Tributempfänger.
2. Im nächsten Schritt entfernt die Simulation seine Einheiten und Gebäude. Kampf, Produktion, Bau und Reparatur werden abgeschlossen.
3. Am Ende des Schritts prüft der Server die noch aktiven Seiten. Häuser, Universitäten, Kornspeicher, Farmen, Fischerboote und Docks allein verhindern keine Eroberung. Der Eroberungstest setzt Krankenhaus, Mauer, Turm und Tor direkt auf die Karte. Bürger können [Befestigungen](bauen.md#befestigungen) in neuen regulären Partien frei setzen.

Im [Versuch für EE und AoC](../tests/victory.test.js) bezahlt Platz 1 aus dem letzten Vorrat von 280 Nahrung zweimal 100 zuzüglich Gebühren. Bei nachfolgender Aufgabe von Platz 3 bleiben beide Zahlungen gebucht. Trifft die Aufgabe zuerst ein, wird die gesamte Zahlung abgelehnt. In beiden Reihenfolgen gewinnt das Team der Plätze 1 und 2 bei Tick 1. Ein Speicherstand zwischen den Befehlen und der Siegauswertung sowie das Replay reproduzieren das Ergebnis.

### Wunderversuch im Rust-Kern

Die [Recherche zum Grundspiel](recherche/README.md) nennt sechs Wunder und ihre Wirkungen. Der [native Versuch](../crates/earth-sim/tests/victory.rs) ordnet jedem Wunder einen Effekt zu. Begonnene Bauten belegen einen Platz, fertige Exemplare zählen einzeln zum Teamziel. Der Effekt bleibt aktiv, bis das letzte fertige Exemplar zerstört wird. Der Versuch schaltet den Wundersieg unabhängig von den Effekten ab.

Mit dem **Testziel von zwei Wundern für drei Ticks** zerstört der Versuch bei Tick 3 eines der beiden Wunder und stellt es bei Tick 4 wieder her. Der Zähler verläuft über 1, 2, 0, 1, 2, 3. Das Team gewinnt bei Tick 6. Bei gleichzeitigem Ablauf entscheidet im Versuch die Platzreihenfolge, Eroberung hat Vorrang. Diese Tie-Break-Regeln, Freigabeepochen, Baugrenzen, Schwellen, Dauer und Mehrfachwirkungen müssen noch mit dem Original abgeglichen werden. Für laufende Browserpartien sind [Bau, Wirkungen und Wundersieg](wunder-effekte.md) separat mit längeren Zeitvorgaben geprüft.

### Prüfen

- `cargo test --locked -p earth-sim --test victory` prüft alle Teamzuordnungen und Überlebendenkombinationen bei zwei bis vier Plätzen sowie 255 nichtleere Kombinationen bei acht Plätzen jeweils mit einem und acht Teams.
- `npm test` prüft zusätzlich die Befehlsreihenfolge, die Sperre und die einzelnen Gebäudetypen. Beim Vergleich von [sechs KI-Duellen](../tests/slot-duel.test.js) mit dem Host aus `67e9883` stimmten die Prüfsummen von Endzustand und vollständigem Replay überein. Platz 2 gewann in beiden Profilen bei Tick 1960 auf der Flusskarte mit oder ohne aufgedecktes Gelände und bei Tick 1983 auf der Ebene mit Startwert 42.
- Mit Docker prüfen `GPU=1 node tests/team-browser.mjs` und `node tests/tribute-batch.mjs` je drei Chromium-Plätze. Im ersten Lauf bestätigten alle drei nach dem Wiederbeitritt und der Aufgabe das Siegerteam. Im zweiten Lauf wurde ein gemeinsamer Befehl für fünf Rohstoffe und zwei Empfänger gebucht.
