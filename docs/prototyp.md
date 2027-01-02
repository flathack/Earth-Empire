# Spielanleitung für den bisherigen Prototyp

Stand a41feea. Für die Rust-Umstellung gilt die [neue Roadmap](../ROADMAP.md).

## Flusswacht im Browser

Im Raumdialog lassen sich Grundspiel oder Erweiterung, Start- und Endepoche sowie Startvorräte und ein optionales Weltbevölkerungslimit wählen. [Epochen und Wirtschaft](epochen.md) dokumentiert die 15 Stufen und 27 Wirtschaftstechnologien. Die [Kaserne](infanterie.md) bietet abhängig von der Epoche bis zu 32 verschiedene Truppentypen im Verlauf einer Partie. Die Gebäude behalten noch ihre frühe Bauweise.


```sh
docker compose up -d --build --wait
```

[Lokale Partie öffnen](http://127.0.0.1:8080/) · [Reduzierte Auflösung](http://127.0.0.1:8080/?lite) · [Bisherige Roadmap](https://github.com/flathack/Dawn-to-Orbit/issues/1)

Die erste spielbare Browserfassung verwendet Three.js mit WebGL 2 und einen autoritativen Node-Server mit 10 Simulationsschritten pro Sekunde. Die Engine-Auswahl für die Produktionsfassung ist offen. Der Zugang ist auf den lokalen Rechner begrenzt. Mit `EARTH_PORT=8090 docker compose up -d` lässt sich ein anderer Port wählen.

1. Oben rechts einen Raum wählen. Für den zweiten Spieler dieselbe URL in einem zweiten Browserprofil öffnen. Das erste Profil behält durch einen lokalen Schlüssel seinen Platz. Weitere Tabs desselben Profils übernehmen die Verbindung.
2. Bürger anklicken oder mit der linken Maustaste einen Rahmen ziehen. Rechtsklick auf Bäume, Beeren oder Vorkommen startet die Arbeit. Rechtsklick auf Gelände bewegt Einheiten, auf Feinde erteilt er einen Angriffsbefehl.
3. Im Standardstart in der Kupferzeit mit einem Bürger eine zweite Kaserne auf freiem Land bauen. Im Stadtzentrum die Handaxt erforschen und nach Fertigstellung beider Kasernen für 1.000 Nahrung, 500 Gold und 500 Eisen in die Bronzezeit aufsteigen. Die Kaserne bildet Speerträger aus. Für Bogenschützen mit einem Bürger einen Bogenschießplatz für 225 Holz bauen. Ab der Kupferzeit lassen sich Kornspeicher und in deren Nähe Felder bauen. Nach Fertigstellung übernimmt ein Bürger die Feldarbeit.
4. WASD verschiebt die Kamera, Q/E dreht sie, das Mausrad zoomt. Leertaste wählt das Stadtzentrum. Linksklick auf die Minikarte versetzt die Kamera. Rechtsklick schickt ausgewählte Bürger oder Soldaten zum Ziel. Die [Bewegungsmessungen](bewegung.md) zeigen die Auswirkung von Engstellen. Stadtzentrum, Kaserne oder Bogenschießplatz auswählen und per Rechtsklick im Gelände oder auf der Minikarte einen Sammelpunkt setzen. Bei einem Stadtzentrum lässt sich eine sichtbare Rohstoffquelle anklicken. Neue Bürger beginnen dort automatisch zu arbeiten.
5. Eine [Siedlung](epochen.md#siedlungen-und-besetzung) für 100 Holz bauen. Bürger auswählen, „Besiedeln“ drücken und das Gebäude anklicken. Die Zuweisung ist dauerhaft. Fünf Bürger machen die Siedlung zum Stadtzentrum, insgesamt 15 zur Hauptstadt.
6. Die Partie pausiert beim letzten Verlassen. Der Server speichert alle zehn Sekunden und beim Beenden im Docker-Volume. `docker compose down` behält die Spielstände. Für eine neue Partie einen neuen Raumnamen wählen.

**Gruppenbefehle** · Einheiten auswählen und mit M eine von acht Formationen wählen. Mit der rechten Maustaste am Ziel ansetzen und in Blickrichtung ziehen. Umschalt + Rechtsklick hängt Wegpunkte an. Strg + Rechtsklick auf Gelände lässt die Gruppe unterwegs Gegner in Waffenreichweite angreifen. P hält die Gruppe an. Ein gezielt erteilter Angriff bleibt dabei aktiv. [Steuerung und Messwerte](bewegung.md)

Für 50 Holz und 40 Stein ein Haus im markierten Bereich eines Stadtzentrums oder einer Hauptstadt bauen. Goldene Punkte zeigen die [Moral](moral.md) eigener Einheiten. Gelb bedeutet beim Platzieren, dass das Haus aktuell keinen zusätzlichen Schutz bringt. Die Bevölkerungsgrenze bleibt gleich.

Für [Bau und Reparatur](bauen.md) mit Umschalt weitere Bauplätze vormerken. Eine ausgewählte Baustelle lässt sich mit Entf abbrechen. Für die Reparatur Bürger auswählen und mit der rechten Maustaste auf ein beschädigtes eigenes Gebäude klicken.

Nach Sieg oder Niederlage öffnet **Wiederholung ansehen** die [3D-Wiedergabe](spielserver.md#wiedergabe-im-browser) mit Einzelbildern, Zeitregler und vier Geschwindigkeiten. Jeder Platz sieht seinen damaligen Kartenausschnitt und kann die Kamera frei bewegen.

[Ebene mit Startwert 42 spielen](http://127.0.0.1:8080/?room=Ebene42&mapType=plains&seed=42) · [Kartenwahl, Startwerte und Browserbilder](ebene.md)

[Gelände aufdecken](erkundung.md) zeigt beim Start das Gelände auf beiden Karten mit aktivem Kriegsnebel. Die Option ist standardmäßig ausgeschaltet.

Der Server filtert fremde Einheiten und Ressourcen nach Sichtweite. Gebäude und Ressourcen bleiben auf dem letzten bekannten Stand, bis sie erneut sichtbar sind. Ohne Teamwahl beginnt die Simulation mit dem ersten Spieler. Für ein Duell oben rechts „Neue Partie gegen Computer“ wählen. Für alle Computer einer neuen Partie gilt dieselbe [Schwierigkeit](ki.md). Auf Mittel beginnt die KI ihren ersten Vorstoß ohne vorherigen Feindkontakt nach einer Spielminute, auf Leicht nach 90 und auf Schwer nach 30 Sekunden. Sie [spart für Epochenwechsel](epochenbudget.md), [verteilt Arbeiter nach dem aktuellen Bedarf](arbeitsverteilung.md), baut Siedlungen bei Minen und legt Felder an, wenn die Beeren knapp werden. Freie Plätze in Mehrspielerräumen bleiben unbesetzt. Die Einheiten umgehen Gebäude und passieren die Brücke. Marschierende Gruppen weichen einander aus. Bei Sammelaufträgen können sich Einheiten noch überlagern. Sichtweiten und Kampfwerte sind vorläufig. Die Produktionszeiten sind für dieses Szenario fünfmal schneller. Die Grafik ist eine erste Arbeitsfassung. Keine Originaldateien werden ausgeliefert.

Ab der Kupferzeit können Bürger eine [Universität für Gebäudeforschung](gebaeudeforschung.md) und [Handelsrecht](tribut.md) errichten. Über **Tribut** lassen sich alle fünf Rohstoffe an mehrere Spieler gleichzeitig senden.

### Teamspiel

Oben rechts einen neuen Raum mit zwei bis acht Plätzen anlegen und **Vor dem Start Teams wählen** aktivieren. Den Einladungslink in getrennten Browserprofilen öffnen. Der Gastgeber kann freie Plätze schließen oder mit einer KI besetzen und selbst als Beobachter teilnehmen. Sobald alle Teilnehmer **Bereit** gedrückt haben und zwei gegnerische Seiten besetzt sind, startet der Gastgeber die Partie. Verbündete teilen die Sicht. Die Eingabetaste öffnet den Chat. [Anleitung, Bilder und Prüfungen](teamspiel.md)

### Entwicklung

Mit Node 24, `npm ci`, `npm test` und `npm start` lokal entwickeln. Bei laufendem Server mit `npx playwright install chromium` und `node tests/browser.mjs` die Partie in zwei getrennten Browserprofilen prüfen. Der Test legt einen eigenen Raum und eine Aufnahme unter `build/river.png` an. `python3 tools/village.py --lodge` erzeugt das einzelne Langhaus für den Webclient.

### Weitere Prüfungen

- [Server, Sicherung und Wiederholungsprüfung](spielserver.md)
- [Vergleich der Renderer und Messungen der Startkarte](bench/README.md)
- [Flussufer, Texturen, Sichtprüfung und Leistungswerte](flussufer.md)
- [Bürger und Soldaten im Bildvergleich und Lasttest](figuren.md)
- [Lokale Spielrecherche](recherche/README.md)
- Mit Umschalt und einer Ziffer eine Auswahl speichern. Die Ziffer ruft die Gruppe wieder auf. Siehe [aktuelle Steuerung](steuerung.md). Im Raumdialog wechselt EN oder DE die Sprache und lädt den Client neu.
- `node tests/rally.mjs` prüft Sammelpunkte im Browser einschließlich Beeren, Minikarte und Löschen der Flagge. Die Bedienung folgt dem lokalen Handbuch auf Seite 63. Bei erschöpften Quellen oder belegten Arbeitsplätzen wartet der neue Bürger am Ausgang.
- `node tests/context.mjs` prüft die Wiederherstellung eines verlorenen Grafikkontexts.
- `node tests/duel.mjs` führt eine vollständige Partie in zwei Chromium-Profilen mit Testspielern durch. Der Test läuft in Echtzeit, benötigt Hardwarebeschleunigung unter Linux und hat ein Zeitlimit von acht Minuten. Die Testspieler lesen die WebSocket-Nachrichten ihres eigenen Sitzes und senden Aufträge über das reguläre Protokoll. Die Wiederverbindung erfolgt über einen echten Seiten-Reload. Unter `build/duel` entstehen die Auswertung und beide Endansichten. Für die automatisierte Prüfung der UI-Schaltflächen dient separat `node tests/browser.mjs`.
- Die Browserprüfungen akzeptieren `EARTH_URL` für die Serveradresse und `CHROMIUM_PATH` für einen vorhandenen Chromium-Browser.

## Frühere Godot-Studien


## Flussdorf – 3D-Mustersiedlung

In T3 **Mustersiedlung** wählen. Alternativ nach dem ersten Godot-Import mit `bash tools/godot.sh res://settlement/river.tscn` starten. Ein frischer Checkout braucht einmal `bash tools/godot.sh --headless --import`.

1 zeigt die Übersicht, 2 die Halle und 3 das Ufer. WASD verschiebt die Kamera, die rechte Maustaste dreht sie und das Rad zoomt. F schaltet auf Augenhöhe oder zurück zur Übersicht. H blendet die Hilfe aus. Die freie Kamera besitzt keine Gebäudekollision.

Die Szene ist eine eigenständige Grafikstudie ohne Einheiten oder Gefechtslogik. Sie verwendet prozedurale Materialien. Die GLB-Datei lässt sich mit `python3 tools/village.py` aus dem Quellcode neu erzeugen. Das überschreibt manuelle Änderungen an der GLB. Anschließend den Import wiederholen. Die Geometrie ist nach Materialien zusammengefasst. Für einzeln platzierbare Häuser müssen die Modelle noch getrennt werden.

## Start des Mechaniktests

In T3 „Gefecht starten“, „Godot-Editor“ oder „Tests“ auswählen. Alternativ die project.godot mit Godot 4.8 öffnen und F5 drücken. Unter Linux erkennt das Startskript die lokale Installation im Benutzer-Cache, GODOT als absoluten Pfad oder godot4 bzw. godot im PATH.

```bash
bash tools/godot.sh
bash tools/godot.sh --editor
bash tools/godot.sh --headless --script tests/run.gd
```

## Küstenwacht

Die Halle muss drei Wellen überstehen. Alle drei Siedler sind anfangs ausgewählt. Schicke sie per Rechtsklick zum Stein, wähle anschließend einen einzelnen Siedler per Linksklick und schicke ihn zum Holz. Platziere einen Turm am Weg zur Halle. Der Aufstieg in die Eisenzeit verdoppelt Ertrag und Turmschaden.

- Umschalt + Linksklick erweitert die Auswahl. A wählt alle Siedler aus.
- Rechtsklick auf den Boden bewegt die Gruppe. Esc oder Rechtsklick bricht die Bauvorschau ab.
- Mausrad zoomt, Leertaste pausiert. Neustart setzt das Gefecht zurück.

## Entwicklung

- game/match.gd enthält Wirtschaft, Zeit, Kampf und Siegbedingungen.
- game/world.gd verbindet Eingaben, Kamera, Darstellung und Benutzeroberfläche.
- assets/models.gd stellt austauschbare Testmodelle bereit.
- tests/run.gd prüft unter anderem Kosten, Bauabstände, Epochenwechsel, Eingaben, Sieg und Niederlage.

Die aktuelle Karte hat unbegrenzte Vorkommen, direkte Laufwege ohne Hindernisprüfung und geskriptete Gegner. Freier Städtebau, befehligbare Armeen, weitere Epochen, Kampagne und Mehrspieler sind offen.

[Grafik und nächste Entwicklungsschritte](produktion.md)

[Recherche zu Epochen, Forschung und Einheiten](recherche/README.md)

### Bildrate bei Softwaregrafik

Der optionale URL-Parameter `fps` begrenzt die 3D-Ausgabe, zum Beispiel `/?lite&fps=30`. Ohne Angabe bleibt sie unbegrenzt. Mit `LITE=1` begrenzt der Browser-Funktionstest die 3D-Ausgabe auf ein Bild pro Sekunde. Der Tributtest zeichnet auf dem Software-Renderer nur alle zehn Sekunden ein 3D-Bild pro Client, um die CPU für Eingaben und Netzwerkverkehr freizuhalten. Minikarte, Eingaben und der Simulationstakt laufen unabhängig davon weiter. Diese Läufe eignen sich nicht zur Leistungsbewertung.
