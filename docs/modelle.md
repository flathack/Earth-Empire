# Modell- und Zustandsinventar

[Bildkatalog und CSV](modelle/README.md) · [Externe Modelle einreichen](modelle/lieferung.md)

`node tools/check-models.mjs` inventarisiert jedes katalogisierte Gebäude- und Einheitsobjekt beider Profile je Epoche. Der Bericht nennt Modellfamilie, Bauquelle, Materialien, Animationen, Bau-, Schadens- und Zerstörungszustände sowie fehlende Varianten. Mit `--json` wird der vollständige Datensatz ausgegeben. Die Prüfung in [tests/model-inventory.test.js](../tests/model-inventory.test.js) stellt sicher, dass jedes Objekt mindestens einmal einer bekannten Familie zugeordnet ist und die Epochenzeilen vollständig sind.

```sh
npm run build:kernel
node tools/check-models.mjs
node --test tests/model-inventory.test.js
```

Der CI-Job `river` meldet fehlende Varianten je Profil mit ID, Objektnummer und allen betroffenen Epochen im Buildprotokoll. Das Artefakt `model-inventory` enthält den vollständigen Stand aus `node tools/check-models.mjs --json`. Der Bericht läuft auch nach fehlgeschlagenen Tests, sofern der Kernel gebaut wurde. Die Inventartests prüfen die bekannten Lücken. Aktuell fehlt bei allen sechs Jägern je Profil die Absturzanimation.

## Aktueller Bestand

| Profil | Objekte | Gebäude | Einheiten inkl. Bootsrefits | Epochenzeilen |
| --- | ---: | ---: | ---: | ---: |
| EE | 131 | 25 | 106 | 746 |
| AoC | 132 | 25 | 107 | 826 |

Die Familien umfassen Befestigungen (`fort`), Wunder (`wonder`), Tempel, Hospital, Universität, Haus, Siedlungsstufen (`civic`), Kaserne/Stadt/Bogenschießplatz (`lodge`), Feld/Kornspeicher (`farm`), Hafen (`dock`), Marinewerft (`navalYard`), [Flugplatz](modelle/README.md#flugplatz) (`airfield`), Belagerungswerkstatt (`workshop`), Rammböcke (`ram`), Wurfmaschinen (`stone-launcher`), Geschütze (`field-gun`), Fischerboote inklusive Refits (`vessel`), Kriegsflöße (`war-raft`), Fregatten (`frigate`), [Jagd-U-Boote](modelle/README.md#jagd-u-boote) (`hunter`), [Abfangjäger](modelle/README.md#abfangjäger) (`fighter`) und Personen (`person`). Die sechs Transportbootstufen (`transport`) haben eigene Objekt-IDs. Inventarversion 2 ordnet jeder Stufe einen [Rumpf und ein Wrack](#transportstufen) zu. Die Felder `sharedModel` und `sharedWreck` entfallen. Die Tests vergleichen dafür die Geometrien aller Stufen in jeder verfügbaren Epoche. Die Zuordnung und die Material-/Animationsangaben stehen in [tools/check-models.mjs](../tools/check-models.mjs). Die tatsächlichen Bausteine liegen in den dort genannten Dateien unter `web/`.

Für jedes der elf Kriegsschiffe enthält die JSON-Ausgabe die Flottenstufe sowie Modul und Funktion für das fahrende Schiff und sein [Wrack](#wracks-der-kriegsschiffe). Die Tests laden diese Module, erzeugen beide Modelle und prüfen die Zuordnung von Schleuderer, Rudern, Flagge oder Buggeschütz. Die Epochenzeilen zählen mögliche Modelle ab der jeweiligen Freischaltung. Ein vollständiger Eintrag sagt noch nichts über die Qualität der Nahansicht aus.

## Flugplatz

[Das Modell](../web/airfield.js) baut zuerst die Bahn, dann Hangar und Turm und zuletzt die Signalanlagen auf. Eine eigene Normalenkarte zeigt das gewellte Zinkdach. In Epoche XII wechselt die Grasbahn zur befestigten Bahn. Der Grundriss bleibt gleich. Die [Studioaufnahmen](modelle/README.md#flugplatz) zeigen alle sechs Varianten bei 1024 × 1024 Pixeln in Chromium 151 mit Vulkan auf einer RTX 5070 Ti. Die kontinentale Variante hat 7.622 und 7.962 Dreiecke, die Standardbahn 7.990 und 7.370, das alte Rollfeld 5.362 und 5.690 (jeweils früher und später Baustil). Diese Einzelbilder liefern keine Messung der Bildrate im Spiel.

Die [sechs Jägermodelle](../web/fighter-model.js) verwenden eine Normalenkarte für Blechstöße und Nieten. Die ersten drei haben drehbare Propeller. Die Zuordnung erfolgt über die Stufe, weil in Epoche XI zwei Aufrüstungen möglich sind. Die [Studioaufnahmen](modelle/README.md#abfangjäger) zeigen alle sechs Modelle bei 1024 × 1024 Pixeln mit Chromium und SwiftShader. Eine eigene Absturzanimation fehlt.

## Belagerungswerkstatt, Rammböcke, Wurfmaschinen und Geschütze

Die [Werkstatt](../web/siege-workshop.js) entsteht in drei Phasen vom Fundament über das Tragwerk bis zum Dach. Ab VII kommen [vier Hallen mit eigenen Detailstufen](belagerung.md#werkstattmodelle) hinzu. Die Rost- und Stahlfarben werden durch eine in Rust erzeugte Oberflächentextur ergänzt. Der [Rammbock](../web/ram-model.js) fährt ab Epoche IV mit offenem Rahmen. Die schwere Variante in VI hat eine Abdeckung. Beide Modelle besitzen drehbare Räder und einen schwingenden Balken. Die [Mannschaft](../web/ram-crew.js) hat bewegliche Arme und Beine. Beide Bediener greifen an den mit dem Balken verbundenen Stangen. Der [Rust-Kern](../crates/earth-sim/src/gait.rs) steuert den Schrittzyklus über 1,20 m Fahrweg sowie die Bewegung nach dem Treffer. Mit Mannschaft ergeben sich in den drei Detailstufen 12.736, 5.996 und 4.076 Dreiecke für den offenen und 16.556, 6.528 und 4.556 für den schweren Rammbock. [Trümmer](../web/ram-wreck.js) übernehmen die Ausrichtung des Fahrgestells. Siehe [Bildvergleich](belagerung.md#bedienmannschaft).

Ab Epoche IV stehen Katapult und Steinwerfer zur Verfügung. In Epoche VI kommen Tribok und Balliste als Aufwertungen hinzu. Die vier [Wurfmaschinen](../web/launcher-model.js) teilen sich die Modellfamilie `stone-launcher`. Katapult und Steinwerfer haben unterschiedlich lange Wurfarme. Beim Tribok bewegen sich zusätzlich Gegengewicht und Schleuder. Die Balliste führt den Stein auf einem Schlitten, die Sehne folgt beiden Wurfarmen. Das [gemeinsame Fahrgestell](../web/siege-chassis.js) liefert Räder und Materialien auch für die Rammböcke. Das Inventar erfasst Radbewegung, Abschuss, Nachladen und Zerstörung für jeden Typ.

Die 13 [Geschütze](../web/gun-model.js) der Familie `field-gun` verwenden ab VII vier Fahrgestelle. Die frühen Kanonen tragen ihre Rohre auf Holzlafetten. Die Bombarde steht auf einem niedrigen Bett. Artillerie, Haubitze und die beiden Panzerabwehrkanonen haben Spreizlafetten und Gummireifen. Die späteren Fahrzeuge tragen Geschütze oder Raketenwerfer auf einem gepanzerten Rumpf. Die Varianten unterscheiden sich in Rohrlänge, Kaliber, Neigung und Material. Der sichtbare Rückstoß verändert den simulierten Zielpunkt nicht. Das Inventar zählt alle möglichen Ausbildungsstufen einer Epoche, auch wenn ein Spieler nach einer Aufwertung nur noch die höhere Stufe ausbilden kann.

Die [Belagerungstürme](../web/siege-tower-model.js) rollen mit vier Rädern und passen die Achsen dem Boden an. An einer sichtbaren, fertigen Mauer senkt sich die Brücke in 0,68 Sekunden. Die Seile folgen den Aufhängepunkten. In den drei Detailstufen ergeben sich 9.432, 4.456 und 3.528 Dreiecke für den einfachen und 11.900, 4.876 und 3.948 für den schweren Turm. Die [Ausladevorschau](belagerung.md#bedienung-der-belagerungstürme) verwendet denselben Rust-Kern wie der Server.

## Bootsrefits

Die vier Refitstufen des Fischerboots erhalten eigene Silhouetten. Stufe 1 ergänzt Bronzebänder, Steven und Wimpel, Stufe 2 ein Achterdeck samt höherem Mast und Toppsegel, Stufe 3 ein offenes Motorboot mit Schornstein und Kiste und Stufe 4 ein Motorboot mit Radarbogen, Rettungsring und zwei Außenbordern. Die Teamfarbe bleibt an Segeln, Aufbauten und Wimpeln sichtbar. `web/view.js` übergibt `e.level` an `fishingModel` und ersetzt eine vorhandene Bootsinstanz beim Aufwerten sofort durch das neue Modell; bei einem Replay-Rücksprung oder Neuladen entsteht wieder die gespeicherte Stufe. Auswahl, Position und private Spieldaten bleiben unverändert. Die Fischerbootstufe hat keinen Einfluss auf Transportboote.

**Motorboote im Größenvergleich** mit vier Bürgern am Ufer [vorher](bilder/modelle/motorboote-vorher.jpg), [heute](bilder/modelle/motorboote.jpg) und [aus der Übersicht](bilder/modelle/motorboote-uebersicht.jpg). Die geschlossenen Steuerhäuser der Stufen 3 und 4 waren nur 33 und 35 cm hoch. Die offenen Steuerstände haben einen 46 cm breiten Sitz mit 43 cm Sitzhöhe ab Deck und ein Lenkrad mit 34 cm Durchmesser. Die Boote fahren weiterhin ohne sichtbare Besatzung.

Die modernen Ausleger belegen jetzt insgesamt 1,17 statt 1,55 m Breite. Beim parallelen Anlegen auf der Flusskarte beträgt der Abstand der Bootsmitte zur Flussmitte 1,40 m. Am kürzesten modernen Steg reicht die Ladung bis auf 2,01 m an die Flussmitte heran. Die [Geometrieprüfung](../tests/vessel-models.test.js) misst den engsten Abstand an 18 Hafenpositionen je Ufer. In 32 Wellenpositionen bleibt über 1 cm zwischen den Begrenzungsboxen der fertigen Modelle. Schräges Anlegen und Wendemanöver auf Zufallskarten sind in [#467](https://github.com/flathack/Dawn-to-Orbit/issues/467) offen.

Mit `SCALE_MOTORS=1 node tests/settlement-scale.mjs` gegen den Docker-Server bei gesetzter `EARTH_URL` nachstellen. In Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 erreichte die Szene über jeweils 60 Bildintervalle 61 FPS aus 10 m und 60 FPS aus 26 m Entfernung.

![Fünf Bootsstufen im Modellvergleich](bilder/modelle/boote.jpg)

Die Aufnahme zeigt die Stufen 0 bis 4 in einem eigenen Studiolicht bei 1500 × 650 Pixeln, erzeugt mit Chromium 151.0.7922.34 und SwiftShader. Sie belegt die unterscheidbaren Aufbauten und Teamfarben, keine Bildrate. [tests/vessel-models.test.js](../tests/vessel-models.test.js) prüft unterschiedliche Geometrie, endliche Grenzen, Schatteneinstellungen und Teamfarben aller Stufen sowie die unveränderte Transportvariante. `node tests/refits.mjs` erzeugt die Aufnahme gegen den laufenden Spielserver reproduzierbar unter `build/refits/boats.jpg`.

Bei eigenen Booten wechselt das Modell nach Abschluss der Aufwertung und beim Zeitsprung im Replay. Die Auswahl bleibt am Boot. Fremde Sichtkontakte ohne Stufenangabe zeigen das Grundmodell. Transportboote behalten ihren Aufbau. `node tests/live-refits.mjs` prüft die Geometrie aller fünf Stufen in derselben Spielszene für EE und AoC gegen den laufenden Server.

## Ruinen

Zerstörte fertige Gebäude hinterlassen eine typabhängige Ruine. [web/ruins.js](../web/ruins.js) erzeugt für alle 25 Gebäudetypen eigene Trümmerfelder aus Mauerresten, Steinblöcken und verkohlten Balken; Wunder erhalten größere Sockelreste und gebrochene Säulen, Felder eine niedrige Erdschicht mit Zaunresten, der Hafen gebrochene Pfähle, Bretter und ein loses Seil. Die Modelle werden je Typ einmal erzeugt und im Client auf höchstens 48 gleichzeitige Ruinen begrenzt. Bei einem neuen Spielstand, einem Replay-Sprung oder dem Neuladen werden sie mit der Szene geleert. Geplante Fundamente und noch im Bau befindliche Gebäude hinterlassen keine Ruine.

![Ruinen von Wunder, Wohnhaus, Feld, Turm, Mauer und Hafen](bilder/modelle/ruinen.jpg)

Die Studioaufnahme zeigt sechs Beispiele bei 1500 × 640 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, wiederum ohne Aussage zur Bildrate. [web/ruins.js](../web/ruins.js) wird durch [tests/ruins.test.js](../tests/ruins.test.js) für alle Katalogtypen, endliche Grenzen, Schatteneinstellungen, Geländehöhe, Begrenzung und Zurücksetzen geprüft. `node tests/ruins.mjs` erzeugt die Aufnahme unter `build/ruins/sites.jpg`. Das Verhalten in einer laufenden Partie mit Zerstörung und die visuelle Abnahme am fertigen Spielbild stehen weiterhin aus.

## Transportstufen

Die [Hafenauswahl](bilder/transport/rumpf/auswahl.jpg) zeigt einen beladenen Kupfertransporter in einer laufenden Partie. Die folgenden Aufnahmen vergleichen die Stufen bei gleicher Kamera in einer kontrollierten Szene. Für die Wrackbilder entfernt der Test das Schiff im nächsten sichtbaren Takt.

| Ab Epoche | Schiff | Untergang |
| --- | --- | --- |
| II | [Transportboot](bilder/transport/rumpf/hull-0.jpg) | [Wrack](bilder/transport/rumpf/wreck-0.jpg) |
| III | [Kupfertransporter](bilder/transport/rumpf/hull-1.jpg) | [Wrack](bilder/transport/rumpf/wreck-1.jpg) |
| IV | [Bronzetransporter](bilder/transport/rumpf/hull-2.jpg) | [Wrack](bilder/transport/rumpf/wreck-2.jpg) |
| VIII | [Kaiserlicher Transporter](bilder/transport/rumpf/hull-3.jpg) | [Wrack](bilder/transport/rumpf/wreck-3.jpg) |
| X | [Dampftransporter](bilder/transport/rumpf/hull-4.jpg) | [Wrack](bilder/transport/rumpf/wreck-4.jpg) |
| XIII | [Gargantua-Transporter](bilder/transport/rumpf/hull-5.jpg) | [Wrack](bilder/transport/rumpf/wreck-5.jpg) |

Bis 32 m Kameradistanz bewegt [der Client](../web/ferry-model.js) je nach Aufwertung Ruder, Flagge, Lasthaken oder Radar. Auf größere Entfernung und in reduzierter Grafik blendet die [Rust-Funktion](../crates/earth-sim/src/transport.rs) die Details aus. Die fünf Aufwertungen benötigen dann je 2–3 statt 4–7 Zeichenaufrufe für das Modell. Die Teamfarbe bleibt sichtbar.

Mit laufendem Docker-Server führen `FERRY=1 node tests/frigate-gallery.mjs` und `FERRY=1 WRECK=1 node tests/frigate-gallery.mjs` den Vergleich aus. Bei 1920 × 1080 erreichte die pausierte Szene mit einem Gargantua-Transporter über drei Sekunden 60 FPS auf Ryzen 7 7800X3D, RTX 5070 Ti und Chromium 151.0.7922.34 mit Vulkan. Die Messung erfasst keine Schlachtlast.

## Wracks

[web/wrecks.js](../web/wrecks.js) erzeugt für die fünf Fischerbootstufen und die sechs Transportstufen jeweils ein dunkles Wrack aus gebrochenem Rumpf, Balken und Planken. Bis zu 32 Wracks schaukeln pro Szene im Wasser. Beim Laden und beim Sprung im Replay wird die Szene zurückgesetzt.

Der Client vergleicht aufeinanderfolgende Zustände während einer laufenden Partie. Bei doppeltem Live-Tempo liegen zwei Takte zwischen den Paketen, beim Replay jeweils einer. Fremde Boote müssen nach dem Verschwinden noch mit ihrer gesamten letzten Zellnachbarschaft in Sicht liegen. Die schnellste Fregatte fährt in zwei Takten 0,85 Meter. Auf der kleinsten Karte ist eine Zelle der Sichtmaske einen Meter breit. Bei mehr als zwei Plätzen muss ein weiteres Objekt desselben Besitzers aktuell sichtbar sein. Andernfalls könnte der Spieler aufgegeben haben. Dadurch kann das letzte tatsächlich versenkte Boot ohne Wrack bleiben. Der Client erhält keine weiteren privaten Spielerdaten.

![Wracks der Bootsstufen 0 bis 4 und des Transportboots](bilder/modelle/wracks.jpg)

Die Studioaufnahme zeigt sechs Beispiele bei 1500 × 650 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/wrecks.test.js](../tests/wrecks.test.js) prüft die sechs Modelle, endliche Grenzen, Schatten, Begrenzung, Schwebeanimation, Zurücksetzen und die Sichtbarkeitsprüfung. [tests/wrecks-live.mjs](../tests/wrecks-live.mjs) prüft in beiden Profilen eigene und sichtbare fremde Boote, einen Kontakt am Sichtrand sowie das Zurücksetzen über die echte Szenenschnittstelle. `node tests/wrecks.mjs` erzeugt die Aufnahme unter `build/wrecks/boats.jpg`. Die folgenden Aufnahmen ergänzen den Studiotest um ein Gefecht.

### Deckausrüstung

Auf den drei [Segelfregatten](bilder/marine/hull-7.jpg) ergänzen Wanten, Webleinen, Blöcke, Anker und Hecklaternen die Decks. Die [Dampfschiffe](bilder/marine/hull-9.jpg) tragen unter anderem Davits, Rettungsringe und Signalleinen. Die [Juggernaut](bilder/marine/hull-10.jpg) hat Rettungskapseln und zusätzliche Antennen. Drei Seeleute teilen sich pro Schiff ein Mesh. Sie bewegen sich mit dem Rumpf. Der [Maßstab der Wasservögel](flussufer.md#vögel-im-flusstal) wurde angepasst (#273). Die [Arbeitsbewegungen](#bewegungen-an-deck) unterscheiden sich nach Schiffstyp (#274).

[Rust](../crates/earth-sim/src/navy.rs) schaltet die Ausrüstung bei 32 m Kameradistanz zum jeweiligen Schiff ein und die Deckwache bei 18 m. Beim Herauszoomen gelten 34 bzw. 20 m, damit die Details an der Grenze stabil bleiben. Reduzierte Grafik lässt beide Gruppen aus. In der Nähe kommen je Modell 2–3 Zeichenaufrufe und 3.086–4.318 Dreiecke hinzu.

[Zwölf Schiffe am Fluss](bilder/marine/fleet.jpg) zeigt eine kontrollierte Aufstellung mit je zwei Exemplaren der Stufen 5–10. Im Spiel werden alle Schiffe eines Spielers zusammen aufgewertet. Der Test animiert die Modelle ohne Netzwerkverkehr oder Gefechtsberechnung. Nach dem Durchlauf aller elf Einzelmodelle misst er an jeder Zoomstufe drei Sekunden lang die Abstände zwischen gerenderten Bildern.

`FLEET=1 node tests/frigate-gallery.mjs` prüft die volle Darstellung. Mit `LITE=1` wird die reduzierte Grafik geprüft. Die Messung lief mit Docker, Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151.0.7922.34 und ANGLE/Vulkan bei 1920 × 1080. Vor der Änderung, danach und in reduzierter Grafik erreichte die Szene bei 16, 26 und 48 m jeweils 60 FPS. Im letzten Durchlauf mit voller Grafik lag das 95. Perzentil der Bildabstände bei 17,2, 18,0 und 19,1 ms. Bei 16 m trugen alle zwölf Schiffe Ausrüstung und neun eine sichtbare Deckwache. Bei 26 m blieb die Ausrüstung auf allen zwölf Schiffen sichtbar, bei 48 m entfielen beide Gruppen vollständig.

### Bewegungen an Deck

Die Seeleute der Segelfregatten holen Leinen ein. Auf den Dampfschiffen hebt der Ausguck die Hand an die Stirn. Bei Kurswechseln lehnen sich die Figuren zur Seite. Beim Schuss gehen sie in die Knie und richten sich wieder auf.

| Schiff | Arbeit | Kurswechsel | Schuss |
| --- | --- | --- | --- |
| Königsfregatte | [Leine einholen](bilder/marine/watch-7-work.jpg) | [Backbord](bilder/marine/watch-7-turn.jpg) | [Abstützen](bilder/marine/watch-7-brace.jpg) |
| Warrington | [Ausguck](bilder/marine/watch-9-work.jpg) | [Backbord](bilder/marine/watch-9-turn.jpg) | [Abstützen](bilder/marine/watch-9-brace.jpg) |

[Rust](../crates/earth-sim/src/deck.rs) bestimmt Rhythmus, kürzesten Drehwinkel und Dauer der Reaktion. Der [Client](../web/deck-motion.js) verwendet die sichtbare Ausrichtung und das vom Server freigegebene Schussereignis. Ist das Ziel verdeckt, entfällt die Schussreaktion. Ein Sprung in der Wiederholung verwirft vorherige Ereignisse. Eine Pause hält die Pose. Beim Einstieg mitten in eine Reaktion wird diese erst ab einem neu sichtbaren Ereignis gezeigt.

Die drei Figuren bleiben ein gemeinsames Mesh je Schiff. Vier zusätzliche Posen mit Positionen und Normalen belegen zusammen 471.744 Byte Rohdaten je Rumpfmodell. Die Schiffe einer Stufe teilen sich diese Geometrie und besitzen getrennte Animationsgewichte. Außerhalb der Nahansicht werden die Posen weder aktualisiert noch gezeichnet.

`WATCH=1 FLEET=1 node tests/frigate-gallery.mjs` erzeugt die sechs Aufnahmen aus kontrollierten Sichtbildern und prüft anschließend die Zwölf-Schiffe-Szene. Auf der oben genannten Hardware blieben bei 16, 26 und 48 m jeweils 60 FPS erhalten. Das 95. Perzentil der Bildabstände betrug im letzten Lauf 17,5, 17,3 und 17,1 ms. Die Messung erfasst die laufenden Arbeitsbewegungen. Kurswechsel und Feuer wurden separat in der Galerie und mit [Simulationstests](../tests/deck-motion.test.js) geprüft.

## Wracks der Kriegsschiffe

Bei einem sichtbaren Untergang wählt der Client anhand des letzten sichtbaren Schiffs die passende Variante. [Kriegsflöße](../web/raft-wreck.js) zerbrechen in zwei gebundene Stammreihen mit Maststumpf, Schildresten und bei der verstärkten Variante Kupferbeschlägen. [Größere Rümpfe](../web/frigate-wreck.js) zeigen gebrochene Spanten sowie je nach Bauart abgerissene Ruder, Segelreste oder beschädigte Aufbauten. Alle Teile eines Wracks teilen sich ein Mesh. [Rust](../crates/earth-sim/src/wreck.rs) berechnet Eintauchen, Neigung und Schaukeln nach der visuellen Uhr. Bei pausiertem Replay ruht das Wrack.

| Kriegsfloß | Königsfregatte | Juggernaut |
|---|---|---|
| [Stammreihen und Schilde](bilder/marine/wracks/stufe-0.jpg) | [Gebrochene Masten](bilder/marine/wracks/stufe-7.jpg) | [Gefluteter Stahlrumpf](bilder/marine/wracks/stufe-10.jpg) |

`WRECK=1 node tests/frigate-gallery.mjs` prüft alle elf Stufen in einer kontrollierten Szene. `node tests/wrecks-live.mjs` übergibt die vom Server gefilterten Ansichten einer simulierten Flucht an den Browser. Das rote Floß fährt mit 220 LP in einem Schritt von x = −43,9 m nach −44,275 m. [Vorher](bilder/marine/wracks/EE-0.jpg) ist es am Rand sichtbar. [Danach](bilder/marine/wracks/EE-1.jpg) ist weder Schiff noch Wrack zu sehen. Bei einem Wechsel des betrachteten Spielers werden die bisherigen Wracks verworfen. Die Modelle unterliegen derselben Sichtmaske wie die Schiffe.

Im Docker-Test mit je zwei Browsern prüft `PROFILE=EE node tests/war-raft-live.mjs` das [Kriegsfloß](bilder/marine/victory.jpg), `REFIT=1 PROFILE=AoC node tests/war-raft-live.mjs` das [verstärkte Floß](bilder/marine/wracks/verstaerkt.jpg). Beide Läufe bestätigten das richtige Wrack nach dem letzten Treffer. Im Vordergrundfenster bei 1920 × 1080 erreichte Chromium 151 über ANGLE/Vulkan auf RTX 5070 Ti und Ryzen 7 7800X3D im dreisekündigen Gefechtsausschnitt vor dem Untergang 57,3 FPS in EE und 58,3 FPS in AoC. Die Werte gelten für dieses Duell. Die neun späteren Schiffe wurden in der kontrollierten Szene geprüft.

## Todesanimationen

[web/bodies.js](../web/bodies.js) lässt gefallene Figuren kurz liegen, statt sie sofort zu entfernen. Der vorhandene Figurenknoten wird mit seinem Skelett und seiner letzten Pose in eine eigene Gruppe gehängt, in 550 ms zur Seite gedreht, 5,5 s gehalten und anschließend langsam abgesenkt und freigegeben. Die Fallseite ist aus der Kennung abgeleitet; höchstens 64 Körper bleiben gleichzeitig, bei Reset oder Neuladen werden sie geleert.

Die Erkennung ist konservativ: Eigene Figuren und bestätigt sichtbare fremde Figuren mit vollständig sichtbarer Zellnachbarschaft erhalten eine Animation nur bei fortlaufenden Takten (einschließlich zwei Takten bei doppeltem Live-Tempo). Bei mehr als zwei Plätzen muss ein weiterer aktueller Kontakt desselben Besitzers sichtbar sein, damit eine Aufgabe nicht als Tod erscheint. Keine Animation entsteht an Replay-Sprüngen, bei Besitzerwechsel/Bekehrung, wenn die Kennung in Passagierdaten eines Transportboots liegt, bei einem sichtbaren Boot in 6,5 m Nähe oder im 7,5-m-Radius um schiffbares Wasser; damit wird ein Einschiffen in ein verdecktes Transportboot nicht als Tod fehlgedeutet. Figuren, die in der Nähe von Wasser fallen, bleiben ohne Effekt.

![Fünf Stufen der Todesanimation](bilder/modelle/tode.jpg)

Die Studioaufnahme zeigt Stehen, 0,12 s, 0,30 s, 0,55 s und 2 s nach dem Fall bei 1400 × 620 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/bodies.test.js](../tests/bodies.test.js) prüft Fallwinkel, Haltezeit, Begrenzung, Aufräumen und die Wasserprüfung; [tests/bodies-live.mjs](../tests/bodies-live.mjs) prüft eigene und sichtbare fremde Figuren, die Nähe zu Wasser, doppeltes Tempo, Replay-Sprünge und mögliche Aufgabe über die echte Szenenschnittstelle. `node tests/bodies.mjs` erzeugt die Aufnahme unter `build/bodies/figures.jpg`. Die visuelle Abnahme in einer vollen Schlacht steht weiterhin aus.

Auch nahe einer möglichen Personalaufnahme oder einer fremden Baustelle kann eine Figur ohne Tod verschwinden. Bei diesen mehrdeutigen Kontakten entfällt der Effekt, auch wenn dort tatsächlich jemand fällt.

## Reitermodelle

[Der Bogentest](../tests/archer.test.js) prüft Pferd, Streitwagen und Elefant am Hang bei 7, 38 und 72 m Detaildistanz. In Ruhe, bei zwei Bewegungsschritten und zu vier Schusszeitpunkten muss die Griffmitte innerhalb der Hüllbox der verformten Hand liegen. Bei aufgelegtem Pfeil prüft der Test auch die Nocke an der Zughand. Der Sitzpunkt folgt der Neigung und Schrittbewegung. Die Sitzmaße gelten vor der Skalierung des Pferdemodells und werden nicht erneut mit 1,02 multipliziert. Die Hüllboxen belegen keine exakte Fingerstellung.

Kontrolle auf 912dccf mit `CLOSEUP=1 GPU=1 node tests/mounted-combat.mjs` am lokalen Rust-Server, zwei Clients, EE IV und VI, Chromium 161.0.8219.4 mit Vulkan, RTX 4090, Ryzen 9 9900X3D, 1920 × 1080. Beide Brückenansichten erreichten über 60 Bildintervalle jeweils 60 FPS. Beide Clients meldeten dieselben ersten zwei Treffer je Einheit im Abstand von vier Schritten. Die rückwärtige Kamera zeigt die Hand nur eingeschränkt.

Der [Streitwagen](../web/chariot.js) hat einen offenen Einstieg, einen Boden aus einzelnen Planken, Speichenräder und zwei Deichseln am Brustgeschirr. Das [Pferd](../web/horse.js) trägt Zaumzeug, Mähne und Satteldecke. Der [Elefant](../web/mounts.js) trägt eine Decke mit Gurten und eine hölzerne Plattform. Fell, Haut, Leder und Wagenholz haben eigene Oberflächen. Die Übergänge an den Gelenken und die Ausrichtung der Fellhaare an einzelnen Körperteilen brauchen noch Arbeit für realistische Nahaufnahmen.

![Drei Reitermodelle im Vergleich](bilder/modelle/reiter.jpg)

[Studioaufnahme](../tests/mounts.mjs) in Chromium 151 mit SwiftShader, 1400 × 650. [Rust](../crates/earth-sim/src/gait.rs) berechnet die Fußbahn in Abhängigkeit von der Schrittphase. Die Darstellung verwendet den zurückgelegten Weg, führt Oberbein, Unterschenkel und Fuß und dreht die Wagenräder passend zur Strecke. Die Standphase gleicht die Bewegung auf ebenem Grund aus. Auf unebenem Gelände werden außerdem die einzelnen Standbeine angepasst. Kleine Beschläge, Nägel und andere Details entfallen beim Herauszoomen ab 24 m oder im reduzierten Modus.

[Modelltests](../tests/mounts.test.js) prüfen unabhängige Posen, Teamfarben, geteilte Geometrie und den Bodenkontakt über einen Schritt. [Szenentests](../tests/mounts-live.mjs) prüfen Auswahl, Gang und Entfernen in EE und AoC. [Netztests](treffer.md#berittene-bogenschützen) prüfen die Schüsse. Mit `CLOSEUP=1 node tests/mounted-combat.mjs` entstehen die Brückenansichten.

### Elefanten in Bewegung

[Vorher](https://github.com/flathack/Dawn-to-Orbit/blob/e8e26f9/docs/bilder/stall/kriegselefant.jpg) und [nachher](https://github.com/flathack/Dawn-to-Orbit/blob/38640b7/docs/bilder/stall/kriegselefant.jpg) mit identischer Kamera nach Ausbildung, Sammelpunkt und Neuladen. Für die Aufnahmen im Docker-Spiel mit Chromium 151 und NVIDIA Vulkan lief `TRAMPLE=1 GALLERY=1 GPU=1 node tests/stable.mjs`. Der zweite Start erreichte 60 (EE) und 59 (AoC) Bildcallbacks pro Sekunde über drei Sekunden. Der erste Start blieb beim Laden hängen (#300).

Beim Kriegselefanten und beim Elefantenbogenschützen schwingt der [Rüssel](../web/elephant-trunk.js) mit dem Gang. [Rust](../crates/earth-sim/src/gait.rs) steuert die beiden Gelenke über die zurückgelegte Strecke. Die Spitze folgt zeitversetzt. Beim Halt kehrt sie in die gebogene Ruheform zurück. [Ohren, Augenlider und Stoßzähne](../web/elephant-face.js) teilen Geometrie zwischen Tieren derselben Einheit. Halsriemen und Ohr überlagern sich in der Nahansicht noch stellenweise. Die Falten am Rüssel wirken regelmäßig und die Füße brauchen weitere Arbeit (#228).

Vergleich mit e8e26f9, Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151, Vulkan, 1920 × 1080. Je 20 Bogenschützen auf Pferden, Streitwagen und Elefanten. Die Kamera im Modelltest bleibt fest. Die Distanz bestimmt die Detailstufe. Alle sechs Durchläufe über 60 Intervalle erreichten 60 FPS.

| Distanz | Dreiecke vorher → nachher | Zeichenaufrufe | Geometriepuffer in Byte |
|---|---:|---:|---:|
| 7 m | 2.129.280 → 2.240.240 | 198 → 208 | 945.888 → 1.079.848 |
| 38 m | 391.280 → 401.120 | 173 → 178 | 702.192 → 759.480 |
| 64 m | 222.280 → 220.520 | 173 → 178 | 612.692 → 656.260 |

`MOUNT_INSTANCE=1 MOUNT_PROFILE=1 MOUNT_DISTANCE=7 GPU=1 node tests/mount-budget.mjs` mit und ohne `MOUNT_BASE=e8e26f9` wiederholen, dann mit 38 und 64. Alle Detailstufen gemeinsam benötigen 1.532.148 statt 1.361.812 Byte für eindeutige Geometriepuffer der Reittiere und Wagen. Die Zahlen enthalten weder Texturen noch Treiberspeicher. Eine Landschaft und größere Schlachten sind hier nicht enthalten.

### Belastete Elefantenfüße

[Vorher](https://github.com/flathack/Dawn-to-Orbit/blob/590eef4/docs/bilder/stall/kriegselefant.jpg) und [nachher](bilder/stall/kriegselefant.jpg) am selben Sammelpunkt. Der Backenriemen verläuft von der Stirnplatte am Auge vorbei unter den Kiefer. Der [Vorderfuß](../web/elephant-feet.js) ist breiter, der Hinterfuß länglicher. Abgeflachte Hornplatten ersetzen die runden Nägel. [Rust](../crates/earth-sim/src/gait.rs) steuert über die Schrittphase das Einsinken des Polsters. Die maximale Stauchung vorne um 8,5 % und hinten um 7 % ist eine gestalterische Annahme. Der Fuß wird um die Mitte der Auflagefläche breiter, das Volumen bleibt gleich. Die Animation verändert weder Simulation noch Reichweite.

[Tests](../tests/mount-ground.test.js) messen die tatsächlichen Sohlenpunkte auf einer geneigten Ebene mit drei Laufrichtungen und wechselnder Detailstufe. Unebenheiten innerhalb eines einzelnen Fußabdrucks werden nicht separat nachgebildet. Für beide Profile ergaben sich am Stall in 1920 × 1080 jeweils 60 Bildcallbacks pro Sekunde über drei Sekunden.

Im Modelltest wie oben mit `MOUNT_BASE=590eef4` blieben 60 gemischte Reiter bei 60 FPS und 208 / 178 / 178 Zeichenaufrufen. Die Puffer über alle Stufen sanken von 1.532.148 auf 1.521.732 Byte. Bei 7 m sank die Dreieckszahl von 2.240.240 auf 2.221.520. Bei 38 m stieg sie von 401.120 auf 414.560 und bei 64 m von 220.520 auf 226.920.

### Pferdeanatomie und organische Rüsselfalten

Auf Basis der Brücken-Nahaufnahmen (`CLOSEUP=1 GPU=1 node tests/mounted-combat.mjs`, 1920 × 1080, RTX 4090, Chromium 161.0.8219.4 / Vulkan) wurden zwei offene Punkte aus #228 überarbeitet:

- **Pferdeanatomie** ([horse.js](../web/horse.js), [mounts.js](../web/mounts.js)): Vorder- und Hinterbeine besitzen jetzt getrennte Anatomien (Schulter/Unterarm/Karpus/Röhrbein/Fesselkopf/Fessel/breiterer Vorderhuf vorn, Kruppe/Knie/Unterschenkel/ausgeprägtes Sprunggelenk/Röhrbein/Fesselkopf/schmalerer Hinterhuf hinten) bei unverändertem Sohlenkontakt (`-ankle`). Kopf und Hals erhalten einen schlankeren Nasenrücken, Augenbrauen- und Nüsternkontur, Schopf, Kehlriemen, Sattelzwiesel/After sowie Steigbügel mit Bügeleisen (`fine`-Stufe) und mehrlagigen Schweif. Alle bestehenden Stall- und Streitwagen-Geschirre bleiben kompatibel.
- **Organische Rüsselfalten** ([gait.rs](../crates/earth-sim/src/gait.rs), [elephant-trunk.js](../web/elephant-trunk.js)): `trunk_crease` in Rust ersetzt den regelmäßigen Kosinusring durch verzerrte Faltenabstände, wechselnde Faltentiefe, stärkere Ausprägung an der vorderen Rüsselkrümmung gegenüber der weicheren Unterseite sowie glattes Auslaufen an beiden Segmentgelenken.

Vergleich mit `8ce8fa0` auf Ryzen 9 9900X3D, RTX 4090 (Treiber 620.85.02), Chromium 161.0.8219.4 / Vulkan bei 1920 × 1080 (`MOUNT_INSTANCE=1 MOUNT_PROFILE=1 GPU=1 node tests/mount-budget.mjs`, 60 gemischte Reiter). Alle Durchläufe erreichten 60 FPS (p95-Bildzeit 16,7–16,8 ms; `EE-4` und `EE-6` im Brücken-Nahvergleich ebenfalls 60 FPS); die eindeutigen Geometriepuffer über alle drei Detailstufen sanken von 1.521.732 auf 1.504.196 Byte bei unveränderter Texturzahl (56 / 56 / 44).

| Distanz | Dreiecke vorher → nachher | Zeichenaufrufe | Geometriepuffer in Byte | GPU p50 / p95 (ms) |
|---|---:|---:|---:|---:|
| 7 m | 2.400.080 → 2.381.520 | 208 → 214 | 1.045.560 → 1.028.024 | 0,29 / 0,29 |
| 38 m | 477.440 → 477.440 | 178 → 178 | 688.392 → 670.856 | 0,13 / 0,14 |
| 64 m | 253.560 → 253.560 | 178 → 178 | 577.172 → 559.636 | 0,11 / 0,11 |

Gelenkübergänge bei extremen Schrittphasen, die Ausrichtung einzelner Fellhaare und die abschließende visuelle Materialabnahme bleiben in #228 offen.

### Materialien der Reitermodelle

Der [Rust-Generator](../tools/assets/src/bin/finishes.rs) erzeugt aus periodischem Rauschen kurze Fellhaare, Hautfalten, Lederporen und Holzmaserung. Aus dem Projektverzeichnis mit `cargo run --locked --manifest-path tools/assets/Cargo.toml --bin finishes` neu erzeugen. Die Tests prüfen die Kachelränder und die Länge der Normalen. Alle zwölf PNG-Dateien unter `web/mounts/` gehören zum Browser-Client.

Jede Oberfläche hat drei lineare Karten mit 256 × 256 Pixeln für Helligkeit, Rauheit und Tangentenraum-Normalen. Die [Materialverwaltung](../web/mount-finishes.js) lädt sie beim ersten Auftreten der jeweiligen Einheit und teilt die Texturen über Farbvarianten und Teams. Bis zum Laden bleibt die Grundfarbe sichtbar. Die fernste Detailstufe nutzt gemittelte Werte. Schon geladene Karten bleiben zum erneuten Heranzoomen im Cache.

Die PNG-Dateien umfassen zusammen 820.576 Byte. Bei RGBA8 mit vollständiger Mipmap-Kette ergeben sich rechnerisch rund 4 MiB für die zwölf Karten. Das ist eine Abschätzung ohne Treiber- oder Browser-Overhead. Der Studiotest prüft die tatsächliche Auflösung, die getrennten Kanäle und die gemeinsame Nutzung in Chromium.

Vergleich mit `MOUNT_COUNT=600 MOUNT_DISTANCE=64 node tests/mount-budget.mjs` bei 1920 × 1080 auf der RTX 5070 Ti, Chromium 151 mit ANGLE/Vulkan. Für den früheren Stand zusätzlich `MOUNT_BASE=48b0587 MOUNT_INSTANCE=1` setzen, damit das Instancing in beiden Fällen aktiv bleibt. Jeweils 731 Zeichenaufrufe und 2.222.800 Dreiecke bei 612.692 Byte aktiven Geometriepuffern für Tiere und Wagen.

| Fernansicht | Texturen im Renderer inkl. Figuren | FPS in drei Läufen |
| --- | ---: | --- |
| 48b0587 | 602 | 26, 17, 18 |
| Alle neuen Karten auch in der Ferne | 613 | 25, 19, 26 |
| Vereinfachte Fernmaterialien | 601 | 35, 25, 23 |

Die Streuung bei paralleler Rechnerlast lässt keine belastbare Aussage über einen Geschwindigkeitsgewinn zu. Der Test zeichnet die menschlichen Figuren einzeln, ohne Gelände und Schatten. Das Ziel von 60 FPS bleibt offen (#147).

### Bildzeiten mit 600 Reitern

Starre Bauteile behalten ihre lokale Matrix. Liegen sie direkt im Koordinatensystem ihres Gelenks, nutzen sie dessen Weltmatrix innerhalb derselben Figur. Verdeckte Kleinteile mit eigenem Versatz aktualisieren ihre Weltmatrix erst beim Heranzoomen wieder. Für die Gruppierung dienen die Referenzen von Geometrie und Material als Schlüssel. Der [Modelltest](../tests/mounts.test.js) berechnet die erwarteten Weltmatrizen bei Drehung und Hanglage über alle Detailstufen unabhängig nach.

Mit laufendem Server und eingerichtetem GPU-Pfad lassen sich beide Messungen wiederholen.

```sh
export MOUNT_PROFILE=1 MOUNT_COUNT=600 MOUNT_DISTANCE=64 MOUNT_INSTANCE=1
MOUNT_BASE=d66d97a node tests/mount-budget.mjs
node tests/mount-budget.mjs
```

Der [Profilmodus](../tests/mount-budget.mjs) gruppiert zusätzlich die menschlichen Reiter wie in der Spielansicht. Er trennt die Posen in zwei Schleifen, aktualisiert die Weltmatrizen einmal vor dem Zeichnen und misst den GPU-Durchlauf mit `EXT_disjoint_timer_query_webgl2`, falls verfügbar und gültig. Die CPU-Zeit für das Rendern enthält bereits die beiden Gruppierungsschritte. Die Werte der GPU und des Hauptthreads überlappen sich.

Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151 über Vulkan, 1920 × 1080. Je drei abwechselnde Läufe pro Stand mit je 60 Bildintervallen nach dem Aufwärmen. Jede Spalte zeigt den Median des jeweiligen Perzentils aus den drei Läufen in Millisekunden. Bei 60 Werten entspricht p99 dem Maximum.

| Abschnitt | Vorher p50 / p95 / p99 | Nachher p50 / p95 / p99 |
| --- | --- | --- |
| Reiterpose | 1,5 / 2,3 / 5,8 | 1,3 / 2,2 / 3,0 |
| Tiere und Wagen bewegen | 2,2 / 3,7 / 12,1 | 2,1 / 3,5 / 6,4 |
| Weltmatrizen | 8,3 / 13,3 / 21,4 | 5,0 / 7,7 / 10,4 |
| Reiter gruppieren | 1,5 / 2,5 / 6,4 | 1,2 / 2,6 / 3,3 |
| Tiere und Wagen gruppieren | 3,4 / 4,8 / 15,4 | 2,4 / 3,6 / 5,4 |
| Rendern auf dem Hauptthread | 6,4 / 9,7 / 27,4 | 4,9 / 8,3 / 11,1 |
| GPU | 0,35 / 0,36 / 0,43 | 0,35 / 0,36 / 0,36 |
| Bildintervall | 16,7 / 33,4 / 66,7 | 16,7 / 33,4 / 33,5 |

Die Läufe erreichten vorher 42, 31 und 42 FPS, danach 58, 52 und 52 FPS. Alle sechs Schlussbilder waren bytegleich bei 149 Zeichenaufrufen und 2.222.800 Dreiecken. Die Messung unter wechselnder Hintergrundlast enthält weder Gelände noch Schatten oder Simulation. Der [Test des vollständigen Gefechts](grossgefecht.md) bleibt separat.

### Bogenauszug und Pfeilflug

Die sechs regulären Bogentypen verwenden ein [gemeinsames Skelett](../web/rig.js) mit getrennten Gelenken für den Griff, die Wurfarme, beide Sehnenhälften, den eingelegten Pfeil und die Kopfbewegung. Die Bogenhand hält den Griff. Die Zughand folgt der Pfeilkerbe bis zur Wange. Die Kavallerie schießt seitlich über den Sattel, damit der Bogen am Pferdehals vorbeigeht. Das [Pfeilmodell](../web/arrow.js) mit Spitze, Schaft und drei Federn wird auch im Flug verwendet.

[Rust](../crates/earth-sim/src/archer.rs) steuert den Auszug und berechnet die Position der Bogenspitzen bei gleichbleibender Sehnenlänge. Die Animation richtet sich nach dem bestehenden Nachladeintervall. Bei den sechs Typen sind das vier Simulationstakte, also 400 ms mit einfachem und 200 ms mit doppeltem Spieltempo. Nach dem Lösen schnellt die Sehne während der ersten 14 % zurück. Bei weiter bestehendem Ziel beginnt der nächste Auszug nach 34 % des Intervalls und ist nach 92 % vollständig. Die 60 cm Auszug im lokalen Modell und diese Phasen sind eigene Animationsparameter. Der [direkte Treffer](treffer.md#berittene-bogenschützen) bleibt an das sichtbare Serverereignis gebunden. Beim Sprung innerhalb eines Replays kann die Restzeit bis zum nächsten Schuss die eigene Pose wiederherstellen, ohne einen zusätzlichen Pfeil zu erzeugen.

`node --test tests/archer.test.js tests/ballistics.test.js` prüft alle sechs Typen, beide Hände, Sehnenlänge, Kopfhaltung, den Wechsel der Detailstufe und den Flug ab Griff. `node tests/archer.mjs` rendert am laufenden Server aufgezeichnete Spielzustände für Fuß-, Pferde-, Streitwagen- und Elefantenbogenschützen in Chromium und prüft das Zurückspringen im Replay. Aufnahmen liegen in `build/archer/`. Der Test verwendet ohne `GPU=1` SwiftShader. Der Vergleich auf der RTX 5070 Ti mit Chromium 151 und Vulkan erreichte in der abschließenden Einzelansicht bei 1920 × 1080 über 60 Bildintervalle 60 FPS. Eine Abnahme großer Schlachten steht aus.

### Bodenkontakt am Hang

Auf generierten Karten und der klassischen Ebene liest [die Darstellung](../web/mount-ground.js) die Höhen direkt aus den Dreiecken des sichtbaren Geländes. [Rust](../crates/earth-sim/src/gait.rs) interpoliert die Oberfläche, begrenzt die Neigung und berechnet die Korrektur der einzelnen Beine. Beim Streitwagen bestimmt die Achse die Querneigung. Reiter und Aufbau folgen dem Tier oder Wagen. Bei Stillstand bleibt die Fußstellung bis zur nächsten Änderung von Position, Richtung, Gelände oder Gang erhalten. Der Fluss mit seiner Holzbrücke behält die bisherige Standhöhe. Serverpositionen, Wegfindung und Kollisionen bleiben unverändert.

Der [Browser-Vergleich](../tests/mount-ground.mjs) stellt alle drei Modelle in einer kontrollierten Szene auf die generierte Ebene mit Seed 42 und Kartengröße 0. Senkrechte Strahlen treffen das gerenderte Geländemodell unabhängig von der Höhenberechnung. Gemessen wird der größte absolute Höhenfehler an den Sohlenmitten der Standbeine und den beiden Radaufstandspunkten. Die zwölf Bewegungsschritte umfassen jeweils 12 cm.

| Probe | Messpunkte | 232d34e | Mit Bodenanpassung |
| --- | ---: | ---: | ---: |
| Stand bei 13 und 38 m Kameradistanz | je 14 | 229,02 mm | 0,09 mm |
| Bewegung | 96 | 268,69 mm | 0,20 mm |

Chromium 151 mit Vulkan auf einer RTX 5070 Ti erreichte im separaten Lauf bei 1920 × 1080 jeweils 60 FPS im Stand über 60 Bildintervalle. Der Test erfasst eine Strecke und einzelne Kontaktpunkte. Unebenheiten unter den Sohlenrändern und abrupte Klippen können weiterhin zu Lücken führen. Zum Schutz der Gelenke gelten pro Achse maximal 45 % Steigung und für die Beinlänge maximal 22 % Korrektur. Das sind Darstellungsgrenzen für diese Modelle.

Bei laufendem Server schreibt der Test die Nah- und Übersichtsaufnahmen nach `build/mount-ground/`. `EARTH_URL` legt die Serveradresse fest. Für die Messung wurde `GPU=1` auf der NVIDIA-Karte verwendet.

```sh
MOUNT_BASE=232d34e node tests/mount-ground.mjs
node tests/mount-ground.mjs
node --test tests/mount-ground.test.js
```

### Messung mit 60 Reitern

`node tests/mount-budget.mjs` misst 20 Einheiten jedes Typs mit zwei Teamfarben und drei Farbvarianten auf 38 m Detaildistanz. Mit `MOUNT_BASE=a28ac6a` lädt der Test die damaligen Reitermodelle aus Git. Chromium 151, Vulkan über ANGLE mit `GPU=1`, RTX 5070 Ti, 1920 × 1080. Jeweils 60 Bildintervalle nach zehn Aufwärmbildern, im isolierten Modelltest ohne Landschaft und Schatten.

| Stand | Zeichenaufrufe je Bild | Dreiecke je Bild | Geometriepuffer der Tiere und Wagen | FPS |
| --- | ---: | ---: | ---: | ---: |
| a28ac6a | 1.940 | 300.040 | 4.005.120 Byte | 60 |
| 8ad07f6 | 1.360 | 579.880 | 945.888 Byte | 60 |

[Gebündelte Bauteile](../web/mount-shapes.js) teilen Geometrie über Teamfarben und Fellvarianten hinweg. Der Speicherwert zählt eindeutige Attribut- und Indexpuffer im Arbeitsspeicher. Er enthält weder Reiter noch Texturen oder Treiberspeicher. Die Dreieckszahl steigt deutlich. Große Armeen und Mittelklassehardware sind separat zu messen.

### Detailstufen und Instancing

[Rust](../crates/earth-sim/src/gait.rs) wechselt beim Herauszoomen ab 24 m auf die mittlere und über 56 m auf die niedrigste Detailstufe. Beim Hineinzoomen liegen die Grenzen bei 50 und 21 m. Im reduzierten Modus bleiben zwei Stufen mit Schwellen bei 32 und 28 m. Bei sehr vielen Figuren gewichtet die Ansicht die Distanz abseits des Nahbereichs stärker. Der Wechsel tauscht Querschnitte, Geschirr und Felgen am bestehenden Gelenk aus. Pose und Auswahl bleiben erhalten.

[Instancing](../web/mount-crowd.js) fasst mindestens vier sichtbare Bauteile mit gleicher Geometrie und gleichem Material zusammen. Einzelne Teamfarben, Schrittphasen und Raddrehungen bleiben erhalten. Nach dem Zeichnen wird die Sichtbarkeit der einzelnen Bauteile für die Mausauswahl wiederhergestellt. Der Browser-Test `node tests/mounts-live.mjs` wählt einen Elefanten in der Gruppe aus und prüft das Auflösen der Gruppe in EE und AoC.

Vergleich mit 8ad07f6 unter denselben Bedingungen wie oben. Die Kamera bleibt für jede Gruppengröße fest, die angegebene Distanz steuert die Detailstufe. Der Test zeichnet die Reiter einzeln, um den Effekt der Tier- und Wagenmodelle zu isolieren. In der Spielansicht kann zusätzlich die Gruppierung der menschlichen Figuren greifen.

| Figuren | Detaildistanz | Zeichenaufrufe vorher → nachher | Dreiecke vorher → nachher | FPS vorher → nachher |
| ---: | ---: | ---: | ---: | ---: |
| 60 | 7 m | 1.860 → 216 | 2.124.120 → 2.124.120 | 60 → 53 |
| 60 | 38 m | 1.360 → 191 | 579.880 → 386.120 | 60 → 60 |
| 60 | 64 m | 1.360 → 191 | 480.520 → 217.120 | 52 → 60 |
| 600 | 64 m | 13.600 → 731 | 4.805.200 → 2.171.200 | 22 → 43 |

Bei 600 Figuren zeigt die Tabelle den Median aus drei Durchläufen. Die Einzelwerte lagen bei 23, 15 und 22 FPS vor der Änderung und 43, 44 und 33 FPS danach. Die Kamera wurde für die größere Gruppe zurückgesetzt, um die vollständige Formation zu erfassen.

Die drei Stufen belegen zusammen 1.361.812 Byte für eindeutige Geometriepuffer der Tiere und Wagen, zuvor 945.888 Byte. Hinzu kommen Instanzmatrizen. Die Messungen mit 60 Figuren sind kurze Stichproben. Bei erzwungener Nahstufe gab es trotz weniger Zeichenaufrufe einen niedrigeren FPS-Wert. Für eine Bewertung kompletter Schlachten fehlen Gelände, Schatten, Simulation und Tests auf Mittelklassehardware.

Vergleich mit einem laufenden Server, bei Bedarf `EARTH_URL` setzen. Die Messwerte oben verwenden `GPU=1` auf der NVIDIA-Karte. Ohne diese Einstellung läuft der Test mit SwiftShader.

```sh
MOUNT_BASE=8ad07f6 MOUNT_COUNT=600 MOUNT_DISTANCE=64 node tests/mount-budget.mjs
MOUNT_COUNT=600 MOUNT_DISTANCE=64 node tests/mount-budget.mjs
```

Die Aufnahmen liegen in `build/mounts/before-600-64.png` und `build/mounts/after-600-64.png`.

## Epochenvarianten der Befestigungen

[web/fort-model.js](../web/fort-model.js) wählt für Mauer, Tor und Wachturm vier Baustile nach der Epoche des Besitzers: Bronzezeit (warmes Steinmauerwerk mit Zinnen), Mittelalter (kühleres Steinmauerwerk mit hölzernen Wehrgängen), Industriezeitalter (Ziegel mit Eisenbändern) und Moderne (Beton mit Stahlplatten und Radarstab auf dem Turm). Die Zinnen, Durchgänge, Wappenbanner und freien Mauerverbindungen bleiben unverändert. Beim Epochenwechsel aktualisieren sich eigene Befestigungen und die aktive Bauvorschau. Auswahl, Position und Startpunkt einer angefangenen Mauerlinie bleiben erhalten. Fremde oder erinnerte Befestigungen ohne bekannte Epoche verwenden den Bronzezeit-Stil; die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Mauer, Tor und Wachturm](bilder/modelle/festungen-epochen.jpg)

Die Aufnahme zeigt alle zwölf Kombinationen bei 960 × 1020 Pixeln mit Chromium 151.0.7922.34 und SwiftShader, ohne Aussage zur Bildrate. [tests/fort-epochs.test.js](../tests/fort-epochs.test.js) prüft die vier Stile, endliche Grenzen, Schatten, Baufortschritt und Cache-Trennung; [tests/fort-epochs-live.mjs](../tests/fort-epochs-live.mjs) prüft den Epochenwechsel eigener Befestigungen in beiden Profilen über die Szene. `node tests/fort-epochs.mjs` erzeugt die Aufnahme unter `build/fort-epochs/styles.jpg`.

## Epochenvarianten der Wohnhäuser

[web/house.js](../web/house.js) erzeugt für die drei Hausvarianten vier Baustile nach der Epoche des Besitzers: Bronzezeit (Lehm- und Fachwerkbau mit Reetdach und bunten Stoffmarkisen), Mittelalter (hellere Steinflächen, Eckquader und Steinkamin), Industriezeitalter (Ziegelwände, Schieferdach, hoher Schornstein mit Eisenbändern und zwei Dachlüfter) und Moderne (helle Putzflächen, Flachdach mit Attika, Solarfeld, Wärmepumpe und Antenne). Teamfarben bleiben an Fachwerkbändern, Markisen und Fenstern sichtbar. Die Geometrie wird je Variante und Stil einmal erzeugt und zwischen Spielern mit derselben Teamfarbe geteilt; nur die gefärbten Holzattribute werden je Team kopiert.

Eigene Häuser wechseln beim Epochenwechsel sofort das Modell, ohne Auswahl oder Position zu verlieren. Fremde oder erinnerte Häuser ohne bekannte Epoche bleiben beim Bronzezeit-Stil; die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt. Die aktive Bauvorschau wird beim Epochenwechsel ebenso ersetzt.

![Vier Epochenstile für die drei Hausvarianten](bilder/modelle/haeuser-epochen.jpg)

Die Aufnahme zeigt alle zwölf Kombinationen bei 960 × 1020 Pixeln mit Chromium 151.0.7922.34 und SwiftShader, ohne Aussage zur Bildrate. [tests/house-epochs.test.js](../tests/house-epochs.test.js) prüft die vier Stile, Varianten, Teamfärbung, Cache-Trennung, endliche Grenzen, Schatten und die gemeinsame Epochenzuordnung; [tests/house-epochs-live.mjs](../tests/house-epochs-live.mjs) prüft den Epochenwechsel eigener Häuser sowie die Epochenprivatsphäre fremder Häuser in beiden Profilen über die Szene. `node tests/house-epochs.mjs` erzeugt die Aufnahme unter `build/house-epochs/styles.jpg`.

## Epochenvarianten der öffentlichen Bauten

Tempel, Hospital und Universität verwenden ebenfalls vier Baustile nach der Epoche des Besitzers. Der Tempel bleibt ein achteckiger Zentralbau, wechselt aber von warmem Stein mit grünem Kuppeldach über mittelalterliche Steinbuttressen und hohe Schieferspitze, einen industriellen Ziegelturm mit Eisenbändern und eine moderne Glaslaterne mit Antenne. Das Hospital erhält mittelalterliche Steinbuttressen und einen hohen Kamin, im Industriezeitalter Ziegelmauern mit Schornstein und Dachlüftern und in der Moderne ein Flachdach mit Attika, Solarfeld und Lüftungsgerät; die Krankenbetten und der Kräutergarten bleiben erhalten. Die Universität behält Portikus, Hörsaal und die farbigen Teambanner, ergänzt im Mittelalter einen zentralen Turm mit Schieferhelm, im Industriezeitalter hohe Ziegelschornsteine und Eisenlüfter und zeigt in der Moderne ein Flachdach mit Solaranlage, Oberlicht und Antenne.

Bei einem Epochenwechsel werden eigene Gebäude und die aktive Bauvorschau sofort ersetzt; Auswahl, Position und der Phasenaufbau der Universität bleiben erhalten. Fremde oder erinnerte Gebäude ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Tempel, Hospital und Universität](bilder/modelle/oeffentliche-bauten-epochen.jpg)

Die [Studioaufnahme](../tests/public-epochs.mjs) zeigt alle zwölf Kombinationen im selben Maßstab mit 29 Pixeln pro Meter in der Bildebene bei 960 × 1020 Pixeln mit Chromium 151.0.7922.34 und SwiftShader, ohne Aussage zur Bildrate. [tests/public-epochs.test.js](../tests/public-epochs.test.js) prüft die vier Stile, endliche und geerdete Geometrie, Teamfarben, Cache-Trennung, [Treppen und Kopffreiheit](bauen.md#maßstab-und-bauflächen) sowie die Bauphasen der Universität. [tests/public-epochs-live.mjs](../tests/public-epochs-live.mjs) prüft die Epochenwechsel, die Vorschau und die Epochenprivatsphäre fremder Gebäude in beiden Profilen über die Szene. `node tests/public-epochs.mjs` erzeugt die Aufnahme unter `build/public-epochs/styles.jpg`.

Für die Universität prüft der Szenentest zusätzlich jede Epoche von III bis XIV in EE und bis XV in AoC. Nach dem Sprung von III nach XII geht es mit bereits gefülltem Vorschau-Cache zurück nach III und dann stufenweise vorwärts. In 25 Spielersichten werden jeweils alle sieben Geometrieteile mit ihren Bauphasen für das eigene Gebäude, die Vorschau und das fremde Gebäude verglichen. Die Stilwechsel liegen bei VI, IX und XII. Ohne Kenntnis der gegnerischen Epoche bleibt die fremde Universität im Stil von III. Position und eigene Auswahl bleiben erhalten. Die Spielersichten werden direkt aus der Simulation erzeugt.

Die Vergleichsaufnahme auf 912dccf mit Chromium 161.0.8219.4 und SwiftShader bei 960 × 1020 war bytegleich mit dem Bild oben. Die Prüfung am lokalen Rust-Server misst keine Bildrate.

## Epochenvarianten von Feldern und Kornspeichern

[web/farm.js](../web/farm.js) gestaltet Kornspeicher und Feld je Besitzer-Epoche in vier Stilen. Der Kornspeicher bleibt ein runder, hochgesetzter Speicher, wechselt aber von Reetdach und Holzständern über Steinbuttressen mit Schieferdach und höherer Spitze, einen Ziegelbau mit externem Eisenschornstein und Leiter bis zu einem modernen Betonsilo mit glattem Metalldach, Lüftung, Solarfeld und Antenne. Das Feld zeigt Bronzezeit-Weizen, im Mittelalter einen Zaun mit Vogelscheuche, im Industriezeitalter einen höheren Bewuchs mit Windrad und in der Moderne grüne Bewässerungsreihen mit seitlicher Sprinklerleitung und Solar-Sensorstation. Die bestehenden Erd- und Pflanzenmaterialien bleiben erhalten; die Zusatzbauten liegen in einer eigenen Detailgruppe.

Eigene Felder und Kornspeicher wechseln beim Epochenwechsel sofort das Modell, ohne Auswahl oder Position zu verlieren; die aktive Bauvorschau wird ebenso ersetzt. Fremde oder erinnerte Gebäude ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Kornspeicher und Feld](bilder/modelle/felder-kornspeicher-epochen.jpg)

Die Aufnahme zeigt alle acht Kombinationen bei 640 × 1020 Pixeln mit 29 Pixeln pro Meter in der Bildebene, Chromium 151.0.7922.34 und SwiftShader, ohne Aussage zur Bildrate. [tests/farm-epochs.test.js](../tests/farm-epochs.test.js) prüft die vier Stile, endliche Geometrie, die [Bauradien, den Speicherzugang und die Erntefläche](bauen.md#maßstab-und-bauflächen), Höhen und Cache-Trennung. [tests/farm-epochs-live.mjs](../tests/farm-epochs-live.mjs) prüft die Epochenwechsel, die Vorschau und die Epochenprivatsphäre fremder Gebäude in beiden Profilen über die Szene. `node tests/farm-epochs.mjs` erzeugt die Aufnahme unter `build/farm-epochs/styles.jpg`.

## Epochenvarianten von Stadtzentrum, Kaserne und Bogenschießplatz

[web/lodges.js](../web/lodges.js) ergänzt die drei Lodge-Gebäude um vier Baustile und hält die bestehende Hallen- und Zieldarstellung in einer eigenen Quelle zusammen. Die Grundhalle erhält je Epoche eine eigene Färbung. Mittelalterliche Steinbauten verwenden ein eigenes Material.

- **Stadtzentrum:** Bronzezeit-Halle, im Mittelalter ein steinerner Keep mit Zinnen und Torposten, im Industriezeitalter zwei Ziegelschornsteine mit Eisenbändern und ein Ziegelanbau, in der Moderne eine Glasvordach-Konstruktion mit Solarfeldern und Antenne.
- **Kaserne:** gedrehte Grundhalle mit Fahne, im Mittelalter Keep und steinernes Tor, im Industriezeitalter zwei Schornsteine und ein Ziegelanbau, in der Moderne ein flacher Glas-/Solarmodul-Anbau mit Antenne.
- **Bogenschießplatz:** Grundhalle mit drei Scheiben und Zielständer, im Mittelalter ein hölzerner Wachturm mit Schieferdach und Zaun, im Industriezeitalter ein Ziegelschornstein mit Metallschild über den Scheiben, in der Moderne ein Solar-Canopy über den Zielen und eine Sensor-/Kamera-Stange.

Eigene Gebäude und die aktive Bauvorschau wechseln beim Epochenwechsel sofort, ohne Auswahl oder Position zu verlieren. Fremde oder erinnerte Gebäude ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Stadtzentrum, Kaserne und Bogenschießplatz](bilder/modelle/staedte-ausbildung-epochen.jpg)

Die Aufnahme zeigt alle zwölf Kombinationen bei 960 × 1020 Pixeln mit Chromium 151.0.7922.34 und SwiftShader, ohne Aussage zur Bildrate. [tests/lodge-epochs.test.js](../tests/lodge-epochs.test.js) prüft die vier Stile, finite und geerdete Geometrie, Materialtönung, Teamfarben und Cache-Trennung; [tests/lodge-epochs-live.mjs](../tests/lodge-epochs-live.mjs) prüft die Epochenwechsel, die Vorschau und die Epochenprivatsphäre fremder Gebäude in beiden Profilen über die Szene. `node tests/lodge-epochs.mjs` erzeugt die Aufnahme unter `build/lodge-epochs/styles.jpg`.

### Mittelalterliche Gebäudetürme

In VI bis VIII haben Stadtzentrum und Kaserne einen steinernen Bergfried. Die [Geometrie](../web/keep.js) umfasst abgestufte Sockel, vertiefte Schießscharten, Konsolen, Zinnen und das Mauerwerk am Eingang. Zwei Wappen zeigen die Teamfarbe. [Rust](../crates/earth-sim/src/surface/keep.rs) erzeugt eine wiederholbare Sandsteinoberfläche mit vier Steinlagen je Meter. Farbdaten, Normalen, Umgebungsverdeckung und Rauheit liegen in drei gemeinsamen Texturen mit jeweils 256 × 256 Pixeln.

| Full HD | Vorher | Mit Sandstein |
| --- | --- | --- |
| Mauerübergang aus #256 | [Ursprüngliche Szene](bilder/belagerung/tuerme/AoC-exit.jpg) | [Turm mit automatischer Schnittansicht](bilder/modelle/bergfried/fluss.jpg) |
| Kaserne und Stadtzentrum | [Nahansicht](bilder/modelle/bergfried/old-barracks.jpg) | [Nahansicht](bilder/modelle/bergfried/new-barracks.jpg) |
| Strategiehöhe | [Übersicht](bilder/modelle/bergfried/old-strategy.jpg) | [Übersicht](bilder/modelle/bergfried/new-strategy.jpg) |

Die [Rückseite](bilder/modelle/bergfried/rueckseite.jpg) zeigt Sockel und Wappen nach einer Kameradrehung. Ab 28 m entfallen unter anderem Ecksteine und Konsolen. Unter 25 m kehren sie zurück. Die niedrige Grafikstufe verwendet durchgehend die vereinfachte Geometrie.

| Dreiecke pro fertigem Gebäude | Nah vorher | Nah jetzt | Fern vorher | Fern jetzt |
| --- | ---: | ---: | ---: | ---: |
| Stadtzentrum | 22.620 | 24.868 | 6.300 | 6.844 |
| Kaserne | 22.680 | 24.844 | 6.360 | 6.916 |

Jedes Gebäude verwendet vier statt drei Meshes einschließlich Dach und ohne Auswahlring. Der Sandstein benötigt einen zusätzlichen Zeichenaufruf pro Durchgang. Unter Linux mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D ergaben sich bei 1920 × 1080 in der Nahansicht jeweils 60,0 Renderaufrufe/s und aus Strategiehöhe 58,6 vorher sowie 60,0 danach. Die Messfenster von je drei Sekunden in der kleinen Flussszene erlauben keine Aussage über einen Geschwindigkeitsgewinn.

Nach dem Docker-Start erzeugt `node tests/keep-live.mjs` die Ansichten unter `build/keep-current`. Für den Vergleich mit dem alten Docker-Stand 683bc8d denselben Test mit `EARTH_URL` für dessen Port und `KEEP_RUN=old` starten. `PROFILE=AoC node tests/ram-live.mjs --towers` wiederholt den Mauerübergang mit zwei Clients. Die Schnittansicht öffnet den Gebäudeturm vor einem verdeckten Bürger. Die Teamfarben und Geometriewechsel werden zusätzlich in `tests/lodge-epochs.test.js` geprüft.

## Epochenvarianten von Siedlung und Hauptstadt

[web/civic-models.js](../web/civic-models.js) gestaltet die beiden Ausbaustufen der Siedlung in vier Epochenstilen. Die gemeinsame Lodge-Halle und die Detailgeometrie werden je Stil eingefärbt; die Zusatzbauten bleiben im zweiten Kind der Wurzel und damit in einem einzigen Detail-Mesh:

- **Siedlung:** Bronzezeit-Marktplatz mit Zaun, Markisen und Fässern; im Mittelalter ein steinerner Wachturm mit Zinnen sowie Torposten; im Industriezeitalter ein Ziegel-Boilerhaus mit hohem Schornstein und Gaslaternen; in der Moderne ein Glas-Marktkiosk mit Solarfeld, Sitzblöcken und Antennenmast.
- **Hauptstadt:** Bronzezeit-Zitadelle mit Doppeltürmen und Sonnenmedaillons; im Mittelalter ein zentraler Stein-Keep mit Zinnen und Schieferhelm; im Industriezeitalter zwei hohe Ziegelschornsteine und Eisenlüfter; in der Moderne ein verglaster Verwaltungsflügel mit Solaranlage und Antennenmast.

Eigene Siedlungen und Hauptstädte wechseln beim Epochenwechsel sofort das Modell, ohne Auswahl oder Position zu verlieren; die aktive Bauvorschau wird ebenso ersetzt. Fremde oder erinnerte Gebäude ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Siedlung und Hauptstadt](bilder/modelle/siedlung-hauptstadt-epochen.jpg)

Die Aufnahme zeigt alle acht Kombinationen bei 640 × 1020 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/civic-epochs.test.js](../tests/civic-epochs.test.js) prüft die vier Stile, endliche und geerdete Geometrie, Teamfarben, Materialtönung und Cache-Trennung; [tests/civic-epochs-live.mjs](../tests/civic-epochs-live.mjs) prüft die Epochenwechsel, die Vorschau und die Epochenprivatsphäre fremder Gebäude in beiden Profilen über die Szene. `node tests/civic-epochs.mjs` erzeugt die Aufnahme unter `build/civic-epochs/styles.jpg`.

## Epochenvarianten des Hafens

[web/fishing.js](../web/fishing.js) gestaltet den Hafen je Besitzer-Epoche in vier Stilen. Die Decks, Pfähle, Taue und Reetdächer werden je Epoche getönt; die Zusatzbauten liegen in der Schutzhütte und erscheinen mit deren Baufortschritt:

- **Bronzezeit:** offener Holzpier mit Schutzhütte, Netz, Reusen und Fässern.
- **Mittelalter:** steinerner Wachtturm mit Zinnen und zwei steinerne Poller am Anleger.
- **Industriezeitalter:** eiserner Hafendrehkran mit Lastkahnhaken, hoher Ziegelschornstein mit Eisenbändern und drei Poller mit Laternen.
- **Moderne:** Stahlcontainer-Gantry mit verglastem Führerhaus, zwei Frachtcontainer, Solar-Sensorstation und Stahlpoller.

Eigene Häfen und die aktive Bauvorschau wechseln beim Epochenwechsel sofort, ohne Auswahl oder Position zu verlieren; die Bootsrefits und das Transportboot bleiben unverändert. Fremde oder erinnerte Häfen ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile des Hafens](bilder/modelle/hafen-epochen.jpg)

Die Aufnahme zeigt alle vier Stile bei 380 × 1020 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/dock-epochs.test.js](../tests/dock-epochs.test.js) prüft die vier Stile, endliche Geometrie, Pose, Teamfarben und Cache-Trennung; [tests/dock-epochs-live.mjs](../tests/dock-epochs-live.mjs) prüft den Epochenwechsel, die Vorschau und die Epochenprivatsphäre fremder Häfen in beiden Profilen über die Szene. `node tests/dock-epochs.mjs` erzeugt die Aufnahme unter `build/dock-epochs/styles.jpg`.

## Epochenvarianten der Boote

[web/fishing.js](../web/fishing.js) gestaltet alle fünf Fischerbootstufen und das Transportgrundmodell je Besitzer-Epoche in vier Stilen. Die Refitstufen behalten ihre bisherigen Rümpfe, Masten, Aufbauten und Teamfarben; die Holz- und Rumpfmaterialien werden je Epoche getönt und die Epochenmerkmale kommen als zusätzliche Geometrie hinzu:

- **Bronzezeit:** unveränderte Grundmodelle aller fünf Refitstufen und des Transportboots.
- **Mittelalter:** runde Holzschilde mit Teamnabe an beiden Rumpfseiten, erhöhter Vorsteven und Heckstab mit Teampennant.
- **Industriezeitalter:** Eisenbänder mit Nieten entlang der Rumpfseiten und ein eiserner Bugramm.
- **Moderne:** zwei Hydrofoil-Ausleger mit Streben und türkiser Rumpflinie sowie ein Bug-Sensormast mit Querbalken und Glaskuppel.

Eigene Boote wechseln beim Epochenwechsel und bei Refitstufen sofort das Modell; Auswahl und Position bleiben erhalten. Fremde Boote oder Kontakte ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt. Das Grundmodell des Transportboots folgt derselben Epochenzuordnung. Nach der ersten Aufwertung bestimmt die Rumpfstufe das Modell.

![Vier Epochenstile über alle fünf Bootsstufen](bilder/modelle/boote-epochen.jpg)

Die Aufnahme zeigt alle zwanzig Kombinationen aus fünf Refitstufen und vier Epochen bei 1080 × 780 Pixeln mit Chromium 151.0.7922.34 und SwiftShader, ohne Aussage zur Bildrate. [tests/boat-epochs.test.js](../tests/boat-epochs.test.js) prüft die vier Stile je Refitstufe, Teamfarben, Materialtrennung und Cache-Isolation; [tests/boat-epochs-live.mjs](../tests/boat-epochs-live.mjs) prüft den Epochenwechsel eigener Boote, die Auswahl und die Epochenprivatsphäre fremder Boote in beiden Profilen über die Szene. `tests/live-refits.mjs` prüft weiterhin Refitstufen, Replay-Rücksprung und Vorwärtssuche mit den Epochenmodellen. `node tests/boat-epochs.mjs` erzeugt die Aufnahme unter `build/boat-epochs/styles.jpg`.

## Epochenvarianten der Weltwunder

[web/wonder-models.js](../web/wonder-models.js) gestaltet alle sechs Weltwunder je Besitzer-Epoche in vier Stilen. Die Bauphasen, Teamfarben der Banner, geteilte Geometrie zwischen Teams und die freie Platzierung innerhalb des Radius von vier Metern bleiben erhalten; die Epochenstile bestehen aus einer gemeinsamen Materialpalette und zusätzlichen Bauteilen in den vorhandenen Batches:

- **Babel:** Bronzezeit-Stufenturm, im Mittelalter vier steinerne Ecktürme und eine hohe zentrale Schieferspitze, im Industriezeitalter vier Ziegelschornsteine mit Eisenbändern und ein Mittelschornstein, in der Moderne eine Glaslaterne mit Solarfeldern, Antenne und Querbalken.
- **Ischtar:** blaues Bronzezeit-Tor, im Mittelalter steinerne Spitzdächer und Außenpfeiler, im Industriezeitalter Ziegelschornsteine und Eisenstützen, in der Moderne verglaste Turmkronen, Solarflächen und Antennen.
- **Zeus:** griechischer Tempel, im Mittelalter zentrale Schieferspitze und vier Eckpinnakel, im Industriezeitalter zwei Ziegelschornsteine und ein Eisenfirst, in der Moderne Solarfelder auf beiden Dachflächen, Glaslaterne und Antenne.
- **Alexandria:** Bronzezeit-Bibliothek mit Kuppel, im Mittelalter zwei Torhausspitzen und eine Kuppelspitze, im Industriezeitalter zwei hohe Ziegelschornsteine, in der Moderne Solarreihen auf den Flügeln, Glaskrone und Antenne.
- **Pharos:** Bronzezeit-Leuchtturm, im Mittelalter vier Ecktürme mit Schieferdächern und ein Kreuz auf der Laterne, im Industriezeitalter ein seitlicher Ziegelschornstein und zwei Eisenringe, in der Moderne Solarfelder auf der Plattform sowie Radar- und Antennenmast.
- **Kolosseum:** Bronzezeit-Arena, im Mittelalter vier steinerne Ecktürme mit Schieferspitzen, im Industriezeitalter vier Ziegelschornsteine mit Eisenbändern, in der Moderne ein umlaufender Stahlring mit Solarsegeln und vier Lichtmasten.

Eigene Weltwunder und die aktive Bauvorschau wechseln beim Epochenwechsel sofort, ohne Auswahl, Position oder Baufortschritt zu verlieren. Fremde oder erinnerte Weltwunder ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für die sechs Weltwunder](bilder/modelle/weltwunder-epochen.jpg)

Die Aufnahme zeigt alle 24 Kombinationen bei 1300 × 740 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/wonder-epochs.test.js](../tests/wonder-epochs.test.js) prüft die vier Stile, Bauphasen, Teamfarben, Radius, Dreieckszahlen und Cache-Trennung; [tests/wonder-epochs-live.mjs](../tests/wonder-epochs-live.mjs) prüft die Epochenwechsel, die Vorschau und die Epochenprivatsphäre fremder Weltwunder in beiden Profilen über die Szene. `node tests/wonder-epochs.mjs` erzeugt die Aufnahme unter `build/wonder-epochs/styles.jpg`.

## Epochenvarianten der Personen

[web/people.js](../web/people.js) und [web/mounts.js](../web/mounts.js) gestalten alle Personeneinheiten je Besitzer-Epoche in vier Stilen. Die bestehenden Uniformen, Waffen, Schilde, Posen, LOD-Stufen und Sterbeanimationen bleiben unverändert; die Epochenmerkmale kommen als zusätzliche Geometrie auf demselben Knochengerüst hinzu und werden für Detailstufen automatisch vereinfacht:

- **Bronzezeit:** unveränderte Grundmodelle aller Bürger, Soldaten, Priester, Propheten und Reiter.
- **Mittelalter:** wollener Schultermantel mit Teamkante, Kapuze auf dem Rücken, Messingbrosche und Lederschlaufe.
- **Industriezeitalter:** langer Mantelrock mit dunklem Saum, Schulterklappen mit Knopf, Ledergürtel, Satchel am Rücken und Mantelkappe für Figuren ohne Helm.
- **Moderne:** Plattenweste mit Taschen und Teampatch, Rucksack mit Funkantenne, Kopfhörerband mit Ohrenschützern und Knieschoner.

Die Reiterfiguren von Streitwagen-, Kavallerie- und Elefantenbogenschützen erhalten dieselben Stile über ihre Reiter; die Reittiere selbst bleiben unverändert. Eigene Figuren wechseln beim Epochenwechsel sofort das Modell, ohne Auswahl, Position oder Pose zu verlieren. Fremde oder erinnerte Kontakte ohne bekannte Epoche bleiben beim Bronzezeit-Stil, die Epoche fremder Spieler wird nicht über die Sichtleitung offengelegt.

![Vier Epochenstile für Bürger, Speerträger, Musketier und Priester](bilder/modelle/personen-epochen.jpg)

Die Aufnahme zeigt sechzehn Beispiele bei 1020 × 1020 Pixeln mit Chromium 161.0.8219.4 und SwiftShader, ohne Aussage zur Bildrate. [tests/person-epochs.test.js](../tests/person-epochs.test.js) prüft alle Personeneinträge beider Profile auf vier unterscheidbare Stile, endliche Posen, Teamfarben, LOD und Reiter; [tests/person-epochs-live.mjs](../tests/person-epochs-live.mjs) prüft den Epochenwechsel eigener Figuren und die Epochenprivatsphäre fremder Kontakte in beiden Profilen über die Szene. `node tests/person-epochs.mjs` erzeugt die Aufnahme unter `build/person-epochs/styles.jpg`.

## Epochenvergleich, Vorladen und Messungen

[tools/measure-epochs.mjs](../tools/measure-epochs.mjs) stellt dieselbe Szene aus zwölf Gebäuden und acht Figuren für Epoche 3, 9 und 12 unter identischem Licht, identischer Kamera und derselben Teamfarbe gegenüber. Die Aufnahme zeigt die drei Szenen untereinander; die Gebäude und Figuren stammen aus den echten Laufzeitbauern, nicht aus einer vereinfachten Nachbildung.

![Drei Epochen im selben Licht und derselben Kamera](bilder/modelle/epochen-szenen.jpg)

Die Aufnahme wurde mit Chromium 161.0.8219.4, Three.js r188 und ANGLE/OpenGL ES 3.2 auf einer NVIDIA RTX 4090 (Treiber 620.85.02) bei 1000 × 560 Pixeln je Szene erzeugt. Sie belegt Aufbau, Silhouetten und Teamfarben im direkten Vergleich; die subjektive Qualitätsabnahme am fertigen Spielbild bleibt offen. Der vollständige Messbericht mit Rohwerten liegt in [epochen-85.json](bench/epochen-85.json).

Für die Lastmessung erzeugt dasselbe Werkzeug vier gemischte Armeen aus 200 Figuren (je Epoche 3, 9 und 12) sowie 400 Figuren aus allen vier Epochen gleichzeitig, jeweils mit acht Gebäuden. Die Messung ist eine einzelne gerenderte Szene im direkten Modellaufbau, ohne Gelände, Oberfläche oder Instancing; sie ist keine Bildratenmessung und liest keinen Treiberspeicher (VRAM) aus. Texturmengen sind unkomprimierte RGBA8-Schätzungen inklusive 4/3-Mipmap-Zuschlag; RSS umfasst alle Chromium-Prozesse.

| Szene | Figuren | Zeichenaufrufe | Dreiecke (Renderer inkl. Schatten) | Sichtbare Dreiecke | Geometrien | Texturen (Material + Knochen) | Maximale Textur | RGBA-Texturbytes | Geometriebytes | JS-Heap | Browser-RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Früh (3) | 200 | 449 | 1.200.974 | 600.488 | 26 | 215 (15 + 200) | 512 × 512 | 7,13 MB | 8,34 MB | 100,5 MiB | 1.307 MiB |
| Industrie (9) | 200 | 453 | 1.399.058 | 699.530 | 28 | 212 (12 + 200) | 512 × 512 | 6,34 MB | 8,61 MB | 81,5 MiB | 1.329 MiB |
| Futuristisch (12) | 200 | 451 | 1.523.386 | 761.694 | 27 | 212 (12 + 200) | 512 × 512 | 6,34 MB | 6,09 MB | 87,9 MiB | 1.335 MiB |
| Gemischt (3, 6, 9, 12) | 400 | 853 | 2.733.166 | 1.366.584 | 49 | 412 (12 + 400) | 512 × 512 | 6,39 MB | 11,85 MB | 95,9 MiB | 1.343 MiB |

Die Materialtexturen sind bei allen Fällen 256 × 256 oder 512 × 512 Pixel; die 200 bzw. 400 Knochentexturen der Skinned Meshes sind 8 × 8 Pixel. Die 400 gemischten Figuren benötigen 49 statt 26–28 Geometrien, weil jede Kombination aus Einheit, Variante und Epoche eigene Geometrie hält. Die Aufnahme der 400er-Lastszene liegt unter [epochen-armee.jpg](bilder/modelle/epochen-armee.jpg).

Für den Epochenwechsel lädt [web/view.js](../web/view.js) die Modelle der nächsten Stilgrenze (6, 9, 12) nach dem Zeichnen im Leerlauf über `requestIdleCallback` vor. Eigene Gebäude, Boote und Figuren ersetzen ihre Knoten anschließend synchron im nächsten `sync`, bevor ein Bild gezeichnet wird; fremde Kontakte bleiben beim Bronzezeit-Stil. [tests/epoch-switch-live.mjs](../tests/epoch-switch-live.mjs) prüft in beiden Profilen, dass die Vorladung für die nächste Grenze abgeschlossen wird und nach jedem Wechsel sofort alle Knoten mit der neuen Epoche in der Szene stehen, ohne leere Zwischenbilder.

`EARTH_URL=http://127.0.0.1:8080 node tools/measure-epochs.mjs` erzeugt die Aufnahmen und den Bericht unter `build/epochs/`; `EPOCH_ANGLE=swiftshader` wählt softwarebasiertes WebGL.

## Gemeldete Lücken

| Variante | EE | AoC | Bedeutung |
| --- | ---: | ---: | --- |
| `epoch-variants` | 0 | 0 | Dasselbe Objekt verwendet über mehrere Epochen ein gemeinsames Modell. Epochenspezifische Baustile fehlen. |
| `upgrade-variants` | 0 | 0 | Fehlende Aufwertungsmodelle |
| `wreck-model` | 0 | 0 | Fehlende Wracks |
| `death-animation` | 6 | 6 | Fehlende Absturzanimationen für Abfangjäger |

Alle 25 katalogisierten Gebäudetypen einschließlich Befestigungen, Wunder, Hafen, Marinewerft und Flugplatz besitzen eine Rauch-, Glut- und Funkenquelle für beschädigte Zustände. Die Positionen stehen in `web/damage-fx.js`. Ein unbekanntes oder nicht zugeordnetes Objekt führt zu einem Fehler und Exitcode 1. Die visuelle Schlachtabnahme, der Vergleich im selben Licht und die Speicher- und Texturmessungen bleiben für #85 offen.

## Abgrenzung

Das Inventar beschreibt den aktuellen Projektstand und ist keine Messung der Gold Edition. Der Szenenvergleich, die Lastmessung und das Vorladen beim Epochenwechsel sind als reproduzierbare Nachweise dokumentiert; die menschliche Qualitätsabnahme der Szenen und weiterer Hardware-/Referenzvergleich bleiben offen. Die Modelle und Texturen sind eigene prozedurale Assets; Originaldateien werden nicht verwendet.

## Bäume und Beerensträucher

Sieben Stammformen teilen sich ein in Rust erzeugtes, kachelbares Rindenmaterial. Drei Texturen mit je 256 × 256 Pixeln liefern Farbe, Normalen sowie Verdeckung und Rauheit. Beim Heranzoomen unter 21 m erscheinen Wurzeln, feinere Stammkonturen und zusätzliche Äste. Beim Herauszoomen bleiben sie bis 23 m sichtbar. In der reduzierten Grafikstufe gelten 11 und 13 m.

Vier Strauchformen tragen jeweils 520 Blätter und 22 Fruchtgruppen. Ein Netz pro Strauch enthält alle Zweige, Früchte und Blätter. Die Nahansicht schaltet bei 20 m ein und bei 23 m aus. Die reduzierte Grafikstufe behält das einfache Netz. Die Umstellung betrifft nur das Rendering. Erntemengen und freie Platzierung bleiben unverändert.

### Bildvergleich zu #261

[Stämme vorher](bilder/modelle/wald/tree-alt.jpg) · [Stämme danach](bilder/modelle/wald/tree.jpg) · [Schnittansicht](bilder/modelle/wald/clear.jpg) · [Strauch vorher](bilder/modelle/wald/berries-alt.jpg) · [Strauch danach](bilder/modelle/wald/berries.jpg) · [Auswahl](bilder/modelle/wald/fruit.jpg) · [Strategiehöhe](bilder/modelle/wald/strategy.jpg)

Chromium 151 mit ANGLE/Vulkan auf RTX 5070 Ti und Ryzen 7 7800X3D, 1920 × 1080, Flusskarte in Epoche VI mit AoC-Regeln. Zwei lokale Docker-Server mit eingebundenem Webverzeichnis, Ausgangsstand 9278c91. Je Ansicht drei Sekunden gerenderte Bilder gezählt. Dreiecke pro Objekt ohne Auswahlring und zusätzliche Schattenpässe.

| Ansicht | Dreiecke vorher | Dreiecke nachher | FPS vorher | FPS nachher |
|---|---:|---:|---:|---:|
| Strategiehöhe, Baum / Strauch | 992 / 3.072 | 448 / 2.598 | 60,0 | 59,3 |
| Baum nah | 992 | 1.670 | 59,3 | 60,0 |
| Strauch nah | 3.072 | 14.630 | 60,0 | 57,8 |

Die kurzen Einzelmessungen nahe 60 Hz belegen keine allgemeine Leistungsänderung. Die gekreuzten Blattflächen dieser Aufnahme wurden in #262 ersetzt. Messungen auf Mittelklasse-GPUs stehen aus.

Mit laufendem Server erzeugt `EARTH_URL=http://127.0.0.1:8080 FOREST_RUN=current node tests/forest-live.mjs` die Aufnahmen unter `build/forest-current`. Standard ist Software-Rendering. Für den angegebenen Rechner zusätzlich `GPU=1`, `VK_DRIVER_FILES=/usr/share/vulkan/icd.d/nvidia_icd.json` und `CHROMIUM_PATH` auf das Chromium-Programm setzen. Der Test prüft Auswahl und Vorräte per Klick, Detailwechsel, Schattenflags und Schnittmodus. Die letzten drei Einheiten Holz und Nahrung prüft `tests/harvest.test.js` in der Simulation.

## Baumkronen

Rust erzeugt je Klima eine gemeinsame 256 × 256 Pixel große Blatttextur mit transparenten Zwischenräumen. An 24 Astenden sitzen jeweils vier gewölbte Blattgruppen. Ihre Oberflächennormalen folgen der Form der Gruppe, auch wenn man von unten durch die Krone blickt. Die sieben Varianten unterscheiden sich in Breite, Höhe, Verzweigung und Farbe.

Beim Heranzoomen unter 58 m ersetzt die detaillierte Krone mit 768 Dreiecken die Fernansicht mit 192 Dreiecken. Beim Herauszoomen erfolgt der Wechsel erst ab 63 m. In reduzierter Grafik gelten 28 und 33 m. Der Kontrast zum Boden steigt unabhängig von der Detailstufe zwischen 42 und 125 m Kameratiefe. Das hilft bei der Rohstoffsuche in der Übersicht.

[Vorher](bilder/modelle/kronen/alt.jpg) · [Nachher](bilder/modelle/kronen/crown.jpg) · [Gedrehte Kamera](bilder/modelle/kronen/canopy.jpg) · [Unterseite](bilder/modelle/kronen/tree.jpg) · [Hain](bilder/modelle/kronen/large-grove.jpg) · [Große Karte](bilder/modelle/kronen/large-overview.jpg)

### Wald nach Klima

In gemäßigten Regionen stehen Laubbäume. Im Winter sitzen schmale Nadeln an abfallenden Zweigen. Die Oberseite der Zweige trägt Schnee. In der Wüste wachsen lockere, flache Schirmkronen mit kleinen Blättern. Die Zuordnung gilt für neue und gespeicherte Zufallskarten. Die alte Flusskarte und die einfache Ebene behalten ihre Laubbäume.

Der [Rust-Kern](../crates/earth-sim/src/surface/leaves.rs) berechnet die Blattmasken bei der ersten Verwendung. Die [Krone](../web/crown.js) und [Äste](../web/tree-model.js) verwenden dieselben Astenden. Jede Klimazone hat sieben Formen mit zwei Detailstufen. Die Schneedecke ist eine statische Färbung, die sich nach der Ausrichtung der Blattgruppe richtet. Wetter und Jahreszeiten ändern sich dadurch nicht.

Mit `node --test tests/climate.test.js tests/crown.test.js tests/tree-model.test.js` nach dem Kernel-Build prüfen wir beide Regelwerke mit Startwert 2 und 7 gegen das gemäßigte Klima der Version 3. Die Baumpositionen und Holzvorräte sowie die anfängliche Sicht stimmen überein. Für die Bauprobe steht ein Haus jeweils einen Zentimeter innerhalb und außerhalb des Abstands von 2,70 m zum einzelnen Baum. Der Abstand ergibt sich aus 1,65 m Hausradius, 0,80 m Baumradius und 0,25 m Freiraum. Auf ungeeignetem Gelände greift die Geländeprüfung zuerst.

Nach dem Docker-Start erzeugt `node tests/climate-forest.mjs` sechs Bilder in `build/climate-forest`. Der Test misst jeweils 60 fertig gerenderte Bilder in einer eigenen Partie gegen die KI. Für die Gesamtansicht lädt `FOREST_SEED=2 FOREST_RUN=winter node tests/forest-large-live.mjs` den Stand einer aufgedeckten Mittelmeerkarte von 448 m Seitenlänge und misst drei Sekunden pro Ansicht. Für Wüste Startwert 7 und für gemäßigt 42 wählen. `EARTH_URL` gibt den Spielserver an. Standardmäßig läuft der Test mit SwiftShader. Für den gemessenen NVIDIA-Lauf wurden `GPU=1`, `VK_DRIVER_FILES=/usr/share/vulkan/icd.d/nvidia_icd.json` und der Pfad zum Chromium-Browser in `CHROMIUM_PATH` gesetzt.

Chromium 151.0.7922.34 unter Linux, RTX 5070 Ti, Ryzen 7 7800X3D, ANGLE/Vulkan und 1920 × 1080 Pixel. Alle sechs verlinkten Aufnahmen der Startsiedlung erreichten jeweils 60,0 FPS. Die letzten drei Spalten betreffen den separaten Beobachterlauf.

| Klima und Startwert | 38 m | 15,1 m | Bäume geladen / gezeichnet in Übersicht | Hain bei 24 m in FPS | Übersicht bei 448 m in FPS |
|---|---|---|---:|---:|---:|
| Gemäßigt 42 | [Spielhöhe](bilder/modelle/klima/42-strategy.jpg) | [Nah](bilder/modelle/klima/42-near.jpg) | 437 / 420 | 59,8 | 59,1 |
| Winter 2 | [Spielhöhe](bilder/modelle/klima/2-strategy.jpg) | [Nah](bilder/modelle/klima/2-near.jpg) | 433 / 371 | 59,9 | 59,9 |
| Wüste 7 | [Spielhöhe](bilder/modelle/klima/7-strategy.jpg) | [Nah](bilder/modelle/klima/7-near.jpg) | 441 / 378 | 60,0 / 46,8 / 54,1 | 37,7 / 38,6 / 46,6 |

Ein Kontrolllauf mit den bisherigen grünen Baumkronen auf derselben Wüstenkarte ergab 38,8 FPS im Hain und 37,2 FPS in der Übersicht. Die Hintergrundlast war nicht kontrolliert. Die [Folgemessung](grosskarten.md#wald-in-der-kartenübersicht) dokumentiert die Hintergrundlast und die Gruppierung der Baumteile (#337). Weder ein Einfluss der Baumform noch dauerhafte 60 FPS in großen Partien sind damit belegt.

### Bildkosten zu #262

Vergleich mit b2dcc84 bei 1920 × 1080 in Chromium 151 auf einer RTX 5070 Ti mit ANGLE/Vulkan und Ryzen 7 7800X3D. Gleiche Einstellungen wie bei #261, drei Sekunden pro Ansicht. Der Flusslauf in `tests/forest-live.mjs` prüft auch Auswahl und Schnittansicht auf einem laufenden Docker-Server.

`node tests/forest-large-live.mjs` lädt den Spielrenderer vom selben Server und übergibt ihm einen festen Beobachterstand aus der lokalen Simulation. Die generierte Mittelmeerkarte misst 448 × 448 m, mit Seed 42 und 437 Bäumen in Epoche VI von AoC. Die Messung isoliert die Darstellung ohne laufende Netzwerkpartie. Die Baumzahlen und Dreiecke stammen aus dem Hauptfarbpass ohne Schatten und Reflexionen.

| Ansicht | Dreiecke vorher | Dreiecke nachher | FPS vorher | FPS nachher |
|---|---:|---:|---:|---:|
| Fluss, Krone von oben, je Baum | 448 | 1.024 | 59,9 | 59,7 |
| Fluss, unter der Krone, je Baum | 1.670 | 2.246 | 57,7 | 58,8 |
| Mittelmeer, 12 Bäume bei 24 m | 5.376 | 12.288 | 57,6 | 59,9 |
| Mittelmeer, 420 Bäume bei 448 m | 188.160 | 188.160 | 55,3 | 59,9 |

Auf der großen Karte blieben es 24 bzw. 840 Zeichenaufrufe der Bäume. Die Tabelle enthält den separaten Lauf dieser Karte. Bei gleichzeitig laufender Node-Testsuite erreichte dieselbe Version im Hain 39,9 und in der Übersicht 28,2 FPS. Die Flussmessung folgte direkt auf den belasteten Lauf. Die Stichproben erlauben keine Aussage über einen Geschwindigkeitsgewinn. Das in dieser Aufnahme sichtbare Bodenmuster wurde in [#263](#bodenfarben-aus-der-distanz) korrigiert.

## Bodenfarben aus der Distanz

Der Farbscan des Erdwegs wiederholt sich alle 2,1 m. Selbst in den verkleinerten Texturstufen bleibt ein heller Fleck sichtbar. Zum Gegenversuch wurde nur die Farbtextur der Erde auf ihre kleinste Stufe gesetzt. Die Stärke des Punktrasters sank in der ersten Messrichtung von 3,98 auf 0,19 Helligkeitsstufen. Normalkarten, Schatten und Gelände blieben dabei gleich.

Beim Herauszoomen wechselt der Shader nun schrittweise von den Farbscans zu ihren mittleren Farben. Ausschlaggebend ist die Bodenfläche eines Bildpixels. Für Gras beginnt der Übergang später als für Erde. Rust liefert ein kachelbares Helligkeitsfeld aus sechs überlagerten Größenstufen. Das Feld ist gegenüber den Achsen der Scans gedreht und erstreckt sich über 47 m pro Wiederholung. Die Änderung betrifft die Darstellung. Höhenmodell, Baukoordinaten, Spielstände und Regeln bleiben unverändert.

### Full-HD-Vergleich zu #263

Chromium 151 mit ANGLE/Vulkan auf RTX 5070 Ti und Ryzen 7 7800X3D, 1920 × 1080. Beobachterstand Mittelmeer, 448 × 448 m, Seed 42, wie bei #262. Ausgangsstand 4434586. Pro Ansicht drei Sekunden ohne parallele Tests. Die Bilder sind verlustfreie PNG-Dateien.

| Kameraabstand | Vorher | Nachher | FPS vorher | FPS nachher |
|---|---|---|---:|---:|
| 12 m | [Nahaufnahme](bilder/boden/detail-alt.png) | [Nahaufnahme](bilder/boden/detail.png) | 56,6 | 60,0 |
| 96 m | [Feld](bilder/boden/field-alt.png) | [Feld](bilder/boden/field.png) | 58,8 | 59,9 |
| 448 m | [Übersicht](bilder/boden/overview-alt.png) | [Übersicht](bilder/boden/overview.png) | 59,5 | 56,9 |

Der Test misst in der Übersicht die Amplitude des ursprünglichen Rasters in zwei Richtungen pro Ausschnitt. Die 40 × 40 Pixel großen Fenster um (380, 465) und (718, 114) werden mit einem Hann-Fenster gewichtet. Auf der Helligkeitsskala von 0 bis 255 sanken die Werte von 3,98 und 3,47 auf 0,14 und 0,27 sowie von 1,82 und 1,59 auf 0,10 und 0,08. In der Nahansicht betrug die mittlere absolute Differenz benachbarter Grünwerte im Messfeld 5,30 vorher und nachher. Diese Stichproben gelten für die festgelegten Kameraansichten. Aus den kurzen Messungen nahe 60 Hz lässt sich kein Leistungsgewinn ableiten.

Bei laufendem Server und den oben beschriebenen Browser-Variablen startet `SOIL=1 FOREST_RUN=boden node tests/forest-large-live.mjs` den Vergleichstest. Mit `LITE=1` wird die reduzierte Grafikstufe geprüft. Die Grenzwerte und Bildausschnitte stehen in `tests/soil-contrast.mjs`.

Die reduzierte Grafikstufe rendert intern mit 1248 × 702 Pixeln und skaliert auf die volle Fenstergröße. Der Test kontrolliert die Größe der Zeichenfläche vor der Messung. In dieser Stufe sank die stärkste der vier Rasteramplituden von 2,46 auf 0,18. Der Nahkontrast blieb mit 0,834 gegenüber 0,838 nahezu gleich. Der Test fordert in beiden Grafikstufen mindestens 80 Prozent des jeweiligen Ausgangskontrasts und weniger als eine Helligkeitsstufe pro Rasteramplitude.

## Wüstensand

Die Wüste nutzt zwei versetzte Abfragen der von Rust erzeugten Bodentextur. Sie verschieben Farbe, Normalen und Rauheit gemeinsam. Der Shader gleicht den hellen Fleck im Scan über zwei Mip-Stufen an den mittleren Farbwert an. Damit bleiben einzelne Körner sichtbar. Andere Klimazonen verwenden weiterhin ihre bisherigen Koordinaten.

| Full HD auf Titanisch, Startwert 7 | Vorher | Nachher | Stärkste Wiederholung |
|---|---|---|---|
| Kartenrand | [Bild](bilder/boden/vorher/large-edge.jpg) | [Bild](bilder/boden/nachher/large-edge.jpg) | 6,383 → 1,591 |
| Küste | [Bild](bilder/boden/vorher/large-coast.jpg) | [Bild](bilder/boden/nachher/large-coast.jpg) | 4,453 → 1,989 |

Die [Messwerte](bench/sand340.jsonl) gelten für die zwei Ausschnitte bei 24 m Kameradistanz. Chromium 151 erreichte im neuen Docker-Build auf der RTX 5070 Ti 59,9 FPS am Rand und 58,3 FPS an der Küste. Die drei Standbilder mit Startwert 42 blieben bytegleich. Die damalige Uferlinie dient als Vergleich für die [Brandung](#brandung).

Mit NumPy und Pillow vergleicht der Test die beiden stärksten Richtungen der Texturwiederholung. Beide Amplituden müssen um mindestens 40 % sinken. Die mittlere Helligkeit darf um 10 %, der Kontrast benachbarter Pixel um 20 % abweichen.

```sh
python3 tools/sand-contrast.py --check docs/bilder/boden/vorher docs/bilder/boden/nachher
FOREST_SAND=1 FOREST_SIZE=7 FOREST_SEED=7 FOREST_RUN=sand node tests/forest-large-live.mjs
```

## Brandung

Die Rust-Simulation legt die Küste auf die Höhenlinie null. Der Client interpoliert zwischen den abgetasteten Höhen. Wasser und Gelände verwenden nun dieselben Dreiecke bis zum äußeren Rand. Damit endet das Flachwasser genau an der gerenderten Küste. Die kontinuierliche Rust-Höhe zwischen den Stützpunkten kann geringfügig von der gerenderten Fläche abweichen. Schiffe, Bauaufträge und die freie Platzierung verwenden weiter die Rust-Regeln.

In den letzten 11,5 cm Wassertiefe scheint der nasse Kies durch. Zwei bewegte Rauschfelder brechen die Wellenkämme auf. Die Spieluhr steuert die Schaumlinien, die mit wachsender Entfernung ausblenden. Die Wellen ändern weder den Pegel noch die Schifffahrt. Die feste Flusskarte behält ihren eigenen Wasserlauf.

| Klima | 24 m | 12 m |
|---|---|---|
| Gemäßigt | [Küste](bilder/brandung/42-coast.jpg) | [Ufer](bilder/brandung/42-surf.jpg) |
| Kalt | [Küste](bilder/brandung/2-coast.jpg) | [Ufer](bilder/brandung/2-surf.jpg) |
| Wüste | [Küste](bilder/brandung/7-coast.jpg) | [Ufer](bilder/brandung/7-surf.jpg) |

[Dieselbe Wüstenküste vor der Änderung](bilder/boden/nachher/large-coast.jpg). Der Test prüft die beiden Hafenaufträge je Klima auf Titanisch und die Schiffbarkeit der Ausfahrten. Die [Aufnahmen und Kamerafahrten](bench/brandung341.jsonl) verwenden die NVIDIA-Umgebung aus dem [Großkartentest](grosskarten.md).

```sh
node --test tests/harbor.test.js tests/water-visibility.test.js
FOREST_WATER=1 FOREST_SURF=1 FOREST_TIDE=1 FOREST_SIZE=7 FOREST_SEED=7 FOREST_PROFILE=1 FOREST_RUN=brandung node tests/forest-large-live.mjs
```

Chromium 151 auf RTX 5070 Ti bei 1920 × 1080 erreichte mit Startwert 42 und 7 jeweils 59,9 FPS am Strand und während der 200-m-Fahrt. Mit Startwert 2 schwankte die Bildrate bei gleichzeitig hoher CPU-Last. Die Küste bei 24 m erreichte 42,0 und im zweiten Durchlauf 54,6 FPS. Die GPU-Zeit lag dort in beiden Fällen bei 0,59 ms im Median. Die Messdatei enthält beide Durchläufe. Die Stabilität auf Titanisch bleibt Gegenstand von #338.

Mit FOREST_TIDE=1 hält der Test die Nahansicht an, springt zehn Takte weiter und zurück. Die PNG-Aufnahme muss sich beim Sprung ändern und nach dem Rücksprung bytegleich sein. Für den reduzierten Grafikmodus zusätzlich LITE=1 setzen.
