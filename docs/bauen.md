# Bau und Reparatur in Flusswacht

**Freie Platzierung** · Gebäude rasten nicht auf einem Raster ein. Der Klick legt die Position auf dem Gelände fest. Auch mit Umschalt gesetzte Folgeaufträge, Spielstände und Wiederholungen behalten die exakten Koordinaten. Abstände, Kartenrand, Flussufer und die Reichweite des Kornspeichers für Felder gelten weiterhin. Diese Regel weicht bewusst von der Spielreferenz ab.

Mit einem oder mehreren Bürgern ein Gebäude auswählen. Die Vorschau zeigt einen voraussichtlich freien Platz grün und einen belegten Platz oder fehlende Rohstoffe rot. Sie berücksichtigt nur den eigenen Sichtstand. Der Server prüft den Ort und die Ausweichplätze der Einheiten beim Auftrag erneut.

- **Linksklick** erteilt den Auftrag. Ein neuer Bau ohne Umschalttaste hat Vorrang. Anschließend kehren die Bürger zum vorherigen Bau zurück.
- **Komma und Punkt** drehen die Vorschau um 15° nach links oder rechts. Bei Folgeaufträgen mit Umschalt bleibt die Ausrichtung erhalten. Ufergebäude richten sich am Wasser aus. Bei Mauerlinien und gezogenen Startbahnen bestimmt die Zugrichtung die Ausrichtung.
- **Umschalt und Linksklick** fügt einen Standort hinten an und lässt die Vorschau aktiv. Esc oder Rechtsklick beendet die Platzierung.
- **Rechtsklick mit Bürgern** auf eine eigene Baustelle nimmt den Bau wieder auf. Bei einem beschädigten fertigen Gebäude beginnt die Reparatur.
- **Bau abbrechen** oder **Entf** entfernt die ausgewählte eigene Baustelle. Die Anzeige nennt die Rückzahlung beim letzten empfangenen Simulationsschritt. Bei weiterlaufender Arbeit kann der Betrag bis zum Eintreffen des Befehls sinken.
- **Abreißen** entfernt eine einzelne fertige eigene Universität, ein Hospital oder einen Tempel. Dazu muss die Warteschlange leer sein. Mit **Behalten** lässt sich die Auswahl zurücknehmen. Erst **Ohne Erstattung abreißen** sendet den Befehl. Die Entf-Taste bleibt Baustellen vorbehalten.

Der Abriss ist eine Szenarioregel für Partien mit `faith: 1` oder `faith: 2`. Der Server prüft Besitzer und Gebäudetyp beim Eingang des Befehls. Eine inzwischen begonnene Forschung oder Ausbildung verhindert den Abriss. Abgeschlossene Forschung bleibt erhalten, die Wirkung des Gebäudes am Standort endet sofort. Für die Kostenregel fehlt ein Vergleich mit dem Original.

Mit [Bauzeit- und Kostenboni](zivilisationen.md#bauzeit-und-baukosten) zeigt das Baumenü die reduzierten Werte. Bei einem Abbruch erhältst du für jeden Rohstoff den ungenutzten Anteil des bezahlten Preises abgerundet zurück. Noch nicht begonnene Aufträge erstatten den gesamten bezahlten Betrag. Reparaturvorschau und Materialverbrauch berücksichtigen denselben Rabatt.

## Befestigungen

Wähle Bürger und öffne **Befestigungen** in der Bauleiste. Ein Klick setzt ein einzelnes Mauerstück, ein Tor oder einen Wachturm. Für eine gerade Mauer die linke Maustaste am Anfang halten und am Ende loslassen. Die Vorschau zeigt alle Stücke. Die Kosten der Mauer gelten pro Stück. Umschalt hängt den Auftrag an die vorhandene Bauliste an.

| Bauwerk | Ab Epoche | Preis | Grund-TP | Arbeitsschritte |
| --- | --- | --- | ---: | ---: |
| Mauerstück | III | 15 Stein | 450 | 35 |
| Tor | III | 60 Stein, 30 Holz | 750 | 90 |
| Wachturm | I | 100 Stein, 75 Holz | 900 | 140 |

Beide Endpunkte eines Mauerzugs bleiben frei. Bei 1 bis 48 Metern verteilt der [Rust-Kern](../crates/earth-sim/src/forts.rs) zwei bis 25 Stücke gleichmäßig. Ein besetzter Standort, mangelnde Rohstoffe oder ein unzulässiger Endpunkt verhindern den gesamten Auftrag. Danach lässt sich jedes Fundament einzeln abbrechen. Für ein Tor zwischen zwei Mauerzügen erst das Tor setzen und die beiden Züge mit jeweils etwa 2,3 Metern Abstand vom Tormittelpunkt beginnen.

Fertige Tore lassen eigene und gegenseitig verbündete Fußtruppen passieren. Feinde müssen den Weg außen herum nehmen oder eine Bresche schlagen. Der Turm fügt der nächsten feindlichen Fußtruppe im Umkreis von neun Metern alle zehn Schritte 12 Schadenspunkte zu. Bei gleicher Entfernung entscheidet die kleinere Objektkennung. Das [Ischtar-Tor](wunder-effekte.md) erhöht die maximalen Trefferpunkte fertiger Befestigungen um 50 Prozent, im Turniermodus um 100 Prozent. Der Verlust der letzten Kopie hebt die Verstärkung wieder auf.

### Durchfahrt und Größenvergleich

Im [alten Tor](bilder/befestigungen/massstab-alt.jpg) ragte der Reiter in den Schlussstein. Die [erste Korrektur](bilder/befestigungen/massstab-neu.jpg) schuf in der Mitte 4,72 m Platz. Die Figuren auf Pferd, Streitwagen und Elefant waren dabei noch um 4, 6 und 16 Prozent verkleinert. Jetzt behalten sie den Maßstab der Fußtruppen beim Aufsteigen. Der Torbogen beginnt bei 4,04 m und erreicht in der Mitte rund 4,97 m. Zwischen den Sockeln bleiben 1,79 m frei. Mauerhöhe (3,44 m), Turmzinnen (5,63 m) und Bauflächen bleiben unverändert.

| Vergleich mit vier Bürgern | Vorher | Jetzt |
| --- | --- | --- |
| Kriegselefant mit Lanze | [Aufrechte Lanze](bilder/befestigungen/war-elephant-alt.jpg) | [Flach getragene Lanze](bilder/befestigungen/war-elephant-neu.jpg) |
| Elefantenbogenschütze | [Verkleinerter Schütze](bilder/befestigungen/elephant-archer-alt.jpg) | [Volle Größe](bilder/befestigungen/elephant-archer-neu.jpg) |

Der [Durchfahrtstest](../tests/fort-epochs.test.js) vermisst alle 13 berittenen Einheitentypen in jeweils 36 Posen über drei Detailstufen. Er prüft für vier Baustile von beiden Seiten die Mitte und beide Außenkanten mit acht Zentimetern Reserve für die drei Bogenschützen und sechs Zentimetern für die zehn weiteren Typen. Das gilt für die mittige Durchfahrt auf ebenem Grund. Bei seitlich versetztem Anmarsch können Figuren weiterhin die Pfeiler streifen. Der Lanzenstoß behält seinen bisherigen Endwinkel. Kampfwerte, Wegfindung und Spielstände bleiben unverändert.

Mit gesetzter `EARTH_URL` nach dem Serverstart `SCALE_RIDERS=war-elephant node tests/settlement-scale.mjs` und entsprechend `SCALE_RIDERS=elephant-archer` ausführen. Chromium 161 mit Vulkan auf der RTX 5070 Ti und Ryzen 7 7800X3D bei 1920 × 1080 erreichte über je 60 Bildintervalle in der [Übersicht](bilder/befestigungen/reiter-uebersicht.jpg) 59–60 FPS und in der Nahansicht 60–61 FPS bei parallelen Tests. Die Lebensbalken liegen auf Elefanten bei 4,75 m, bei Lanzenreitern zu Pferd bei 4,35 m und sonst bei 3,50 m. Der Modelltest prüft mindestens 25 cm Abstand zur höchsten sichtbaren Stelle auf ebenem Grund.

Der [Kampftest mit zwei Browsern](../tests/mounted-combat.mjs) prüfte die berittenen Bogenschützen in beiden Profilen in IV und VI. Beide Clients meldeten dieselben Treffer im Abstand von vier Ticks. Die Messung im ersten Client ergab 54 und 50 FPS für EE sowie jeweils 60 FPS für AoC bei parallelen Tests.

### Rammböcke und Belagerungstürme

Die Bedienmannschaften der beiden Rammböcke ([ram-crew.js](../web/ram-crew.js)) waren zuvor mit 1,52 m bzw. 1,54 m rund 15 % kleiner als stehende Bürger und Soldaten. Mit Faktor 1,15 erreichen die Figuren jetzt 1,75 m (Rammbock) und 1,78 m (Schwerer Rammbock mit Helm) bei gleicher Griffposition an den Seitenholmen und freiem Abstand zu den Radnaben (> 0,81 m). Die Lebensbalken liegen bei 2,35 m bzw. 2,65 m.

Beide Belagerungstürme ([siege-tower-model.js](../web/siege-tower-model.js)) sind auf die 3,44 m hohen Mauern und stehende Soldaten abgestimmt:

| Modell | Plattformhöhe | Unterdeck-Kopfhöhe | Galerie-Kopfhöhe | Leiter (10 Sprossen) | Brückenspitze (abgesenkt) | Gesamthöhe | Lebensbalken |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Belagerungsturm | 3,66 m | 2,89 m | 2,08 m | 27,5 cm Steigung | 3,48 m | 5,79 m | 6,15 m |
| Schwerer Belagerungsturm | 3,82 m | 3,05 m | 2,08 m | 29,0 cm Steigung | 3,48 m | 6,33 m | 6,75 m |

Zuvor landete die Zugbrücke bei 1,68 m mitten vor der Mauer und beide Geschosse boten nur rund 1,35 m Kopffreiheit. Die 1,68 m lange Brücke senkt sich jetzt sauber über die 3,44 m hohen Mauerzinnen (6,1° bzw. 11,7° Gefälle). Brüstungshöhe 1,04 bis 1,28 m, Seilrollen bei 1,98 m über dem Deck. Standfläche, Auswahlring (`1,43 m`), Wegfindung und Spielstände bleiben unverändert.

| Vergleich mit vier Bürgern an der Mauer | Vorher | Jetzt |
| --- | --- | --- |
| Nahansicht | [Kleine Mannschaft und niedrige Türme](bilder/befestigungen/belagerung-alt.jpg) | [Erwachsene Mannschaft und Mauerhöhe](bilder/befestigungen/belagerung-neu.jpg) |
| Strategieansicht | – | [Übersicht mit Lebensbalken](bilder/befestigungen/belagerung-uebersicht.jpg) |

Reproduzierbar nach dem Serverstart über `GPU=1 EARTH_URL=http://127.0.0.1:8081 SCALE_SIEGE=1 node tests/settlement-scale.mjs` sowie `node --test tests/ram-crew.test.js tests/ram-model.test.js tests/siege-tower-model.test.js`. Am 31.12.2026 erreichte Chromium 161.0.8219.4 (Vulkan, GeForce RTX 4090, Ryzen 9 9900X3D) bei 1920 × 1080 über je 60 Bildintervalle 61 FPS in der Übersicht und 60 FPS in der Nahansicht. Vier Katalogbilder in [docs/modelle/live](modelle/README.md) wurden aktualisiert.

### Freie Maueranschlüsse

Torbögen, Mauerköpfe und Steinlagen folgen der Richtung des Mauerzugs. Die Achse ergibt sich zuerst aus benachbarten Mauerstücken. Steht ein einzelnes Stück direkt an einem eigenen Tor oder Turm, kann es auch nach einem Wiederbeitritt dessen Richtung aus den beiden Mittelpunkten bestimmen. Ohne Nachbarn bleibt die letzte bekannte Richtung im laufenden Client erhalten. Sie wird nicht gespeichert.

[Rust](../crates/earth-sim/src/forts/joint.rs) berechnet die Naht zu jedem Nachbarn in lokalen Metern. Zwei Mauerstücke treffen sich auf halber Strecke. Am Tor endet die Mauer 1,36 m und am Turm 0,88 m vor der jeweiligen Mitte. Das sind Maße der aktuellen Modelle. Steinlagen, Holzbalken und Metallbeschläge werden gemeinsam angepasst. Auswahlring, Bauplatz und Kollisionsfläche bleiben unverändert. Eigene und verbündete Einheiten passieren das Tor, Feinde umgehen es.

Der [Browsertest](../tests/fort-epochs-live.mjs) wechselt in beiden Profilen von Epoche III nach XII. Er prüft die Vorschau, die Auswahl und einen schrägen Toranschluss mit 1,65 m Abstand. Bei der Zerstörung behalten die Trümmer die letzte sichtbare Achse. Die [Geometrietests](../tests/fort-orientation.test.js) prüfen zusätzlich die halbfertige Mauer, verschiedene Epochen, den Verlust eines Nachbarn und unveränderte Auswahlringe.

[Zwei Clients](../tests/forts.mjs) haben den schrägen Umbau und Wiederbeitritt in Docker Compose mit Chromium 151 bei 1280 × 800 auf der RTX 5070 Ti geprüft. Gemessen wurden 60 Bildcallbacks direkt nach dem Neuladen. Das ist eine kurze Stichprobe bei kleiner Siedlung.

| Profil | Ansicht nach dem Umbau | Bildcallbacks pro Sekunde |
| --- | --- | ---: |
| EE | [Nahansicht](bilder/befestigungen/EE-near.jpg) · [Übersicht](bilder/befestigungen/EE-strategic.jpg) | 59,0 |
| AoC | [Nahansicht](bilder/befestigungen/AoC-near.jpg) · [Übersicht](bilder/befestigungen/AoC-strategic.jpg) | 60,0 |

### Bildrate in beiden Zoomstufen

Am lokalen Rust-Server auf Stand `6ac9cae` liefen zwei Chromium-161.0.8219.4-Clients pro Profil mit Vulkan, 1280 × 800, Ryzen 9 9900X3D und RTX 4090. Auf dem ersten Platz zählte der Test nach dem kostenlosen Torumbau die abgeschlossenen Renderaufrufe über `earth-render`. Bei beiden Profilen ergaben sich in Nahansicht und Übersicht jeweils 120 Bilder in rund zwei Sekunden (60,0 FPS). Der zweite Client sah keine fremden Befestigungen. Nach dem Wiederbeitritt stimmten Kennungen und Koordinaten weiterhin überein.

Zum Wiederholen die beiden Profilaufrufe unten mit `GPU=1` ohne `LITE` ausführen. Die Aufnahmen stehen unter `build/forts/`. Im Vergleich zu den vier Docker-Bildern oben bleiben Torbogen und Mauerverlauf erkennbar. Bürgergröße, Vegetation und Dachdarstellung unterscheiden sich. Der Turm verdeckt in der Nahansicht weiterhin einen Teil der Mauer. Die kurzen Stichproben erfassen weder die Ausgabe am Monitor noch lange Mauerzüge. Ein aktueller Docker-Lauf und die Materialabnahme bleiben offen.

### Mauer in ein Tor umwandeln

Ziehe einen geraden Mauerzug von mehr als sechs Metern und warte, bis mindestens fünf benachbarte Stücke fertig sind. Wähle ein Stück mit zwei gleichmäßig verteilten Nachbarn auf jeder Seite und klicke **In Tor umwandeln · kostenlos**. Halte den Durchgang frei. Solange eine Einheit, ein anderes Hindernis oder das Gelände den größeren Torbogen blockiert, bleibt der Umbau gesperrt. Der direkte Bau eines separaten Tors bleibt kostenpflichtig.

Zeige mit der Maus auf die gesperrte Schaltfläche. Die Hilfe nennt zuerst einen ungeeigneten Standort oder eine unvollständige Reihe. Ist die Reihe vollständig, haben feste Hindernisse Vorrang vor Einheiten im Durchgang. Auch eigene Bürger müssen vor dem Umbau ausweichen. Die Bauvorschau berücksichtigt nur bekannte Objekte. Erkennt der Server ein verdecktes Hindernis, lehnt er den Umbau ohne Angaben zum Hindernis ab.

Der [Rust-Kern](../crates/earth-sim/src/forts/gate.rs) prüft in den Revisionen 3 und 4 die Positionen relativ zum gewählten Mittelstück. Bei 1,5 bis 2 m Abstand sind auf jeder Seite genau ein unmittelbarer Nachbar und ein weiteres Stück in doppelter Entfernung erforderlich. Nur die beiden inneren Stücke dürfen sich mit dem neuen Tor überschneiden. Der [Test der Standortprüfung](../tests/gate-site.test.js) trennt Sicht des Spielers und Serverzustand. Ein lokaler Vergleich mit `a7258d4` ergab bei 16.000 Fällen auf Fluss, Ebene und sechs generierten Karten dieselben 1.192 Freigaben. Der Vergleich prüft die bisherigen Projektregeln.

Der [Zwei-Client-Test](../tests/forts.mjs) prüft den gesperrten Umbau am Ende des Zugs und den Wechsel zur freigegebenen Mitte. Die Hinweise sind auf [Deutsch](bilder/befestigungen/torhilfe-de.jpg) und [Englisch](bilder/befestigungen/torhilfe-en.jpg) sichtbar. Bei parallelen Docker-Partien mit insgesamt vier Chromium-151-Clients auf der RTX 5070 Ti bei 1280 × 800 lagen die kurzen Messungen nach dem Wiederbeitritt bei 53,7 (EE) und 54,5 (AoC) Bildcallbacks pro Sekunde.

![Einzeltor links und umgebaute Mauer rechts](bilder/befestigungen/umbau.jpg)

Die vier flankierenden Stücke bleiben erhalten. Nur die Mitte wechselt Typ und maximale Trefferpunkte. Rust berechnet die neuen Trefferpunkte aus dem bisherigen Anteil und rundet auf den nächsten ganzen Punkt auf. Eine Mauer mit 101 von 450 TP ergibt ein Tor mit 169 von 750 TP. Der Ischtar-Bonus wird auf den neuen Grundwert übertragen. Die Torachse folgt dem Mauerzug. Die Mitte behält ihre genaue Position und Kennung, auch bei schrägen Mauern. Der Umbau benötigt keinen Bürger und erfolgt im Projekt sofort. Die Referenzdauer ist noch ungeklärt.

### Automatisches Turmfeuer

Jeder schussbereite Wachturm wertet die aktuellen Positionen der Bürger, Soldaten, Priester und Propheten aus. Dazu gehören auch berittene Soldaten. Die Haltung des Turmbesitzers bestimmt, welche anderen Plätze als Gegner gelten. [Rust](../crates/earth-sim/src/forts/targeting.rs) prüft den kreisförmigen Wirkungsbereich und wählt den nächsten lebenden Gegner. Bei gleicher Entfernung gewinnt die kleinere Kennung. Schaden und Nachladezeit folgen der gespeicherten Befestigungsrevision und der erforschten Stufe.

Der [Server](../src/forts.js) verwirft vorab Kontakte außerhalb des umschließenden Quadrats. Er übergibt die Entfernungen wie bisher mit der Rundung von `Math.hypot` und setzt das Ergebnis sofort um. Ein nachfolgender Turm kann so auf ein anderes Ziel wechseln, wenn der erste Turm den nächsten Gegner bereits ausgeschaltet hat. Bei fehlendem Ziel beginnt keine Nachladezeit.

[Simulationstests](../tests/tower-fire.test.js) prüfen die vier Revisionen, alle Forschungsstufen beider Profile, einseitige Bündnisse, exakte Reichweitengrenzen und die Reihenfolge zweier Türme im Replay. Der [Browserlauf](../tests/tower-fire.mjs) baut in der Kupferzeit einen Turm bei x = −5,125 und z = 6,125. Die zweite Seite sieht ihn zunächst nicht. Sobald ihr Soldat über die Brücke in Reichweite läuft, stimmen die drei Schüsse mit je zwölf verlorenen TP im Abstand von zehn Takten überein.

Der [Lasttest](../tools/bench-towers.mjs) misst einen vollständigen Simulationstakt mit acht Plätzen, 2.048 ruhenden Soldaten und gleichzeitig schussbereiten Türmen. Diese Anordnung dient der Messung und umgeht die regulären Bau- und Bevölkerungslimits. Nach `npm run build:kernel` mit `node tools/bench-towers.mjs` starten. Verglichen wurde mit demselben Skript auf `8c02564` unter Node 26.8.1 auf einem Ryzen 7 7800X3D. Pro Fall fünf Aufwärmrunden und 20 Messungen in Millisekunden, ohne Grafik oder Netzwerk.

| Profil | Türme | Vorher p50 / p95 | Nachher p50 / p95 |
| --- | ---: | ---: | ---: |
| EE | 1 | 1,09 / 1,40 | 0,45 / 0,96 |
| EE | 32 | 4,26 / 6,24 | 1,21 / 2,35 |
| EE | 128 | 14,77 / 20,95 | 3,85 / 7,27 |
| AoC | 1 | 0,84 / 1,03 | 0,44 / 0,54 |
| AoC | 32 | 4,03 / 4,75 | 1,22 / 1,28 |
| AoC | 128 | 14,48 / 16,13 | 3,88 / 4,09 |

Die vollständigen Spielzustände ergaben in allen sechs Fällen vor und nach dem Port dieselben Prüfsummen. Die Zeitwerte sind Stichproben auf diesem Rechner. Die Suche durchläuft weiterhin einmal je schussbereitem Turm die Objektliste.

### Befestigungen modernisieren

Wähle ab der Kupferzeit ein fertiges Stadtzentrum oder eine Hauptstadt und kaufe **Turmbau I** für 50 Stein. Nach neun Spielsekunden steigen die Trefferpunkte eines unbeschädigten Turms von 900 auf 1.305 und der Schaden pro Schuss von 12 auf 17. Ab der Bronzezeit kostet **Befestigungen II** 100 Stein. Damit steigen auch die Trefferpunkte von Mauern und Toren. Die Reichweite des Turms wächst von neun auf zehn Meter.

![Stadtzentrum mit freigeschalteter zweiter Stufe nach dem Wiederbeitritt](bilder/befestigungen/forschung.jpg)

In neuen regulären Partien sind die [sechs Stufen des Grundspiels und die siebte AoC-Stufe](recherche/befestigungen.md#modernisierung) einzeln zu kaufen, auch bei später Startzeit. Der Abbruch erstattet den Steinpreis. Fertige Bauwerke, laufende Baustellen und neue Fundamente profitieren vom Abschluss. Beschädigungen bleiben anteilig erhalten. Ein aktiver Ischtar-Bonus wird auf den neuen Grundwert angewandt. Die Stufen verändern weder die Position noch die Ausrichtung der Gebäude.

### Regeln und Versionierung

Die Regeln liegen versioniert im [Rust-Kern](../crates/earth-sim/src/forts.rs). Revision 1 entspricht der ersten Fassung aus #176 und bleibt für bestehende Spielstände und Wiederholungen erhalten. Neue reguläre Partien verwenden die Speicherkomponente `forts: 4` und den Befehl `wallLine` in Version 4. Ab Revision 3 gibt es `openGate`, ab Revision 4 die Modernisierung. Der Server prüft Geometrie, Besitz und Platz mit dem aktuellen Spielstand.

- Beim Laden, bei der Prüfung des Replay-Starts und beim Umbau prüft `FortState` in Rust die Epoche, Bauzeit, Restarbeit, Trefferpunkte und den Ischtar-Grundwert. Der Server verwirft ungültige Zahlen vor der Übergabe an WebAssembly, damit etwa übergroße Werte nicht auf 32 Bit gekürzt werden.
- Preise, Arbeitsschritte und Grund-TP je Bauwerk stammen aus der versionierten Tabelle.
- Erstattung, Turmreichweite, Schaden, Zielauswahl, Nachladezeit, Sicht und die Ischtar-Skalierung werden mit derselben Revision abgefragt.
- Die Universität erhöht in allen vier Revisionen die Sicht von Befestigungen, aber nicht ihre Trefferpunkte.
- Spielstände mit `forts: 1`, `forts: 2` oder `forts: 3` werden weiter gelesen und mit ihren alten Werten geprüft. Ältere Spielstände ohne das Feld bleiben ohne Befestigungsbau lesbar. Eine unbekannte Revision wird abgelehnt.
- Die Projektkennungen 65537 (Mauer), 65538 (Turm) und 65539 (Tor) mit Familie 3 sind von den Editionsfamilien getrennt und zentral im Kern abgelegt.

[Simulationstests](../tests/forts.test.js) prüfen beide Profile, alte Spielstände mit Revision 1, Revision 2, Kosten, Erstattung, Abbruch, Sicht, gerades und schräges Tor, Wegfindung, Zerstörung, Turmzielauswahl, Ischtar mit allen vier Revisionen und den unveränderten Speicher- und Wiederholungsablauf. [Ausrichtungstests](../tests/fort-orientation.test.js) prüfen gerade und schräge Mauerzüge, Tore und Türme an Mauerzügen, den Verlust von Nachbarn sowie die Geometrieachsen der Modelle.

### Messung und Grenzen

Die [Recherche zu Befestigungen](recherche/befestigungen.md) fasst öffentliche Angaben zu Mauer, Tor und Turm zusammen. Dort sind auch die kostenlose Mauer→Tor-Umwandlung aus mindestens fünf geraden Mauerstücken und die getrennte Modernisierungsreihe ab Epoche III beschrieben. Der [lokale Abgleich](../tools/fort-audit.py) bestätigt die Zuordnung der Tore zu Mauern ohne Rohstoffkosten. Die Projektwerte für unabhängige Bauwerke bleiben vorläufig. Kontrollierte Vergleichspartien fehlen noch. Die drei Modelle und Symbole sind eigene Entwürfe. Die Wegfindung verwendet kreisförmige Hindernisse.

```sh
npm run build:kernel
node --test tests/forts.test.js tests/fort-orientation.test.js
docker compose up -d --build --wait
node tests/fort-research.mjs
PROFILE=EE node tests/forts.mjs
PROFILE=AoC node tests/forts.mjs
```

Am 29.12.2026 liefen beide Profile mit je zwei Chromium-Clients gegen den nativen Rust-Server `earth-web` unter Linux mit Vulkan auf einem Ryzen 9 9900X3D und einer RTX 4090 bei 1280 × 800. Über 60 Bildintervalle nach dem Neuladen ergaben sich 60,0 FPS in EE und 59,0 FPS in AoC. Der Vergleich der deutschen und englischen Screenshots zeigte die vier Mauerstücke, das Tor und den Wachturm an denselben Positionen. Der Gegner sah außerhalb seiner Sichtweite keine Befestigungen. Die Messung gilt nur für diese kleine Szene.

Ein zweiter Durchlauf mit Docker Compose, zwei Chromium-Clients pro Profil, Ryzen 7 7800X3D, RTX 5070 Ti und 1280 × 800 bestätigte [freie Vorschau](bilder/befestigungen/vorschau.jpg), [fertigen Bau](bilder/befestigungen/gebaut.jpg), Sichtschutz und Wiederverbindung. Nach dem Neuladen liefen 55,4 (EE) und 60,0 (AoC) Browser-Bildcallbacks pro Sekunde. Das misst die Taktung von `requestAnimationFrame`, keine Spielbildrate unter Last. Beide Läufe zeigen Revision 1. Die Aufnahmen in `tests/forts.mjs` erfassen inzwischen zusätzlich Nahaufnahme und strategische Ansicht als `build/forts/<PROFIL>-near.jpg` und `build/forts/<PROFIL>-strategic.jpg`.

Revision 4 wurde mit Chromium 151 und Docker auf der RTX 5070 Ti bei 1280 × 800 geprüft. In beiden Profilen gelangen Kauf, Wiederbeitritt, Torumbau und die Sichttrennung mit zwei Clients. Die beiden Torläufe erreichten 60 Browser-Bildcallbacks pro Sekunde. Der separate Neustarttest unterbricht die erste Forschung am nativen Server und prüft Restzeit, Steinbestand und Replay.

Für Revision 3 prüfte `tests/forts.mjs` mit zwei Chromium-151-Clients je Profil in Docker einen schrägen Zug aus fünf Stücken, Umbau, erhaltene Koordinaten, unveränderte Holz- und Steinvorräte, verdeckte Gegnersicht und Wiederbeitritt. Bei 1280 × 800 auf der RTX 5070 Ti wurden nach dem Neuladen 60,0 (EE) und 56,2 (AoC) Browser-Bildcallbacks pro Sekunde gemessen. Das ist keine Messung der 3D-Bildrate.

### Material und Durchgang

![Freier Torbogen und Wachtürme am Fluss](bilder/befestigungen/torbogen.jpg)

Die [Nahaufnahme](bilder/befestigungen/nah.jpg) zeigt abgeschrägte Steinkanten, versetzte Fugen, Schießscharten und gewölbte Stoffbahnen. Die Steinflächen teilen sich pro Bauwerkstyp dieselbe Geometrie über alle Teamfarben. Der Rust-Kern erzeugt beim ersten Einsatz drei kachelbare Texturen mit je 256 × 256 Pixeln für Farbe, Normalen und kombinierte Umgebungsverdeckung und Rauheit. Eine Mauer braucht einen Zeichenaufruf, Tor und Turm je zwei pro Hauptdurchlauf. Die Fahnen erscheinen ab 95 Prozent Baufortschritt. Nur die sichtbare Steinlage passt sich an benachbarte Mauerstücke und nahe Pfeiler an. Die Auswahl und die gespeicherten Positionen bleiben unverändert.

Für #183 liefen EE und AoC in Docker mit je zwei Chromium-151-Clients bei 1280 × 800. Nach dem Wiederbeitritt stimmten Positionen und Gegnersicht. Eine separate Testaufstellung bei 1920 × 1080 zeigte auf dem Ryzen 7 7800X3D mit RTX 5070 Ti in beiden Profilen 60 FPS am Spielzähler. Die Momentaufnahme erfasst sieben fertige Gebäude in einer kleinen Szene. Für lange Mauerzüge fehlen noch Messungen und vereinfachte Fernmodelle. Das Material ist ein erster gemeinsamer Stand für beide Profile. Die Epochenvarianten und die Qualitätsabnahme bleiben offen.

Für die Galerie einen eigenen Testcontainer verwenden. Der Test legt zwei Spielstände an. Ohne GPU-Option verwendet er SwiftShader.

```sh
EARTH_PORT=18971 docker compose -p ee-fort up -d --wait --build
EARTH_URL=http://127.0.0.1:18971 EARTH_FORT_CONTAINER=ee-fort-earth-1 node tests/fort-gallery.mjs
```


## Messungen und Entscheidungen

Das [Handbuch auf den Druckseiten 55–57 und 85–86](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=56) beschreibt die Baufolge, überlappende Fundamente, Rückzahlungen und Reparaturen. Beim Platzieren wird der volle Preis abgezogen. Vor Arbeitsbeginn ist das Fundament für Gegner unsichtbar und deckt selbst kein Land auf. Wenn sich zwei gegnerische Fundamente überschneiden, bleibt das zuerst begonnene erhalten. Der andere Spieler erhält seine Rohstoffe vollständig zurück. Bei gleichzeitiger Ankunft entscheidet in Flusswacht die stabile Reihenfolge der Einheiten.

Ein aufgegebenes Fundament vor Arbeitsbeginn erstattet den vollen Betrag. Für den laufenden Bau ist nur eine Teilrückzahlung belegt. Flusswacht multipliziert den Preis jeder Ressource mit dem verbleibenden Anteil des Baufortschritts und rundet ab. Der Baufortschritt wird getrennt von erlittenem Schaden geführt. Eine vergleichende Messung des genauen Erstattungsbetrags und der Rundung in der Referenzpartie steht aus.

### Beiträge pro Bürger

Ein Arbeitsintervall entspricht bei fünffacher Geschwindigkeit zwei Simulationsschritten. Die folgenden Werte gelten bei gleichbleibender Mannschaft und vor dem letzten, eventuell verkürzten Beitrag. Die Zahlen stammen aus isolierten Prüfungen der beiden installierten Regelprofile mit Standardpreisen. Insgesamt wurden 300 Bauschritte und 7.140 Reparaturfälle geprüft. Das ist noch kein vollständiger Vergleich in einer laufenden Originalpartie.

| Gebäude | Bau mit 1 / 2 / 3 / 4 Bürgern, TP je Bürger | Reparatur mit einem Bürger, TP | Holzbedarf / Abzug je vollem Reparaturbeitrag |
| --- | --- | --- | --- |
| Kaserne | 34 / 23 / 19 / 17 | 15 | 2 / 2 |
| Bogenschießplatz | 28 / 19 / 16 / 14 | 13 | 2 / 2 |
| Kornspeicher | 67 / 45 / 38 / 34 | 20 | 1 / 1 |
| Siedlung | 45 / 30 / 25 / 23 | 20 | 1 / 0 |
| Stadtzentrum | durch Besetzung | 40 | 1 / 0 |
| Hauptstadt | durch Besetzung | 50 | 1 / 0 |
| Feld | 4 / 3 / 2 / 2 | 1 | 0 / 0 |
| Haus | 15 / 10 / 9 / 8 | 5 | 0 / 0 (auch Stein) |

Die [Reparaturvorschau](steuerung.md#gebäudereparatur) verwendet `repair_total` in Rust. Bei unveränderter Mannschaft haben alle vollen Beiträge dieselben Kosten. Für den Mindestvorrat genügt der größere der beiden Beträge, die unmittelbar vor dem letzten vollen und vor dem verkürzten Beitrag einschließlich des bisherigen Verbrauchs benötigt werden. Eine Kaserne mit 1400 von 1500 TP kostet mit einem Bürger insgesamt 13 Holz, mit vier gleichzeitig arbeitenden Bürgern 12 Holz. Bei einem Wachturm mit 890 von 900 TP muss ein Bürger einen Stein vorfinden und verbraucht keinen. Die Bestätigung am Originalturm steht aus.

Für die Materialprüfung wird der Anteil der reparierten Trefferpunkte mit einfacher Genauigkeit berechnet und mit dem jeweiligen Rohstoffpreis multipliziert. Die Verfügbarkeitsprüfung addiert vor dem Abschneiden der Nachkommastellen 0,0001. Beim Abbuchen entfällt diese Toleranz. Das erklärt den Unterschied zwischen benötigtem und abgezogenem Holz. Sonderpreise, ein Wechsel der Mannschaft während der Reparatur und der verbesserte Kornspeicher benötigen weitere Referenztests. Beim Neubau wird der zweite Beitrag bei verändertem Personal korrigiert. Negative Beiträge werden vorläufig auf null begrenzt.

## Testläufe

- `node --test tests/repair-estimate.test.js` vergleicht den Bedarf mit der tatsächlichen Reparatur mehrerer Gebäudetypen. `node tests/repair-estimate.mjs` startet einen eigenen Testserver. Für einen isolierten Docker-Test `EARTH_REPAIR_CONTAINER` auf den Namen des Testcontainers und `EARTH_URL` auf dessen Adresse setzen. Der Test legt drei eigene Spielstände im Testvolume an. Bilder erscheinen unter `build/repair-estimate/`.
- `node --test tests/construction.test.js tests/damage-fx.test.js` prüft unter anderem Sichtschutz, konkurrierende Fundamente, Rückzahlungen, Warteschlangen, Materialmangel, Bau- und Reparaturraten sowie identische Wiederholungen.
- `node tests/construction.mjs` startet für den reproduzierbaren Schaden einen separaten lokalen Server mit einer Kaserne bei 300 von 1.500 TP. Vier ausgewählte Bürger reparierten sie in Chromium für 148 Holz. Der zweite Teil verwendet den laufenden Compose-Server. Er baut zwei Fundamente, entfernt das zweite per Entf und bricht das erste während der Arbeiten ab. Die Aufnahmen liegen in `build/construction/`.
- Bei weniger als 45 % verbleibender Gesundheit zeigen sichtbare fertige Gebäude Rauch und Glut. Der Schwellenwert ist eine grafische Entscheidung. Das System zeigt höchstens 96 Quellen gleichzeitig. Beim Verlust der Sicht verschwindet der Effekt.
- Räume vor Einführung des neuen Bauablaufs behalten für bestehende Wiederholungen die alte einfache Bauzeitberechnung. Für Warteschlangen und verdeckte Fundamente einen neuen Raum starten.
- Neue Räume ab Bauversion 2 verteilen gemeinsam eintreffende Bürger bei Bau und Reparatur entlang der Gebäudewand. Pro Schritt bewegen sie sich höchstens um ihre normale Gehstrecke. Die Abstände sind eine eigene Entscheidung für bessere Lesbarkeit. Felder, volle oder blockierte Gebäuderänder und Begegnungen auf dem Weg bleiben Sonderfälle. Alte Wiederholungen verwenden weiterhin die ursprünglichen Positionen.

## Besetzung, Abgaben und Moral

Der Test in `tests/civic.test.js` setzt vier eigene fertige Wohnhäuser im Einflussbereich voraus. Er liefert jeweils 100 Gold aus einer zugeordneten Mine an der Entfernungsgrenze ab. Der Wert dient als Rechengröße. Die Bürger tragen im laufenden Szenario kleinere Mengen.

| Besetzung | Gebäude | Gutgeschriebenes Gold | Moral im Szenariomodus |
| ---: | --- | ---: | ---: |
| 0 | Siedlung | 100 | 0 |
| 4 | Siedlung | 120 | 0 |
| 5 | Stadtzentrum | 125 | 2 |
| 14 | Stadtzentrum | 148 | 2 |
| 15 | Hauptstadt | 150 | 4 |

Die Tabelle zeigt das Verhalten der Rust-Regeln im Spiel. Sie bestätigt keine exakte Übereinstimmung mit einer Referenzpartie. Die Steuerung der Bauvorschau und die freie Platzierung gelten auch nach dem Gebäudeaufstieg.

## Maßstab und Bauflächen

Eine Welteinheit entspricht einem Meter. Auf der [Vergleichsaufnahme vor der Änderung](bilder/massstab-vorher.jpg) verkleinerte der Renderer die Figuren auf 60 %. [Dieselben vier Bürger am Wohnhaus](bilder/massstab-nachher.jpg) messen jetzt rund 1,65 bis 1,85 m bis zum Scheitel einschließlich Haaren und Kopfbedeckungen. Die Werte schwanken mit der Körperhaltung. Laufgeschwindigkeit und Reichweiten bleiben unverändert.

| Geprüftes Modell | Maß nach dem Einpassen |
| --- | --- |
| Wohnhaus, drei Varianten in vier Baustilen | Türblatt 0,83 m breit und 2,02 m hoch |
| [Wohnhaus auf Kontinentalkarten](#wohnhaus-auf-kontinentalkarten), drei Varianten in vier Baustilen | Außenwände 4,80 × 4,00 m, Innenraum 4,40 × 3,60 m, gleiches Türblatt |
| [Kaserne auf Kontinentalkarten](#kaserne-auf-kontinentalkarten) | Tor 1,80 × 2,20 m, Bauradius 6 m |
| Stadtzentrum, kompakte Kaserne und Schießplatz | Unterkante des Querbalkens über 2,10 m, freie Breite mindestens 0,90 m |
| [Flugplatz](bilder/massstab-hangar.jpg), beide Baustile | Turmtür 0,88 × 2,06 m, Hangarschiene rund 2,49 m über dem Boden |
| [Jäger auf Kontinentalkarten](bilder/jaeger-nachher.jpg), sechs Stufen (`aviation: 4`) | Spannweite 8,76–11,69 m, Länge 5,92–12,11 m, Cockpitbreite 0,65–0,78 m, Flughöhe 7,6 m über Gelände |
| [Marinewerft](bilder/werft-nachher.jpg), beide Baustile | Rolltor 1,12 × 2,16 m ab Kaideck, über 2,20 m Kopffreiheit über den Schienen |
| [Hafen](bilder/hafen-nachher.jpg), vier Baustile | Holzunterstand mit >= 2,12 m freier Kopfhöhe über Deck (`0,194 m`), Blende 2,21 m über Deck, Kranhaken 2,26–2,41 m über Deck |
| [Hospital](bilder/heilung-nachher.jpg), vier Baustile | Tür 0,98 × 2,15 m, Matratzen 0,65 × 1,96 m |
| [Tempel](bilder/heilung-nachher.jpg), vier Baustile | Portal 0,96 × 2,20 m, mindestens 0,90 m freier Zugang zwischen den Säulen |
| [Universität](bilder/universitaet-nachher.jpg), vier Baustile | 0,99 m zwischen den Türpfosten, 2,11 m vom Podest bis zur Unterkante des Türsturzes |
| [Kolosseum](bilder/kolosseum-nachher.jpg), vier Baustile | 2,76 m Geschosshöhe, vier Zugänge mit mindestens 0,94 m Breite bei 2,12 m Höhe |
| [Leuchtturm von Pharos](bilder/pharos-nachher.jpg), vier Baustile | Tür 1,05 × 2,16 m, Plattform auf 7,15 m Höhe mit 2,18 m Kopffreiheit |
| [Bibliothek von Alexandria](bilder/alexandria-nachher.jpg), vier Baustile | 2,30 m unter dem Querbalken, 1,16 m zwischen den Becken, Doppeltür 1,04 × 2,16 m |
| [Zeustempel](bilder/zeus-nachher.jpg), vier Baustile | Doppeltüren 1,20 × 2,16 m, gut 1,23 m zwischen den Säulensockeln |
| [Kornspeicher](bilder/ernte-nachher.jpg), vier Baustile | 0,96 m breite und 2,12 m hohe Tür, zwei Stufen mit je 16 cm Höhe |
| [Feld](bilder/modelle/felder-kornspeicher-epochen.jpg), vier Baustile | Freier Ernteplatz mit 0,70 m Radius, mindestens 0,64 m breite Gasse entlang der Z-Achse |

Die [Übersicht](bilder/massstab-siedlung.jpg) und die Nahaufnahmen stammen aus einer festen Testszene im Spielrenderer. Mit `EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` nachstellen, für den Flugplatz zusätzlich `SCALE_FIELD=1` setzen. Chromium 151 erreichte auf einer RTX 5070 Ti mit Vulkan bei 1920 × 1080 in der Wohnhausszene rund 60 FPS über je 60 Bildintervalle.

**Boden am Gebäude** · [soil-apron.js](../web/soil-apron.js) legt festgetretene Erde um jedes Gebäude an Land und blendet sie in die Wiese über. Bis 42 cm Höhenunterschied bildet sie eine flache Böschung. Darüber bleiben Stützmauer und Stufen sichtbar. Bauhöhe, Kollision und Bauvorschau ändern sich dadurch nicht.

**Kolosseum** · [Vorher](bilder/kolosseum-vorher.jpg) lagen die Arkadenebenen nur 92,3 cm auseinander. Die geschlossene Innenwand und die zehn schmalen Sitzstufen ließen keinen Weg zur Arena. [Jetzt](bilder/kolosseum-nachher.jpg) führen vier Zugänge durch zwei Sitzreihen mit je 45 cm Höhe und mindestens 59 cm Tiefe. Jede der zwei Ebenen hat zwölf Bögen. Das Fundament folgt der ovalen Form auch in der Bauvorschau am Hang. In der Simulation bleibt das Gebäude ein Hindernis mit 4 m Radius. Die kompakte Variante ist 7,96 m lang. Für neue Kontinentalpartien gilt die [größere Variante](#kolosseum-auf-kontinentalkarten).

[Strahltests](../tests/wonder-models.test.js) messen beide Achsen und alle Bögen nach der Verkürzung der Z-Achse auf 81 %. Der [Hangtest](../tests/generated-match.test.js) prüft Vorschau und Fundament. Für Nahaufnahme und [Strategieansicht](bilder/kolosseum-uebersicht.jpg) mit vier Bürgern `SCALE_COLOSSEUM=3 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` ausführen. Für spätere Baustile 6, 9 oder 12 einsetzen. Chromium 151 erreichte mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 in der kleinen Szene während paralleler Tests 53 bis 61 FPS über jeweils 60 Bildintervalle.

**Leuchtturm von Pharos** · [Vorher](bilder/pharos-vorher.jpg) maß die Tür 0,62 × 0,97 m. Vier Fensterreihen verteilten sich auf 3,22 m. [Jetzt](bilder/pharos-nachher.jpg) hat jedes Geschoss eine Fensterreihe. Vom Boden bis zur Schwelle führen vier Steigungen zu je 17 cm einschließlich des Rundsockels. Die anschließenden Stufen haben 32 cm Auftritt. Die [Galerie](modelle/live/pharos-s1.webp) hat ein 1,10 m hohes Geländer. Der Lebensbalken sitzt 50 cm über der jeweiligen Turmspitze. Der Bauradius von 4 m und die Spielregeln bleiben unverändert. Einheiten können den Turm und die Galerie nicht betreten.

Für Nahaufnahme und [Strategieansicht](bilder/pharos-uebersicht.jpg) mit vier Bürgern `SCALE_PHAROS=3 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` ausführen. Für spätere Baustile 6, 9 oder 12 einsetzen. [Strahltests](../tests/wonder-models.test.js) messen den Zugang bis zum Türblatt sowie die Höhe über der Galerie und am Handlauf in allen acht Richtungen. Chromium 151 erreichte mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 in der kleinen Szene 60 bis 61 FPS über jeweils 60 Bildintervalle.

**Bibliothek von Alexandria** · [Vorher](bilder/alexandria-vorher.jpg) waren die Säulen 1,50 m hoch und das Becken versperrte den Weg zur Rotunde. [Jetzt](bilder/alexandria-nachher.jpg) führen zwei Stufen mit je 15,5 cm Höhe und 32 cm Auftritt auf einen trockenen Mittelweg zwischen zwei Becken. Der Bauradius bleibt bei 4 m. Der Eingang ist geschlossen und die Wegfindung führt weiterhin um das Gebäude herum.

Für [Strategieansicht](bilder/alexandria-uebersicht.jpg) und Nahansicht mit vier Bürgern `SCALE_ALEXANDRIA=3 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` ausführen. Für die übrigen Baustile 6, 9 oder 12 einsetzen. Der Browser prüft die tatsächliche Skalierung der Holzteile von Bibliothek und Zeustempel in der gerenderten Szene. [Strahltests](../tests/wonder-models.test.js) messen Treppe, Becken, Weg, Querbalken und Tür. Chromium 151 erreichte mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 in der kleinen Bibliotheksszene 59 bis 61 FPS über jeweils 60 Bildintervalle, bei einem parallelen Testlauf 51 bis 54 FPS.

**Zeustempel** · [Vorher](bilder/zeus-vorher.jpg) standen die Säulensockel vor beiden 1,72 m hohen Türen nur 13 cm auseinander. [Jetzt](bilder/zeus-nachher.jpg) führen drei gleich hohe Stufen mit 32 cm Auftritt auf das 44 cm hohe Podest. Das Bauwerk ist mit beiden Treppen 7,21 m lang und bleibt innerhalb des freien Bauradius von 4 m. Die Türen sind geschlossen. In der Simulation bleibt das Weltwunder ein Hindernis.

[Strategieansicht](bilder/zeus-uebersicht.jpg) und Nahansicht mit `SCALE_ZEUS=3 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` aufnehmen. Für spätere Baustile 6, 9 oder 12 einsetzen. In Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 erreichte die Szene mit vier Bürgern 60 bis 61 FPS über jeweils 60 Bildintervalle. Die [Geometrietests](../tests/wonder-models.test.js) prüfen beide Treppen und die freie Sicht bis zu den Türbrettern in allen vier Varianten.

**Hospital und Tempel** im Vergleich mit vier Bürgern in [Nahansicht vorher](bilder/heilung-vorher.jpg), [Nahansicht nachher](bilder/heilung-nachher.jpg) und [Strategieansicht](bilder/heilung-uebersicht.jpg). Die Türen waren ursprünglich 1,39 und 1,20 m hoch. Die Rückwand des Hospitals sitzt jetzt hinter zwei längs ausgerichteten Betten. Die vorderen Tempelsäulen stehen weiter auseinander. Die Auswahlringe und runden Sockel auf Zufallskarten halten den Bauradius von 2 m ein. Die Türen sind geschlossene Modelle. Einheiten betreten keine Innenräume.

Mit `SCALE_CARE=3 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` im Docker-Test nachstellen. Für die anderen Baustile 6, 9 oder 12 einsetzen. [Geometrietests](../tests/public-epochs.test.js) prüfen per Strahlabfrage den Platz bis zur Tür, beide Liegeflächen und die freie Sicht der Kamera. Der [Geländetest](../tests/generated-match.test.js) vergleicht alle Fundamentteile in Vorschau und fertiger Ansicht am Hang. Chromium 151 erreichte auf einer RTX 5070 Ti mit Vulkan in Full HD über je 60 Bildintervalle zwischen 57 und 61 FPS in dieser kleinen Vergleichsszene. Bei parallelen Testläufen sank die Bildrate zeitweise auf 13 FPS.

**Universität** im [Vergleich vor](bilder/universitaet-vorher.jpg) und [nach dem Umbau](bilder/universitaet-nachher.jpg) sowie in der [Strategieansicht](bilder/universitaet-uebersicht.jpg). Vorher lagen die äußeren Treppenecken bis zu 2,63 m vom Baupunkt entfernt. Die drei Stufen sind nun jeweils 12 cm hoch und 28 cm tief. Die Treppe verjüngt sich zum Rand der Baufläche. Der Dachüberstand, die Treppe und der runde Sockel auf Zufallskarten passen in den unveränderten Radius von 2 m. Zwei zusätzliche Steinlagen erhöhen den Türsturz um 52,6 cm. Das Portal bleibt geschlossen.

Mit `SCALE_ACADEMY=3 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` nachstellen. Die Werte 6, 9 und 12 zeigen die weiteren Baustile. Chromium 151 erreichte auf einer RTX 5070 Ti mit Vulkan bei 1920 × 1080 in den vier Vergleichsszenen mit vier Bürgern 59 bis 60 FPS über je 60 Bildintervalle.

**Kompakter Kornspeicher und Feld** mit vier Bürgern [vorher](bilder/ernte-vorher.jpg), [nachher](bilder/ernte-nachher.jpg) und in der [Strategieansicht](bilder/ernte-uebersicht.jpg). Die alten Türbretter waren 81 cm hoch. Die Leiter des industriellen Speichers steht jetzt seitlich. Die früheren Feldecken lagen bis zu 2,26 m vom Baupunkt entfernt. Die gerundeten Beete, Ähren, Zäune und Geräte passen nun wie der Speicher in den Bauradius von 1,65 m. Die Sockel auf Zufallskarten und die Auswahlringe folgen diesem Radius.

Bürger ernten wie bisher in höchstens 0,50 m Abstand zur Feldmitte. Die Gasse ist eine sichtbare Freifläche. Die Wegsuche lässt weiterhin den Zugang aus allen Richtungen zu. Die Beete sind für die bisherige Spielgröße verdichtet. Der Umbau ändert weder Ertrag noch Arbeitstempo.

Mit `SCALE_GRAIN=9 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` nachstellen. Für die anderen Baustile 3, 6 und 12 einsetzen. In Chromium 151 mit Vulkan auf einer RTX 5070 Ti erreichten die acht Ansichten bei 1920 × 1080 über je 60 Bildintervalle 59 bis 62 FPS. [Der Anbautest](../tests/farming.mjs) baut beide Anlagen per Maus und wartet auf die erste Nahrungslieferung.

**Marinewerft** im Vergleich [vor](bilder/werft-vorher.jpg) und [nach dem Umbau](bilder/werft-nachher.jpg), von der [Rampe](bilder/werft-rampe.jpg) und in der [Übersicht](bilder/werft-uebersicht.jpg). Das Rolltor war 1,57 m hoch. Die Halle ist jetzt 68 cm höher. Die Seitenfenster, der Schornstein und der Ursprung des Schadensrauchs folgen der neuen Dachhöhe. Das Tor bleibt geschlossen. Die kompakte Halle stellt eine Werkstatt dar. Große Schiffe werden weiterhin auf dem Wasser erzeugt. Kaifläche, Schienen und die ausziehbare Rampe behalten ihre Positionen.

**Hafen** im Vergleich mit vier erwachsenen Bürgern (`1,64–1,88 m`) [vorher](bilder/hafen-vorher.jpg), [nach dem Umbau](bilder/hafen-nachher.jpg), in der [Übersicht](bilder/hafen-uebersicht.jpg), im [Mittelalter](bilder/hafen-mittelalter.jpg), im [Industriezeitalter](bilder/hafen-industrie.jpg) und im [modernen Baustil](bilder/hafen-modern.jpg). Vorher lagen die Blende des Unterstands nur 1,50 m, die Traufe 1,44 m und der Industriekranhaken 1,63 m über dem `0,194 m` hohen Deck. Das Dach samt Stützen, Streben und Seitenwand wurde in allen vier Baustilen um 71 cm angehoben. Die höchsten Punkte liegen je nach Baustil 3,38 m (First), 4,22 m (Zinnen), 4,48 m (Schornstein) und 3,77 m (Portalkran) über dem Modellursprung. Die Bildmaße im Katalog schließen die Pfähle bis 1,05 m unter dem Ursprung ein. Im geprüften Entladegang bleiben mindestens 2,12 m freie Kopfhöhe. Der Industriekran lässt ab der Oberkante der Planken mindestens 2,26 m unter dem Haken frei, der moderne Portalkran 2,41 m. Beide Haken hängen am Seil über der wasserseitigen Plattform. Bauradius (`2,15 m`), Liegeplätze, Spielstände und Replays bleiben unverändert.

Mit gesetzter `EARTH_URL` und `GPU=1 SCALE_DOCK=3 node tests/settlement-scale.mjs` nachstellen (für weitere Baustile `6`, `9` oder `12`, für das alte Modell die Revision vor #535 mit dem aktuellen Testskript und `SCALE_BASELINE=1` verwenden). [Strahltests](../tests/dock-epochs.test.js) prüfen die freie Kopfhöhe und Durchgangshöhe in allen vier Baustilen. In Chromium 161.0.8219.4 mit Vulkan auf Ryzen 9 9900X3D und RTX 4090 bei 1.920 × 1.080 (nativer `earth-web`-Server, Docker lokal nicht verfügbar) erreichten alle acht Ansichten (11 m und 28 m Abstand über die Epochen 3, 6, 9, 12) 60 bis 62 FPS über jeweils 60 Bildintervalle (vorher 60–61 FPS). Die Messung gilt für diese feste Vergleichsszene ohne laufendes Gefecht.

Mit `SCALE_MARINE=10 node tests/settlement-scale.mjs` bei gesetzter `EARTH_URL` nachstellen. 12 zeigt den modernen Baustil, ein negatives Vorzeichen wechselt ans andere Ufer. [Strahlabfragen](../tests/naval-yard-model.test.js) messen vom Deck und von den Schienen bis zur Unterkante der jeweiligen Öffnung. Chromium 151 mit Vulkan auf einer RTX 5070 Ti erreichte in Full HD über je 60 Bildintervalle bei 13 m Abstand 56–61 FPS und bei 31 m Abstand 35–60 FPS. Beim [Bau mit Wiederbeitritt](../tests/naval-yard.mjs) in Docker bei 1280 × 800 und parallel laufenden Tests waren es 33 FPS in EE und 37 FPS in AoC.

**Werftkran** mit [Handhebel](bilder/werft-hebel.jpg) in den Epochen X und XI sowie [Drucktastern](bilder/werft-rampe.jpg) ab XII. Die frühere 31 cm hohe Glaskabine entfällt. Eine Seilwinde sitzt über dem Drehkranz. Die Griffe liegen rund 1,05 bis 1,21 m über der Standfläche. Der Haken hängt mittig über den Schienen, rund 2,24 m über Deck. Die Poller stehen auf der Kranseite weiter außen. Das Modell zeigt die Parkstellung. Bürger können den Kran im Spiel noch nicht bedienen.

Der Geometrietest prüft beide Baustile auf beiden Ufern bei 18 Abständen zum Flussmittelpunkt von 3,8 bis 5,5 m. Zwölf Messpunkte vor dem Bedienfeld prüfen die Standfläche. Mit `SCALE_MARINE=-10` und `-12` erreichte der Vergleich mit vier Bürgern in Chromium 151 auf einer RTX 5070 Ti mit Vulkan in Full HD bei 13 m Abstand 51 bzw. 60 FPS und bei 31 m jeweils 60 FPS über 60 Bildintervalle. Die Testsuite lief parallel.

**Neue Zufallskarten** starten im Raumdialog mit 2.048 m Kantenlänge. Die 4,19 km² umfassen auch Wasser und unbebaubares Gelände. Die acht kleineren Größen behalten ihre Kennungen. Bestehende Spielstände und die kleine Flusskarte behalten ihre Abmessungen. Die Wegsuche adressiert jetzt bis zu 1.048.576 Knoten eindeutig. Der Generator prüft nur benachbarte Flächen auf zu nahe Rohstoffvorkommen. Diese Suchzellen beeinflussen die freie Bauplatzwahl nicht.

Auf der Kontinentalebene mit Seed 42 prüft `tests/generated-match.test.js` für acht Spieler in EE und AoC freie Haus- und Flugplatzpositionen jenseits der alten Grenze. Mit zusätzlichem Holz und Stein setzt der Test anschließend je Startplatz mindestens 16 weitere Hausfundamente auf zwei Seiten einer freien Trasse. Die inneren Hausmittelpunkte liegen 12 m auseinander. Alle früheren Fundamente bleiben stehen. Damit sind mindestens 136 Häuser und acht Flugplätze gleichzeitig platziert. Das prüft Baufläche unter den aktuellen Regeln. Bauzeit, Straßennutzung und vollständige Stadtentwicklung sind nicht Teil der Messung.

Im [Nahbild aus 8 m](bilder/wohnviertel-nah.jpg) und in der [Übersicht aus 21 m](bilder/wohnviertel-fern.jpg) misst der Browsertest dasselbe Türblatt nach allen Skalierungen mit 0,834 × 2,018 m. Die vier Bürger messen je nach Haltung 1,644 bis 1,853 m. Der Wandkörper des Hauses in `web/house.js` hat jedoch mit 1,914 × 1,54 m nur 2,95 m² Außenfläche im Grundriss. Neue Kontinentalpartien verwenden deshalb das [größere Wohnhaus](#wohnhaus-auf-kontinentalkarten). Chromium mit Vulkan auf einer RTX 5070 Ti erreichte bei 1.920 × 1.080 Pixeln 62 und 61 FPS in der kleinen Vergleichsszene.

Auf der Mittelmeerkarte prüft `MAP_SIZE=default` mit `tests/generated-match.mjs` zwei Browser, Forschung und Wiederbeitritt. Mit `FOREST_SIZE=8` und `tests/forest-large-live.mjs` erreichte die Beobachteransicht bei gleicher Hardware und Auflösung 60,3 FPS am Hain und 56,6 FPS in der Übersicht mit 7.225 gezeichneten von 8.560 Bäumen. Das ist eine Landschaftsmessung ohne große Schlacht.

Der [Lasttest am Stadtrand](grossgefecht.md#acht-städte-auf-der-kontinentalkarte) prüft 128 fertige Wohnhäuser, acht Startbahnen und 2.048 kämpfende Soldaten gleichzeitig.

**Offen in #465** bleiben der Größenvergleich weiterer Gebäude, Fahrzeuge, Schiffe und Tiere sowie ein entsprechend großer Hangar und echte Flugbewegungen für die kontinentale Startbahn. Auf der Kontinentalkarte belegt die [neue Startbahn](luftfahrt.md#kontinentale-startbahn) 100 × 8 m. Auf der Ebene mit Seed 42 passt eine gedrehte Bahn an jeden der acht Startplätze. Die Geländetests decken auch eine Küstenposition ab, an der der Hangar auf Land stehen würde, ein Bahnende aber ins Wasser ragt.

**Jäger auf Kontinentalkarten (`aviation: 4`)** im Vergleich mit vier erwachsenen Bürgern (`1,64–1,88 m`) über der 100 × 8 m großen Startbahn [vorher](bilder/jaeger-vorher.jpg), [nachher](bilder/jaeger-nachher.jpg), als [Doppeldecker](bilder/jaeger-doppeldecker.jpg) und in der [Übersicht aus 52 m](bilder/jaeger-uebersicht.jpg). Zuvor nutzten auch Kontinentalkarten die kompakten Jägermodelle (`2,66–3,34 m` Spannweite, `2,04–3,46 m` Länge, nur `0,22 m` Cockpitbreite). Mit `aviation: 4` skaliert `fighterModel` (`web/fighter-model.js`) alle sechs Stufen unter vollständiger Wiederverwendung derselben PBR-Geometrien auf menschengerechte Proportionen (Faktor `2,9` bis `3,5`, Spannweite `8,76–11,69 m`, Länge `5,92–12,11 m`, Cockpitbreite `0,65–0,78 m`). Die Flughöhe steigt auf `7,6 m` über Gelände, sodass alle sechs Stufen den `5,45 m` hohen modernen Kontrollturm frei überfliegen (`minY > 5,8 m`); Rauch-, Leuchtspur- und Treffereffekte folgen demselben Maßstab. Kompakte Karten (`aviation < 4`), der kompakte Hangar (Bauradius `3,2 m`), Simulation, Spielstände und Replays bleiben unverändert.

Mit gesetzter `EARTH_URL` und `GPU=1 SCALE_FIGHTER=6 node tests/settlement-scale.mjs` nachstellen (`1` bis `6` wählt die Jägerstufe vom Doppeldecker bis zum Tarnkappenjäger). [Geometrietests](../tests/fighter-model.test.js) prüfen alle sechs Stufen (kompakt und kontinental) auf geteilte PBR-Geometrien, Spannweite, Länge, Cockpitbreite und Turmfreiheit. In Chromium 161.0.8219.4 mit Vulkan auf Ryzen 9 9900X3D und RTX 4090 bei 1.920 × 1.080 (Seed 42, Kontinentalebene, nativer `earth-web`-Server, Docker lokal nicht verfügbar) erreichten alle vier Ansichten (`32 m` und `52 m` für Stufe 1 und 6) unverändert 60 bis 61 FPS über jeweils 60 Bildintervalle (vorher 60–61 FPS). Die Messung gilt für diese feste Vergleichsszene ohne laufendes Gefecht.

Der [Flugplatz](luftfahrt.md) kombiniert in neuen Partien den festen Hangarbereich mit einer begehbaren, für Bebauung gesperrten Bahn. Die Prüfung in Rust verwendet den kürzesten Abstand zum Rechteck. Die Bauvorschau und der Server berücksichtigen den Streifen in beiden Baureihenfolgen. Auf generierten Karten prüfen sich überlappende Scheiben auch das Gelände unter den Bahnecken. An starkem Gefälle ist die ebene Gründung sichtbar. Die Flugplatzrichtung wird ab einem Zug von mehr als 0,25 Welteinheiten als `runway: { version: 1, yaw }` gespeichert. Der Winkel liegt im Bereich von −π bis π. Ein positiver Winkel dreht die lokale X-Achse in Richtung der negativen Z-Achse. Baupositionen ohne Richtungsangabe behalten die ursprüngliche Ausrichtung und das bisherige Speicherformat.

Für zwei gedrehte Bahnen prüft Rust die vier lokalen Achsen auf Trennung und die Abstände der Ecken zur jeweils anderen Bahn. So werden auch kreuzende Streifen erkannt, deren Ecken außerhalb der anderen Bahn liegen. Tore und andere Gebäude halten den Abstand ebenfalls ein. Die Vorschau passt die Gründung an, wenn nur die Richtung wechselt. Weitere individuelle Gebäudegrundrisse sind in #423 offen.

### Kaserne und Schießplatz

Auf kleinen Karten und in bisherigen Spielständen gilt weiterhin die kompakte Ausführung. Die vier Baustile passen einschließlich Fahnen und Zielscheiben auf das jeweils 4 × 4 Welteinheiten große Fundament. Die Kaserne ist jetzt 3,80 bis 3,94 Einheiten breit, zuvor waren es 6,14 bis 6,36. Der Schießplatz wurde um 0,25 Einheiten zur Front verschoben und um vier Prozent verkleinert. Vorschau und fertiges Gebäude verwenden dieselbe Ausrichtung. Der Auswahlkreis folgt dem unveränderten Bauradius von zwei Einheiten. Die kreisförmige Kollisionsprüfung bleibt bestehen, daher können sich Fundamente bei diagonaler Anordnung an den Ecken überschneiden.

[Vorher](bilder/ausbildung-vorher.jpg) und [nachher](bilder/ausbildung-nachher.jpg) zeigen dieselben Baupositionen am Fluss. Reproduzierbar mit `EARTH_URL=http://127.0.0.1:8081 node tests/training-scale.mjs`. In Chromium 151 auf einer GeForce RTX 5070 Ti mit Vulkan bei 1920 × 1080 erreichten beide Aufnahmen 60 FPS über je 60 Bildintervalle. Die Messung gilt für diese kleine Siedlung.

Am [alten Schießplatz](bilder/schiessplatz-vorher.jpg) standen eine Zielscheibe und der Zaun direkt vor der Tür. Jetzt flankieren [zwei Scheiben](bilder/schiessplatz-zugang.jpg) mit der Mitte auf 1,27 m Höhe den Zugang. Der Zaun hat eine rund 1,14 m breite Öffnung. In der [Übersicht](bilder/schiessplatz-uebersicht.jpg) bleibt der Weg von der vorderen Grundstückskante bis zur Schwelle erkennbar. Das betrifft das sichtbare Modell. Das Fundament bleibt in der Simulation ein Hindernis.

`node --test tests/lodge-epochs.test.js` prüft die Dreiecke von Scheiben, Gestellen, Zaun und Vordach nach der Skalierung auf einen freien Korridor von 1,00 m Breite und 2,10 m Höhe vor dem Eingang. Mit gesetzter `EARTH_URL` und `GPU=1 SCALE_RANGE=3 node tests/settlement-scale.mjs` entstehen die Aufnahmen bei 8 und 25 m Kameraabstand. Die Vergleichsszene mit vier Bürgern erreichte in Chromium mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 jeweils 61 bis 62 FPS. Die Werte 3 und 6 zeigen die im Spiel verfügbaren Baustile, 9 und 12 prüfen zusätzlich die späteren Modellvarianten.

## Turm von Babel und Ischtar-Tor

Am [alten Turm](bilder/babel-vorher.jpg) war die Tür nur 81 cm hoch. Am [neuen Turm](bilder/babel-nachher.jpg) messen beide Türblätter 1,17 × 2,17 m. Sechs Stufen führen zum vorderen Eingang auf 1,02 m Höhe. Zwei seitliche Treppen mit je neun Stufen erreichen die hintere Galerie auf 2,55 m. Jede Stufe ist 17 cm hoch und vorne 30 cm, seitlich rund 29,4 cm tief. Die [Übersicht](bilder/babel-uebersicht.jpg) zeigt die gestaffelten Terrassen innerhalb der bisherigen Baufläche.

Am Ischtar-Tor waren die [alten Stufen](bilder/ishtar-vorher.jpg) nur 11,5 cm tief. Die [neuen Aufgänge](bilder/ishtar-nachher.jpg) haben auf beiden Seiten 32 cm Auftritt und je zwei Steigungen von 12 cm. Unter dem Bogen bleiben über die gesamte Tiefe mindestens 1,68 m Breite und 2,14 m Höhe frei. Das [Weltwunder](bilder/ishtar-uebersicht.jpg) bleibt für die Wegfindung ein Hindernis. Die freie Platzierung und die Kollisionsflächen beider Gebäude bleiben unverändert.

`node --test tests/wonder-models.test.js` prüft die Geometrie in den Epochen 3, 6, 9 und 12 mit Messstrahlen. Für die Aufnahmen mit gesetzter `EARTH_URL` jeweils `SCALE_BABEL=3 node tests/settlement-scale.mjs` und `SCALE_ISHTAR=3 node tests/settlement-scale.mjs` ausführen und die Epochenzahl variieren. Chromium 161 mit Vulkan auf einer RTX 5070 Ti und einem Ryzen 7 7800X3D erreichte in Full HD bei Babel 60 und bei Ischtar 59–61 FPS über jeweils 60 Bildintervalle. Die Szenen zeigen ein Gebäude und vier Bürger von rund 1,64 bis 1,88 m einschließlich Kopfbedeckung. Für große Schlachten ist diese Messung nicht aussagekräftig.

## Kolosseum auf Kontinentalkarten

Neue freie Partien mit 2.048 m Kantenlänge verwenden `wonders:2`. Das [Kolosseum neben vier Bürgern](bilder/arena-kontinental.jpg) misst 23,90 × 19,36 m. Drei Geschosse mit je 32 Arkaden umgeben [sechs Sitzreihen und vier Treppen](bilder/arena-tribuene.jpg). Die Geschosse sind 2,92 m hoch, die Sitzreihen 46 cm. Die vier Hauptzugänge bleiben im Modell frei. Einheiten laufen außen um das Bauwerk. Die Maße orientieren sich an der Spielfigur und der verfügbaren Baufläche. Das Modell bildet kein historisches Bauwerk in Originalgröße ab.

**Platzierung.** Auf einer Kontinentalkarte nach Freischaltung der Weltwunder einen Bürger und danach das Kolosseum auswählen. Die [Vorschau](bilder/arena-vorschau.jpg) zeigt den benötigten Kreis mit 12 m Radius. Die Koordinaten bleiben frei. Vorschau und Server verwenden dieselbe [Rust-Prüfung](../crates/earth-sim/src/terrain/arena.rs). Sie prüft Kartenrand, Mittelpunkt, acht Randpunkte und alle vom Baukreis berührten Meterzellen. Außen liegende Proben werden auf den Kreisrand projiziert. Der Mittelpunkt wird nicht gerundet. Die Uferreserve beträgt 10 cm über dem Wasserspiegel, der maximal zulässige Höhenunterschied zwischen den Proben 2,40 m. Das sind Entwurfsentscheidungen für das neue Modell.

**Simulation.** Nur der Server bestimmt aus Spielversion und Gebäudetyp, ob ein Auftrag die große Variante erhält. Fundament und [Ruine](modelle/extras/ruin-colosseum-continental.webp) sind oval. Wie bei anderen Gebäuden verwenden Platzprüfung, Wegfindung, Angriffe und Sicht einen umschließenden Kreis. An den kurzen Seiten bleibt daher etwas Abstand zur Fassade. Sichtweite ab Mittelpunkt 20 m, entsprechend 8 m über den Bauradius hinaus. Erreicht der Sichtkreis einer Einheit den Bauradius, wird das Gebäude sichtbar. Verdeckte Nachbareinheiten bleiben verborgen. Kosten, Bauzeit und Bevölkerungseffekt bleiben gleich.

**Spielstände.** Der Auftrag speichert weiterhin die freien Koordinaten. Ab Version 2 trägt das große Kolosseum `arena:2`. Der Server prüft beim Laden die Übereinstimmung mit Karte, Spielversion und Gelände. Frühere Kontinentalpartien und kleinere Karten verwenden weiterhin den 4-m-Radius. [Simulationstests](../tests/generated-match.test.js) behandeln die alte und neue Wiederholung, die Uferprüfung, Überlappungen, Sicht, Angriffe, Laufwege und das Fundament.

**Browserprüfung.** Bei laufendem Docker-Server aus dem Projektordner ausführen. Für den zweiten Durchlauf `PROFILE=AoC` setzen.

```sh
EARTH_URL=http://127.0.0.1:8081 PROFILE=EE node tests/continental-arena.mjs
EARTH_URL=http://127.0.0.1:8081 SCALE_ARENA=3 node tests/settlement-scale.mjs
```

Der [Bautest](../tests/continental-arena.mjs) platziert das Gebäude frei mit vier Bürgern und prüft [Fertigstellung](bilder/arena-partie.jpg), Kriegsnebel des zweiten Spielers und Wiederverbindung. Für die Vergleichsszene die Epochen 3, 6, 9 oder 12 einsetzen. In Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 erreichte diese Szene 60–61 FPS über jeweils 60 Bildintervalle, bei parallelen Tests 39–60 FPS. Die beiden parallelen Multiplayerläufe lieferten 40,7 und 60,7 FPS über 90 Bilder. Aus diesen Messungen lässt sich die Bildrate großer Schlachten nicht ableiten.

## Wohnhaus auf Kontinentalkarten

Die Spielversionen `housing:1` bis `housing:8` verwenden auf 2.048 m großen Karten dasselbe Wohnhaus. Das [Haus neben vier Bürgern](bilder/wohnhaus-kontinental-nah.jpg) ist ein eigener Entwurf mit einem Raum.

| Maß | Bisher | Kontinental |
| --- | ---: | ---: |
| Außenwände | 1,91 × 1,54 m | 4,80 × 4,00 m |
| Nutzbare Innenfläche | unter 2,95 m² | 15,84 m² (4,40 × 3,60 m) |
| Türblatt | 0,834 × 2,018 m | 0,834 × 2,018 m |
| Bauradius | 1,65 m | 4 m |

Die Wände sind 20 cm dick. Rechnerisch belegen vier Schlafplätze zu je 0,90 × 2,00 m 7,20 m². Für Herd, Vorräte und Wege bleiben 8,64 m². Das ist eine Begründung der Raumgröße. Der Innenraum ist nicht möbliert, die Tür bleibt geschlossen und Einheiten betreten das Haus nicht. Dach, Fenster, Vorplatz und Stufen sind eigenständig bemessen und nicht aus dem kleinen Modell hochskaliert. Ab Epoche XII trägt das Haus ein [Flachdach mit Solarmodulen](bilder/wohnhaus-kontinental-modern.jpg).

**Platzierung.** Der Baupunkt bleibt frei wählbar. [Vorschau](bilder/wohnhaus-kontinental-vorschau.jpg) und Server verwenden dieselbe [Rust-Prüfung](../crates/earth-sim/src/terrain/arena.rs) für Kartenrand, Ufer und Gefälle. Zulässig sind höchstens 80 cm Höhenunterschied unter dem Baukreis. Zwei Häuser brauchen mindestens 8,25 m Abstand zwischen den Mittelpunkten. Wegfindung, Angriffe und Sicht verwenden denselben Radius. Ein Gegner sieht das Haus, sobald sein Sichtkreis den Bauradius erreicht. Einheiten dahinter bleiben verborgen. Kosten, Bauzeit, Trefferpunkte und Bevölkerungsplätze sind unverändert.

**Spielstände.** Jedes neue Haus trägt `housing:1`. Der Server prüft beim Laden die Übereinstimmung mit Karte, Spielversion und Gelände. Frühere Kontinentalpartien, kleinere Karten und Szenarien behalten das kleine Haus mit 1,65 m Radius. Ihre Replays bleiben gleich.

**Prüfung.** [Geometrietests](../tests/house.test.js) messen in allen zwölf Varianten Innenraum, Türblatt, Podest und Bauradius. [Simulationstests](../tests/generated-match.test.js) behandeln Sicht, Zielwahl, Fundament, Spielstand und Replay in alter und neuer Version. Dort passen je Startplatz weiterhin mindestens 16 zusätzliche Häuser und ein Flugplatz auf die Ebene mit Seed 42. Bei laufendem Docker-Server aus dem Projektordner:

```sh
EARTH_URL=http://127.0.0.1:8081 PROFILE=EE node tests/continental-house.mjs
EARTH_URL=http://127.0.0.1:8081 SCALE_HOUSE=3 node tests/settlement-scale.mjs
```

Der [Bautest](../tests/continental-house.mjs) platziert Häuser per Maus, prüft die Ablehnung bei 6 m Abstand ohne Holzverlust, die [Fertigstellung](bilder/wohnhaus-kontinental-partie.jpg), den Kriegsnebel des zweiten Spielers und den Wiederbeitritt. Für den zweiten Durchlauf `PROFILE=AoC` setzen, für weitere Baustile die Epochen 6, 9 oder 12. In Chromium 161 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 maßen die Bürger in der Vergleichsszene je nach Haltung und Kopfbedeckung 1,645 bis 1,876 m. Die acht Ansichten bei [31 m](bilder/wohnhaus-kontinental-fern.jpg) und 11 m Kameraabstand erreichten 61 bis 62 FPS, die beiden kleinen Partien rund 60 FPS über 90 Bilder. Für große Städte und Schlachten ist das nicht aussagekräftig.

## Kaserne auf Kontinentalkarten

Die große Kaserne gibt es auf 2.048 × 2.048 m ab `housing:2`. Die [Kaserne neben vier Bürgern](bilder/kaserne-kontinental-nah.jpg) hat 8 × 5 m Außenmaß. Bei 25 cm Wänden bleiben 7,50 × 4,50 m innen. An beiden Längswänden ist Platz für je vier Liegen mit 2 × 0,85 m, dazwischen für einen 3,50 m breiten Gang. Diese Maße beschreiben den Platzbedarf. Das Spiel zeigt die Außenansicht. Die [moderne Variante](bilder/kaserne-kontinental-modern.jpg) und die drei früheren Stile haben ein 1,80 × 2,20 m großes Tor und eine 14 cm hohe Schwelle. Die Stufen vor dem Eingang haben 28 cm Auftritt.

Die [Übersicht](bilder/kaserne-kontinental-fern.jpg) zeigt den Größenvergleich zum Wohnhaus. Die freie Platzierung verwendet 6 m Bauradius und höchstens 1,20 m Höhenunterschied. Zwei Kasernen brauchen mindestens 12,25 m Abstand, Kaserne und Wohnhaus 10,25 m. Bei [belegtem Platz](bilder/kaserne-kontinental-belegt.jpg) bleibt der Holzvorrat unverändert. Sicht und automatische Zielwahl erfassen den Rand der Kaserne. Der Soldatenausgang liegt außerhalb der Baufläche.

Auf der ebenen Startfläche liegen die Mittelpunkte von Stadtzentrum und Kaserne ab Version 5 genau 13 m auseinander. Bisherige Partien mit großer Kaserne behalten 9,50 m Abstand. Bürger, Soldaten, Wald, Erz, Beeren und Wild drehen sich mit dem Lager. Der Atlas berücksichtigt das bei Hafenvorschlägen. Die KI prüft neben den direkten Kandidaten je 64 Richtungen in 12,5 (zuvor 12), 14,5 und 16 m Abstand vom Zentrum. Alle 60 Ticks ändert sie die Reihenfolge, damit ein im Nebel verborgenes Vorkommen nicht dauerhaft denselben Bauauftrag verhindert. Reservierte Lagerplätze bleiben nachrangig. Im Spielstand tragen Kasernen die Kennung 2 und Häuser weiterhin 1. Partien ohne Wohnhausversion, mit Version 1 und Szenarien behalten die kompakte Kaserne.

[Tests](../tests/generated-match.test.js) prüfen alle acht Startplätze auf sieben Landschaften mit Seed 42 sowie Ausbildung, Speichern und Replay. In der [Browserpartie](bilder/kaserne-kontinental-partie.jpg) mit zwei Clients wurden Bau, Ablehnung, Kriegsnebel und Wiederbeitritt geprüft. Chromium 161 mit Vulkan auf einer RTX 5070 Ti bei 1.920 × 1.080 Pixeln erreichte 60,6 FPS im EE-Profil und 60,9 FPS im AoC-Profil über je 90 Bilder. Das sind kleine Siedlungen ohne Gefecht.

```sh
EARTH_URL=http://127.0.0.1:8081 BARRACKS=1 PROFILE=AoC node tests/continental-house.mjs
EARTH_URL=http://127.0.0.1:8081 SCALE_BARRACKS=3 node tests/settlement-scale.mjs
```

## Schießplatz auf Kontinentalkarten

Auf der 2.048-m-Karte gilt der große Schießplatz ab `housing:7`. Der [Bogenschießplatz neben vier Bürgern](bilder/schiessplatz-kontinental-nah.jpg) hat mit der Kennung `housing:2` einen Bauradius von 6 m. Frühere Partien behalten das kompakte Modell mit 2 m Radius. Die Bauposition bleibt frei. Die [beiden Schießbahnen](bilder/schiessplatz-kontinental-fern.jpg) sind Teil des Modells. Ihre Länge bestimmt keine Kampfreichweite.

Die geschlossene Doppeltür misst 1,80 × 2,20 m. Der Zugang in der Mitte bleibt zwischen den beiden Scheiben frei. Die Scheibenmitten liegen 1,31 m über der Platte. [Messstrahlen](../tests/continental-archery.test.js) prüfen die Tür, die freie Annäherung und die Zielflächen. Alle vier Baustile passen auf das 8,64 × 7,08 m große Fundament.

Mit `EARTH_URL`, `GPU=1` und `HALL=archery` erzeugt `SCALE_BARRACKS=3 node tests/settlement-scale.mjs` die Vergleichsbilder. In Chromium mit Docker bei 1.920 × 1.080 auf einer GeForce RTX 5070 Ti erreichten die Aufstellungen der Epochen III, VI, IX und XII in der Nähe 62 und in der Strategieansicht 60 bis 61 Bilder pro Sekunde. Die Figuren maßen 1,65 bis 1,88 m. Das ist eine Einzelaufstellung mit Wohnhaus. In regulären Partien endet das Ausbildungsangebot in Epoche VI.

Mit denselben Umgebungsvariablen prüfen `PROFILE=EE node tests/continental-house.mjs` und `PROFILE=AoC node tests/continental-house.mjs` die freie Platzierung, den abgewiesenen zweiten Bau bei 6 m Abstand, den Kriegsnebel und den Wiederbeitritt. Je zwei Clients erreichten im aktiven Fenster 60,3 bzw. 60,7 FPS. Die Szenen enthalten zwei fertige Schießplätze.

## Stall und Belagerungswerkstatt auf Kontinentalkarten

Neue freie Partien auf 2.048 × 2.048 m verwenden `housing:8`. [Rust](../crates/earth-sim/src/terrain/arena.rs) ordnet Stall und Werkstatt ab dieser Version die große Baufläche mit 6 m Radius zu. Beim Laden und im Replay behalten ältere Partien ihre bisherige Zuordnung. Ohne große Bauflächen bleiben beide Modelle kompakt mit 2 m Radius.

Die zwei Seitentrakte stehen auf 8,64 × 7,08 m. In beiden Detailstufen lassen sie mittig mindestens 3,40 m ohne Dach oder Querbalken frei. Die Seitentür des Lagers misst 1,10 × 2,20 m. Der [Geometrietest](../tests/continental-yard.test.js) prüft den gesamten Mittelraum einschließlich der Dachüberstände und vergleicht ihn mit den Modellen aller Reiter und Belagerungsgeräte in Transportstellung. Der Hof dient der Darstellung. Für die Wegfindung bleibt das gesamte Gebäude ein Hindernis. Neue Einheiten erscheinen außerhalb des Fundaments.

- Beim [Stall mit Kriegselefant](bilder/stall-kontinental-nah.jpg) hat der linke Flügel zwei rund 3 m tiefe Bereiche für Pferd und Futter. Das Stallpferd verwendet in beiden Detailstufen das Pferdemodell mit Faktor 1,00, das Reitpferd mit 1,02. Die [Fernansicht](bilder/stall-kontinental-fern.jpg) spart unter anderem Details an Dach und Geschirr.
- Die [Werkstatt mit schwerem Belagerungsturm](bilder/werkstatt-kontinental-nah.jpg) hat links zwei Werkbänke und Ersatzräder. Der Rammbock mit Besatzung benötigt rund 2,68 m Breite. Der schwere Turm erreicht in Fahrtstellung 6,33 m Höhe. In der [späten Werkstatt](bilder/werkstatt-kontinental-fern.jpg) kommen Entlüftung und Abgasrohre hinzu.

Für die Vergleichsbilder bei gesetztem `EARTH_URL` und `GPU=1` jeweils `HALL=stable SCALE_BARRACKS=3 node tests/settlement-scale.mjs` oder `HALL=siege SCALE_BARRACKS=6 node tests/settlement-scale.mjs` ausführen. Die Aufstellung mit vier Bürgern, Wohnhaus und großer Einheit ist ein Maßstabsvergleich unabhängig von den Freischaltungen. In Chromium 161 bei 1.920 × 1.080 auf einer RTX 5070 Ti erreichten die vier Stall- und sechs Werkstattvarianten aus 21 und 37 m Entfernung 61 bis 62 Bilder pro Sekunde. Der Stall wechselt von 7.176 auf 3.148 Dreiecke, die Werkstatt je nach Epoche von 3.444–3.528 auf 1.716–1.800. Eine Großschlacht wurde damit nicht gemessen.

`HALL=stable PROFILE=EE node tests/continental-house.mjs` prüft mit Docker und zwei Browsern die Platzierung ohne Raster, die abgelehnte Überschneidung, den Bau, die Ausbildung eines Reiters, den Kriegsnebel und den Wiederbeitritt. Mit `HALL=siege` wird stattdessen ein Rammbock gebaut. Für die Erweiterung jeweils `PROFILE=AoC` verwenden. Im aktiven Fenster lagen die vier Messungen zwischen 60,3 und 60,8 FPS.

## Dorfzentrum und Hauptstadt in allen Epochen

![Dorfzentrum von der Vorzeit bis zur Weltraumzeit, jeweils neben Wohnhaus und Bürger](bilder/dorfzentrum/epochen.jpg)

Das [Dorfzentrum](../web/town-centre.js) ist auf der Kugel und auf der flachen Karte ein eigener Bautyp und kein größeres Wohnhaus mehr (#646). Es steht auf einem gepflasterten runden Platz und trägt in jeder Zeit ein weithin sichtbares Wahrzeichen:

| Epochen | Gestalt | Höhe groß / klein |
|---|---|---|
| I, II | Stammeshalle mit Totem, Mammutstoßzähnen und Feuer | 7,9 / 6,5 m |
| III, IV | Stufenbau aus Lehmziegeln mit Säulen und Sonnenscheibe | 7,4 / 6,7 m |
| V, VI | Fachwerkhalle mit Wehrturm, Brunnen und Marktständen | 13,3 / 10,4 m |
| VII, VIII | Palast mit Kuppel, Loggia und Obelisken | 10,9 / 9,9 m |
| IX bis XI | Rathaus mit Säulenportal und Uhrturm | 16,4 / 14,1 m |
| XII, XIII | Glashalle mit Fernsehturm | 14,5 / 12,0 m |
| XIV, XV | Glashalle mit Energiemast, Radarkuppel oder Satellitenschüssel | 15,5 / 12,2 m |

Die [Hauptstadt](bilder/dorfzentrum/hauptstadt.jpg) behält das Zentrum ihrer Epoche und bekommt Bannermasten, auf großen Bauplätzen dazu einen zweiten Pflasterring. Die Siedlung bleibt als erste, kleine Ausbaustufe beim bisherigen Modell.

Der Platz misst 4,55 m Radius auf dem großen und 2,95 m auf dem kleinen Bauplatz. Türen sind 1,80 × 2,20 m groß, in den Glashallen etwas schmaler. Banner und Fahnen tragen die Spielerfarbe. Ein Zentrum hat 4.500 bis 10.900 Dreiecke, eine große Hauptstadt höchstens 15.000. Im Bau wächst das ganze Gebäude einschließlich Turm aus dem Boden. Rauch, Kamerahöhe, Auswahlring und Bauvorschau folgen der Epoche.

`node --test tests/town-centre.test.js` prüft alle 15 Epochen in beiden Größen: Bauradius, freien Zugang, Spielerfarbe, Rauchpunkt, Dreiecke und sieben unterschiedliche Gestalten. `node tests/lodge-epochs-live.mjs` und `node tests/civic-epochs-live.mjs` prüfen den Wechsel im laufenden Spiel.

## Glashalle ab Epoche XII

[Moderne aus Spielhöhe](bilder/stadtzentrum-moderne.jpg) · [Nanozeit auf kleinem Bauplatz](bilder/stadtzentrum-nano.jpg) · [Weltraumzeit im Nahbereich](bilder/stadtzentrum-weltraum.jpg)

Ab XII trägt das [zweigeschossige Stadtzentrum](../web/modern-town.js) eine Glasfassade und ein Solardach. Der Funkmast weicht in XIV einer Radarkuppel und in XV einer Satellitenschüssel. Die Modell-IDs bleiben `town-s3` und `town-s3-continental`. Das Bild im Katalog zeigt jeweils XII. Für die spätere Produktion die drei Dachaufsätze getrennt liefern.

Der kompakte Baukörper misst 4,34 × 3,10 m im bisherigen Bauradius von 3 m. Auf der Kontinentalkarte bleiben 8 × 5 m im Radius von 6 m, mit zwei Bürotischen und einer zweiläufigen Treppe mit 18 cm Steigung und 28 cm Auftritt. Die kompakte Variante zeigt einen Aufzugsschacht. Der Aufzug ist unbewegt. Die Grundfläche bleibt frei platzierbar. Der Eingang ist in beiden Varianten 1,80 m breit und 2,20 m hoch. Die vier Bürger maßen mit ihrer aktuellen Pose bei der Prüfung 1,64 bis 1,86 m. Feine Streben und Solarzellenlinien verschwinden ab 38 m Kameradistanz und kehren unter 34 m zurück.

Mit gesetzter `EARTH_URL` für XII, XIV und XV jeweils `HALL=town SCALE_BARRACKS=14 node tests/settlement-scale.mjs` ausführen und die Zahl entsprechend ersetzen. Mit zusätzlichem `SCALE_COMPACT=1` die kleine Variante prüfen. Die Aufnahmen zeigen 45, 33 und 24 m Abstand. `node tests/lodge-epochs-live.mjs` prüft den Wechsel in der laufenden Ansicht einschließlich Bauvorschau und verborgener Gegnerepoche. `node --test tests/modern-town.test.js tests/continental-town.test.js` prüft unter anderem die Dreiecke beider Detailstufen gegen Bauradius und Türzugang.

## Tempel, Hospital und Universität

Die großen Fassungen gibt es in freien Partien auf 2.048 × 2.048 m ab `housing:3`. Alle drei Gebäude übernehmen die Baufläche der großen Kaserne mit der Gebäudekennung 2. Der Baukörper misst 8 × 5 m, der Eingang 1,80 × 2,20 m. Der Bauradius von 6 m lässt Raum für die Treppe. Der Abstand zwischen zwei solchen Gebäuden beträgt mindestens 12,25 m. Die freie Platzierung bleibt stufenlos.

| Gebäude neben Bürgern | Planung für 7,50 × 4,50 m Innenraum | Höhe je Baustil in m |
|---|---|---|
| [Tempel](bilder/tempel-kontinental-nah.jpg) | Sechs Bänke in zwei Gruppen, 1,80 m Mittelgang und Altar | 5,60 / 8,86 / 7,47 / 5,48 |
| [Hospital](bilder/hospital-kontinental-nah.jpg) | Vier Betten zu 2 × 0,86 m und 3,50 m breiter Gang | 5,30 / 5,85 / 5,00 / 4,27 |
| [Universität](bilder/universitaet-kontinental-nah.jpg) | Zwei Lesebereiche mit je 2,85 m Breite und 1,80 m Mittelgang | 6,79 / 7,45 / 6,40 / 6,40 |

Die Innenmaße dienen der Planung der Außenmodelle. Die Räume sind nicht begehbar. Die [Modellübersicht](modelle/spiel.md) enthält alle zwölf Varianten.

**Heilung.** Zum bisherigen Heilradius kommt der Bauradius hinzu. Auf Rang null reicht der [grüne Kreis](bilder/hospital-kontinental-heilung.jpg) somit 8 m vom Mittelpunkt und 2 m über den Bauplatz hinaus. Die Schutzradien von Tempel und Universität reichen bereits über den Bauplatz hinaus und bleiben gleich. Kleinere Karten, Szenarien und ältere Spielstände behalten ihre bisherigen Modelle und Reichweiten.

**Prüfung.** Mit laufendem Testserver und gesetztem `EARTH_URL` prüft `HALL=hospital PROFILE=EE node tests/continental-house.mjs` Bau, Abstand, Sicht des Gegners und Wiederverbindung in zwei Browsern. Für die anderen Gebäude `HALL=temple` oder `HALL=university` setzen. Die Vergleichsbilder entstehen mit `HALL=temple SCALE_BARRACKS=6 node tests/settlement-scale.mjs` für die Epochen 3, 6, 9 und 12.

**Messung.** Chromium 161 mit Vulkan auf einer RTX 5070 Ti erreichte bei 1.920 × 1.080 Pixeln 56 bis 62 Bilder pro Sekunde in den 24 Vergleichsansichten. Die Szene enthält vier Bürger, ein Wohnhaus und eines der drei Gebäude. Die Messung erlaubt keine Aussage zu großen Schlachten.

## Kornspeicher auf Kontinentalkarten

Den großen Speicher gibt es auf 2.048 × 2.048 m ab `housing:4`. Der [Kornspeicher neben Bürgern](bilder/kornspeicher-kontinental-nah.jpg) hat einen 8 × 5 m großen Baukörper und 6 m Bauradius. Das 1,80 × 2,20 m große Tor führt über eine 14 cm hohe Schwelle zum geplanten 2,40 m breiten Mittelgang. Vier Getreideboxen zu je 2,40 × 1,85 m passen daneben. Die Dachhöhen der vier Baustile betragen 5,74 / 6,40 / 6,32 / 6,00 m. Die [späte Bauform](bilder/kornspeicher-kontinental-modern.jpg) trägt Dachlüfter.

**Feldanlage in Version 4 und 5.** Beim [Platzieren eines Feldes](bilder/kornspeicher-kontinental-vorschau.jpg) zeigt ein goldener Kreis die Reichweite jedes fertigen eigenen Speichers mit freiem Platz. Beim [ausgewählten Speicher](bilder/kornspeicher-kontinental-feld.jpg) steht die Belegung, etwa 1/8. Die Feldmitte darf bis zu 10,35 m vom Speicherzentrum entfernt liegen. Damit bleiben wie beim kompakten Speicher 4,35 m ab dem Rand der Baufläche. Der Feldradius bleibt 1,65 m. Die Anpassung dient dem neuen Maßstab. Ertrag, Arbeitstempo und die Grenze von acht Feldern bleiben unverändert. Kleinere Karten, Szenarien und ältere Partien behalten 1,65 m Speicherradius und 6 m Reichweite.

**Prüfung.** `HALL=granary PROFILE=EE node tests/continental-house.mjs` prüft mit gesetztem `EARTH_URL` zwei Browserplätze, freie Platzierung, zu engen Bau, Kriegsnebel, den Feldzähler und die Zuordnung nach Wiederbeitritt. [Simulationstests](../tests/generated-match.test.js) laden einen Spielstand auf dem Rückweg und vergleichen Ablieferung und Replay für beide Speichergrößen. Die [KI](ki.md#feldwirtschaft) nutzt ihre eigenen Suchabstände. Die acht Full-HD-Vergleichsansichten mit vier Bürgern und Wohnhaus erreichten auf einer RTX 5070 Ti in Chromium 161 mit Vulkan 57 bis 62 FPS. Das ist eine kleine Szene.

## Stadtzentrum auf Kontinentalkarten

Stadtzentrum und Hauptstadt zeigen seit #646 das [neue Dorfzentrum](#dorfzentrum-und-hauptstadt-in-allen-epochen). Höhen, Innenräume und Bilder dieser beiden Stufen unten beschreiben das frühere Modell; Bauplatz und Spielregeln gelten weiter.

Das große Stadtzentrum gilt auf 2.048 × 2.048 m ab `housing:5`. Der Bauplatz bleibt beim Ausbau am selben Ort. Der Server reserviert schon für die Siedlung 6 m Radius. Gebäude mit dem gleichen Radius brauchen 12,25 m Abstand zwischen den Mittelpunkten. Bürger können weiterhin aus allen Richtungen anliefern.

| Ausbaustufe | Besetzung | Höhe der vier Baustile in m |
|---|---|---|
| [Siedlung](bilder/siedlung-kontinental.jpg) | 0 bis 4 | 4,52 / 5,77 / 4,66 / 3,53 |
| [Stadtzentrum](bilder/stadtzentrum-kontinental.jpg) | 5 bis 14 | 10,43 / 12,29 / 10,77 / 8,95 |
| [Hauptstadt](bilder/hauptstadt-kontinental.jpg) | 15 bis 50 | 11,31 / 12,69 / 11,45 / 10,20 |

Das Tor misst 1,80 × 2,20 m. Der Baukörper misst 8 × 5 m. Die Siedlung hat ein Geschoss mit vier Arbeitsplätzen. Im Stadtzentrum und in der Hauptstadt nimmt eine gegenläufige Treppe die rechte Seite ein. Sie hat 1,06 m Laufbreite, ein 1 m tiefes Podest und 16 Steigungen von je 18 cm. Bei 2,88 m Geschosshöhe bleiben 2,72 m lichte Höhe. Die Besetzung ist ein Spielwert. Das Spiel simuliert keine Innenräume mit 50 Arbeitsplätzen.

Für die frühe Dachdeckung von Siedlung, Stadtzentrum und Hauptstadt erzeugt der Renderer aus demselben Höhenfeld eine Farbtextur und eine Normalmap. Vier Rinnen je 1,196 m folgen den 29,9 cm auseinanderliegenden Dachleisten. Die separate Oberfläche erhöht die Zahl der Materialgruppen in diesem Stil von vier auf fünf. Grundriss, Tor und Dachhöhe bleiben gleich. [Aufnahmen vom Eingang und vom Dach](planeten.md#materialien-und-horizont).

**Start und Wirtschaft.** Auf der [neuen Startfläche](kartengenerator.md#verteilung) bleibt zwischen den Bauflächen von Stadtzentrum und Kaserne ein Meter Weg. Die KI prüft Minenlager in 7,25 m Abstand vom Erz. Die bisherige Bonusreichweite würde bereits innerhalb der großen Gebäude enden. Ab Version 5 profitieren Minen bis etwa 7,47 m vom Mittelpunkt und zugeordnete Felder bis 10,35 m vom besetzten Speicher. Ab Version 6 reicht der Feldbonus bis 13,50 m. Frühere Partien behalten ihre bisherigen Reichweiten.

**Tests.** `HALL=settlement PROFILE=AoC node tests/continental-house.mjs` prüft mit gesetztem `EARTH_URL` zwei Browserplätze, freie Platzierung, zu engen Bau, Bürgerausbildung, [Ausbau zur Hauptstadt](bilder/hauptstadt-kontinental-partie.jpg) und Wiederbeitritt. Die Simulation prüft beide Übergänge einschließlich Laden und Replay. Die 24 Full-HD-Ansichten der zwölf Modelle mit vier Bürgern und einem Haus erreichten auf einer RTX 5070 Ti in Chromium 161 mit Vulkan 55 bis 61 FPS. Diese Messung gilt für kleine Szenen.

## Felder auf Kontinentalkarten

Auf 2.048 × 2.048 m gelten die großen Felder ab `housing:6`. Ein Feld ist ein kleiner Nutzgarten mit 4 m Bauradius. Zwei mindestens 1,20 m breite Wege teilen das Getreide in vier Beete. In der Mitte bleiben 0,80 m Radius für einen Bürger frei. Die Wege sind Teil des Modells. Die Wegfindung erlaubt weiterhin das Durchqueren der Beete.

| Nahaufnahme | Getreidehöhe bis | Gesamthöhe mit Ausstattung |
| --- | ---: | ---: |
| [Hacke und Korb](bilder/feld-kontinental-3.jpg) | 1,26 m | 1,35 m |
| [Vogelscheuche](bilder/feld-kontinental-6.jpg) | 1,19 m | 1,74 m |
| [Windpumpe](bilder/feld-kontinental-9.jpg) | 1,12 m | 2,97 m |
| [Solarbewässerung](bilder/feld-kontinental-12.jpg) | 1,04 m | 1,75 m |

In der [Bauvorschau](bilder/feld-kontinental-vorschau.jpg) die Feldmitte frei zwischen den beiden Kreisen eines eigenen fertigen Speichers setzen. Der innere Kreis markiert 10,25 m Mindestabstand, der äußere 13,50 m Höchstabstand. Ein [ausgewählter Speicher](bilder/feld-kontinental-bau.jpg) zeigt Belegung und Reichweite. Bis zu acht Felder mit jeweils einem Bürger sind möglich. Arbeitstempo und Ertrag pro Ladung bleiben gleich. Die [KI](ki.md) plant mit 12,50 m Abstand zum Speicherzentrum. Spieler können auch andere Abstände und Winkel wählen.

Für die Vergleichsszene mit vier Bürgern `SCALE_PLOT=9 node tests/settlement-scale.mjs` mit gesetzter `EARTH_URL` ausführen. Die Werte 3, 6, 9 und 12 wählen die vier Baustile. Nahaufnahmen und [Strategieansicht](bilder/feld-kontinental-fern.jpg) ergaben in Chromium bei 1.920 × 1.080 auf einer RTX 5070 Ti 58 bis 62 Bilder/s. Die Messung gilt für ein Feld. Die folgenden Aufnahmen zeigen die neue Fernansicht.

### Acht Felder am Kornspeicher

Ab 25 m Kameraabstand zeichnet der Browser vereinfachte Getreidebüschel und einen gröberen Boden. Unter 22 m wechselt er zurück zu einzelnen Halmen. Der Abstand zwischen den Schwellen verhindert ständiges Umschalten bei kleinen Kamerabewegungen. Im reduzierten Grafikmodus bleibt die Fernansicht aktiv. Geräte, Wege und Baufläche bleiben in beiden Stufen erhalten.

| Acht Felder, Aufnahme aus 62 m | Dreiecke mit voller Detailstufe | Dreiecke in Fernansicht | Ersparnis |
| --- | ---: | ---: | ---: |
| [Hacke und Korb](bilder/feld-ring-3.jpg) | 255.776 | 61.536 | 76 % |
| [Vogelscheuche](bilder/feld-ring-6.jpg) | 266.208 | 71.968 | 73 % |
| [Windpumpe](bilder/feld-ring-9.jpg) | 253.856 | 59.616 | 77 % |
| [Solarbewässerung](bilder/feld-ring-12.jpg) | 252.000 | 57.760 | 77 % |

`SCALE_RING=1 SCALE_PLOT=9 node tests/settlement-scale.mjs` prüft acht Felder bei einer Kamerafahrt von 62 auf 15 und zurück auf 62 m. Die Tabelle zählt die Modellgeometrie der acht Felder ohne Kornspeicher, Gelände und Bürger. Im Browser lagen alle vier Szenen bei 60 bis 62 Bildern/s auf der oben genannten Hardware. Schon der Ausgangstest mit Windpumpen erreichte 60 bis 61 Bilder/s. Eine höhere Bildrate in großen Partien ist damit noch nicht belegt.

## Marinewerft auf Kontinentalkarten

Neue freie Partien auf Wasser-Zufallskarten mit 2.048 m Kantenlänge und Endepoche ab X verwenden `submarines: 4`. Die [Bauvorschau](bilder/werft/vorschau.jpg) zeigt neben dem Gebäude die benötigte Wendefläche im Wasser. Der Baupunkt bleibt frei wählbar. Ist kein Platz für das größte Boot, lehnt der Server die Werft vor der Bezahlung ab. Wird das Becken später durch eigene Stege zu eng, blockiert die Werft neue Bestellungen. Befindet sich ein anderes Boot am Auslieferungspunkt, wartet das fertige Boot in der Schlange.

| Blick | Bisherige Modelle | Neue Kontinentalpartien |
| --- | --- | --- |
| Menschen am Kai | [Nahaufnahme](bilder/werft/vorher.jpg) | [Nahaufnahme](bilder/werft/stufe-14.jpg) |
| Hafenbecken | [Übersicht](bilder/werft/uebersicht-vorher.jpg) | [Übersicht](bilder/werft/uebersicht.jpg) |

Die drei Entwürfe orientieren sich an der Größenordnung bemannter Klein-U-Boote. Die Vorbilder dienen als Längenvergleich. Bewaffnung, Aufbau und Ausrüstung sind eigene Spielentwürfe. Die Messung erfasst sichtbare Geometrie im Stand entlang der Längsachse ohne Kielwasser.

| Stufe | Größenreferenz | Früher | Kontinental |
| --- | --- | ---: | ---: |
| X | [Fenian Ram, 31 Fuß](https://www.patersongreatfalls.org/hollandsub.html) | 2,94 m | [9,31 m](bilder/werft/stufe-10.jpg) |
| XII | [Biber, 9,03 m](https://www.german-navy.de/kriegsmarine/ships/uboats/minisubs/biber/) | 3,26 m | [8,93 m](bilder/werft/stufe-12.jpg) |
| XIV | [Dry Combat Submersible, 12 m](https://www.navalnews.com/naval-news/2020/04/ussocom-accepts-dry-combat-submersible-with-lift-batteries/) | 3,58 m | [11,99 m](bilder/werft/stufe-14.jpg) |

Die Werft behält das Werkstattgebäude und die Größe der Menschen bei. Die seitlichen Führungen stehen jetzt 2,38 m auseinander. Die beiden Schienen liegen 1,24 m auseinander. Die Turmluke misst außen 66 cm, der Deckel 56 cm. Handrad, Handläufe und Rumpfdetails erscheinen in der Nahansicht. Die [Auswahl](bilder/werft/auswahl.jpg) folgt der Längsachse. Das Wrack behält die Rumpfgröße.

Der [Geometrietest](../tests/warship-scale.test.js) misst je 24 Animationsphasen. Der größte Abstand zur Drehachse liegt bei 6,04 m und die größte seitliche Ausladung bei 1,64 m. Alle drei Stufen verwenden dieselbe Spur mit 6,65 m Wenderadius. Rust prüft zusätzlich zur Mittellinie beidseits 1,85 m und 6,65 m Abstand. Der erste Kandidat für die Auslieferung liegt 10 m vor dem Baupunkt. Falls nötig sucht die Werft bis 14 m vor und 3 m neben der Achse. Die Wegsuche arbeitet mit Stichproben. Ausweichmanöver zwischen fahrenden Schiffen bleiben in [#467](https://github.com/flathack/Dawn-to-Orbit/issues/467) offen.

### Maßstab nachprüfen

Mit gesetzter `EARTH_URL` nach dem Docker-Start `SCALE_OCEAN=14 node tests/settlement-scale.mjs` ausführen. Für die früheren Epochen 10 oder 12 einsetzen. `SCALE_BASELINE=1` zeigt die bisherigen Modelle. Der Test prüft Auswahl an Bug, Mitte und Heck sowie Lage und Radius des Wendeplatzes. Chromium 161 erreichte mit Vulkan auf einer RTX 5070 Ti und Ryzen 7 7800X3D bei 1920 × 1080 in der festen Vergleichsszene 59 bis 60 FPS über je 60 Bildintervalle. Die Messung umfasst vier Bürger, eine Werft und ein Boot.

`PROFILE=EE node tests/continental-hunter.mjs` und `PROFILE=AoC node tests/continental-hunter.mjs` prüfen Werftbau, Stapellauf, Fahrt, Wiederbeitritt, beide Aufwertungen und Rückkehr. [Spielstand und Replay](../tests/generated-match.test.js) prüfen die Werftversionen 3 und 4 auf derselben Karte.

## Startrampe in der Kugelpartie

Die [Startrampe in Epoche XV](bilder/kugel-startrampe-559.jpg) steht auf einem runden Fundament mit 8,86 m Durchmesser. Die freie Platzierung nutzt den [Bauradius von 4,50 m](../crates/earth-sim/src/globe/system.rs). Die Schiebetür am Aufzug ist 1,02 m breit und 2,10 m hoch. Die Stufe führt vom Belag auf 0,16 m zur Trittfläche auf 0,34 m. Die Brücke liegt auf Höhe der Kabine, der Blitzschutz reicht bis 14,54 m.

Das [Modell](../web/launchpad.js) hat 9.548 Dreiecke und neun Teilmeshes. Brücke und Raumfähre bewegen sich beim [Start](bilder/kugel-start-560.jpg) unabhängig vom Turm. Rampen desselben Teams teilen die Geometrie. `node --test tests/launchpad.test.js` prüft Radius, Höhe, Türen und Wiederverwendung. `node tests/globe-controls.mjs` prüft den Bau, die Auswahl und das Symbol im Überblick. [Zum Mondflug](planeten.md#kugelpartie-zu-zweit).
