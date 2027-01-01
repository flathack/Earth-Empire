# Flugplätze und Abfangjäger

Ab Epoche XII gefährden [stehende Stinger-Schützen](luftabwehr.md#stinger-im-freispiel) auch heimkehrende Jäger. Im Hangar sind sie vor Flugabwehr sicher.

## Flugplatz bauen

Starte eine neue freie Partie in Epoche X oder später oder entwickle deine Siedlung bis dahin. Wähle einen Bürger und **Flugplatz**. Die Vorschau zeigt, ob Land und Abstand ausreichen. Für die Standardausrichtung klickst du einmal. **Für eine beliebige Richtung drückst du am Standort des Hangars die linke Maustaste, ziehst entlang der gewünschten Bahn und lässt los.** Der Standort bleibt dabei fest. Die Vorschau folgt der Richtung ohne Raster. Bei roter Markierung kannst du vor dem Loslassen weiterdrehen. Esc bricht den Bau ab. Die Grundkosten betragen 425 Holz. Der Flugplatz hat eine Sichtweite von 3 m. Gebäudevorschriften erhöhen seine Lebenspunkte von 11.000 auf 16.500. Die früheren Verbesserungen für Gebäude gelten für diesen Typ in beiden Profilen nicht.

Die [drei Grundrisse mit je zwei Baustilen](modelle/README.md#flugplatz) wechseln ab Epoche XII von Grasbahn und Antenne zu einer befestigten Bahn und einem höheren Turm mit Radarkuppel.

### Kontinentale Startbahn

In neuen freien Partien auf **Kontinental** (2.048 × 2.048 m) belegt die Piste **100 × 8 m** (`aviation: 4`). Sie reicht vom Hangar aus 50 m in beide Richtungen. In der Standardausrichtung verläuft sie parallel zur X-Achse, ihre Mitte liegt 4,26 m südlich vom Baupunkt. Der Versatz dreht sich mit der Bahn. Der Hangar behält seinen Bauradius von 3,2 m. Bürger können die äußeren Bahnabschnitte überqueren.

Vorschau, Fundament und Server verwenden dieselben Maße aus Rust. Auf der langen Bahn prüft der Kern pro Meter fünf überlappende Kreise über die Breite auf geeignetes Gelände. Er prüft zusätzlich Kartenrand und Kollisionen. Ältere Spielstände und Wiederholungen behalten ihre jeweilige Geometrie. Version 1 hat das kurze Rollfeld, Version 2 und 3 haben eine 20 × 1,6 m große Bahn mit 1,06 m Versatz. Neue freie Partien auf kleineren Karten verwenden Version 3.

| Vorschau beim Ziehen | Fertige Anlage |
| --- | --- |
| [![Vorschau](bilder/flugplatz/kontinental-vorschau.jpg)](bilder/flugplatz/kontinental-vorschau.jpg) | [![Flugplatz](bilder/flugplatz/kontinental.jpg)](bilder/flugplatz/kontinental.jpg) |

Der [Browser-Test](../tests/continental-airfield.mjs) lässt zwei AoC-Clients auf demselben Docker-Server spielen. Mit `EARTH_URL=http://127.0.0.1:8081 node tests/continental-airfield.mjs` am jeweiligen Testport starten. Geprüft werden Bau per Maus, gegnerische Sicht, Jägerproduktion und Wiederverbindung. Chromium 151 mit Vulkan auf einer RTX 5070 Ti erreichte bei 1920 × 1080 über 90 Bilder 60,8 FPS und während der parallelen Tests 32,8 FPS. Die Messungen betreffen eine kleine Siedlung.

Die Bahn ist für das Spiel verkürzt. Jäger starten weiterhin vom Basispunkt aus, ohne über die Piste zu rollen. Die Sichtweite bleibt unverändert. Im Bild verdeckt der Kriegsnebel deshalb Teile der fertigen Bahn.

### Beispiel am Fluss

| Vorschau beim Ziehen | Fertige Anlage |
| --- | --- |
| [![Vorschau](bilder/flugplatz/ausrichten.jpg)](bilder/flugplatz/ausrichten.jpg) | [![Gedrehte Bahn](bilder/flugplatz/gedreht.jpg)](bilder/flugplatz/gedreht.jpg) |

Die Vorschau und die fertige, gedrehte Anlage stammen aus demselben AoC-Docker-Test in Chromium 151 bei 1920 × 1080 auf einer RTX 5070 Ti. Während paralleler Testläufe und Builds wurden über 60 Bildintervalle 13 FPS bei der gedrehten Bahn und 9 FPS bei der geraden EE-Bahn gemessen. Der Rechner war stark ausgelastet. Aus diesen Messungen lässt sich der Aufwand der Drehung allein nicht bestimmen.

## Flugbetrieb

Ein [Schloss am Flugplatz](bilder/steuerung/befehle-jaeger.jpg) zeigt, dass der Befehl gerade gesperrt ist. Unter dem Preis steht der Grund, etwa die erforderliche Epoche oder der genaue Fehlbetrag an Gold und Eisen. Bei einem zurückgekehrten Jäger bleibt der Start bis zum Abschluss der Wartung und Betankung gesperrt.

Wähle den fertigen Flugplatz und **Jäger bauen**. Nach der Ausbildung wählst du **Patrouille** und klickst auf ein Ziel an Land oder über Wasser. Mit **Umleiten** änderst du das Ziel. **Rückruf** schickt die Maschine zum Flugplatz. **Staffel aufrüsten** verbessert alle eigenen Jäger. Jede Maschine belegt bereits ab Auftrag einen Bevölkerungsplatz.

Der [Rust-Kern](../crates/earth-sim/src/aviation/matchplay.rs) verwaltet die Staffel je Spieler. Der [Server](../src/flights.js) registriert die fertigen Plätze, wertet Gefechte gleichzeitig aus und gibt nur der eigenen Seite Aufträge und Treibstoffstände aus. Spieler sehen fremde fliegende Maschinen innerhalb ihrer Sicht. Abschüsse geben Bevölkerung frei.

### Wenn der Heimatplatz fällt

Am eigenen Flugplatz beendest du eine laufende Ausbildung oder Staffelaufrüstung mit **Abbrechen**, der belegbaren Taste **K** oder mit Links- bzw. Rechtsklick auf den Fortschrittsbalken. Die Schaltfläche nennt die Erstattung. Du erhältst die bezahlten Mengen Gold und Eisen zurück. Bei einer Ausbildung wird der reservierte Bevölkerungsplatz sofort frei. Das entspricht unserer Regel für reguläre Produktionsaufträge. Die genaue Erstattung am Flugplatz der Gold Edition ist noch nicht vermessen.

Der Befehl `cancelFlight` in Version 1 trägt die Gebäude-ID, den Auftragstyp und den erwarteten Fertigstellungstakt. Der Server vergleicht den Rest mit dem Auftrag im Rust-Kern. Der Client kann keine Erstattung vorgeben. Die Prüfung deckt spätere Ersatzaufträge ab. Zwei gleichartige Aufträge mit identischem Starttakt am gleichen Platz sind anhand dieser Felder nicht unterscheidbar. Alte Spielstände brauchen keine neuen Felder.

Jäger am Boden und laufende Aufträge gehen mit dem Flugplatz verloren. Für jede Maschine in der Luft sucht der Kern einen erreichbaren freien Platz. Im **Nachrichtenverlauf** (Bild auf) erscheint die Nummer des umgeleiteten Jägers. Gibt es keinen Platz, meldet der Verlauf das auch nach einem erneuten Beitritt. Bleibt die Maschine ohne Basis, folgt beim Verlust eine zweite Meldung. Nur der Besitzer erhält diese Hinweise. Beim Wiederbeitritt zeigt der Browser den aktuellen Zustand, frühere Meldungen werden lokal im bisherigen Fenster geführt.

Der [Neustarttest](../tests/flight-restart.mjs) beginnt in EE und AoC in Epoche X mit einem vorbereiteten Spielstand. Die Bahn hat noch einen Trefferpunkt. Jäger #1 steht im Hangar, #2 patrouilliert, ein dritter ist in Ausbildung. Der Gegner schießt mit einem Grabenmörser auf die Bahn. Nach der Zerstörung wird der Server während des Rückflugs beendet. Chromium tritt mit demselben Sitz wieder bei. Der Test vergleicht Flugzeugnummer, Heimatplatz und Treibstoff, prüft die gegnerische Sicht und spielt beide Speicherstände bis zur jeweiligen Endprüfsumme nach.

Im lokalen Lauf am nativen Rust-Server mit Chromium 161 (Lite-Modus) fiel die Bahn in Takt 227 oder 228, abhängig vom Eintreffen des Befehls. In beiden Profilen landete #2 mit Ausweichplatz in Takt 281 bei (−35 / 15). Ohne Ausweichplatz verschwand #2 in Takt 442, einen Takt nach Verbrauch der letzten Treibstoffeinheit. Alle acht Replay-Prüfsummen stimmten. Das sind Messwerte des Projekts. Der Vergleich mit den Gold-Editionen steht aus.

### Langzeitbetrieb ab Flugregel 3

Neue freie Partien mit Flugzeugen verwenden `aviation: 3` oder `aviation: 4`. Der Rust-Kern vergibt pro Spieler fortlaufende Jägernummern. Am Ende des Takts entfernt er nach allen gleichzeitigen Treffern zerstörte Plätze und verlorene Jäger. Er behält die Reihenfolge der übrigen Maschinen und ordnet ihre Heimatplätze neu zu. Start, Umleitung, Rückruf und Treffer beziehen sich weiter auf die ursprüngliche Jägernummer. Ein neu gebauter Flugplatz hat eine eigene Gebäude-ID. Spielstände und Replays mit `aviation: 2` behalten die alte Nummerierung samt belegten Verlustplätzen.

Die Grenze von 524.288 Byte pro WASM-Eingabe gilt weiterhin. Der Server reserviert Platz für neue Aufträge einschließlich künftiger Kontakte und Jägernummern. Der [Langzeittest](../tests/flights.test.js) läuft nach `npm run build:kernel` mit `node --test tests/flights.test.js tests/wing.test.js`. Die folgenden Werte messen die JSON-Nutzdaten eines Simulationsschritts zwischen Node und WASM. Sie enthalten keinen Netzwerkverkehr.

| Versuch | Eingabe in Byte | Ausgabe in Byte |
|---|---:|---:|
| Acht AoC-Staffeln mit je einem Jäger im Hangar, Summe in Welle 1 | 2.710 | 2.494 |
| Dieselbe Messung in Welle 256 und 512 | 2.758 | 2.542 |
| 1.600 aktive EE-Jäger, 1.400 feindliche Kontakte je Staffel, jeweils größter Einzelwert | 96.758 | 34.668 |

Der Nachschubversuch setzt die Vorräte und fertiggestellten Plätze vor jeder Welle. Die Ausbildung läuft jeweils 100 Schritte. Nach 4.096 verlorenen Flugplätzen samt Jägern durchlaufen acht Ersatzmaschinen einen Speicher- und Ladezyklus. Alte Nummern 0 und 511 werden abgelehnt. Nummer 512 startet in jeder Staffel. Die Wiederholung ab dem gespeicherten Zustand erreicht dieselbe Prüfsumme. Der Gefechtstest verwendet eine künstliche Formation mit je 200 Maschinen und prüft Treffer, Schussrichtungen und Rückruf nach Verlust des ersten Jägers. Beide Versuche prüfen die Simulation ohne acht verbundene Browser.

## Referenzen

Das Grundspielhandbuch S. 115–116 beschreibt Flugzeit, Rückflug, Ausweichflugplätze, die Reihenfolge der Landungen und die Reparatur. Bei Zerstörung gehen alle Maschinen im Hangar verloren. Ein Flugplatz fasst 15 Flugzeuge. In der Luft befindliche Jäger suchen bei Verlust der Basis einen erreichbaren Platz. Beim Rückflug sind Angriff und Umleitung gesperrt. Vor dem nächsten Start muss die Maschine repariert und betankt sein.

Die lokalen Tabellen für Bau, Ausbildung, Kampf, Typwechsel und Aufrüstungen ergeben in beiden Profilen ab Epoche X einen Flugplatz für 425 Holz mit 11.000 Lebenspunkten und 140 Bautakten. Jede Maschine kostet je 100 Gold und Eisen und benötigt 100 Takte. Je Aufrüstung sind 120 Takte angesetzt. Die Zeitwerte nutzen wie die anderen Produktionslinien 500 Quellmillisekunden pro Simulationstakt.

| Epoche | Kampf-ID | LP | Angriff | Intervall in Takten | Aufrüstung je Gold und Eisen |
| --- | ---: | ---: | ---: | ---: | ---: |
| X | 72 | 425 | 17 | 1 | – |
| XI | 5 | 502 | 23 | 1 | 60 |
| XI | 77 | 550 | 26 | 1 | 60 |
| XII | 8 | 660 | 236 | 8 | 65 |
| XIII | 210 | 796 | 285 | 8 | 70 |
| XIV | 330 | 941 | 338 | 8 | 75 |

Beide Aufrüstungen in XI sind aufeinanderfolgende Schritte. Der Weltraumjäger der Erweiterung gehört zur Familie 57 und hat eine eigene Entwicklungslinie. Die Schadensmatrix für Angriffsklasse 12 ergibt gegen Flugzeuge 125 %, gegen Bomber 140 % und gegen gewöhnliche Gebäude 0 %. Der gemeinsame Kern rundet halbe Trefferwerte zur geraden Zahl.

## Ablauf und Grenzen

Der Host stellt fertig gebaute Flugplätze mit exakten Weltkoordinaten, Gold und Eisen sowie sichtbare feindliche Kontakte bereit. Eine Ausbildung reserviert einen Stellplatz. Pro Flugplatz läuft ein Auftrag gleichzeitig. Der Kern gibt Treffer an den Host zurück. Im Duell greifen beide Seiten vor der Schadensverteilung an.

Vorläufig gelten ein Start oder eine Landung je Bahn und Takt, Landungen zuerst, bei gleicher Ankunft die frühere Flugzeug-ID zuerst. Der Kern reserviert den direkten Rückweg beim Treibstoffverbrauch. Die Flugzeit einschließlich Rückweg und Wartezeit sowie die Reparatur- und Tankrate kommen aus dem Szenario. Das Freispiel nutzt vorläufig 240 Takte Flugzeit, 20 LP Reparatur und 10 Treibstoffeinheiten pro Takt. Der isolierte Browsertest nutzt 90 Takte Flugzeit. Diese Werte, Warteschlangenzeiten, Kurvenflug, Bewegungsmaßstab, Zielpriorität, Projektilflug und Rundung müssen noch im Original gemessen werden. Derzeit bleiben Jäger am Patrouillenziel stehen und Treffer wirken unmittelbar. Bodenrollen, Absturzanimationen, KI-Flugbefehle, Trägerflugzeuge, Bomber und Hubschrauber folgen separat in #75.

## Bewegliches Flugdeck im isolierten Kern

Die [Einheitenübersicht](recherche/einheiten.md) nennt die Ausbildung eigener Flugzeuge auf Trägern. Für den Versuch in #75 gibt das Szenario die Positionen und die Zahl der Deckplätze vor. Die isolierte WASM-Schnittstelle nimmt `OpenDeckV1` mit Epoche, Position und einem bis 15 Plätzen sowie `MoveDeckV1` mit Basisindex und neuer Position an. Die Obergrenze entspricht vorläufig dem Flugplatz. Die Versuchsstaffel nutzt dessen Jäger, Preise, Reichweiten und Ausbildungszeiten. Trägertypen, Freischaltung, tatsächliche Kapazität, Seefahrt und Rückflugregeln sind noch am Original zu prüfen.

Bei einer Bewegung folgen Maschinen im Hangar und in der Startreihe dem Deck. Wartende Jäger in der Luft müssen die neue Position anfliegen. Landungen haben Vorrang. Ein Bauauftrag reserviert auch bei der Umleitung nach Verlust eines anderen Trägers einen Platz. Beim Untergang gehen Maschinen an Bord verloren. Flugzeuge in der Luft suchen eine erreichbare freie Basis.

[Chromium](../tests/aviation.mjs) hat in EE und AoC bei Epoche XI mit einem Deckplatz nach 99 Schritten das Deck versetzt. Der erste Jäger wurde bei (−14,125 / 1) fertig. Ein zweiter Auftrag wurde abgelehnt. Nach Start, Rückruf und erneuter Verlegung landete er bei (−16,25 / 1,125). Nach dem nächsten Start und dem Verlust des Decks wich er nach (−10 / 5) aus. [Rust-Tests](../crates/earth-sim/src/aviation.rs) prüfen zusätzlich die Landewarteschlange und die letzte freie Reservierung.

Die Befehle gelten ausschließlich für die isolierte Staffel. Der Host gibt die Deckbewegung vor. Die Freispiel-Schnittstelle akzeptiert keine Deckdaten in gespeicherten Flugplätzen. Versionen, Nachrichten und Replays der laufenden Partie bleiben unverändert.

## Prüfen

- Nach `npm ci`, `npm run build:kernel`, `cargo build --locked -p earth-server --bin earth-web` und `npx playwright install chromium` führt `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/flight-restart.mjs` die vier Neustartfälle in privaten Speicherverzeichnissen aus.
- `node --test tests/flights.test.js tests/wing.test.js` prüft Staffelzustände, Abfanggefechte, Umleitung, Verlust des Heimatplatzes und ungültige Speicherstände.
- `EARTH_URL=http://127.0.0.1:8081 node tests/fighters-live.mjs` prüft zwei getrennte Browserprofile, Sichtkontakt, Schüsse, Rückruf und Wiederbeitritt.

- `node --test tests/airfield*.test.js` prüft beide Baustile, die Baufläche auf Fluss-, Ebenen- und Küstenkarten, Sicht, Kosten, Speicherstände und Replays.
- `EARTH_URL=http://127.0.0.1:8081 node tests/airfield.mjs` baut über die deutsche und englische Oberfläche und prüft Position, Holz und Lebenspunkte nach einem Wiederbeitritt.
- Nach `npm run build:kernel` führt `node --test tests/aviation.test.js` beide Profile durch die komplette Jägerfolge.
- `cargo test -p earth-sim aviation` prüft unter anderem die letzte freie Reservierung, Ankunftsreihenfolge und Verlust der Basis.
- `node tools/check-aviation.mjs` benötigt die lokalen Tabellen in `local/recherche`. Der Prüfer vergleicht pro Profil sechs Jäger, fünf Aufrüstungen und alle Ziel- und Angriffsklassen der jeweiligen Matrix.
- `EARTH_URL=http://127.0.0.1:8081 node tests/aviation.mjs` lädt den ausgelieferten Kern in Chromium. Zwei Staffeln starten, fangen einander ab und kämpfen. Nach Verlust des Heimatplatzes landet der überlebende Jäger auf einem zweiten Flugplatz.

## Browserprobe auf nasa-cachy

| Epoche X · EE | Epoche XV · AoC |
| --- | --- |
| [![Flugplatz am Fluss](bilder/flugplatz/grasbahn.jpg)](bilder/flugplatz/grasbahn.jpg) | [![Flugplatz mit Radarkuppel](bilder/flugplatz/radarkuppel.jpg)](bilder/flugplatz/radarkuppel.jpg) |

Die beiden älteren Aufnahmen mit der geraden Bahn stammen aus Chromium 151 mit ANGLE/Vulkan auf einer RTX 5070 Ti bei 1920 × 1080. Die Messung im lokalen Browser ergab je 60 FPS über 60 Bildintervalle mit vier Bürgern und einem Flugplatz. Daraus lässt sich keine Bildrate für große Schlachten ableiten.
