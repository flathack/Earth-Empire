# Flusswacht im lokalen Betrieb

In Docker liefert der native Rust-Prozess `earth-web` mit Axum die Browserdateien unter `/`, den Zustandscheck unter `/health` und Spielnachrichten über `/ws`. Compose bindet nur an die lokale Loopback-Adresse. Für einen öffentlichen Betrieb fehlen vor allem TLS-Terminierung, ein Raumverzeichnis mit Zugriffskontrolle, Quoten für persistente Daten und ein Löschkonzept.

## Sichtbare Transportboote

Für sichtbare, aufgewertete Transportboote ergänzt der Server im jeweiligen Sichtbild das optionale Feld `ferryLevel` von 1 bis 5. Ohne Feld gilt das Grundmodell. Fahrbefehl und Passagierliste bleiben beim Besitzer. Der Spielstand enthält die Stufe weiterhin pro Spieler. Das Sichtfeld am Boot wird beim Laden und im Replay neu abgeleitet.

### Automatische Landung

Bei `land` übergibt der [Spielprozess](../src/transport.js) die Auswahl, die Bootsdaten und das freie Ziel an [Hold::order_landing](../crates/earth-sim/src/transport/passengers.rs). Rust lehnt den Auftrag für Transportversion 1 ab. Für Version 2 bis 5 prüft Rust zuerst den Laderaum und entscheidet dann anhand des Geländes, ob die Gruppe direkt aussteigt oder das Boot zunächst einen Haltepunkt anfahren muss. Verdeckte Einheiten am Ziel beeinflussen diese Entscheidung nicht. Der Spielprozess speichert das unveränderte Ziel und den Haltepunkt im bestehenden Auftrag. Erst beim Aussteigen prüft Rust die freien Plätze für die ganze Gruppe. Node verwaltet weiterhin Objektlisten, Fahrt und Abschluss des Auftrags.

[Die Transporttests](../tests/transport.test.js) prüfen die vier Versionen mit sofortiger Landung, abgebrochener Anfahrt und ungerundeten Koordinaten. Für beide Profile vergleichen sie außerdem Spielstand und Replay am Fluss und auf generierten Küsten. `PROFILE=EE node tests/coastal-landing.mjs` und `PROFILE=AoC node tests/coastal-landing.mjs` prüfen im Browser den Wiedereinstieg während der Anfahrt.

## Verbindungen in Docker

`curl -i http://127.0.0.1:8080/health` meldet im Containerbetrieb `x-earth-transport: rust-1`, `x-earth-store: rust-1` und die Prüfsumme des WASM-Moduls. Der Endpunkt bestätigt die Erreichbarkeit von HTTP. Der WebSocket-Test prüft zusätzlich den Weg bis zur Simulation.

[Axum](../crates/earth-server/src/gateway.rs) akzeptiert Textnachrichten bis 8192 Byte. Erst die bestätigte Anmeldung bindet eine Verbindung an einen Platz. Rust prüft die Phasen Anmeldung, Warteraum und Partie, die Sitznummer, die Regelversion, die Befehlsfolge und das Zeitfenster von 50 Schritten. Der Spielprozess prüft den aktuellen Schritt bei Verarbeitung erneut. Livebilder und Wiederholungen dürfen nur für den gebundenen Platz private Spielerdaten enthalten. Beobachter sehen alle freigegebenen Objekte, fremde Kontostände bleiben ausgeblendet.

Der [Rust-Server](../crates/earth-server/src/host.rs) läuft als PID 1 im Container. Er startet den Node-Spielprozess und öffnet den öffentlichen Port, sobald der [private Unix-Socket](../src/native.js) bereit ist. Jede Verbindung verwendet einen eigenen Stream. Der Spielprozess berechnet mit Rust über WebAssembly und JavaScript die Zustände pro Spieler. Der Socket bleibt bis zur vollständigen Übernahme dieser Simulation in Rust (#141).

[earth-store](../crates/earth-store/src/lib.rs) läuft im Axum-Prozess. Ein eigener Thread verarbeitet Speicheraufträge und Platzwechsel in Reihenfolge. Jeder Auftrag beginnt auf der Standardausgabe des Spielprozesses mit einer JSON-Zeile. Bei `commit` enthält die Zeile den Raumnamen, die Anzahl der Nutzdatenbytes, das Manifest und die Rotationsentscheidung. Direkt danach folgen genau so viele UTF-8-Bytes ohne weiteren Zeilenumbruch. Rust liest die Nutzdaten vollständig, auch wenn der Auftrag anschließend abgelehnt wird. Die Antwort über die Standardeingabe beginnt mit vier Byte Länge in Netzwerkreihenfolge und enthält JSON. Die interne Schnittstelle setzt gemeinsam aktualisierte Server- und Worker-Versionen voraus. Diese geerbten Leitungen sind ausschließlich für das [Raumprotokoll](../crates/earth-server/src/rooms.rs) reserviert. Protokollmeldungen des Kindes gehören auf stderr. Eine abgebrochene Übertragung beendet die Sitzung. Ein abgelehnter Speichervorgang lässt die bisherige Platzbelegung gültig. Beim Wiederbeitritt erhält die alte Verbindung den Schließcode 4001, bei einer Freigabe 4002.

Der Spielprozess kodiert den Spielstand für Rust einmal und verwendet denselben Puffer für Prüfsumme und Übertragung. Der Store prüft den Inhalt erneut und schreibt bei Rotation zuerst die Sicherung und dann die Hauptdatei. Erst wenn der Store zurückkehrt, beantwortet Rust den Auftrag. Dateiformat, Feldreihenfolge und Wiederholungsformat bleiben erhalten. Die Zeitmessung unter [Dauerbeschuss](grossgefecht.md#speicherzeiten-unter-dauerbeschuss) beschreibt die Grenzen dieser Optimierung.

Bei SIGTERM oder SIGINT beendet Rust die Annahme neuer Verbindungen und signalisiert dem Kind das Herunterfahren. Die Speicherverwaltung bleibt bis zum Abschluss der letzten Schreibvorgänge aktiv. Bleibt das Kind länger als acht Sekunden hängen, beendet Rust es und meldet einen Fehler. Auch ein unerwarteter Abbruch des Kindes oder ein fehlgeschlagenes abschließendes Speichern führt zu einem Fehlerstatus.

Der Browser fordert mit `stateCodec: "gzip-1"` beim Beitritt komprimierte Zustände an, wenn er `DecompressionStream` unterstützt. Axum verpackt einzeln geprüfte, bereits nach Sicht gefilterte Livezustände ab 64 KiB als binäre gzip-Nachricht, falls die Größe sinkt. Es gibt kein gemeinsames Wörterbuch zwischen Plätzen oder Nachrichten. Kleine Zustände, Chat, Anmeldung und Replay bleiben JSON-Text. Alte Clients ohne diese Angabe erhalten durchgehend Text. [Der Browser](../web/state-stream.js) verarbeitet beide Arten in Empfangsreihenfolge und verbindet sich bei defekten Daten oder mehr als 64 wartenden Nachrichten erneut. Siehe [Lastmessung](grossgefecht.md).

Bei Rechteckpartien fordert der Browser beim Beitritt mit `stateWindow: 1` eine Begrenzung auf vier unbestätigte Livezustände pro Verbindung an (#580). Der Server nummeriert sie mit `receipt` ab 1. Nach jeder geraden Nummer bestätigt der Client die Verarbeitung einschließlich aller Vorgänger mit `{"type":"applied","receipt":2}` für den zweiten Stand. Bei vollem Fenster überspringt der Server für diesen Platz die Erstellung weiterer Ansichten. Sobald wieder Platz ist, sendet er beim nächsten Durchlauf den aktuellen Stand. Die Simulation, andere Plätze, Lobby, Chat und Replay laufen weiter. Ein neuer Socket beginnt mit leerem Fenster. Die Bestätigung verändert weder Spieltakt noch Befehlsnummern. Clients ohne diese Option erhalten weiterhin die bisherige Folge von Zuständen.

## Auswertung des Wundersiegs

Wenn nach Kampf, Bau und Szenario weder ein Feldsieg noch ein Unentschieden feststeht, übergibt der [Spielprozess](../src/wonders.js) die fertigen Wunder je Platz, die lebenden Spieler, die diplomatischen Beziehungen und die bisherigen Haltezeiten an [earth-sim](../crates/earth-sim/src/wonder_clock.rs). Der Rust-Kern bestimmt die gültigen Bündnisse, addiert die Wunder und berechnet die Uhren in Sitzreihenfolge. Ein vergrößertes Bündnis beginnt bei null. Bleibt nach dem Austritt eines Partners das Ziel erfüllt, zählt der erste Schritt der kleineren Gruppe sofort.

Bei gleichzeitigem Ablauf gewinnt die erste qualifizierte Gruppe in Sitzreihenfolge. Der Kern aktualisiert auch die übrigen Uhren des letzten Takts. Das erhält die Reihenfolge der gespeicherten Einträge und damit die Prüfsummen der Replays. Der WASM-Puffer enthält acht Anzahlen, acht Paare aus Gruppenmaske und Taktzahl und eine Siegermaske. Er wird vor jedem Aufruf geleert. Die Partie behält ihre Uhren im jeweiligen Raum.

Der [Vergleichstest](../tests/wonder-clock.test.js) prüft den Wechsel zwischen zwei und acht Spielern, Gleichstand und einen Bündniswechsel über beide 32-Bit-Wörter. Für vier Plätze vergleicht er die Prüfsumme von 196.608 Entscheidungen mit dem Stand `6ac9cae`. Die 4.096 möglichen gerichteten Beziehungen werden mit 16 Überlebensmasken und den Zielen 1, 2 und 6 kombiniert. Die vier Einzeluhren stehen jeweils einen Schritt vor Ablauf. 109.592 Fälle enden mit einem Wundersieg. Die Matrix prüft die Wundersiegfunktion isoliert, auch für Masken, bei denen im Spiel bereits die Feldentscheidung greifen würde.

Für [#141](https://github.com/flathack/Dawn-to-Orbit/issues/141) bleibt der Node-Prozess für die Objektliste, den Ablauf der Simulation und die Übernahme des Ergebnisses zuständig. Der private Unix-Socket bleibt deshalb in Betrieb. Nachrichten, Spielstände und Regeln bleiben unverändert.

## Spielstände und Wiederholung

Jeder Raum speichert unter `/data/<Raum>.json` im Docker-Volume. Ein direkter Node-Start verwendet standardmäßig `local/saves`. Das Verzeichnis lässt sich über `SAVE_DIR` ändern. Der Server speichert nach jeweils 100 aktiven Simulationsschritten (nominell zehn Sekunden), beim Sieg, beim letzten Verlassen und beim regulären Herunterfahren. Ein temporäres Dokument wird nach vollständigem Schreiben umbenannt.

Der Raum enthält die Simulation, Sichtstände, die Hashwerte der Platzschlüssel und ein Protokoll angenommener Befehle. Spielstände vertraulich behandeln. Das Protokoll beginnt beim ersten Start mit Protokollunterstützung. Ältere Spielstände erhalten ihren bisherigen Zustand als Ausgangspunkt.

**Migration auf Version 2.** Vor dem Update den alten Server regulär stoppen und das Datenverzeichnis privat sichern, etwa mit `docker compose cp earth:/data local/backup-v1` in ein neues Verzeichnis. Ein älterer Server benötigt für die Rückkehr diese Sicherung. Der neue Server liest v1 direkt und schreibt v2 beim nächsten regulären Speichern. Bewegungsregeln, freie Baukoordinaten und bestehende Replay-Prüfpunkte bleiben erhalten.

Das Feld `format` enthält Profil, Regelsatz und Versionen für Bewegung, Bau, Ernte, Jagd, Fischfang und Kartengenerator. Neue Partien nutzen `ballistics:2` für Geschossflug und [Bürgerwaffen](zivilisationen.md#bürgerreichweite). Version 1 erhält die bisherige kurze Bürgerreichweite. Ohne das Feld bleiben die früheren Direkttreffer erhalten. Neue Partien führen für die [Tempelforschung](tempel.md) in EE `faith:1` und in AoC `faith:2`. Eigene [Szenarien](szenarien.md) verwenden `scenario:1`. Bei v2 wird das Profil aus `format` vor den profilabhängigen Regeln mit dem gespeicherten Spiel verglichen. Null kennzeichnet ein früher fehlendes Feld. Befehle, Ladung, Forschung, KI und Timer verwenden jeweils Version 1. Die SHA-256-Prüfsumme umfasst den gesamten Datensatz ohne `format` in der Reihenfolge von `JSON.stringify`, inklusive Sicht, Platzschlüsseldaten und Befehlsprotokoll. Sie erkennt beschädigte Daten und belegt keine Herkunft. Unpassende Profile, unbekannte Versionen oder fehlerhafte Prüfsummen verhindern das Laden. Die Datei bleibt erhalten. Der Server wählt keine ältere Sicherung automatisch aus.

Rust prüft die unterstützten Versionen sowie die zeitliche Reihenfolge und bestimmt Intervall und Speicherplatz der Autosaves. JavaScript prüft geladene Spielstände und serialisiert das JSON. In Docker prüft Rust die Prüfsumme vor dem Schreiben erneut und ersetzt jede Datei einzeln über eine temporäre Datei im selben Verzeichnis. Ohne natives Modul verwendet der lokale Node-Start den bisherigen JavaScript-Speicher. Das Format gilt für Dawn to Orbit. Es importiert keine Spielstände der Gold Edition.

Mit Node 24 auf dem Host lässt sich ein Raum prüfen. Im Beispiel heißt er Flusswacht.

```sh
mkdir -p local
docker compose cp earth:/data/Flusswacht.json local/pruefung.json
node tools/verify-save.mjs local/pruefung.json
```

Der Prüfer spielt Steuerbefehle und bereits getroffene KI-Entscheidungen in der protokollierten Reihenfolge ein. Nach jeweils 100 Simulationsschritten und beim Sieg vergleicht er den Zustand mit einer gespeicherten Prüfsumme. Der erste fehlerhafte Prüfpunkt grenzt den Zeitraum des Fehlers ein. Zum Schluss vergleicht er den rekonstruierten mit dem gespeicherten Endzustand. Die Prüfung umfasst die Simulation. Kameraposition, Bildrate und grafische Animationen bleiben außerhalb des Vergleichs.

### Frühere Szenarien und AoC-Forschung

Bei Szenarien mit generierter Karte wird das Skript beim Laden mit der Geländeversion des Replay-Starts geprüft. So bleibt das Klima alter Karten mit Version 3 erhalten. Neue Karten verwenden weiterhin Version 4. Die Versionsprüfung in den Einstellungen, die Generatorprüfung beider Zustände und die Prüfsumme bleiben aktiv.

Die Weltraumhafen-Reparatur in AoC kostete vor `fcd22d1` 250 Nahrung und 200 Gold. Der Wechsel zu 250 Gold und 250 Eisen hatte keine eigene Replay-Version. Bei historischen AoC-Partien mit Glaubensversion 2, Transportversion 2 und ohne Heldenversion prüft die Wiedergabe den Preis auf einer Kopie bis zum nächsten Prüfpunkt. Liegt dieser höchstens 100 Takte entfernt, zählt der frühere Preis nur, wenn der aktuelle Preis scheitert und die frühere Abrechnung die gespeicherte Prüfsumme exakt ergibt. Ohne passenden Prüfpunkt gilt der aktuelle Preis. Live-Befehle können den alten Preis nicht auswählen.

Der [Kompatibilitätstest](../tests/legacy-replay.test.js) prüft beide Geländeprofile, abweichende Generatorangaben, beide Preise, Rücksprünge in der Wiedergabe und die Ablehnung eines falschen Prüfpunkts. Nach `npm run build:kernel` mit `node --test tests/legacy-replay.test.js` ausführen. Für einen privaten Bestand mit gebautem Rust-Server unter Linux gilt `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node tools/audit-saves.mjs local/saves`. Der Prüfer arbeitet auf temporären Kopien.

## Wiedergabe im Browser

Nach der Entscheidung einer Partie unter dem Ergebnis **Wiederholung ansehen** wählen. Der Abspieler beginnt pausiert am ersten gespeicherten Schritt. Mit dem Regler lässt sich eine Stelle ansteuern. Die beiden Einzelschritttasten ändern die Zeit um jeweils eine Zehntelsekunde. Das Dreieck startet die Wiedergabe mit halbem, einfachem, doppeltem oder vierfachem Tempo. Am Ende startet es wieder von vorne. Das Kreuz kehrt zur Ergebniskarte zurück.

![Pausierte Bronzezeit mit einem Gefecht an der Brücke](bilder/wiedergabe/de.jpg)

Die [englische Ansicht](bilder/wiedergabe/en.jpg) zeigt den zweiten Platz derselben Partie, noch am Anfang der Aufzeichnung. Beide Browser können gleichzeitig unterschiedliche Zeitpunkte betrachten. Rechtsklick und Spielbefehle bleiben gesperrt. WASD, Q/E, Mausrad, Auswahl und Minikarte funktionieren auch während der Pause. Beim Neuladen landet man beim [Ergebnis](bilder/wiedergabe/result.jpg).

### Ablauf und Grenzen

Erst nach dem Beitritt zu einem beendeten Raum nimmt der Server Wiedergabebefehle an. Jeder aktive Betrachter bekommt einen separaten Worker mit einer Kopie der Ausgangslage und der angenommenen Befehle. Die Wiedergabe prüft die gespeicherten Prüfsummen beim Erreichen der jeweiligen Schritte und den Endzustand beim Erreichen des Endes. Eine Abweichung beendet nur die betroffene Wiedergabe. Die Wiederholung rekonstruiert den historischen Kriegsnebel. Für einen Spieler, der aufgibt, gilt der Beobachterblick erst nach der Aufgabe. Chat, Platzschlüssel und interne Zwischenstände sind kein Bestandteil der Wiedergabepakete.

Der Server erlaubt gleichzeitig acht Wiedergaben. Pro Betrachter bleiben bis zu zwölf Zwischenstände im Abstand von 200 Schritten im Arbeitsspeicher. Ein Sprung vor den ältesten Zwischenstand muss den Verlauf vom Anfang an berechnen. Abspielgeschwindigkeiten sind Sollwerte. Netzwerk und Rechenlast können die Anzeige verzögern. Der Abspieler setzt einen passenden Spielstand auf dem Server voraus. Es gibt noch keinen portablen Dateiexport für den Browser.

### Prüfung

- `node --test tests/playback.test.js` prüft beide Regelprofile über echte WebSockets einschließlich Serverneustart, ungültiger Befehle, schneller Sprünge, beschädigter Prüfpunkte und abweichender Endzustände.
- `node tests/playback.mjs` benötigt eine laufende Flusskarte und Chromium mit Vulkan. Zwei Browserprofile spielen eine kurze Partie bis zur Aufgabe. Der Test vergleicht während der Pause zwei Bilder derselben Ansicht und prüft anschließend, dass die Kamera das Bild bei unverändertem Spielstand bewegen kann.
- Die Bilder oben stammen aus einer isolierten Testkopie des Duells über 1975 Schritte mit zwei freien Testplätzen. Der Test nutzte `PLAYBACK_ROOM` mit dem Namen der Kopie. Ein Sprung ans Ende prüfte die gesamte Aufzeichnung. Danach wechselte der erste Browser zurück zum Start und auf Schritt 650, der zweite blieb auf Schritt null. Für diesen Testfall gelten die Epochen und Startbedingungen des unten dokumentierten Duells.

## Ereignisse aus der Wiederholung

Mit `--timeline` gibt der Prüfer pro erfolgreicher Wiederholung eine JSON-Zeile aus. Das folgende Beispiel liest den Spielstand direkt aus dem laufenden Compose-Container. Nur den Bericht speichern. Die Eingabe enthält private Raumdaten.

```sh
docker compose exec -T earth cat /data/Flusswacht.json | node tools/verify-save.mjs --timeline -
```

Die Zeitpunkte sind ganzzahlige Simulationsschritte seit Partiebeginn bei zehn Schritten pro Sekunde. Plätze und der Sieger zählen ab 1. Ein leeres Feld (`null`) bedeutet, dass das Ereignis im aufgezeichneten Zeitraum nicht beobachtet wurde. Ältere Aufzeichnungen können erst während der Partie beginnen.

| Feld | Erster beobachteter Zustand je Platz |
| --- | --- |
| firstLoad | Ein Bürger trägt eine positive Ladung. |
| firstDelivery | Die Ladung desselben Bürgers fiel auf null. In der Flusssimulation geschieht das bei der Ablieferung. |
| firstBuilding | Ein Gebäude mit neuer Kennung ist fertiggestellt. |
| firstRecruit | Ein neu ausgebildeter Bürger oder Soldat steht auf der Karte. |
| firstResearch | Eine zusätzliche Technologie ist erforscht. |
| firstAdvance | Die Epoche liegt über derjenigen bei Aufzeichnungsbeginn. |
| firstAttackOrder | Der Server hat einen Angriffsbefehl angenommen. Der Zeitpunkt belegt keinen Treffer. |

Der Bericht enthält die Endprüfsumme, die Zahl der gespeicherten Prüfpunkte und Befehle. Er lässt Raumname, Zugangsdaten, Nachrichten und vollständige Spielzustände weg. Der Prüfer lehnt auch doppelte Prüfzeitpunkte, rückwärts laufende Einträge und Befehle jenseits des gespeicherten Schritts ab. Die Prüfung umfasst vorhandene Prüfpunkte. Eine absichtlich entfernte Zwischenprüfung lässt sich damit nicht erkennen.

## Rotierende Sicherungen

Neben der aktuellen Datei hält der Server die drei letzten periodischen Sicherungen unter `<Raum>.json.auto-1` bis `.auto-3`. Die Nummer bezeichnet einen Speicherplatz. Nach Schritt 300 wird bei Schritt 400 wieder Platz 1 verwendet. Zusätzliche Speicherungen beim Verlassen verdrängen diese Kopien nicht. Die Dateigröße wächst mit dem Befehlsprotokoll. Alle vier Dateien enthalten private Raumdaten.

Für die Prüfung einer Sicherung die gewünschte Kopie aus dem Volume lesen. Die folgende Prüfung verändert den laufenden Raum nicht.

```sh
mkdir -p local
docker compose cp earth:/data/Flusswacht.json.auto-1 local/sicherung.json
node tools/verify-save.mjs local/sicherung.json
```

Mehrere lokale Kopien lassen sich gemeinsam mit `node tools/verify-save.mjs local/sicherung-*.json` prüfen. Bei einer fehlerhaften Datei prüft das Werkzeug alle weiteren Kopien und endet mit Fehlerstatus. Eine ungültige JSON-Datei führt zu einer Meldung ohne Auszug aus dem Spielstand.

Der Server verwendet beim Start die Hauptdatei. Bei einem Konflikt zwischen gespeichertem Regelprofil und der Ausgangslage des Befehlsprotokolls bricht der Beitritt mit einer Fehlermeldung ab. Die gespeicherten Regeln haben weiterhin Vorrang vor den Lobby-Einstellungen eines beitretenden Spielers. Es gibt keinen automatischen Rücksprung auf einen älteren Stand.

`node --test tests/saves.test.js tests/save-format.test.js tests/save-battle.test.js tests/server.test.js` prüft unter anderem Rotation, Profilwechsel, den Zufallszustand der Ebene und die alten Bewegungsfassungen. Der Kampftest speichert in beiden Profilen bei Schritt 237 mit laufender Forschung, verwundeten Speerkämpfern und beladenem Boot. Bis Schritt 737 vergleicht er Spielzustand und Sicht nach jedem Schritt mit der durchlaufenden Partie.

Mit `node tools/audit-saves.mjs local/backup-v1` lässt sich die Migration aller Raumdateien und periodischen Sicherungen eines Verzeichnisses vorab prüfen. Das Werkzeug schreibt nur in ein temporäres Verzeichnis, zählt die Ergebnisse ohne Raumnamen und meldet Fehler über den Exitcode. Bei fehlendem Replay oder Schritt 0 prüft es nur die Migration.

Im lokalen Migrationstest ließen sich alle 479 Dateien einschließlich Sicherungen in v2 überführen. Alle 472 Wiederholungen mit Spielverlauf erreichten den erwarteten Endzustand. Sechs Dateien enthielten kein Protokoll und eine stand bei Schritt 0. Bei alten Kornspeichern darf die Simulation beim Bau kein neues Besetzungsfeld ergänzen, damit sich der Prüfwert nicht ändert.

## Abnahme mit dem Rust-Endpunkt

[Zwei vollständige Partien, Serverberichte und drei Kamerahöhen](bench/fluss87/README.md) dokumentieren den Weg von der ersten Rohstofflieferung bis zum Sieg. Die Prüfung umfasst die Wiederanmeldung und eine unabhängige Wiedergabe beider Plätze im zweiten Container.

## Zwei Browser bis zur Eroberung

Am 29.12.2026 lief der Docker-Stand 02f2aba in zwei isolierten Chromium-Profilen mit dem Test aus [duel.mjs](../tests/duel.mjs). Die Testspieler steuerten über dieselbe WebSocket-Schnittstelle wie die Benutzeroberfläche. Nach Tick 409 wurde die zweite Seite neu geladen und belegte wieder denselben Spielplatz.

Beide Seiten errichteten eine weitere Kaserne, sammelten Rohstoffe, bildeten Truppen aus, erforschten die Handaxt und wechselten in die Bronzezeit. Spieler 2 gewann bei Tick 1669. Die erste Seite zeigte Niederlage, die zweite Sieg. In beiden Browsern traten keine gemeldeten Skriptfehler auf.

Die lokale Wiederholung des aus dem Volume kopierten Spielstands reproduzierte alle 17 Prüfpunkte und den Endzustand aus 138 Befehlen. Die Endprüfsumme dieses Laufs lautet `6eed2e24be36352b8fa72cb0c9bc74488bbe526af975d9ce72ba42ed5887808e`. Die Zeitpunkte neu gesendeter Befehle hängen bei einer neuen Browserpartie von der Verbindungs- und Renderlatenz ab. Nur die Wiederholung des konkreten Befehlsprotokolls muss dieselbe Prüfsumme liefern.

## Duell mit Infanterie und Wiederaufnahme

Der Lauf mit 24c78e6 begann im Standardprofil mit zwei Chromium-Clients. Der zweite Client kehrte nach Schritt 403 zurück. Der Testprozess endete bei Schritt 2.314 durch SIGTERM. Die gesicherte Partie reproduzierte bis dahin 225 Befehle und 23 Prüfpunkte. Für die Fortsetzung wurden nur in einer isolierten Kopie beide Testplätze für neue Browserprofile freigegeben. Der Quellraum blieb erhalten. Diese Prüfung umfasst damit zwei getrennte Browsersitzungen.

Der Docker-Server mit 6e65aa0 führte die Kopie ab Schritt 2.314 fort. Nach einem weiteren Seiten-Reload gewann Spieler 2 in Schritt 3.879. Beide Clients zeigten das richtige Ergebnis. Bau, Rohstoffgewinnung, Ausbildung, Forschung, Epochenaufstieg, Bewegung und Angriff waren im Protokoll vertreten. Die Wiederholung aller 297 Befehle bestätigte 39 Prüfpunkte einschließlich Endzustand mit SHA-256 `f2762eb87727c1fd24e54673c8ea7068e5167da7c61c68e37746148a1a09ebea`. Auch die drei Sicherungen bei 3.600, 3.700 und 3.800 Schritten bestanden separat.

## Flusswacht mit Brücke, Forschung und Einheitenverbesserung

Am 29.12.2026 spielten zwei getrennte Chromium-151-Profile auf dem Docker-Stand ae4670b eine Partie mit dem Grundspielprofil. Der Test `tests/duel.mjs` verwendete Lite und zwei über die öffentliche WebSocket-Schnittstelle gesteuerte Testspieler. Die Partie begann in der Kupferzeit und endete in der Bronzezeit. Die maximal erlaubte Epoche blieb bei 14. Es gab keinen Abbruch und keine gemeldeten Browserfehler.

| Ereignis | Simulationsschritt |
| --- | ---: |
| Erste mitgeführte Rohstoffe beider Seiten | 30 |
| Erste Ablieferung beider Seiten | 56 |
| Erste ausgebildete Einheit beider Seiten | 76 |
| Erste neue Technologie beider Seiten | 92 |
| Erstes fertiggestelltes neues Gebäude beider Seiten | 109 |
| Bronzezeit beider Seiten | 382 |
| Neuladen und Wiederbeitritt von Spieler 2, ausgelöst bei | 402 |
| Erster angenommener Angriffsbefehl beider Seiten | 624 |
| Eroberung durch Spieler 1 | 1975 |

[Serverbericht aus der Wiederholung](bench/duell.json) mit 163 Befehlen und 20 geprüften Zuständen. Auch die Sicherungen bei den Schritten 1700, 1800 und 1900 ließen sich jeweils bis zur gespeicherten Prüfsumme nachspielen. Der Wiederbeitritt stammt aus dem Browserprotokoll. Die Simulation speichert keine Verbindungsereignisse. Die Browser meldeten Befehle zum Sammeln, Bauen, Ausbilden, Forschen, Aufwerten, Epochenwechsel, Bewegen und Angreifen.

| Spieler 1 | Spieler 2 |
| --- | --- |
| ![Sieg und intakte Siedlung](bilder/duell/platz-1.jpg) | ![Niederlage und zerstörte Siedlung](bilder/duell/platz-2.jpg) |

Der Lauf bestätigt den Ablauf der Flusskarte. Die Kameramessungen im [Grafikbericht](bench/README.md) erfolgten separat. Ein gleichartig gemessener Vergleich mit der bereitgestellten Gold Edition fehlt.

## Befehlsprotokoll und feste Schritte

Der Server führt alle 100 ms einen Simulationsschritt aus. Neue Clients senden nach `welcome` den eigenen Platz, die lokal unterstützte Regelversion, den zuletzt empfangenen Spielschritt und eine steigende Sequenznummer. Beispiel für den ersten Befehl von Platz 0 im Raum mit Regelversion `river-1` und Ausgangssequenz 0

```json
{"type":"command","player":0,"rules":"river-1","tick":12,"seq":1,"cmd":{"type":"train","kind":"villager","ids":[1]}}
```

Der Server prüft den Platz gegen die Verbindung, die Regeln gegen das eigene Modul und die Sequenz gegen den letzten Wert. Die erste Nummer nach dem Verbinden ist `welcome.lastSeq + 1`. Bis zu 1024 Schritte Abstand zwischen Sequenznummern sind erlaubt. Beim Wiederbeitritt bestimmt die höchste angenommene Nummer des Platzes im gespeicherten Befehlsprotokoll den Startwert. So bleiben auch alte Aufzeichnungen mit zurückgesetzten Zählern lesbar. Ältere Clients müssen beim Wechsel auf dieses Protokoll neu geladen werden.

Der gemeldete Tick darf höchstens 50 Schritte zurückliegen und nie in der Zukunft liegen. Diese Toleranz von nominell fünf Sekunden ist eine Entscheidung für die lokale Flusskarte. Der Server führt gültige Befehle in Empfangsreihenfolge aus und protokolliert den tatsächlichen Ausführungstick. KI-Befehle haben keine Netzwerksequenz. Ein langsamer Client kann Zwischenbilder verpassen. Jeder aktive Raum durchläuft weiterhin alle Simulationsschritte. Ohne Teilnehmer pausiert der Raum.

`node --test tests/server-clock.test.js tests/server.test.js tests/replay.test.js` prüft für beide Regelprofile drei unabhängige Serverstarts mit denselben Aufträgen. Eine virtuelle Uhr taktet den Server einzeln oder in Blöcken zu 10 und 25 Schritten. Der Client setzt das Lesen während der Blöcke aus. Ein Lauf trennt nach Schritt 100 die letzte Verbindung für fünf Sekunden. Verglichen werden die Befehlsfolge, die Prüfsummen bei 100, 200 und 300 und die lokale Wiederholung. Eine Abweichung nennt den ersten betroffenen Prüfpunkt. Die Auflösung beträgt 100 Schritte. Die unterschiedlichen Taktraten sind Testbedingungen, die Spielgeschwindigkeit im Raum bleibt fest.

## Ausgangsmessung mit acht Plätzen

Auf Linux mit cgroup v2 nach dem Compose-Start ausführen.

```sh
MEASURE_ROOMS=1 EARTH_IMAGE=$(docker compose images -q earth) node tests/room-restart.mjs
```

Stand `73b40c8`, Ryzen 7 7800X3D, ein isolierter Container je Profil. Acht lokale WebSocket-Clients in zwei Teams bilden je einen Bürger aus. Der Test zählt alle 800 Zustandsnachrichten der Schritte 1 bis 100 vor dem erzwungenen Stopp. Die Bytezahl umfasst nur die ausgehenden JSON-Nutzdaten. Die Abstände sind Empfangszeiten am Client. CPU-Zeit und Speicher stammen aus der gesamten Container-cgroup einschließlich der Messbefehle.

| Profil | Laufzeit | JSON gesamt | Empfangsabstand p95 / max | CPU-Zeit | Speicher Anfang / Ende |
| --- | ---: | ---: | ---: | ---: | ---: |
| EE | 10,049 s | 14 916 480 B | 101,34 / 104,53 ms | 371 ms | 34,9 / 48,9 MiB |
| AoC | 10,072 s | 14 917 280 B | 101,34 / 103,99 ms | 379 ms | 34,7 / 49,4 MiB |

Pro Platz fallen rund 186 kB je Spielsekunde an. Die Messung erfasst eine kleine Startpartie. Interne Tickdauer, langfristiger Speicherverlauf, Netzwerkverkehr bei großen Armeen, KI und Bildzeiten bleiben in #88 offen.

## Unterbrochener Browserstart

Beim Neuerstellen des Containers mit Docker Compose meldete Chromium 151 nach erfolgreicher HTTP-Gesundheitsprüfung für 39 Anfragen `ERR_NETWORK_CHANGED`. Die erste betraf ein importiertes JavaScript-Modul. Der Client kam nie zum WebSocket. Das ist von einem Grafikverlust oder einer unterbrochenen Partie zu unterscheiden.

Der Startcode in [index.html](../web/index.html) lädt die Anwendung dynamisch. Ein `TypeError` vor Beginn von [main.js](../web/main.js) löst nach einer Sekunde einmalig ein Neuladen aus. Das schließt auch andere frühe Typfehler ein, da der Browser die genaue Netzwerkursache im Skript nicht zuverlässig mitteilt. Ein Eintrag in `history.state` begrenzt die Wiederholung. Scheitert der Import erneut, zeigt der Client eine manuelle Wiederholung an. Ein bereits gestartetes Spiel und der eigene WebGL-Fehlerdialog bleiben davon ausgenommen.

Mit laufendem Docker-Server simuliert `node tests/startup.mjs` einen unterbrochenen Download von view.js und jeweils zwei Unterbrechungen bei main.js und earth_sim.wasm. Der Test prüft die Sprache, die Raumadresse, einen einzigen Beitritt und das Ende des automatischen Neuversuchs. `node tests/context.mjs` prüft separat die Wiederherstellung des Grafikkontexts.

Vier echte Containerwechsel mit `docker compose up -d --force-recreate` in einem isolierten Testprojekt und neuem Browser direkt ab erfolgreichem Abruf von /health erreichten den Online-Status in 1.711, 1.573, 1.627 und 1.574 ms ab Beginn der Navigation. Chromium 151, RTX 5070 Ti, Vulkan, 1280 × 800. Keiner dieser vier Läufe meldete einen erneuten Netzwerkwechsel. Die kontrollierten Abbrüche im Browsertest decken den Fehlerfall ab.
