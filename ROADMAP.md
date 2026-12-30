# Rust-Roadmap

[GitHub-Roadmap #55](https://github.com/flathack/Earth-Empire/issues/55) · [Rust-Workspace #56](https://github.com/flathack/Earth-Empire/issues/56) · [Erster Port #103](https://github.com/flathack/Earth-Empire/issues/103)

Die [Reittiere und Wagen](docs/modelle.md#detailstufen-und-instancing) verwenden drei Detailstufen und Instancing. Der Vergleich mit 600 Reitern ist dokumentiert. Die Gangbewegung folgt der zurückgelegten Strecke. Die [Standbeine und Wagenräder](docs/modelle.md#bodenkontakt-am-hang) passen sich dem Gelände an. Die Materialqualität in Nahansichten bleibt offen (#228).

Für [berittene Bogenschützen](docs/treffer.md#berittene-bogenschützen) sind Reichweite, Treffer und Nachladen mit zwei Clients und im Replay geprüft (#74). Der Vergleich mit vollständigen Referenzpartien bleibt offen.

[Wohnhäuser, Mauern, Tore und Türme](docs/modelle.md#epochenvarianten-der-befestigungen) wechseln in vier Baustilen mit der Epoche, auch bei einer begonnenen Vorschau (#205). Ebenso besitzen [Tempel, Hospital und Universität](docs/modelle.md#epochenvarianten-der-öffentlichen-bauten), [Felder und Kornspeicher](docs/modelle.md#epochenvarianten-von-feldern-und-kornspeichern), [Stadtzentrum, Kaserne und Bogenschießplatz](docs/modelle.md#epochenvarianten-von-stadtzentrum-kaserne-und-bogenschießplatz), [Siedlung und Hauptstadt](docs/modelle.md#epochenvarianten-von-siedlung-und-hauptstadt), der [Hafen](docs/modelle.md#epochenvarianten-des-hafens), [Boote](docs/modelle.md#epochenvarianten-der-boote), die [Weltwunder](docs/modelle.md#epochenvarianten-der-weltwunder) und [Personen](docs/modelle.md#epochenvarianten-der-personen) eigene Epochenvarianten. [Reiter und Todesanimationen](docs/modelle.md#todesanimationen) sind integriert. Das Modellinventar meldet keine fehlenden Epochenvarianten mehr (#85); [Szenenvergleich, Vorladen und Lastmessungen](docs/modelle.md#epochenvergleich-vorladen-und-messungen) sind dokumentiert, die menschliche Qualitätsabnahme bleibt offen.

Ein fertiger gerader Mauerabschnitt lässt sich [kostenlos in ein Tor umwandeln](docs/bauen.md#mauer-in-ein-tor-umwandeln). Die Platzierung bleibt rasterfrei. Rust prüft Baufortschritt und Trefferpunkte beim Umbau und beim Laden mit denselben Regeln. Die [Modernisierung](docs/bauen.md#befestigungen-modernisieren) ist ab Revision 4 in beiden Profilen spielbar.

Die [Auswertung der 108 Inselpartien](docs/ki.md#längere-inselduelle-nach-dem-kasernenausbau) ist reproduziert (#222). Für Fähren ohne Sammelpunkt prüft Rust [alternative Küsten und erreichbare Landziele](docs/ki.md#ausstiege-und-erreichbare-ziele) (#226).

Die [Fischerboote](docs/modelle.md#bootsrefits) wechseln ihren Aufbau auch im Replay (#189). Die [Insel-KI](docs/ki.md#küstenziele-und-langzeittest) verfolgt keine unerreichbaren Boote mehr (#186). Die [Standortsuche für Felder](docs/ki.md#feldbau-auf-engen-inseln) sichert mehr Nahrung. Auf kleinen Inseln nutzen alle 72 getesteten Plätze ein [Minenlager](docs/ki.md#minenlager-auf-kleinen-inseln). Durch den [Kasernenausbau](docs/ki.md#holz-für-den-epochenwechsel) erreichen 39 statt 21 Plätze Epoche 5 (#200). Alle 72 bisherigen Duelle enden mit einem Sieger, 61 innerhalb von 30 Spielminuten. Die [Gegenprobe mit vertauschten Lagern](docs/ki.md#vertauschte-startlager) deckte einen behobenen Stillstand auf (#220). Offen bleiben die Verteilung der Siege (#218) und längere Duelle nach dem Ausbau (#222).

Das [Mauerwerk](docs/bauen.md#material-und-durchgang) verwendet ein gemeinsames Rust-Steinmaterial für Torbogen, Mauer und Wachturm (#183).

Die [Gebäudereparatur](docs/steuerung.md#gebäudereparatur) zeigt Mindestvorrat, Verbrauch und Fehlbetrag für einen Bürger und beim Auftrag für die gewählte Gruppe (#181).

Die [Spieloberfläche](docs/steuerung.md#gestaltungsziel-für-die-spieloberfläche) zeigt Auswahl, Befehle, Ressourcen, Kontrollgruppen und Minikarte am unteren Rand. Die [Flagge](docs/teamspiel.md#signal-auf-der-minikarte) markiert Treffpunkte für Verbündete. Das Auge schaltet die Sicht auf verdeckte Einheiten um. Die [Bauleiste](docs/bilder/steuerung/bauen.jpg) zeigt eigene Gebäudesymbole mit Kostenhilfe. Auswahl und Ausbildung nutzen [68 Porträts](docs/steuerung.md#porträts-für-auswahl-und-ausbildung). [Gruppen und Passagiere](docs/steuerung.md#gruppen-und-passagiere) sind sichtbar. Der [Reparaturbereich](docs/steuerung.md#reparaturbereich-im-hafen) ist am Hafen und am eigenen Schiff sichtbar (#99). Transportboote fahren [automatisch zum Zielufer](docs/ernte.md#automatische-uferanfahrt) (#170). Im [Einzelspieler](docs/zivilisationen.md#einzelspieler) prüft Rust die Zivilisationen für Mensch und Computer gemeinsam (#70). Die [Zivilisationsübersicht](docs/steuerung.md#eigene-zivilisation) zeigt aktive Boni oben links. Rechts lassen sich [Nachrichtenverlauf und Missionsziele](docs/steuerung.md#nachrichten-und-missionsziele) öffnen. Neue Teamlobbys unterstützen [einseitige Bündnisse und gemeinsame Zahlungen](docs/teamspiel.md#bündnisse-und-tribute) (#77). Die [sechs Wunder](docs/wunder-effekte.md) sind frei platzierbar. Der Team-Countdown übersteht eine erneute Verbindung. [Mauern, Tore und Wachtürme](docs/bauen.md#befestigungen) lassen sich frei setzen (#173). Offen sind die Messung der Wunderwerte (#172) sowie lokale Epochenvergleiche und die Docker-Abnahme der ausgerichteten Befestigungen (#177). Für [Sturm und Erdbeben](docs/tempel.md#ziele-und-wartezeit) zeigt die Oberfläche Wirkungsradius und Wartezeit. Beim [Epochenwechsel](docs/steuerung.md#epochenwechsel) prüft Rust die fertigen Kasernen und den Platz in der Warteschlange. Die [Warteschlange](docs/steuerung.md#forschung-und-warteschlange) verwendet eigene Symbole für alle 90 Forschungsstufen. Soldaten behalten ihre [Haltung](docs/bewegung.md#dauerhafte-haltungen-in-bewegungsversion-8) nach einem Marsch. Die visuelle Abnahme läuft über [#166](https://github.com/flathack/Earth-Empire/issues/166) und ergänzt die Funktionstests aus #79.

Der [Szenarioeditor](docs/szenarien.md) nutzt die Rust-Karten, prüft Regeln und startet verknüpfte Missionen im Einzelspieler (#81). Editor, Beispielmissionen und Kampagnen unterstützen Deutsch und Englisch ([#165](https://github.com/flathack/Earth-Empire/issues/165)).
Die [Kampagnen](docs/kampagnen.md) ergänzen 37 eigene EE-Kapitel mit getrennten Freischaltungen, Zeitgrenzen und Erfolgswegen (#82). Die [Erweiterungskampagnen](docs/erweiterungskampagnen.md) ergänzen 18 AoC-Szenarien und 8 AoC-Lernmissionen auf Basis von Szenarioformat v3 samt Profilvergleich, Neustarttests und zweisprachiger Auswahl (#84); der binäre Detailabgleich der drei abweichenden Original-`.scn`-Lernmissionen an der privaten Gold Edition bleibt offen.

Der [Blender-Importtest](docs/asset-import.md) prüft 16 GLBs mit Rust und WebAssembly, einschließlich der Übergänge zwischen Schrittzyklen und Detailstufen (#60). Die Einbindung der GLBs in laufende Partien steht aus.

Die [Flussstudie](docs/fluss-rust.md) vergleicht WebGPU und WebGL2 in Rust mit vier festen Kameras (#59, #88). Auf der [integrierten Radeon des Ryzen 9 9900X3D](docs/fluss-radeon.md) erreicht das Dorf mit WebGL2 bei 1600 × 900 mindestens 47,2 FPS. Die Gegenprüfung auf dem Ryzen 7 7800X3D brach wegen Geräteverlust ab (#159). Das Hauptspiel verwendet weiterhin Three.js.

Der [Regelkatalog](docs/regelkatalog.md) prüft beide Profile und den Abgleich mit der privaten Gold-Installation (#64). [Jagd und Sammeln](docs/epochen.md#jagd-und-sammeln) ergänzen die Wirtschaftsforschung auf 27 Stufen (#69).
[Schiffsreparaturen](docs/epochen.md#schiffsreparatur) wirken auf eigene und verbündete Boote. Mit dem [Universitätsschutz](docs/epochen.md#bekehrungsschutz), dem [Hospital](docs/hospital.md) und dem [Tempel](docs/tempel.md) sind alle 88 gemeinsamen Stufen erforschbar (#69). Priester und Propheten wirken im Hauptspiel, Helden bleiben im kontrollierten Gefecht (#76).
[Einheitenattribute](docs/attribute.md) gelten für 38 ausbildbare Landtypen in EE und 39 in AoC. Der Test deckt die 20 bzw. 21 bezahlbaren Landaufwertungen einschließlich laufender Produktion und Laden ab (#69).

Der Katalog enthält 94 Stufen in EE und 98 in AoC, darunter 88 gemeinsame reguläre Forschungsstufen. Zwei zusätzliche [Tempelstufen in Epoche XV](https://github.com/flathack/Earth-Empire/issues/162) und die [Hospitalforschung Weltraumhafen-Reparatur](https://github.com/flathack/Earth-Empire/issues/83) sind in neuen AoC-Partien spielbar. Die Hospitalstufe kostet laut lokaler AoC-Tabelle 250 Gold und 250 Eisen. TP, Aufladung und Raumhafenwerte brauchen noch Vergleichsmessungen. Die Spielwerte für [Hospital #152](https://github.com/flathack/Earth-Empire/issues/152) brauchen noch Referenzmessungen. Für [Tempel #153](https://github.com/flathack/Earth-Empire/issues/153) und [Schutzradius #99](https://github.com/flathack/Earth-Empire/issues/99) stehen Vergleichspartien aus.

Im [Teamraum](docs/zivilisationen.md) stehen 21 EE- und 23 AoC-Vorgaben sowie eigene Entwürfe mit elf Boni zur Auswahl (#70, #163). Einzelspieler und Vergleichsmessungen zur Kombination mit Forschung bleiben offen.

Die [Erweiterungsregeln in `earth-sim`](docs/weltraum.md) prüfen alle 23 Zivilisationskräfte, Profilisolation gegen EE, freie Weltraumhafen-Platzierung an Land-Weltraum-Grenzen, Träger, Jäger, Raumtransporte, Verteidigung, Spionagesatellit ab Epoche XIII, Roboterfarm, Orbitalstation und Meteorsturm nativ und im Chromium-WASM-Vergleich (#83). Die Live-Anbindung und Referenzmessungen gegen die Gold Edition stehen aus.

Der [Kartenatlas](docs/kartengenerator.md#hafenvorschläge) prüft Wege zum Hafen und zum Fischgrund. Alle 450 untersuchten Küstenstarts akzeptieren den Bauauftrag. Der Vergleich mit Referenzkarten bleibt unter #66 offen.

Die [Gelenktextur](docs/bench/README.md#gelenkdaten-der-formationen) für große Formationen benötigt bei gleicher Kapazität 25 Prozent weniger Platz (#147). Für #88 wertet [earth-load](docs/grossgefecht.md#messmatrix-für-die-freigabe) die sechs Lastfälle mit 2.048 Soldaten aus. Die CI erfasst die vier Serverläufe. Die beiden lokalen Chromium-Läufe lagen unter 60 FPS.

## Zielarchitektur

| Geplantes Cargo-Paket | Verantwortung |
| --- | --- |
| `earth-sim` | Deterministische Regeln, Karten, KI und feste Zeitschritte. Gleicher Kern für native Tests und WebAssembly, ohne Netzwerk, Systemuhr oder Grafik. |
| `earth-protocol` | Versionierte Befehle, gefilterte Zustände, Spielstände und Replays. Stabile IDs und explizite Migrationen. |
| `earth-server` | Nativer Rust-Prozess für Lobby, WebSockets, Befehlsprüfung, Simulation und persistente Partien. Tokio und Axum bedienen in Docker HTTP und WebSockets. Die Simulation läuft weiter in Node.js mit Rust/WASM und JavaScript. |
| `earth-store` | Native Rust-Bibliothek für Räume, Zugänge, Verbindungen und atomare Spielstanddateien. Im Axum-Prozess eingebunden. Die Ablösung des Simulationsprozesses und des Unix-Sockets bleibt in #141 offen. |
| `earth-client` | Rust als WebAssembly für Eingabe, Oberfläche, Ton und 3D. Der [Vergleich mit 200 Figuren](tools/bench/wgpu/README.md) empfiehlt wgpu mit WebGL2 als Rückfalloption. Die [echte Karte mit 2.048 Soldaten](docs/grossgefecht.md) läuft in Three.js. Port und Bildzeiten bleiben in #147 offen. |

**Spielregel** · [Gebäude frei platzieren](docs/bauen.md). Die Bauposition folgt dem Klick ohne Rasterbindung. Diese Vorgabe hat Vorrang vor dem Referenzverhalten.

Der Server entscheidet über die Partie. Jeder Client erhält nur erlaubte Sichtdaten. Der Client braucht keine lokale Installation. JavaScript bleibt für die Browseranbindung und während der Umstellung für Vergleichsläufe verfügbar.

## Reihenfolge und Abnahme

Der [native Befehlsstrom](docs/befehlsstrom.md) läuft im Vergleichstest für Produktion. Der Spielserver verwendet den gemeinsamen Rust-Kern über WASM für [Platzrechte](docs/teamspiel.md#platzrechte-im-rust-kern), [Treffer](docs/treffer.md) und [Jagd](docs/jagd.md). Der [Regelkatalog](docs/regelkatalog.md) prüft beide Profile.

1. **Vergleichsbasis sichern.** Prototyp und Testdaten versionieren. Die Ebene mit reproduzierbaren Startwerten zuerst portieren. Positionen und Ressourcen für zwei bis acht Plätze nativ und im Browser vergleichen.
2. **Simulation und Backend umstellen.** Mit 10 Schritten pro Sekunde beginnen. Befehle, Kriegsnebel, KI, Speicherung und Replays für beide Regelprofile prüfen. Nach einem Neustart dieselben Eingaben bis zum selben Endzustand ausführen.
3. **[Flusssiedlung abnehmen](https://github.com/flathack/Earth-Empire/issues/87).** Zwei Browser auf einem Docker-Server spielen von der Rohstoffgewinnung über Bau, Forschung und Epochenwechsel bis zum Kampf. Gelände, Wasser, PBR-Gebäude, animierte Menschen und Tiere aus drei Kamerahöhen prüfen.
4. **Spielumfang ausbauen.** 14 Grundepochen und die 15. Epoche der Erweiterung, Zivilisationen, Wirtschaft, Diplomatie, Land-, See-, Luft- und Weltraumkampf, Zufallskarten, Editoren, eigene Kampagnen, räumlicher Ton, eigene Musik sowie Deutsch und Englisch.
5. **[Veröffentlichung prüfen](https://github.com/flathack/Earth-Empire/issues/88).** Vollständige Partien, acht Plätze, mehrere tausend Einheiten, Ladezeiten und Speicher messen. Ziel sind 60 FPS auf Gaming- und mindestens 30 FPS auf dokumentierter Mittelklasse-Hardware. Installation aus frischem Checkout und Wiederherstellung testen.

Die [bisherige Anleitung](docs/prototyp.md) dokumentiert den Ausgangsstand. Ein Modul wird erst abgelöst, wenn sein Ersatz den Vergleich besteht oder jede beabsichtigte Änderung belegt ist. Frühere Messwerte gelten nur für die jeweils geprüfte Version.

Der [Geländegenerator](docs/kartengenerator.md) für sieben Landschaften wird nativ und in Chromium geprüft. Atlas und Lobby starten generierte Karten. Die KI transportiert Truppen auf kleinen und großen Inseln in Duellen. Größere Flotten und weitere Spielerzahlen bleiben offen.
