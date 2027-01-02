# Planeten und Monde im ersten Release

**Karteneinstellungen (#488, #614, #620).** Im Hauptmenü teilen Kugel und Rechteck die Auswahl für Regelwerk, Start- und Endepoche, Startressourcen, Weltbevölkerungslimit und Solotempo. Der Browser merkt sich die Einstellungen getrennt für Einzelspieler und Mehrspieler. Beim Wechsel der Form bleiben die gemeinsamen Werte stehen. Radius und Startwert der Kugel sowie Landschaft, Größe und Startwert der Rechteckkarte bleiben separat gespeichert.

**Bevölkerung.** Im Hauptmenü gilt für beide Kartenformen dasselbe Weltbevölkerungslimit. Standard sind 200 Plätze pro Spieler. Ein gewähltes Weltlimit wird beim Start aufgeteilt, bei 100 also 50 je Spieler in einer Zweierpartie. Die Anzeige unten zählt eigene Einheiten auf allen Himmelskörpern und im Flug sowie reservierte Plätze in den Warteschlangen. Ein Abbruch gibt den Platz frei. Aufwertungen und Epochenwechsel brauchen keinen zusätzlichen Platz. Alte Kugelspielstände behalten ihre bisherigen Regeln.

**Wirtschaft.** Neue Partien über das Hauptmenü starten mit Flusswacht-Vorräten oder auf Wunsch mit Deathmatch-Vorräten. Bei normalem [Spieltempo](#spieltempo) ohne Boni dauert die Ausbildung eines Bürgers 28 Sekunden. In neuen Referenzpartien brauchen zehn Holz 15 Sekunden reine Arbeit zuzüglich der Wege. An einer Mine oder Beerenstelle arbeiten in neuen Partien bis zu sechs Bürger ohne Bonus. Wer gerade liefert und danach weiterarbeiten soll, behält seinen Platz. Alte Spielstände behalten ihre damaligen Sammel- und Ausbildungsregeln. Direkte Atlasstarts ohne Vorratsauswahl behalten die bisherigen Anfangsbestände.

**[Wohnhäuser und Moral](moral.md#wohnhäuser-auf-kugelkarten).** Fertige Häuser am Stadtzentrum schützen eigene Bürger und Soldaten. Die Moralgrenze lässt sich vor der Partie einstellen.

**Ackerbau ab Epoche III (#636).** Wähle einen Bürger und baue mit **G** einen Kornspeicher für 125 Holz. Mit **J** legst du für je 50 Holz bis zu acht Felder an. Der Kreis auf der Minikarte zeigt die Reichweite von 13,5 m zwischen den Mittelpunkten. Auch laufende Bauaufträge belegen einen Platz. Bei 1× dauert jeder Bau 30 Sekunden zuzüglich Anmarsch.

Der Erbauer erntet automatisch, liefert Nahrung zum Speicher und kehrt aufs Feld zurück. Nach einer Unterbrechung kannst du einen Bürger per Rechtsklick auf das Feld schicken. Pro Feld arbeitet ein Bürger. Wird der Speicher zerstört, ruht die Ernte der zugeordneten Felder. Besetzungsboni und Ackerbau durch die KI fehlen auf der Kugel noch.

**Wirtschaftsforschung (#621).** Neue Kugelpartien erforschen im Stadtzentrum dieselben Verbesserungen für Holz, Stein, Gold, Eisen und Beeren wie die rechteckige Karte. Im Kornspeicher gelten dieselben Feldverbesserungen einschließlich Bewässerung. Kosten, Dauer und Abschläge stammen aus dem gemeinsamen Katalog. Ein Direktstart übernimmt die früheren Stufen. Alte Spielstände ohne diesen Katalog behalten die bisherige Sammelzeit. Jede Technik wird nur einmal bezahlt, auch bei mehreren Kornspeichern. Der Computergegner erforscht Beeren, Gold und Eisen, sobald Nahrung und Holz dafür übrig sind. `cargo test -p earth-sim --test globe_economy` prüft die Handaxt, das Ablehnen in alten Partien und das Replay.

**Offene Unterschiede.** Die Kugel nutzt weiterhin eine eigene Simulation für zwei Plätze. Zivilisationen, Propheten, Befestigungen und Diplomatie der rechteckigen Karten fehlen noch.

**Geteilte Kartenlinks.** Links auf `/planet.html` und `/atlas.html` öffnen die normalen Einzelspieler-Einstellungen. Der Startwert und die passende Kartengröße werden übernommen. Erst der Startknopf erstellt eine Partie. Für die Entwicklungswerkzeuge verwende `/planet.html?atlas=1` oder `/atlas.html?atlas=1`. Einladungen und gespeicherte Partien behalten ihre direkten Links.

**Spielstand heute.** Unter **Einzelspieler** und **Mehrspieler** kannst du vor dem Start zwischen einer rechteckigen Karte und einem Kugelplaneten wählen. Im [Planetenatlas](http://127.0.0.1:8080/planet.html?atlas=1&seed=42) lassen sich das Gelände und direkte Landwege auf einer Kugel prüfen. Am Startplatz zeigt die [3D-Siedlung](#3d-siedlung) vier Bürger bei der Arbeit und Erkundung. Das ist eine eigene temporäre Serversitzung. Daneben gibt es jetzt die [Kugelpartie zu zweit](#kugelpartie-zu-zweit).

## Klima, Wetter und Landschaft (#640)

![Gebirge, Vulkan, Hochebene mit Wasserfall und verschneites Dickicht auf Kugelkarten](bilder/kugel-landschaft-640.jpg)

**Klima.** Der Breitengrad bestimmt das Klima. Beide Pole liegen das ganze Jahr unter Schnee und Packeis. Zum Äquator hin folgen Nadelwald, gemäßigtes Grasland, Wüste und Dschungel. Die Feuchtigkeit wechselt zusätzlich entlang der Breitengrade.

**Tag, Nacht und Jahreszeiten.** Der Planet dreht sich unter seiner Sonne. Deshalb ist es auf der einen Seite Tag und auf der anderen Nacht. Auf der Nord- und Südhalbkugel herrschen entgegengesetzte Jahreszeiten. Im Winter wandert die Schneegrenze Richtung Äquator. Wolkenfelder ziehen über den Globus und bringen Regen, Schnee oder Gewitter. Schnee bleibt auf Boden und Dächern liegen und taut, wenn es wärmer wird. Die Anzeige neben der Epoche nennt Jahreszeit, Ortszeit und Wetter. Ein Klick darauf schaltet Wetter und Tageslauf für deine Ansicht ab.

**Berge.** Gebirge, Vulkane mit Lava und Rauch sowie Hochebenen mit Wasserfällen entstehen aus dem Startwert der Karte. Auf dem Mond stehen nur Gebirge. Ein Berg versperrt den Weg wie eine Küste. Einheiten laufen außen herum, und Gebäude lassen sich dort nicht errichten. Startplätze bleiben frei. Im Meer stehen Berge als Inseln ohne Landeplatz.

**Wälder und Tiere.** Neue Partien haben auf beiden Planeten zusätzliche Haine mit fällbaren Bäumen rund um die Startplätze. Darunter liegen Laub, Wurzeln, Äste und Gestrüpp. Der übrige Bewuchs ist Dekoration und liefert kein Holz. Vogelschwärme und Meerestiere sind ebenfalls Dekoration. Jagdbare Herden gibt es bisher nur auf rechteckigen Karten.

**Kompatibilität.** Neue Partien speichern `landscape: 1`. Ältere Spielstände, Replays und Szenarien aus dem Karteneditor haben dieses Feld nicht. Sie behalten ihr Gelände ohne Berge und zusätzliche Haine, zeigen aber Klima, Wetter und Jahreszeiten. Atlas und Bezirksvorschau zeigen keine Berge. Himmel, Wetter und Bewuchs berechnet jeder Browser aus Startwert und Simulationszeit. Sie ändern keine Spielregel. In der [Softwaredarstellung](#kugelpartie-zu-zweit) entfallen Bodenbewuchs und Tiere.

**Bewuchs beim Schwenken (#644).** Büsche, Gras und Farne wachsen zum Rand des bewachsenen Bereichs hin stufenlos auf null. Ausgetauscht wird nur, was dort schon unsichtbar ist. An einer Klimagrenze welkt der alte Bewuchs, während der neue wächst. Vorher endete der Bewuchs hart, und in Dschungeln und an Ufern fiel alles über 9.000 Büsche weg. `node --test tests/valley-cover.test.js` prüft in jedem Klima, dass keine sichtbare Pflanze auftaucht oder verschwindet.

Geprüft wird das mit `cargo test -p earth-sim --test globe_landscape` sowie `node --test tests/planet-climate.test.js tests/globe-land.test.js`.

## Lebendiges Wasser (#642)

![Wüstenstrand mit Brandung, Möwen über einem Fischgrund, Robben im Schnee und Sandufer auf einer rechteckigen Karte](bilder/kugel-wasser-642.jpg)

**Küste.** Der Blick in die Nähe zeigt Sandstrände und Kiesufer mit nassem Saum, Spülrand und Muscheln. Das Wasser wird zur Küste hin klarer. Wellen laufen auf das Ufer zu, brechen und ziehen sich wieder zurück. Bei starkem Wind wachsen Brandung und Schaumkronen. Unter der Oberfläche liegen Seegraswiesen, in warmen Meeren auch Korallen. Vor den Polen treibt Packeis mit offenen Rinnen.

**Tiere und Pflanzen.** An der Küste wachsen Schilf und Tang. Dort liegen Treibholz, Seesterne und Steine. Über Fischgründen kreisen Möwen, darunter ziehen Schwärme, und einzelne Fische springen. Dazu kommen je nach Klima Robben, Schildkröten und Wale. Unter geschlossenem Packeis entfallen sie.

**Keine Spielregel.** Alles davon ist Dekoration und wird im Browser aus Startwert, Klima und Zeit berechnet. Die Fischgründe der Kugel liefern noch keine Nahrung. Dafür fehlen dort Hafen und Fischerboot (#621). Auf rechteckigen Karten bleiben die vorhandenen Fischgründe als Rohstoff unverändert. Neue rechteckige Karten ab `terrainVersion: 7` erhalten ebenfalls Strände, Seegras, Schwärme und Treibgut.

**Technik.** `web/globe-sea.js` tastet um die Kamera 768 m Küste mit 192 × 192 Punkten ab. Höhe, Uferabstand, Strandart und Bewuchs landen in einer Textur, die der Kugelshader liest. Das geschieht in kleinen Portionen, damit die Kamera nicht ruckelt. `web/shore-life.js` setzt Pflanzen und Tiere für beide Kartenarten. In der [Softwaredarstellung](#kugelpartie-zu-zweit) entfallen Küstenkarte und Tiere.

Geprüft wird das mit `node --test tests/globe-sea.test.js` und `GPU=1 node tests/globe-sea.mjs`. Ohne `GPU=1` prüft der Browsertest die Softwaredarstellung.

## Planetenradius wählen

Bei gleicher Startepoche kannst du unterschiedlich große Welten erkunden. Die Oberfläche schließt Meere ein.

| Radius pro Planet | Umfang am Äquator | Oberfläche je Planet |
| ---: | ---: | ---: |
| 2.048 m | 12,9 km | 53 km² |
| 4.096 m | 25,7 km | 211 km² |
| 12.000 m | 75,4 km | 1.810 km² |

Im Atlas sind 384 und 1.024 m reine Vorschaugrößen. Wird von dort eine Partie gestartet, verwendet sie 2.048 m für beide Planeten. Ältere Starts ohne Größenwahl behalten ebenfalls 2.048 m. Beim Beitritt und Fortsetzen gilt die Größe des Servers. Die Werte im Link dienen der Vorschau.

Beim Erstellen akzeptiert das Protokoll v1 auf `/planet-match` das optionale Feld `radius` in Metern. Die gespeicherten Himmelskörper enthalten bereits ihre Radien. Beim Laden baut der Server das Startsystem aus dem Heimatplanetenradius auf, spielt alle Befehle nach und vergleicht den vollständigen Zustand. Mit `PLANET_RADIUS=12000 node tests/planet-match-reconnect.mjs` lässt sich die größte Stufe einschließlich Serverneustart prüfen.

## Bildschirmfüllende Spielansicht (#615)

Im laufenden Spiel nutzt der Globus das ganze Browserfenster. Oben stehen Partieaktionen, Epoche und Himmelskörper. Unten links siehst du die Auswahl und ihre Trefferpunkte, in der Mitte Befehle, Vorräte und Gruppen, rechts die Minikarte und untätige Bürger. Die Gebäudesymbole aktivieren die freie Platzierung. Ein zweiter Klick auf das Symbol oder Esc bricht sie ab. Das schmalere Layout bleibt im Atlas und beim Warten auf Mitspieler erhalten.

## Epochenprofile (#616)

Unter **Endepoche** kannst du den Aufstieg für alle Spieler einschließlich der KI begrenzen. Wähle dieselbe Start- und Endepoche, um die ganze Partie in einer Epoche zu spielen. Bei einer Endepoche vor XV ist keine Raumfahrt möglich. Das Grundspiel (EE) endet in XIV, ohne Startrampen oder Raumfahrt. Die Erweiterung (AoC) reicht bis XV und bleibt für bisherige Kugelpartien voreingestellt. Das Profil betrifft die Epochenregeln. Der Einheitenkatalog auf der Kugel ist weiterhin eingeschränkt. Die KI plant ihre Rohstoffreserven bis zur jeweiligen Endepoche. Der Server prüft den Aufstieg und stellt das Profil beim Laden und im Replay wieder her.

## Kugelpartie gegen den Computer

Wähle **Einzelspieler → Kartenform → Kugelplanet**. Lege Startwert, Start- und Endepoche sowie Planetenradius fest und klicke **Gegen Computer starten**. Du spielst auf denselben drei Himmelskörpern wie im Duell. Die Partie beginnt sofort. Über **Hauptmenü → Kugelpartie fortsetzen** kehrst du im selben Tab zurück. Sobald die einzige Verbindung getrennt ist, pausiert die Simulation.

Der Computer bildet in seinen Kasernen Verteidiger aus und schickt freie Soldaten gegen sichtbare Gegner in der Nähe. In neuen Partien ab Startepoche I bis XIV sammelt die KI auf der Heimatwelt Nahrung, Gold und Eisen. Bei Holzmangel schickt sie Bürger zum Holzfällen. Sie ersetzt verlorene Arbeiter, errichtet Kasernen im Sichtbereich ihrer Gebäude und bezahlt jeden Aufstieg aus ihren Vorräten. In XV kann die KI auf dem Mond siedeln, auch beim Direktstart. Nach der fertigen Mondgründung schickt die KI von der Heimatwelt aus einen weiteren Bürger und einen Soldaten zum zweiten Planeten (#618). Sie bezahlt die Flüge und Siedlungen aus ihrem Vorrat und lässt beim Start mindestens zwei Soldaten zu Hause. Bestehende Spielstände behalten ihre bisherigen Expeditionsregeln, damit das Replay reproduzierbar bleibt. Die Schwierigkeitsstufen der rechteckigen Karten gelten hier noch nicht.

Der Server akzeptiert beim Erstellen einer Partie auf `/planet-match` zusätzlich `"solo":true`, etwa `{"v":1,"seed":42,"epoch":14,"solo":true}`. Der Mensch steuert Sitz 0. Der Server versieht Sitz 1 im Speicherstand mit der KI-Maske 2 und lässt für diesen Sitz keine Verbindung oder externen Replay-Befehle zu. Die Simulation erzeugt KI-Aktionen beim Wiedergeben erneut. Bestehende Duelle behalten die Maske 0.

**Kompatibilität und Test** (#604). Neue Solo-Partien mit Aufstiegen verwenden Simulationsversion 5. Frühere Spielstände, Duelle und der Direktstart in XV behalten ihre Regeln. Mit `cargo test -p earth-sim --lib economy_ai -- --nocapture` laufen die Startwerte 42, 7 und 123 ab I, X und XIV bis XV gegen einen passiven menschlichen Sitz. Der Test vergleicht den Endzustand mit dem Replay und einer während der Forschung gespeicherten Partie. Separate Fälle prüfen Sicht, Ersatzarbeiter, Holzmangel und die alte KI.

**Mondexpedition** (#605). Die KI reserviert Material für Startrampe, Flug und Siedlung. Sie sucht einen freien Bauplatz im Sichtbereich ihrer Heimatgebäude. Ein Bürger und ein Soldat müssen die Rampe erreichen, bevor die Expedition startet. Mindestens zwei Soldaten bleiben beim Start auf dem Heimatplaneten. Auf dem Mond prüft der Bürger Bauplätze in Sichtweite. Geht er vor der Gründung verloren, kann die KI mit verfügbaren Ressourcen eine Ersatzcrew entsenden.

Neue Solo-Spielstände speichern die Regel als `expedition_ai`. Fehlt sie, bleibt das bisherige Verhalten auch beim Replay erhalten. `cargo test -p earth-sim --lib expedition_ai -- --nocapture` prüft Direktstart XV, Aufstieg ab I und XIV, eine blockierte Baufläche, Verlust des ersten Siedlers und Laden während des Fluges.

## Kugelpartie zu zweit

1. Unter **Mehrspieler → Kugelplanet** oder im Planetenatlas den Startwert und die **Startepoche** wählen. Über **Kugelpartie · 2 Spieler** starten. Im Direktstart XV ist die Raumfahrt sofort verfügbar. Für einen kurzen Aufstieg XIV wählen, für alle 14 Aufstiege I. Der gewählte Radius gilt für beide Planeten. Der Mond hat immer 384 m Radius.
2. Den Einladungslink kopieren und innerhalb von fünf Minuten im zweiten Browser öffnen. Er funktioniert einmal. Jeder Sitz erhält ein eigenes Sitz-Token im `sessionStorage` (nicht in der URL) und der Server speichert die gemeinsame Partie unter `SAVE_DIR/planet-matches/<room>.json`. Mit **Speichern** lässt sich der Spielstand jederzeit sichern. Bei Verbindungsabbruch oder Serverneustart verbinden sich beide Browser über **Neu verbinden** oder Neuladen im selben Tab wieder. Über **Hauptmenü** kannst du die Ansicht schließen. Wähle im selben Tab **Kugelpartie fortsetzen** mit deinem Startwert und Platz. Erst dieser Klick verbindet dich wieder. **Partie verlassen** löscht den lokalen Zugang nach Bestätigung. Auch beim Schließen des Tabs kann der Zugang verloren gehen. Solange ein Spieler verbunden ist, läuft die Partie weiter. Reguläre Lobby, KI, 3D-Einheiten und der vollständige Technologiebaum bleiben in diesem Modus noch offen.
3. Über der kleinen Karte den Himmelskörper wählen. Zum Auswählen auf dem Globus oder der kleinen Karte eine eigene Einheit oder ein Gebäude anklicken oder die Liste darunter verwenden. Bei einem Bauauftrag hat die Platzierung Vorrang. Im Stadtzentrum bildet ein Klick auf das Porträt einen Bürger aus. Soldaten entstehen in der Kaserne. Beide Gebäude können gleichzeitig arbeiten. Mauszeiger und Tastaturfokus zeigen Kosten und Dauer. **Umschalt + Klick** oder **Umschalt + Eingabe** bestellt in Siedlung und Kaserne bis zu fünf Einheiten auf einmal. Die [Vorschau](bilder/mehrfachauftrag-568.jpg) zeigt die aktuell bezahlbare Anzahl und den Gesamtpreis. Der Server prüft beim Bestellen die Vorräte und die acht Auftragsplätze erneut. Jeder einzelne Auftrag lässt sich separat abbrechen. Die kleine Symbolreihe darunter zeigt die Auftragsfolge einschließlich Epochenaufstieg und die Restzeit des ersten Auftrags. Zeige auf ein kleines Symbol oder wähle es mit Tab, um die [Erstattung](bilder/auftrag-abbrechen-567.jpg) zu sehen. Linksklick, Rechtsklick oder Eingabetaste bricht genau diesen Auftrag ab. Du erhältst die vollen Kosten zurück, auch bei laufender Ausbildung und beim Aufstieg. **Zur Auswahl** richtet den Globus auf die Auswahl aus, **Übersicht** zeigt den ganzen Planeten. Die taktische Karte zeigt eigene Einheiten in Gold, Gegner in Rot, Holz in Grün und Erz in Grau. Mit **Gehen** ein Ziel, eine Quelle oder einen Gegner anklicken.
4. Einen Bürger wählen und **Kaserne** auf dem Globus oder der kleinen Karte platzieren. Die erste Kaserne steht bereits. Jede weitere kostet 225 Holz. Klicke in der [Kaserne](bilder/kaserne-565.jpg) auf ein Einheitenbild. Beim Überfahren oder Tastaturfokus siehst du Name, Kosten und Dauer. Jede Kaserne hat acht Auftragsplätze und arbeitet auch während eines Aufstiegs im Stadtzentrum weiter. Der erste Aufstieg erfordert zwei fertige Kasernen, jeder weitere zwei mehr. Gebäude im Bau zählen erst nach Fertigstellung.
5. Mit **Sammeln** einen Rohstoff auswählen und **Befehl** drücken. Der Bürger arbeitet an der nächsten sichtbaren Quelle dieser Art und bringt die Ladung wiederholt zum Stadtzentrum. Seit #629 gilt das auch für neue Direktstarts in Epoche XV. Wenn ein Vorkommen erschöpft ist, sucht jeder Bürger bis zu zwölf Meter um die alte Quelle nach derselben Rohstoffart. Er berücksichtigt nur erreichbare, selbst sichtbare Stellen auf demselben Himmelskörper mit einem freien Arbeitsplatz. Eine Restladung bringt er zuerst ins Lager. „Abliefern und stoppen“ beendet den Auftrag. Ältere Spielstände behalten die früheren Regeln. Alternativ mit **Gehen** eine Quelle auf der Karte anklicken. Beeren liefern Nahrung. Die Farblegende unter der Karte zeigt die sichtbaren Vorkommen.
6. Über **Aufstieg** die nächste Epoche im Stadtzentrum beauftragen. Im laufenden Auftrag wartet der Aufstieg auf das Ende der aktuellen Ausbildung. Nur einmal pro Spieler bezahlen. Von XIV auf XV sind das 3.000 Nahrung, 1.500 Gold und 1.500 Eisen. Bei zehn Schritten pro Sekunde dauert dieser Aufstieg 38 Sekunden. Währenddessen kann der Mitspieler in seiner bisherigen Epoche bleiben.
7. Zum Mondflug einen Bürger und **Startrampe** wählen, dann eine freie Stelle auf dem Globus oder der kleinen Karte anklicken. Den Bau abwarten. Innerhalb von 12 m zur Rampe **↗ Mond** wählen. Optional weitere Passagiere auswählen und **Befehl** drücken. Über **Anflug ansehen** zum Mond wechseln. Die andere Kamera bleibt unabhängig. Die Landestelle ist je Sitz vorgegeben.

**Softwaredarstellung** (#585). Bei erkanntem SwiftShader, llvmpipe oder Softpipe nutzt die Kugelpartie maximal 640 Pixel für die längste Seite der 3D-Ansicht. Sie vereinfacht Figuren und Bäume, deaktiviert dynamische Schatten und begrenzt die Animationsschleife auf zwölf Bilder pro Sekunde. Eingaben, Texte, Sichtregeln und Serverzeit bleiben unverändert. Für die Qualitäts- und Leistungsmessung die Grafikkarte verwenden.

**Eingabe unter CPU-Last** (#600). Die Softwaredarstellung übergibt nur die Breitengrade bis zum Horizont mit Sicherheitsrand an den Rasterizer. Bleibt ein Bild länger als 100 ms ausstehend, wartet der Client vor dem nächsten 3D-Auftrag die halbe gemessene Zeit (maximal 250 ms). Währenddessen kann der Browser Eingaben und die Oberfläche verarbeiten. Die beiden 2D-Zeichenflächen der taktischen Karte bevorzugen in diesem Modus CPU-Speicher. Der Geometrietest `node --test tests/globe-band.test.js` prüft alle ausgelassenen Dreiecke auf Rückseitenorientierung.

Mit laufendem Testserver und gesetzter `EARTH_URL` startet `node tests/globe-latency.mjs` zwei Browserplätze in Epoche XIV, lässt Gold abbauen und eine Kaserne errichten. Drei Aufstiege werden jeweils begonnen und abgebrochen. `dispatchMs` misst vom Playwright-Aufruf bis zum Klickereignis einschließlich Warten auf ein bedienbares Element. `clickMs` endet bei Rückkehr des Aufrufs. `responseMs` misst vom Ereignis bis zur ersten Servernachricht mit laufendem Aufstieg. Diese Werte enthalten Browserwartezeit und sind keine reine Netzwerklatenz. Der vollständige Aufstieg samt Neustart wird separat mit `node tests/planet-match-reconnect.mjs` geprüft.

In der Partie schwenkst du die Kamera mit **W A S D** oder durch Ziehen mit der mittleren Maustaste. **Q / E** drehen die Ansicht, die **Leertaste** wählt das Stadtzentrum. Die Tasten folgen deiner Belegung unter **Steuerung**. Linksklick wählt aus, Doppelklick wählt sichtbare Einheiten desselben Typs. Rechtsklick auf Boden, Rohstoff oder Gegner gibt den passenden Auftrag. Bei gewähltem Gebäude setzt Rechtsklick den Sammelpunkt. Im Baumodus platziert Linksklick und Rechtsklick bricht die Platzierung ab. Ein Linksklick auf freien Boden der kleinen Karte schwenkt die Kamera dorthin. Auf Touchscreens bleiben Antippen für Befehle und Ziehen zum Drehen erhalten.

**Minikarte (#626).** Das Mausrad über der Minikarte ändert deren Maßstab unabhängig von der Hauptansicht. Die Schaltfläche **80 m** wechselt zwischen Nahansicht und dem gesamten Planeten. Die Angabe unter der Karte zeigt die Breite des Ausschnitts, bei Vollansicht den Umfang des Himmelskörpers. Entfernungen vom Kartenmittelpunkt entsprechen den Weglängen auf der Kugel. Am Rand der Planetenübersicht erscheinen Flächen verzerrt. Klicke auf den gewünschten Ort und zoome für genaue Befehle wieder hinein. Auf Touchscreens verschiebt ein Antippen in der Übersicht die Kamera. Beim Schwenken und Auswählen bleibt die Blickrichtung unabhängig davon, wohin sich eine Einheit dreht. [Browsertest](../tests/globe-minimap.mjs) und [Projektionstest](../tests/globe-minimap.test.js) prüfen Zoom, Blickrichtung und beide Pole.

Im Atlas lässt sich der Globus mit der Maus oder den Pfeiltasten drehen. Das Mausrad, zwei Finger oder **+** und **−** ändern die Entfernung. **Enter** wählt die Bildmitte. Der [Browsertest](../tests/globe-controls.mjs) prüft in zwei Fenstern die Drehung, die Verdeckung hinter dem Horizont, Auswahl, Bewegung, Sammeln und Rampenbau. Im Nahzoom neigt sich die Kamera. Klicke auf eine Figur, eine Baumkrone oder ein Gebäude, um den Kontakt zu treffen. **Zur Auswahl** setzt den Ausschnitt zurück. In der Übersicht erscheinen wieder taktische Symbole.

[Full-HD-Aufnahme der Nahansicht](bilder/kugel-modelle-557.jpg)

Die [Modellansicht](../web/globe-models.js) verwendet die gefilterten Kontakte des aktuellen Sitzes. Die lokale Hochachse jedes Modells entspricht der Flächennormalen. Ein Meter entspricht dem Kehrwert des Himmelskörperradius auf der Einheitskugel. Die Animation glättet Positionswechsel zwischen Servermeldungen. Die eigene Epoche bestimmt den Modellstil, für fremde Einheiten dient Epoche III als Ersatz, da ihre Epoche im Kontakt fehlt. Die [Startrampe](bilder/kugel-startrampe-559.jpg) hat einen eigenen Serviceturm und eine Raumfähre. Im Überblick kennzeichnet sie ein Raketensymbol. Der Flug wird im Vorratsfeld mit Ziel und verbleibender Zeit angezeigt. Die Oberfläche folgt der Kugel ohne zusätzliche Geländehöhen.

**[Passagierliste](bilder/gruppenflug-563.jpg).** Die ausgewählte Figur reist immer mit. Klicke weitere Porträts an oder wähle sie mit Tab und Leertaste aus. Die Zahl am Bild ist die Einheiten-ID. Beim Überfahren oder Fokussieren erscheinen Einheit und Rampe. Ein zweiter Klick entfernt einen Begleiter. Es können bis zu acht Bürger und Soldaten gemeinsam reisen. Ein Flug kostet für die gesamte Gruppe 50 Holz und 50 Eisen. Verlässt jemand den Einstiegsbereich, bleibt der Start gesperrt, bis alle wieder in Reichweite sind oder du die betreffende Person abwählst.

Der [Rust-Kern](../crates/earth-sim/src/globe/system.rs) bestimmt sowohl die Vorschau als auch die Freigabe beim Start. Der Server sendet die zugehörige Rampe als `pad` nur für eigene erreichbare Einheiten. Die Gruppe startet und landet gemeinsam. Ein Auftrag mit einem ungültigen Passagier wird vollständig abgelehnt. Die noch unbestätigte Auswahl ist lokal und wird beim Verlassen des Flugmenüs verworfen.

**[Start einer Raumfähre](bilder/kugel-start-560.jpg).** Bleibe nach dem Flugauftrag im Nahzoom auf dem Heimatplaneten. Sobald der Server den Start bestätigt, fährt die Brücke zurück und die vier Triebwerke zünden. Die Fähre hebt senkrecht zur Oberfläche ab. Nach Ende des Transfers steht wieder eine Fähre bereit. Über **Anflug ansehen** wechselst du zur nächsten ankommenden Fähre. Die Auswahl des anderen Spielers bleibt davon unabhängig.

**[Anflug](bilder/kugel-anflug-561.jpg) und [Landung](bilder/kugel-landung-561.jpg).** In den letzten zwei Sekunden sinkt die Fähre über dem Ziel. Unbekanntes Gelände bleibt im Kriegsnebel. Ist der Platz blockiert, schwebt die Fähre 3,5 m über dem Boden. Erst wenn der Server den ersten Passagier am Ziel meldet, steuert die Fähre den bestätigten Ausstiegspunkt an. Sie setzt kurz auf und hebt wieder ab. Die Kamera wählt den angekommenen Passagier aus. Mit einer manuellen Einheiten- oder Himmelskörperwahl beendest du die Verfolgung.

Für jeden Passagier zählt die nächste eigene Rampe innerhalb von 12 m. Bei gleicher Entfernung gewinnt die kleinere Gebäude-ID. Den zugehörigen Sitz informiert der Server über die Rampen-IDs und die bereits verstrichenen Flugtakte in `flights[].pads` und `flights[].elapsed`. Für den Anflug erhält nur der Besitzer die ID des ersten Passagiers sowie die angeforderte Zielrichtung und Orientierung in `passenger`, `up` und `forward`. Gleichzeitig laufende Flüge derselben Rampe teilen sich die Darstellung des jüngsten Starts. Der [Browser](../web/launch-effects.js) interpoliert höchstens einen Takt. Nach einem Neustart rekonstruiert der Server die Zuordnung aus der geprüften Befehlsfolge. Sie beeinflusst weder gespeicherte Spielstände noch Flugkosten oder Flugzeit.

**[Vorräte auf dem Mond](bilder/mond-vorraete-562.jpg).** Wähle einen Bürger und klicke auf eine Palette oder wähle **Holz abholen**. Bei einem Start vor Epoche XV gibt es auf dem Mond auch isolierte Kisten für **Nahrung abholen**. Der Start direkt in XV verwendet die ältere Ressourcenauswahl mit Holz und Erz. Für die Ablieferung braucht der Bürger ein eigenes Stadtzentrum auf demselben Himmelskörper.

Die [Mondmodelle](../web/lunar-supplies.js) verwenden die bestehenden Rohstoff-IDs für Holz und Nahrung. Positionen, Abbauraten, Vorräte und Sammelradien bleiben erhalten. Auf den beiden Planeten bleiben Bäume und Beerensträucher sichtbar.

**Sicht und Erkundung.** Der [Server](../crates/earth-server/src/planet_match.rs) filtert die Kontakte und liefert den Sichtradius jedes eigenen oder verbündeten Beobachters in Metern. Auf dem Globus und der lokalen Karte bleibt unbekanntes Gelände dunkel. Bereits besuchte Orte sind gedimmt, sobald die letzte Einheit weiterzieht. Alte Kontakte werden dabei nicht gespeichert. Der [Rust-Server](../crates/earth-server/src/planet_match/exploration.rs) erfasst die Sicht für jedes Team auf allen Himmelskörpern, auch wenn gerade niemand dorthin schaut. Beim Wiederbeitritt lädt der Browser die bisherige Erkundung des eigenen Teams auf dem gewählten Himmelskörper in Blöcken von maximal 4.096 Sichtkreisen pro Takt. Bei erneutem Kamerawechsel erhält er nur die seit dem letzten Besuch hinzugekommenen Kreise. Bei langen Partien baut sich die Erinnerung deshalb nach dem Beitritt schrittweise auf. Die aktuelle Sicht ist sofort verfügbar. Der öffentliche Planetenatlas bleibt frei einsehbar.

Beim Laden rekonstruiert der Server die Erkundung aus der ohnehin erforderlichen [Wiedergabe](../crates/earth-sim/src/globe/system.rs). Er erfasst den Startzustand und jeden abgeschlossenen Takt. Das Speicherformat bleibt unverändert. Der [Neustarttest](../tests/planet-match-reconnect.mjs) schickt einen Späher los, wechselt die Kamera und vergleicht seine Spur nach zwei Serverneustarts und einem erneuten Beitritt. Der erste Neustart fährt den Server regulär herunter. Beim zweiten speichert der Browser während des Mondflugs und der Test beendet den Server nach der Bestätigung abrupt. Vor dem Laden vergleicht er Takt, Simulationshash und Befehlsanzahl mit der Bestätigung und prüft Passagier und verbleibende Flugzeit.

Für die Erkundung genügt je Meterzelle der größte bisher erfasste Sichtkreis. In `explored.cm` übertragen vier Ganzzahlen den Mittelpunkt auf der Kugel und den Radius in Zentimetern. Die [Darstellung](../web/globe-vision.js) ersetzt bei `reset` die bisherige Ansicht des Himmelskörpers. Die aktuelle Sicht verwendet weiterhin die ungerundeten Positionen.

**Messung für #555.** Auf einem Ryzen 7 7800X3D mit 2.048 bewegten Beobachtern auf einem Planeten mit 12 km Radius ergaben 100 synthetische Takte 86.628 Einträge. Die Erfassung allein benötigte im Median 127 µs und im 95. Perzentil 191 µs pro Takt. Die reservierten Nutzdaten der beiden Sammlungen belegten 3,75 MiB ohne Verwaltungsdaten. Die vollständige Liste für einen Wiederbeitritt war als JSON 2.133.263 Byte groß. In dieser Messung fehlen Rendering, Netzwerk und die übrige Simulation. Wiederholen mit `cargo test --release -p earth-server --bin earth-web exploration_scale -- --ignored --nocapture`.

**Langzeittest für #556.** Mit `EXPLORE_TICKS=36000` vor dem obigen Testbefehl bewegen sich die 2.048 Beobachter eine simulierte Stunde lang auf demselben Äquator. Hier belegten 95.984 Einträge weiterhin 3,75 MiB reservierte Nutzdaten ohne Verwaltungsdaten. Die Erfassung benötigte im Median 89 µs und im 95. Perzentil 113 µs. Die größte übertragene Liste hatte 101.070 Byte, die Summe aller Einträge als eine Liste 2.363.439 Byte. Dieser Test umfasst keine Gebäude. Im Spiel spart der Server zusätzlich die Sichtkreise von Einheiten ein, die vollständig in einem bereits erkundeten Gebäuderadius liegen. Die Speichernutzung wächst weiterhin mit neu erkundeter Fläche.

Der [Grafiktest](../tests/globe-vision-scale.mjs) schwenkt bei 1.920 × 1.080 Pixeln über eine synthetische Spur mit 77.398 gespeicherten Sichtkreisen. Die 64-Meter-Abschnitte begrenzen den Nahbereich auf höchstens 320 gezeichnete Kreise. In Chromium mit Vulkan auf einer RTX 5070 Ti sank die Zeit für die Nebelmaske einschließlich synchroner Pixelabfrage im Median von 0,8 auf 0,2 ms und im 95. Perzentil von 0,9 auf 0,4 ms. Gemessen wurden 120 Bilder nach zehn Aufwärmbildern gegenüber `ff1637b`. Die Werte gelten nur für diesen Zeichenpass im Nahbereich. Mit laufendem Spielserver über `GPU=1 EARTH_URL=http://127.0.0.1:8080 node tests/globe-vision-scale.mjs` wiederholen.

[Full-HD-Aufnahme mit Kriegsnebel](bilder/kugel-sicht-554.jpg) · [Test der getrennten Sichtbereiche](../tests/globe-vision.test.js)

## Spieltempo

Docker Compose und Hermes verwenden `EARTH_PACE=reference`. Der gemeinsame Takt beträgt 500 ms bei 1×. Die Beschleunigung der Solopartie wirkt zusätzlich. Das betrifft auch Laufwege, Kämpfe, Forschung und bestehende Partien. Die gespeicherten Befehle und Schrittzahlen ändern sich dadurch nicht. Direkt gestartete Entwicklungsserver nutzen ohne Umgebungsvariable weiterhin 100 ms.

Neue Partien mit `reference` verwenden seit #630 längere Schritte für Bürger und Fußtruppen auf beiden Kartenformen, seit #643 noch einmal ein Fünftel mehr. Bürger legen bei 1× ohne Boni 1,94 m pro Sekunde zurück, einfache Fußsoldaten 2,43 m. Seit #639 dauert eine Rohstoffeinheit drei statt zwei Arbeitsschritte. Kürzere Wegezeiten können den Gesamtertrag trotzdem erhöhen. Gespeicherte Partien behalten ihre bisherige Schrittweite und Arbeitsdauer.

**Befehle sofort ausführen (#643).** Ein angenommener Befehl löst den nächsten Schritt gleich aus, statt bis zu einer Sekunde zu warten. Die geliehene Zeit holt der Server in den folgenden Schritten wieder herein. Sie dauern dann bis zu einem Viertel länger, bis die Uhr wieder stimmt. Das mittlere Tempo der Partie bleibt dadurch gleich. Der [Browsertest](../tests/order-delay.mjs) misst auf einem Server mit `reference` die Zeit vom Befehl bis zum ersten bewegten Bild und das mittlere Tempo.

| Auftrag ohne Bonus | Zeitfeld in beiden lokalen Tabellen | Schritte | Dauer bei 1× |
| --- | ---: | ---: | ---: |
| Siedlung oder Kaserne mit einem Bürger | 45 000 | 90 | 45 s |
| Wohnhaus auf dem Rechteck | 35 000 | 70 | 35 s |
| Bürger | 28 000 | 56 | 28 s |

Die beiden lokalen Gold-Archive enthalten dieselben Zeitwerte im Technologiebaum. Wir interpretieren sie als Millisekunden. Der [Browsertest](../tests/reference-clock.mjs) prüft beide Serveruhren und misst die Bauzeit einer Kaserne ohne Anmarsch. In den Bürgerdatensätzen stehen mehrere Arbeitsintervalle. Die Zuordnung zu jeder Rohstoffart und die Wirkung der Spielgeschwindigkeit sind im Referenzspiel noch nicht gemessen. Neue Referenzpartien verwenden 15 Sekunden für zehn Einheiten; ältere Stände behalten 10 Sekunden. Die [Messung ohne Boni](ernte.md#messung-ohne-boni-auf-beiden-kartenformen-628) trennt Anmarsch, Arbeit, Rückweg und Gutschrift.

**Platzieren auf der Kugel (#626).** Nach Auswahl eines Bauwerks folgt das durchscheinende Modell dem Zeiger auf der Welt oder der Minikarte. Komma und Punkt drehen es in 15°-Schritten. Linksklick bestätigt den Auftrag, Esc oder Rechtsklick verwirft die Vorschau. Die endgültige Bauplatzprüfung erfolgt auf dem Server. Auswahlringe liegen unter den Modellen. In der Übersicht bleiben Symbole sichtbar.

**Bau und Ausbildung (#623).** Neue Partien starten auch in XV mit einer Kaserne. Eine Siedlung kostet 100 Holz, eine Kaserne 225 Holz. Ein Bürger benötigt jeweils 90 Arbeitsschritte zuzüglich Anmarsch. Der Baufortschritt und die Erstattung bei Abbruch folgen dem Arbeitsrhythmus auf rechteckigen Karten. Die KI errichtet auf besiedelten Monden und Planeten eigene Kasernen. Frühere Spielstände behalten ihre damaligen Baukosten, Bauzeiten und Ausbildungsorte.

**Infanterie (#624).** Neue Kugelpartien verwenden die Kasernenangebote der rechteckigen Karte. In der Vorzeit kosten Steinwerfer 30 Nahrung und 30 Gold, Keulenkämpfer 30 Nahrung und 30 Eisen. Bei einem Direktstart sind die bis dahin verfügbaren Aufwertungen schon erforscht. Beim Aufstieg im Spiel kaufst du sie über das Symbol mit dem goldenen Dreieck über der Einheit. Ein Auftrag gilt für alle Kasernen, Veteranen und Passagiere. Verletzungen bleiben anteilig erhalten. Bereits bestellte Rekruten bekommen die neue Ausrüstung zum ursprünglichen Preis und Termin. Alte Spielstände behalten den bisherigen Soldaten. Der [Kartenvergleich](../tests/globe-infantry.mjs) prüft 14 Starts im Grundspiel und 15 in der Erweiterung.

**Bogenschießplatz und Stall (#641).** Neue Kugelpartien kennen zwei weitere Ausbildungsgebäude der rechteckigen Karten. Der Bogenschießplatz lässt sich in den Epochen II bis VI bauen, der [Stall](bilder/kugel-stall-641.jpg) in III bis IX. Beide kosten 225 Holz, benötigen 90 Arbeitsschritte und haben 1250 Trefferpunkte. Angebote, Preise, Aufwertungen und Startausrüstung stammen aus demselben Katalog wie auf der rechteckigen Karte. Der [Kartenvergleich](../tests/globe-infantry.mjs) prüft alle 29 Starts. Reiter, Streitwagen und Elefanten belegen zwei Bevölkerungsplätze. Sie nutzen ihr eigenes Tempo ohne den Zuschlag für Fußgänger. Für den Epochenaufstieg zählen weiterhin nur Kasernen. Die Taste R wechselt durch eigene Bogenschießplätze, T durch Ställe.

Treffer verwenden jetzt auch auf der Kugel die gemeinsame Schadenstabelle mit Waffenklasse, Rüstung und Gebäuden. Kriegselefanten treffen zusätzlich alle fremden Einheiten und Gebäude, deren Mittelpunkt höchstens 1,1 m entfernt ist. In einer gemischten Gruppe greifen nur Einheiten an, die dem Ziel schaden können. Die KI baut in den passenden Epochen je eines der beiden Gebäude und hält dort drei Einheiten bereit. Frühere Spielstände behalten Kaserne, einfachen Angriffswert und einen Platz je Einheit. Geschosse treffen auf der Kugel noch ohne sichtbare Flugbahn.

**Hospital (#621).** Ab Epoche III bauen Bürger auch auf der Kugel ein [Hospital](bilder/kugel-hospital-621.jpg) für 250 Holz und 100 Stein. Es benötigt 220 Arbeitsschritte und hat 1.000 Trefferpunkte. Alle zehn Takte heilt es eigene Bürger und Soldaten um 2 TP, zu Beginn bis 8 m um den Mittelpunkt. Mehrere Hospitäler heilen dieselbe Einheit nur einmal, Passagiere im Flug gar nicht. Ist ein Hospital ausgewählt, zeigt die taktische Karte den Heilkreis. Taste O wählt das nächste Hospital aus.

Die vier Forschungsreihen mit zusammen 18 Stufen stammen aus den [gemeinsamen Tabellen](hospital.md). Widerstandskraft erhöht Trefferpunkte und Angriff der Bürger, Heilkunde Menge und Umkreis der Heilung, Ausdauer das Gehtempo und Hygiene das Bevölkerungslimit. Bei einem späten Start sind die Stufen früherer Epochen erforscht. Der Computergegner baut ein Hospital, sobald Kasernen, Bogenschießplatz und Stall stehen, und forscht dort, solange der nächste Aufstieg bezahlbar bleibt. Alte Kugelpartien laufen ohne Hospital und mit ihren bisherigen Bürgerwerten weiter. Die Weltraumhafen-Reparatur fehlt auf der Kugel, weil es dort keine Raumhäfen gibt. [Regeltests](../crates/earth-sim/tests/globe_hospital.rs) und [Browsertest](../tests/globe-hospital.mjs) prüfen Preise, Heilung am Rand des Kreises, Forschung, Speichern und Replay.

**Belagerungswerkstatt (#621).** Ab Epoche IV bauen Bürger auf der Kugel eine [Belagerungswerkstatt](bilder/kugel-werkstatt-621.jpg) für 275 Holz. Sie benötigt 110 Arbeitsschritte und hat 1.250 Trefferpunkte. Die 19 Rammböcke, Wurfmaschinen und Geschütze kosten, schießen und fahren wie auf den [rechteckigen Karten](belagerung.md). Rammböcke beschädigen nur Gebäude. Sprenggeschosse treffen fremde Nachbarn bis 1,5 m vom Rand ihrer Standfläche mit halbem Schaden. Das gilt in neuen Partien auch für Grenadiere und Mörser. Treffer wirken wie bei allen Fernwaffen der Kugel sofort, ein fliegendes Geschoss gibt es dort noch nicht. Belagerungstürme fehlen, solange die Kugel keine Mauern hat.

Maschinen und Reiter beanspruchen in neuen Partien ihren wirklichen Platz. Nach der Ausbildung, am Sammelpunkt, nach einer Landung und in Formation stehen Maschinen mindestens 3,5 m auseinander. Der Computergegner baut eine Werkstatt und hält drei Geschütze bereit, aber keine Rammböcke. Taste X wählt die nächste Werkstatt aus. [Regeltests](../crates/earth-sim/tests/globe_workshop.rs), der [Katalogvergleich](../tests/globe-infantry.mjs) über alle 29 Starts und der [Browsertest](../tests/globe-workshop.mjs) prüfen das.

**Universität (#621).** Ab Epoche III bauen Bürger in neuen Kugelpartien eine [Universität](bilder/kugel-universitaet-621.jpg) für 175 Holz und 50 Stein (110 Arbeitsschritte, 1.000 Trefferpunkte). Öllampe, Blendlaterne und Gaslampe geben allen Gebäuden je 1 m Sicht. Flaschenzug, Beton und Bauvorschriften erhöhen die Trefferpunkte aller Gebäude um je 50 % des Grundwerts. Beschädigte Gebäude behalten ihren Anteil. Weltwunder bleiben von beidem ausgenommen. Kosten, Epochen und Zeiten stehen unter [Gebäudeforschung](gebaeudeforschung.md). Stufen vor der Startepoche sind schon erforscht.

Der Computergegner baut eine Universität und forscht, sobald Rohstoffe übrig sind. Taste I wählt die nächste Universität. Handelsrecht und Werftforschung fehlen, solange es auf der Kugel keinen Tribut und keine Häfen gibt. [Regeltests](../crates/earth-sim/tests/globe_university.rs) und [Browsertest](../tests/globe-university.mjs) prüfen das.

**Tempel, Priester und Bekehrung (#621).** Bürger bauen in neuen Kugelpartien ab Epoche I einen Tempel für 225 Holz und 50 Stein (200 Arbeitsschritte, 1.000 Trefferpunkte). Er bildet Priester für 50 Nahrung und 125 Gold aus. Ein einzelner Priester [bekehrt](bilder/kugel-bekehrung-621.jpg) per Rechtsklick einen gegnerischen Soldaten, der höchstens 8 m entfernt ist. Die Bekehrung dauert 30 Schritte, danach braucht er 60 Schritte Erholung. Geht er weg oder verlässt das Ziel die Reichweite, endet der Versuch. Die Erholung läuft trotzdem weiter, auch ein Raumflug verkürzt sie nicht.

| Forschung | Wirkung |
| --- | --- |
| Fasten, Wanderpredigt, Redekunst | Mehr Trefferpunkte, Tempo und bis 12 m Reichweite |
| Priester bekehren (VII), Gebäude bekehren (VIII) | Zwei unabhängige Erlaubnisse |
| Besinnung (XIV) | 40 statt 60 Schritte Erholung |
| Philosophie bis Digitale Bibliothek in der Universität | Schutz bis 13 m um jede eigene Universität |

Jede Universität schützt eigene Einheiten und Gebäude schon ohne Forschung bis 8 m. Bürger, Stadtzentren, Felder, Kornspeicher, Startrampen und Weltwunder wechseln nie die Seite. Soldaten und Priester brauchen freie Bevölkerungsplätze. Gebäude verlieren ihre Warteschlange und den Sammelpunkt. Die Kreise für Reichweite und Schutz stehen auf der taktischen Karte, wenn ein Priester oder eine Universität ausgewählt ist.

Der Computergegner baut einen Tempel, hält zwei Priester bereit und bekehrt Eindringlinge. Taste C wählt den nächsten Tempel. Propheten und ihre Katastrophen fehlen auf der Kugel noch, deshalb auch die vier Stufen der Zuflucht. Kosten und Epochen stehen unter [Tempel](tempel.md). Alte Spielstände bleiben ohne Tempel. [Regeltests](../crates/earth-sim/tests/globe_clergy.rs) und [Browsertest](../tests/globe-clergy.mjs) prüfen das.

**Weltwunder und Siegbedingungen (#621).** In neuen Kugelpartien gilt die Eroberungsregel der rechteckigen Karten. Wohnhaus, Feld, Kornspeicher, Hospital und Universität halten eine Seite nicht mehr am Leben. Einheiten zwischen zwei Welten zählen weiterhin.

Ab der zweiten spielbaren Epoche, frühestens ab III, bauen Bürger [Weltwunder](bilder/kugel-wunder-621.jpg). Jedes kostet 500 Holz, 500 Stein und 500 Gold oder Eisen, braucht 1.800 Arbeitsschritte und hat 3.500 Trefferpunkte. Es belegt auf der Kugel einen Kreis von 12 m Radius, damit es neben Kaserne und Bürgern als Großbau wirkt.

| Wunder | Wirkung auf der Kugel |
| --- | --- |
| Zeustempel | Alle eigenen Einheiten erhalten alle zehn Takte 1 TP, auch im Flug |
| Bibliothek von Alexandria | Zeigt dem Besitzer alle gegnerischen Gebäude auf jeder Welt |
| Leuchtturm von Pharos | Sichtweite 48 m. Auf den rechteckigen Karten deckt er nur Gewässer auf |
| Kolosseum | Verschiebt 5 % des Bevölkerungslimits vom Gegner zum Besitzer |
| Turm zu Babel | Jede Bekehrung eines Soldaten gewinnt bis zu zwei Nachbarn im Umkreis von 3 m |
| Ischtar-Tor | Noch ohne Wirkung, bis es Mauern gibt |

In der Partieauswahl legst du **Wunder zum Sieg** und **Haltezeit** fest. Die Uhr beider Seiten ist öffentlich, der Standort nicht. Fällt die Zahl der Wunder unter die Vorgabe, beginnt die Zeit von vorn. Eroberung entscheidet vor der Wundersuhr. Eine Minute Haltezeit entspricht wie auf den rechteckigen Karten 600 Takten. Beim langsamen Referenztempo dauert sie deshalb fünf Minuten. Die Anzeige im Spiel nennt die tatsächliche Restzeit. Taste Y schaltet durch die eigenen Wunder. Computergegner bauen wie auf den rechteckigen Karten keine Wunder.

Ältere Spielstände behalten ihre bisherige Siegregel und kennen keine Wunder. [Regeltests](../crates/earth-sim/tests/globe_wonders.rs) und [Browsertest](../tests/globe-wonders.mjs) prüfen das.

Alte Partien der Version 3 behalten die Ausbildung ausschließlich im Stadtzentrum. Direkte Atlasstarts vor XV verwenden Deathmatch-Vorräte. Mit Flusswacht-Vorräten vor Epoche XV gibt es je Startplatz zwölf Beerenstellen und 18 Bäume. Die zwei zusätzlichen Gruppen am Rand liegen in Sichtweite der Siedlung. Die Erntemenge je Quelle bleibt unverändert. Der [Verlaufstest](../crates/earth-sim/tests/globe_ages.rs) prüft bei Startwert 42 alle Aufstiege, den Flug, die Landung und die Wiedergabe ohne zusätzliche Rohstoffe. Der Direktstart in XV behält Version 2 und die kleineren Startvorräte. Weitere Truppengattungen, Flugziele für Stinger-Schützen, Geschosse, Rüstung und die übrigen Technologien der rechteckigen Karte fehlen noch.

[Sammelpunkt setzen](bilder/sammelpunkt-569.jpg) (#569). Wähle eine Siedlung oder Kaserne und klicke auf das Flaggensymbol neben den Einheiten. Klicke dann auf trockenes Land auf dem Globus oder der taktischen Karte. Mit Esc brichst du die Zielwahl ab. Die Flagge ist nur für dich beim ausgewählten Gebäude sichtbar. Mit dem zweiten Symbol löschst du das Ziel.

Beim Verlassen des Gebäudes übernehmen neue Einheiten den dann gültigen Sammelpunkt. Bereits marschierende Einheiten behalten ihren Befehl. Die Gruppe verteilt sich auf freie Ziele in bis zu 5,6 Metern Abstand um die Flagge. Wenn alle Zielpositionen belegt sind, bleibt die neue Einheit am Ausgang. Ist kein Landweg zum Sammelpunkt auffindbar, bleibt die Einheit ebenfalls am Ausgang.

**Fremde Gebäude im Sichtbereich** (#579). Stadtzentren und Kasernen anderer Spieler wechseln ihr Aussehen zwischen den Epochen I–V, VI–VIII, IX–XI und XII–XV. Der Server überträgt für sichtbare Gebäude nur die Stilgruppe. Die genaue Epoche, laufende Forschung und Produktionsaufträge bleiben privat. Bei Sichtverlust verschwindet das Modell. Beim nächsten Kontakt erscheint es im aktuellen Stil.

Der [Browsertest](../tests/globe-contact-style.mjs) spielt gefilterte Rust-Sichtpakete mit verschiedenen Epochen und zwei Takten ohne Sichtkontakt ab. Mit laufendem Testserver und gesetzter `EARTH_URL` startet ihn `node tests/globe-contact-style.mjs`. Bei der lokalen Modellvorschau prüft `MODELS=1` zusätzlich die geladenen GLB-IDs.

**Auswahlrahmen** (#584). Auf dem Globus mit der linken Maustaste einen Rahmen ziehen. Mit Strg die Auswahl erweitern. Goldene Ringe und eine Zahl zeigen, welche eigenen Bürger und Soldaten du beim Loslassen auswählst. Bei mehr als zwölf Treffern bedeutet „12 / 15“, dass die zwölf Einheiten mit den niedrigsten IDs übernommen werden. Ein leerer Rahmen oder Esc behält die bisherige Auswahl bei.

**Gruppenplätze** (#583, #613). Mit Umschalt + Ziffer (1–9 oder 0, auch am Nummernblock) die ausgewählten Bürger und Soldaten samt Formation speichern. Mit der Ziffer die Gruppe aufrufen, bei bereits ausgewählter Gruppe die Kamera zentrieren. Alternativ einen freien Platz anklicken oder mit „Belegen“ einen Platz überschreiben. „2·4“ steht für vier Einheiten auf Platz 2. Esc bricht das Belegen ab. Auf dem Mond und auf jedem Planeten stehen getrennte Plätze bereit. Sie bleiben beim Neuladen im selben Tab erhalten, solange der Browser Sitzungsspeicher erlaubt. Erst ein Marsch- oder Angriffsbefehl übermittelt die Auswahl an den Server.

**Ladung abliefern** (#595, ab Navigationsrevision 5). Die Auswahl zeigt die Summe der getragenen Rohstoffe. Wähle eine eigene Siedlung oder **Nächste erreichbare** und klicke auf **Abliefern**. Bei automatischer Wahl sucht jeder Bürger seinen eigenen Weg zur nächstgelegenen erreichbaren Siedlung. Nach dem Abliefern warten die Bürger dort. Ein normaler Sammelauftrag lässt sie weiterarbeiten. Einheiten ohne Ladung behalten ihre Befehle. Ist die gewählte Siedlung für einen Träger unerreichbar, wird die Gruppe nicht umgeleitet.

**Anhalten** (#593, ab Navigationsrevision 5). Wähle eine Einheit oder eine Gruppe und drücke **P** oder klicke auf das Stoppsymbol neben **Befehl**. Die Auswahl bleibt erhalten. Der Befehl beendet auch Angriffe, Sammelwege und Bauaufträge. Ladung bleibt beim Bürger, unverbaute Rohstoffe gehen zurück ins Lager. Mit einem neuen Sammelauftrag liefert der Bürger seine Ladung zuerst ab. **Esc** löst nur die Gruppenauswahl.

**Baustellen finden** (#592). Auf dem Globus markieren Pfähle die reservierte Fläche. Während der Arbeit siehst du das Gerüst, das Gebäude und den Fortschritt in Prozent. Auf der taktischen Karte zeigt ein gestricheltes Quadrat den Bauplatz. Klicke im normalen Auswahlmodus auf die Baustelle, um den Bauarbeiter auszuwählen. Die Anzeige nutzt nur die eigenen Bauaufträge ab Revision 5.

**Bau abbrechen** (#591, ab Navigationsrevision 5). Wähle den einzelnen Bauarbeiter aus. Das Menü zeigt Baufortschritt und die aktuell erstattbaren Rohstoffe. **Bau abbrechen** gibt das Fundament frei. Auch ein anderer bestätigter Auftrag an den Bürger beendet den Bau. Auf dem Hinweg bekommst du den vollen Preis zurück, danach den unverbrauchten Anteil je Rohstoff, abgerundet wie [auf rechteckigen Karten](bauen.md). Der Server rechnet zum Zeitpunkt der Ausführung ab. Ein abgelehnter Befehl lässt die Baustelle bestehen. Die genaue Rundung ist eine Spielregel dieses Projekts. Frühere Spielstände behalten ihre bisherige Abrechnung.

**Gebäude ansteuern** (#602). Oben rechts auf dem Globus zeigt jedes Symbol die Anzahl deiner fertigen Gebäude dieses Typs auf dem aktuellen Himmelskörper. Klicke das Symbol oder drücke **H** für Siedlungen, **B** für Kasernen oder **L** für Startrampen. Die Kamera springt zum Gebäude und ersetzt die bisherige Auswahl. Wiederholtes Drücken wechselt zum nächsten Gebäude desselben Typs. In Eingabefeldern und Auswahlmenüs bleiben die Tasten für die Eingabe frei.

**Untätige Bürger finden** (#590). Die Zahl neben der Einheitenauswahl gilt für deine Bürger auf dem angezeigten Himmelskörper. Klicke **Untätig** oder drücke die Punkttaste, um zum nächsten freien Bürger zu springen. Mit Umschalt fügst du ihn einer mobilen Gruppe hinzu. Bereits ausgewählte Bürger werden dabei übersprungen. Auf älteren Spielständen ohne Gruppenbefehle bleibt die Einzelauswahl verfügbar.

**Gemeinsam sammeln** (#587). Wähle mehrere Bürger und klicke auf dem Globus oder der taktischen Karte auf einen sichtbaren Rohstoff. Soldaten in der Auswahl behalten ihren Auftrag. Grün markiert die Wege und Ziele. Wer schon etwas trägt, liefert zuerst am erreichbaren Stadtzentrum ab. Ist ein Weg beim Erteilen des Auftrags versperrt, behalten alle ihre bisherigen Aufträge.

**Gruppenangriff** (#586). Wähle zwei bis zwölf Soldaten oder Bürger und rechtsklicke einen sichtbaren Gegner auf dem Globus oder der taktischen Karte. Ein roter Ring markiert das gemeinsame Ziel, rote Linien zeigen die Wege. Jede Einheit rückt bis zu ihrer eigenen Angriffsreichweite vor. Kann eine Einheit das Ziel beim Erteilen des Befehls nicht erreichen, bleiben alle bisherigen Aufträge erhalten. Ein Rechtsklick auf freien Boden schaltet wieder auf Formationsmarsch um.

**Gruppenmarsch** (#581). Wähle eine eigene Einheit und halte beim Anklicken weiterer Bürger oder Soldaten die Umschalttaste gedrückt. Das geht auf dem Globus und der taktischen Karte. Ein weiterer Umschaltklick entfernt ein Mitglied. **Gleiche im Umkreis** wählt die nächsten eigenen Einheiten desselben Typs innerhalb von 30 m. Eine Gruppe umfasst höchstens zwölf Einheiten, damit die Anzahl der Wegsuchen pro Befehl begrenzt bleibt.

Wähle Linie, Keil oder Block und klicke das Marschziel an. Die Oberkante der angeklickten Ansicht gibt die Ausrichtung vor. Die taktische Karte zeigt die einzelnen Wege, goldene Rauten markieren die Zielplätze auf dem Globus. Der Server verteilt die Ziele mit 1,8 m Abstand. Ist bei der Planung ein Platz blockiert oder über Wasser, bleibt die ganze Gruppe bei ihren bisherigen Aufträgen. Unterwegs sucht jede Einheit ihren eigenen Weg. Die Formation gilt für die Ankunft. **Esc** löst die Auswahl auf und lässt erteilte Befehle weiterlaufen. Bauaufträge erteilst du einzeln. Spielstände vor Navigationsrevision 4 behalten die Einzelauswahl.

Der [Test mit zwei Browsern](../tests/globe-formations.mjs) prüft Auswahl, Sprache, Marsch auf beiden Kartenansichten, Ablehnung fremder Einheiten und Wechsel des Himmelskörpers.

**Landwege um Wasser** (#570). Neue Kugelpartien suchen für Marschbefehle und Sammelpunkte trockene Umwege. Die taktische Karte zeichnet die nächsten Abschnitte ein. Bei Umwegen erscheint die [restliche Weglänge](bilder/landweg-570.jpg) unter der Auswahl. Ein gültiger neuer Befehl ersetzt den bisherigen Weg. Ein abgelehnter Marsch lässt ihn bestehen. Nur der Besitzer erhält die Zwischenziele.

Seit Revision 1 nutzt die Navigation die Großkreissuche aus dem Planetenatlas und prüft jeden Abschnitt mit 35 cm Radius. Pro Suche stehen höchstens 64 Rechenabschnitte und 4.096 expandierte Knoten zur Verfügung. Sehr lange oder schmale Passagen können dadurch unentdeckt bleiben. Die Suche prüft Gelände und Wasser. Bewegliche Einheiten blockieren einander noch nicht. Spielstände ohne Navigationsrevision verwenden weiterhin den direkten Marsch. Die [Rust-Tests](../crates/earth-sim/tests/globe_routes.rs) prüfen eine Mondbucht, Inseln, Sektorwechsel und das Laden mitten auf einem Umweg.

**Arbeitswege ab Revision 2** (#571). Bürger suchen auch beim Sammeln, Abliefern und Bauen trockene Wege. Ist die nächste Siedlung unerreichbar, prüfen sie weitere eigene Siedlungen auf demselben Himmelskörper. Ohne erreichbares Lager behalten sie die Ladung. Für einen abgelehnten Bauauftrag werden keine Kosten abgezogen. Die taktische Karte zeigt Arbeitswege nur bei sichtbarem Ziel. Partien mit Revision 1 behalten direkte Arbeitswege.

**Angriffswege ab Revision 3** (#577). Wähle einen Soldaten oder Bürger und klicke mit dem Befehl „Gehen“ auf einen sichtbaren Gegner. Die taktische Karte zeigt den Angriffsweg in Rot. Ein unerreichbares Ziel unterbricht einen laufenden Auftrag nicht. Weicht das Ziel mindestens sechs Meter vom geplanten Endpunkt ab, sucht die Einheit einen neuen Weg. Sie prüft den Kurs auch beim Erreichen des bisherigen Endpunkts. Schaden entsteht erst in Angriffsreichweite.

Solange das eigene Team das Ziel sieht, kann die Einheit es verfolgen. Bei Sichtverlust läuft sie zum zuletzt geplanten Punkt und beendet dort den Marsch. Verschwindet das Ziel durch Tod oder Abflug, endet der Angriff. Alte Partien bis Revision 2 behalten ihren direkten Angriffskurs.

**Gebäude ab Navigationsrevision 4** (#578). Marsch-, Arbeits- und Angriffswege berücksichtigen fertige Siedlungen, Kasernen und Startrampen auf demselben Himmelskörper. Es zählen eigene, verbündete und für das Team sichtbare Gebäude. Ein Klick in einen bekannten Grundriss führt an dessen Rand. Für Arbeit und Kampf genügt die jeweilige Reichweite. Baupunkte bleiben frei wählbar.

Vor jedem Schritt prüft die Einheit den ganzen zurückgelegten Bogen. Versperrt ein inzwischen fertiggestelltes oder entdecktes Gebäude den Weg, plant sie neu. Wer schon im Grundriss steht, darf sich nach außen bewegen. Die Tests vergleichen Durchgänge von 60 und 80 cm, die Sicht beider Teams, einen nachträglichen Bau, Laden und Replay. Ältere Spielstände behalten ihre bisherige Navigation ohne Gebäudehindernisse.

Bei einem Abbruch prüft der Server Eigentümer, Gebäude, Position, Auftragsart und Länge der Warteschlange. Sind seit dem angezeigten Takt Aufträge in diesem Gebäude hinzugekommen oder abgebrochen worden, lehnt er den veralteten Befehl ab.

Bürger und Soldaten verlassen ihr Ausbildungsgebäude an einem freien Platz. Für Landungen sucht der Server im Umkreis von sieben Metern Platz für die gesamte Gruppe. Bei Platzmangel wartet der bezahlte Auftrag oder Flug und der Server prüft jede Spielsekunde erneut. Schaffe Platz, indem du Einheiten wegbewegst. Alte Spielstände der Simulationsversion 1 behalten ihre bisherigen Platzierungsregeln, auch bei der Wiedergabe.

Der [Rust-Server](../crates/earth-server/src/planet_match.rs) akzeptiert auf `/planet-match` zuerst `{"v":1,"seed":42,"epoch":14}` (ohne `epoch` gilt XV), `{"v":1,"join":"…"}` oder zur Wiederverbindung `{"v":1,"room":"…","token":"…"}`. Der Sitz ist über den SHA-256-Hash seines Tokens authentifiziert. Auf Platte liegen nur Token-Digests, der vollständige `SystemSnapshot`, das `RecordedCommand`-Replay-Protokoll und eine SHA-256-Prüfsumme (`version: 1`). Beim Laden nach einem Serverneustart prüft der Server Prüfsumme und deterministisches Nachspielen (`earth_sim::globe::system::replay`) gegen den vollständigen Spielstand einschließlich aller Aufträge und Kameras. Danach gelten `{"Save":true}` sowie die Befehle von [System](../crates/earth-sim/src/globe/system.rs), etwa `{"SetCamera":{"body_id":1}}`. Pro 100 ms wird die Sicht je Sitz und Himmelskörper gefiltert. Nur eigene Aufträge, Vorräte und Flüge werden übertragen. [Browserprüfung](../tests/planet-match.mjs) mit gesetzter `EARTH_URL` über `node tests/planet-match.mjs` sowie [Wiederverbindung und Serverneustart](../tests/planet-match-reconnect.mjs) über `node tests/planet-match-reconnect.mjs` ausführen.

## Gelände erkunden

1. Im [Kartenatlas](http://127.0.0.1:8080/atlas.html?atlas=1) einen Startwert wählen und **Planeten erkunden** öffnen. Startwert und Spielerzahl werden übernommen. Landschaft und Größe der Rechteckkarte bleiben für den Rückweg gespeichert.
2. Heimatplanet, Mond oder zweiten Planeten wählen. Radius und Startwert einstellen, dann **Gelände anzeigen** drücken. Die drei Himmelskörper sind unabhängige Vorschauen. Sie gehören noch keiner gemeinsamen Simulation an.
3. Durch Ziehen die Kugel auch über beide Pole drehen. Mit Mausrad oder zwei Fingern zoomen. Mit fokussierter Karte funktionieren auch die Pfeiltasten, Plus und Minus sowie die Eingabetaste für den Mittelpunkt.
4. An Land einen Startpunkt und danach das Ziel anklicken. Ein goldener Punkt markiert den Start. Grün bedeutet Ankunft, Orange die Grenze des begehbaren Abschnitts. Ein Klick ins Meer ohne Startpunkt zeigt die Tiefe.

[![Direkter Weg bis zur Küste](bilder/planetenatlas-kueste.png)](bilder/planetenatlas-kueste.png)

[Mobile Ansicht](bilder/planetenatlas-mobil.png) · [Oberflächengenerator](../crates/earth-sim/src/globe/surface.rs) · [Browserprüfung](../tests/planet-atlas.mjs)

Die Kamera zeigt eine schattierte Höhenkarte auf einer Kugel. Der Atlas nutzt eine Textur mit 1.536 × 768 Abtastpunkten. Für Mausklicks und Weglängen fragt er den kontinuierlichen Rust-Generator ab. Unmittelbar an der Küste kann die Textur von der exakten Wasserlinie abweichen.

## Startgebiete

Wähle ein bis acht Plätze und bestätige mit **Gelände anzeigen**. **Startplätze erkunden** zentriert die Kamera beim nächsten Platz. Die goldene Linie umschließt den geprüften trockenen Bereich. Sein Mittelpunkt liegt zwischen Stadtzentrum und Kaserne. Der Bauplaner zeigt die 24 Startobjekte als belegte Flächen.

[Startplatz auf dem Mond](bilder/planetenatlas-start.png) · [Rust-Generator](../crates/earth-sim/src/globe/settlement.rs) · [Vergleich mit Chromium](../tests/globe-browser.mjs)

Version 1 verteilt 1.024 Kandidaten über die Kugel. Zuerst wird der höchste geeignete Punkt gewählt, danach jeweils der mit dem größten Mindestabstand zu den bisherigen Plätzen. Zusätzliche Spieler verschieben bestehende Plätze nicht. Reicht das Land nicht aus, wird die Anfrage abgelehnt. Der Radius darf 384 bis 12.000 m betragen.

Die lokale Seitenlänge beträgt ein Achtel des Radius, mindestens 64 und höchstens 256 m. Der Abstand der Mittelpunkte beträgt mindestens zwei Seitenlängen. Rust unterteilt Quadrate, bis die maximale Höhenänderung im Teilstück Wasser ausschließt. Bleibt ein Teilstück bei höchstens einem Meter halber Breite unsicher, entfällt der Kandidat. Die Angabe beschreibt die Maße vor der Projektion auf die Kugel.

Bei Startwert 42 und acht Plätzen ergeben sich folgende kürzeste Abstände zwischen zwei Startzentren. Gemessen wird entlang des Großkreises. Der tatsächliche Fußweg kann länger sein oder durch Wasser versperrt werden.

| Himmelskörper | Radius | Lokale Seitenlänge | Kleinster Abstand |
| --- | ---: | ---: | ---: |
| Mond | 384 m | 64 m | 359,51 m |
| Heimatplanet | 2.048 m | 256 m | 1.477,06 m |
| Zweiter Planet | 12.000 m | 256 m | 11.135,72 m |

Die zugrunde liegenden Positionen liefert `cargo run --locked -p earth-sim --example camps`. Pro Platz stehen zuerst sieben Werte für Oberflächennormale, Blickrichtung und halbe Seitenlänge. Es folgen 24 Gruppen aus jeweils Typnummer, Oberflächennormale und Blickrichtung.

Jeder Platz erhält dieselbe Ausstattung wie auf der Kontinentalkarte. Neben den beiden Gebäuden stehen vier Bürger, zwei Soldaten, zwölf Bäume sowie Beeren, Stein, Eisen und Gold bereit. Die Tests prüfen direkte Landwege von jedem Bürger zu allen 16 Rohstoffpunkten. Steigungen, Kollisionen mit Gebäuden und tatsächliche Ernteaufträge im Spielraum sind noch offen.

## Bauplaner

Öffne **Startplätze erkunden → Baufläche planen**. Wähle Wohnhaus oder Flugplatz und stelle den Winkel zwischen −180° und 180° ein. Bewege den Zeiger über die Karte und klicke zum Platzieren. Mit fokussierter Karte bewegen die Pfeiltasten den Entwurf um einen Meter, mit Umschalttaste um zehn Zentimeter. Eingabe bestätigt. Ein weißer Punkt zeigt den Zugang. Grün bedeutet baubar. Bei Rot nennt die Statuszeile den Grund.

[Desktop](bilder/bauplan-planet.png) · [Mobil](bilder/bauplan-planet-mobil.png) · [Rust-Prüfung](../crates/earth-sim/src/globe/district.rs) · [Server](../crates/earth-server/src/district.rs) · [Browserprüfung](../tests/district.mjs)

Die Karte zeigt eine lokale Draufsicht auf das geprüfte trockene Startgebiet. Die Höhenlinien haben zwei Meter Abstand in der Höhe. Der Server erzeugt die Hindernisse selbst und prüft jeden Auftrag mit derselben Rust-Funktion wie die WASM-Vorschau. Schließen oder Verbindungsverlust löscht den Entwurf. Ohne laufenden Auftrag endet die WebSocket-Verbindung über `/district` nach fünf Minuten Inaktivität. Pro Entwurf sind bis zu 1.024 eingehende Nachrichten möglich. Der Server erlaubt 16 gleichzeitige Entwürfe und insgesamt 32 Verbindungen einschließlich Zuschauer. Im Planer fallen keine Baukosten an und es entstehen keine Gebäude in einer laufenden Partie.

- **Grundrisse** – Die Position bleibt ungerundet. Wohnhäuser reservieren einen Radius von 4 m, das Terminal 3,2 m und die versetzte Piste 100 × 8 m. Die Kontrollpunkte der runden Grundrisse dürfen höchstens ein Zehntel des Durchmessers an Höhe auseinanderliegen. Für die Piste gelten maximal 0,6 m Höhenunterschied zwischen benachbarten Meterproben und insgesamt 10 m einschließlich Terminal. Diese Grenzen für die Kugel sind vorläufige Spielregeln.
- **Zugang** – Eine Flächensuche prüft nach jedem Bau, dass der erste Bürger alle neu geplanten Eingänge erreichen kann. Dafür müssen ganze Meterquadrate einschließlich 35 cm Körperradius frei sein. Sehr enge Wege können dadurch abgelehnt werden. Die Prüfung deckt statische Hindernisse ab. Bei der Bauprüfung gelten andere bewegliche Einheiten als ausweichfähig. Die tatsächliche Laufroute beim Holztransport hält Abstand zu den wartenden Bürgern und Soldaten. Für den Holztransport berechnet der Server eigene Wege zwischen den Hindernissen.
- **Abnahme** – Bei Startwert 42 und Radien von 2.048, 4.096 und 12.000 m wurden jeweils acht Plätze geprüft. Jeder behielt eine freie mindestens sechs Meter breite Trasse zwischen den Häuserreihen. Auf jedem Platz wurden 16 Wohnhäuser und ein Flugplatz angenommen. Die [Testserie](../crates/earth-sim/examples/district.rs) ergab in Rust, Browser und Server 408 Annahmen und 381 Ablehnungen. Die beiden Bilder zeigen zusätzlich ein einzeln platziertes Wohnhaus auf Platz 1 bei 12.000 m Radius. Die Tests belegen keine allgemeine Platzgarantie für jeden Startwert.

## Freie Bewegung im Lager

Wähle im Bauplan **Nahansicht** und klicke auf einen Bürger. Ein Rechtsklick auf freien Boden innerhalb von 19 m um das Zentrum schickt ihn genau an diese Stelle. In der 3D-Ansicht funktioniert derselbe Befehl. Die Entfernungsgrenze bezieht sich auf das Lagerzentrum, unabhängig vom Standort des Bürgers. Der türkise Ring markiert das Ziel, der gelbe Ring die Auswahl. Die anderen Bürger führen ihre Aufträge weiter aus.

**Anhalten** beendet den Weg sofort. Der Bürger behält bereits geschlagenes Holz. Wähle **Abliefern und stoppen**, um es zum Stadtzentrum zu bringen. Ein neuer Rechtsklick auf einen Baum startet wieder die Ernte. Ziele auf Hindernissen lehnt der Server ab und erhält dabei den alten Auftrag. Bei einem neuen Fundament berechnet er den Weg erneut. Ist das Ziel jetzt versperrt, wird der Ring rot. Wähle einen anderen Punkt oder nach Freigabe des Wegs **Erneut versuchen**.

Für den Server ist `{"id":0,"seat":0,"worker":3,"walk":[-4.25,-8.5]}` ein Befehl für Bürger 2 auf Platz 1 des Heimatplaneten. Das Ziel steht während des Laufs in `workers[1].walk`, die Phase lautet `Walking`. Ein Stopp verwendet wie die Holzernte `"tree":"stop"`. Nur die Besitzerverbindung darf einen Auftrag erteilen.

[Zielmarkierung im Spiel](bilder/laufziel-510.jpg) · Der [Browsertest](../tests/district-walk.mjs) prüft kreuzende Wege, Stopp, erneute Auswahl und eine parallele Lieferung mit zwei Profilen. Mit `GPU=1` prüft er zusätzlich den Rechtsklick auf das Gelände in 3D. Die [Rust-Tests](../crates/earth-sim/src/globe/district/logging.rs) prüfen auch den Körperabstand auf einem Mond, Ladung, neue Fundamente und den Rückruf bei besetztem Startplatz.

## Holztransport

Klicke im Bauplan oder in der 3D-Ansicht auf einen Bürger oder wähle ihn in der Liste. Mit **Holz sammeln** schickst du ihn zum Wald. Wiederhole das für alle vier Bürger. Ein Rechtsklick auf einen Baum gibt dem ausgewählten Bürger ein bestimmtes Ziel. In der Liste siehst du, wer gerade arbeitet oder zurückläuft. Die Anzeige trennt persönliche Ladung, gemeinsames Lager und Restholz im Baum.

**Arbeit stoppen** beendet einen Auftrag ohne Ladung sofort. **Abliefern und stoppen** bringt das bereits gefällte Holz zuerst ins Lager. Für Erkundungen und Fernziele reicht ein freier Bürger ohne Ladung. Die übrigen arbeiten weiter.

[Auswahl in der 3D-Ansicht](bilder/buerger-508.jpg) · [Test mit vier Bürgern](../tests/district-crew.mjs)

Mit **Zuschauerlink** öffnest du dieselbe Sitzung in einem zweiten Browser. Wer den Link hat, sieht die Siedlung des Besitzers einschließlich der Bestände. Nur die ursprüngliche Verbindung darf Befehle erteilen. Der Link endet beim Schließen der Besitzersitzung. Der Server prüft Himmelskörper, Platz, Arbeiter und Sicht. Zuschauer können unabhängig einen Bürger verfolgen. Gegner gibt es in der Testsiedlung noch keine.

[Arbeit am Baum](bilder/planet-holz.png) · [Rückweg im zweiten Browser](bilder/planet-holz-mobil.png) · [Simulation](../crates/earth-sim/src/globe/district/logging.rs) · [Zweibrowser-Test](../tests/district-logging.mjs)

- Der Server simuliert mit 100 ms pro Schritt, bei `EARTH_PACE=relaxed` mit 250 ms. Die [bestehenden Ernteregeln](ernte.md) gelten ohne Boni. Pro Schritt läuft der Bürger maximal 0,36 m. Ein Baum enthält 500 Holz. Nach zwei Arbeitsschritten erhält der Bürger eine Einheit, in neuen Referenzpartien nach drei. Erst die Ablieferung erhöht den Lagerbestand.
- Die Wegsuche berücksichtigt 35 cm Körperradius, andere Bürger, Gebäude, Rohstoffe und die Piste. Neue Fundamente verwerfen den bisherigen Weg. Bei blockiertem Rückweg bleibt die Ladung erhalten. Nach Erschöpfung sucht der Bürger eine erreichbare sichtbare Ersatzquelle. Leere Baumstellen bleiben derzeit als Hindernisse bestehen.
- Die Wegsuche ist auf das lokale Startlager bis 32 m je Achse beschränkt. Es gibt noch keine Fahrt zwischen Startgebieten, keine dauerhafte Partie und keinen zweiten steuernden Spieler.

## Sektorwechsel

Öffne eine der beiden Testrouten und wähle mit **Startplätze erkunden** den angegebenen Platz. Gehe auf **Baufläche planen → 3D-Ansicht → Bürger folgen → Holz sammeln**. Die Nummer neben der Ladung zeigt die Würfelfläche und die beiden Sektorindizes. Beobachte den Wechsel auf dem Hinweg und mit zehn Holz auf dem Rückweg.

| Testwelt | Platz | Lager | Baum |
| --- | --- | --- | --- |
| [Heimatplanet, Radius 2.048 m, Startwert 0](http://127.0.0.1:8080/planet.html?atlas=1&seed=0&body=0&radius=2048&seats=8) | 1 | 4/33/32 | 4/34/32 |
| [Mond, Radius 384 m, Startwert 2](http://127.0.0.1:8080/planet.html?atlas=1&seed=2&body=1&radius=384&seats=8) | 8 bei 84,34° Nord | 2/8/8 | 2/7/8 |

[Full-HD-Aufnahme vom Rückweg auf dem Mond](bilder/sektor-mond.jpg) · [Polquerung #499](https://github.com/flathack/Dawn-to-Orbit/issues/499)

Der [Rust-Kern](../crates/earth-sim/src/globe/sector.rs) projiziert die Oberfläche auf sechs Würfelflächen. Jede Position enthält Himmelskörper, Radius, Sektor und zwei kontinuierliche Koordinaten innerhalb des Sektors. Damit bleiben auch beide Pole eindeutig. Die Sektoren dienen der Ortsangabe. Gebäude bleiben frei platzierbar.

Sicht und Reichweite nutzen die kürzeste Entfernung auf der Kugel. Für die Wegsuche rechnet der Server die Position ins lokale Koordinatensystem des trockenen Startgebiets um. Er vergrößert die Hindernisradien um die maximale Verzerrung der Projektion im betroffenen Bereich und prüft jedes Wegstück. Die Reichweite des lokalen Wegplaners bleibt auf 32 m je Achse begrenzt. Die Tests zeigen einen Sektorwechsel innerhalb derselben Siedlung. Für Erkundungen außerhalb dieses Bereichs gibt es einen eigenen Marschbefehl.

Mit gesetzter `EARTH_URL` prüft `node tests/district-sectors.mjs` beide Lieferungen in zwei Browserprofilen. `GPU=1 node tests/district-sectors.mjs` öffnet zusätzlich beide 3D-Ansichten und speichert Full-HD-Bilder in `build/planet-atlas/`.

## 3D-Siedlung

Im Planetenatlas **Startplätze erkunden → Baufläche planen → 3D-Ansicht** wählen. Über **Zum Bauplan** kannst du ein Haus oder einen Flugplatz bauen. Beim Wechsel der Ansicht bleiben die Sitzung und die laufenden Aufträge erhalten. Ein Zuschauer hat eine eigene Kamera und sieht denselben Serverstand.

| Steuerung | Wirkung |
| --- | --- |
| Ziehen mit links, Mausrad | Ansicht drehen, neigen und zoomen |
| Mittlere Maustaste ziehen | Blickpunkt verschieben |
| **G** | Baumgruppe von oben ansehen |
| Rechtsklick auf freien Boden unter 19 m vom Zentrum | Ausgewählten Bürger zum Ziel schicken |
| Rechtsklick auf einen Baum | Ernteauftrag für den ausgewählten Bürger erteilen |
| **F** oder **Bürger folgen** | Bürger bei Lauf, Arbeit mit der Axt und Rückweg mit Holz begleiten |
| **Pos1** oder **Übersicht** | Ausgangskamera wiederherstellen |

Tastenkürzel gelten bei fokussierter 3D-Ansicht. **Holz sammeln** wählt einen Baum automatisch. Die Karte nutzt dieselben Haus-, Hallen-, Figuren- und Rohstoffmodelle wie die rechteckigen Partien. Der [Renderer](../web/district-view.js) fragt die Höhe auf der Kugel in Rust ab und projiziert sie entlang der lokalen Hochachse. Die horizontalen Abstände bleiben die Meterkoordinaten des Planers. Die Fußpositionen folgen den Geländedreiecken. Der gerenderte Ausschnitt hat eine feste Grenze. Die Kamera kann noch nicht nahtlos zum gesamten Planeten herauszoomen. Die [Sektortests](#sektorwechsel) prüfen Wege über Sektorgrenzen.

### Freie Sicht im Wald

Mit **F** folgt die Kamera dem gewählten Bürger. [#516](https://github.com/flathack/Dawn-to-Orbit/issues/516) blendet überlagernde Blätter und Stämme vor dem Bürger in einem schmalen Bereich aus. Der Übergang ist gerastert, damit sich mehrere Lagen Laub ohne Sortierung überdecken können. Die Bäume hinter der Figur und die Schatten bleiben erhalten. Im vollständig ausgeblendeten Bereich fängt der Baum keinen Mausklick ab. **Pos1** und die Waldübersicht mit **G** stellen die normale Darstellung wieder her.

| Vorher | Mit freier Sicht |
| --- | --- |
| [![Verdeckter Bürger](bilder/wald-516-alt.jpg)](bilder/wald-516-alt.jpg) | [![Bürger vor der Baumkrone](bilder/wald-516.jpg)](bilder/wald-516.jpg) |

Der [Kameratest](../tests/district-canopy.mjs) läuft mit gesetzter `EARTH_URL` und `GPU=1 node tests/district-canopy.mjs`. Für den alten Stand 004a14f zusätzlich `BASELINE=1` setzen. Der Test hält in zwei Chromium-Profilen denselben Serverzustand auf dem Mond fest. Bei Startwert 2, Radius 384 m und Platz 8 ist Bürger 4 nach 54,4 m auf dem Weg nach Norden. Beide Kameras schwenken mit der normalen Verfolgungseinstellung ein. Die Simulation auf dem Server läuft während der Bildmessung weiter. Ein Farbstichprobentest am Oberkörper erkennt die Verdeckung an genau dieser Stelle. Bei Änderungen an Kleidung oder Kameraposition die Stichprobe anhand der PNGs neu prüfen.

Auf der RTX 5070 Ti mit Vulkan bei 1.920 × 1.080 Pixeln erreichten beide Profile vor und nach der Änderung jeweils 60 FPS und 16,7 ms P95 über 120 Bilder am festgehaltenen Standort. Der [laufende Test](../tests/district-view.mjs) prüft separat die Baumwahl in der Übersicht, das Verfolgen während der Holzernte, den Wechsel zum Bauplan und die Rückkehr in eine neue Sitzung. `node --test tests/planet-woodland.test.js` prüft die Trennung von Farb- und Schattenmaterialien sowie die Wiederherstellung der Baumvorlagen.

### Materialien und Horizont

Die Kugelsiedlung nutzt einen [prozeduralen Himmel](../web/planet-sky.js). Die Wolken folgen der Blickrichtung, ihre Verteilung hängt vom Startwert ab. Am Horizont geht der Himmel in die Nebelfarbe des Geländes über. Die Wolken bleiben während einer Partie statisch. Die Landschaft besteht weiterhin aus lokalen Ausschnitten. Die Baumgruppen am Waldrand variieren in Höhe, Farbe und Dichte. Dekorative Bäume liefern kein Holz. Das gilt auch für die Wiesenblumen, die abseits der Wege wachsen.

Die großen Verwaltungsgebäude im ersten Baustil haben eine eigene Farbtextur und Normalmap für die Ziegel. Kleinere, unterbrochene Adern ersetzen die breiten Streifen im Erz. Beide Änderungen gelten auch auf den rechteckigen Karten. Die hier verwendeten Materialien entstehen im Browser ohne externe Bilddateien.

Für den [Vergleich](../tests/district-materials.mjs) mit gesetzter `EARTH_URL` den Befehl `GPU=1 node tests/district-materials.mjs` erst gegen den Stand `cc411c4`, dann gegen den neuen Container ausführen. Bilder in `build/planet-atlas/materials-*.jpg` vor dem zweiten Durchlauf sichern. Jeweils Platz 1 von acht, Startwert 42, Radius 2.048 m, 1.920 × 1.080 Pixel. Der Test wartet nach der Kamerabewegung 180 Bilder und misst danach 120 Bildintervalle in Chromium 161 mit Vulkan auf einem Ryzen 7 7800X3D mit RTX 5070 Ti. Die Bildwiederholrate begrenzt die Aussagekraft bei 60 FPS. Diese Messung beschreibt eine ruhende Kamera in der Testsiedlung, keine Großschlacht.

| Kamera | Stand cc411c4 | Neue Ansicht | FPS vorher / nachher | Median vorher / nachher | P95 vorher / nachher |
| --- | --- | --- | ---: | ---: | ---: |
| Übersicht | [Vorher](bilder/498-camp-alt.jpg) | [Nachher](bilder/498-camp.jpg) | 60 / 60 | 16,7 / 16,7 ms | 16,7 / 16,7 ms |
| Wald | [Vorher](bilder/498-grove-alt.jpg) | [Nachher](bilder/498-grove.jpg) | 60 / 60 | 16,7 / 16,7 ms | 16,8 / 16,8 ms |
| Horizont | [Vorher](bilder/498-horizon-alt.jpg) | [Nachher](bilder/498-horizon.jpg) | 60 / 60 | 16,7 / 16,7 ms | 16,7 / 16,8 ms |
| Bürger | [Vorher](bilder/498-citizen-alt.jpg) | [Nachher](bilder/498-citizen.jpg) | 60 / 60 | 16,7 / 16,7 ms | 16,8 / 16,7 ms |

### Full-HD-Vergleich

[Übersicht](bilder/planet-3d-home.jpg) · [Anmarsch](bilder/planet-3d-walk.jpg) · [Holzfällen](bilder/planet-3d-cut.jpg) · [Rückweg aus Zuschauersicht](bilder/planet-3d-return.jpg)

Der [Browsertest](../tests/district-view.mjs) nutzt Platz 1, Startwert 42, acht Plätze und einen Radius von 2.048 m. Die Messung lief in Chromium 161 mit Vulkan auf einem Ryzen 7 7800X3D mit RTX 5070 Ti bei 1.920 × 1.080 Pixeln. Jeweils 120 Abstände zwischen Bildanforderungen wurden im Browser des Besitzers gemessen.

| Ansicht | FPS | Median | 95. Perzentil |
| --- | ---: | ---: | ---: |
| Ausgangskamera, ein Browser, Bürger im Leerlauf | 60 | 16,7 ms | 16,7 ms |
| Verfolgerkamera beim Laufen, zweiter Browser schaut zu | 60 | 16,7 ms | 16,8 ms |

Das sind Bildintervalle der kleinen Siedlung am 60-Hz-Limit. Sie messen weder die reine GPU-Zeit noch die Leistung einer großen Schlacht. Der separate Softwaretest öffnet die Ansicht bei 960 × 540 Pixeln und prüft den Wechsel zurück zum Bauplan. In der [mobilen Ansicht auf dem Mond](bilder/planet-3d-mond.png) wurden die Schaltflächen bei 390 × 844 Pixeln mit Touch-Eingabe geprüft. Verbesserungen an Materialwirkung und Horizont sind in [#498](https://github.com/flathack/Dawn-to-Orbit/issues/498) beschrieben.

## Erkundung über den Pol

Öffne eine Route, wähle mit **Startplätze erkunden** den angegebenen Platz und öffne **Baufläche planen → 3D-Ansicht**. Beginne mit einem freien Bürger. Über den Zuschauerlink kann eine zweite Person die 3D-Ansicht öffnen. Beide Kameras folgen beim Start dem Bürger. Die Anzeige zeigt Breitengrad und Sektor.

| Mond mit 384 m Radius | Platz | Befehl | Wendepunkt ab Zentrum |
| --- | --- | --- | --- |
| [Nordpol](http://127.0.0.1:8080/planet.html?atlas=1&seed=2&body=1&radius=384&seats=8) | 8 | Nach Norden | 57,96 m |
| [Südpol](http://127.0.0.1:8080/planet.html?atlas=1&seed=22&body=1&radius=384&seats=8) | 3 | Nach Süden | 94,09 m |
| [Würfelkante](http://127.0.0.1:8080/planet.html?atlas=1&seed=0&body=1&radius=384&seats=8) | 3 | Nach Süden | 83 m |

Ein Rechtsklick auf freien Boden in 19 bis 100 m Entfernung vom Zentrum startet die Erkundung für den ausgewählten Bürger, wenn er frei ist und keine Ladung trägt. Der Bürger läuft zunächst um die Hindernisse im Lager zu einem Punkt 18 m vom Zentrum entfernt. Von dort transportiert der Server die Laufrichtung mit jedem Schritt entlang der Kugel. Er prüft den nächsten Schritt innerhalb des Sichtradius und kehrt bei Küsten oder Hindernissen um. Während der Erkundung bleiben neue Bauplätze gesperrt. Die anderen Bürger können weiter Holz sammeln. Die Erkundung endet am 18-m-Punkt. Danach kann der Bürger wieder Holz sammeln. Für einen Marsch ohne automatische Rückkehr wähle stattdessen [Fernziel](#fernziel-und-rückruf).

[Aufnahme am Nordpol](bilder/patrouille-nord.jpg) · [Aufnahme am Südpol](bilder/patrouille-sued.jpg) · [Zuschaueransicht auf dem Rückweg](bilder/patrouille-kante.jpg)

Mit gesetzter `EARTH_URL` startet `GPU=1 node tests/district-patrol.mjs` die Nordroute und den Wechsel über eine Würfelkante in zwei Full-HD-Profilen. `SOUTH=1 GPU=1 node tests/district-patrol.mjs` prüft die Südroute. Die [Tests](../tests/district-patrol.mjs) vergleichen Position, Laufrichtung, Ziel, Rückkehr und den anschließenden Wechsel zur Ernte.

## Fernziel und Rückruf

Öffne den [Heimatplaneten mit Startwert 42](http://127.0.0.1:8080/planet.html?atlas=1&seed=42&body=0&radius=2048&seats=8) und wähle **Startplätze erkunden → Baufläche planen → 3D-Ansicht**. Wähle einen der vier Bürger im Bild oder in der Liste. Der Reisende muss frei sein und darf kein Holz tragen.

1. Wähle **Fernziel**. Die türkisfarbene Markierung zeigt, wo der Bürger beim Öffnen der Karte stand. Drehe den Globus und klicke auf Land. Mit **Abbrechen** bleibt der aktuelle Auftrag erhalten.
2. Die Kamera folgt dem Bürger. Die Anzeige nennt Restweg, zurückgelegte Entfernung und Sektor. Wähle unterwegs erneut **Fernziel**, um die Richtung zu ändern. Bei einem abgelehnten Ziel bleibt die bisherige Route erhalten.
3. Am Ziel bleibt der Bürger stehen. **Zurückrufen** führt ihn vom Ziel oder während des Marsches zu seinem Ausgangsplatz im Lager. Ist dieser belegt, prüft der Server die anderen drei Startplätze der Reihe nach, beginnend beim nächsten Bürger. Anschließend ist **Holz sammeln** wieder verfügbar. Der Zuschauer sieht den Weg und kann keine Befehle erteilen.
4. Über **Zum Bauplan** kannst du während des freien Marsches Häuser und Flugplätze im Startgebiet bauen. Der Server berechnet den Weg nach einem Neubau erneut. Würde der Bau die laufende Route unpassierbar machen, lehnt er den Bau ab. Die lokale Draufsicht bleibt auf das Startgebiet beschränkt.

[Full-HD-Aufnahme auf dem Fernweg](bilder/fernziel.jpg) · [Rust-Routen](../crates/earth-sim/src/globe/district/logging/expedition.rs) · [Geländefenster](../web/travel-land.js)

### Auswahl während der Reise

Seit [#519](https://github.com/flathack/Dawn-to-Orbit/issues/519) können alle vier Bürger gleichzeitig auf Fernreise gehen. Wähle nach der Wegprüfung den nächsten freien Bürger und gib ihm ein eigenes **Fernziel**. **Zurückrufen** und Zielwechsel gelten jeweils für den ausgewählten Bürger. Wer im Lager bleibt, kann weiter laufen und Holz sammeln. Die kurze Erkundung mit automatischer Rückkehr bleibt ein Einzelauftrag und ist während einer Fernreise gesperrt.

Bei einer Kreuzung wartet der später aufgebrochene Bürger, bis der ältere Weg frei ist. Ein geändertes Ziel oder ein Rückruf kommt in der Reihenfolge nach hinten. Der Server reserviert die Zielpunkte und prüft nach Bau oder Zielwechsel die betroffenen Wege erneut. Scheitert die Prüfung, bleiben die bisherigen Aufträge erhalten. Während einer Wegsuche warten die Fernreisenden gemeinsam. Im Lager laufen bestehende Arbeiten weiter.

Mit gesetzter `EARTH_URL` prüft `node tests/district-multi.mjs` vier getrennte Ziele, die Auswahl in zwei Browserprofilen und die Rückkehr. Mit `GPU=1` wechseln beide Kameras zusätzlich zwischen den Bürgern im Fernbereich.

| Besitzer folgt Bürger 4 | Zuschauer folgt Bürger 1 |
| --- | --- |
| [![Bürger 4 mit einem zweiten Reisenden am Hang](bilder/multi-519-owner.jpg)](bilder/multi-519-owner.jpg) | [![Bürger 1 im Wald](bilder/multi-519-watch.jpg)](bilder/multi-519-watch.jpg) |

Die Ringe für Auswahl und Laufziel folgen dem Gefälle. Beim Wechsel des Geländeausschnitts wird der Ring auch bei unveränderten lokalen Koordinaten neu an den Boden angepasst ([#520](https://github.com/flathack/Dawn-to-Orbit/issues/520)).

Die Kamera des Zuschauers folgt dem Aufbruch automatisch, bis er selbst einen Bürger wählt. Die Auswahl bleibt dann unabhängig vom Besitzer, auch beim Rückruf. Der Zuschauer kann weiterhin keine Aufträge erteilen. Beide sehen denselben Holzbestand.

| Besitzer im Lager | Zuschauer auf der Fernreise |
| --- | --- |
| [![Bürger 1 fällt Holz](bilder/orders-517-camp.jpg)](bilder/orders-517-camp.jpg) | [![Bürger 4 unterwegs](bilder/orders-517-scout.jpg)](bilder/orders-517-scout.jpg) |

Die Aufnahmen zeigen dieselbe laufende Docker-Sitzung bei Startwert 42, Platz 1 und Radius 2.048 m. Beide Profile folgen ihrem gewählten Bürger mit der Standardkamera in 1.920 × 1.080 Pixeln auf einer RTX 5070 Ti.

Der [Test für getrennte Ansichten](../tests/district-orders.mjs) läuft mit gesetzter `EARTH_URL` über `node tests/district-orders.mjs`. Mit `GPU=1` wartet er auf den Wechsel zum entfernten Gelände und prüft beide Kameras in Full HD. Der Besitzer lässt Bürger 1 im Lager Holz sammeln und nach zehn Holz stoppen, während der Zuschauer Bürger 4 auf seiner Fernreise beobachtet. Dann wechselt der Zuschauer zu Bürger 2 und der Besitzer ruft Bürger 4 zurück.

**[Parallelbetrieb testen](bilder/parallel-515.jpg)** – Schicke drei Bürger zum Holzfällen und wähle für den vierten **Fernziel** oder **Nach Norden**. Beim Aufbruch erhält der Reisende Vorrang. Würde der nächste Schritt eines Kollegen die geplante Strecke blockieren, wartet der Kollege, bis die Strecke wieder frei ist. Bei einer Erkundung bleibt der radiale Rückweg bis zur Heimkehr reserviert. Bei der Suche nach einem neuen Fernweg oder der erneuten Prüfung nach einem Bau wartet der Reisende. Die anderen arbeiten weiter.

Mit gesetzter `EARTH_URL` prüft `node tests/district-parallel.mjs` die Holzlieferung während einer Fernreise und den Rückruf auf dem Mond. `PATROL=1 GPU=1 node tests/district-parallel.mjs` prüft die Nordroute. Beide vergleichen die gemeinsame Lieferung in zwei Browserprofilen und kontrollieren die Summe aus Waldvorräten, Traglasten und Lagerholz.

Die Serverbefehle `patrol` und `destination` nutzen wie `walk` die sichtbare Bürgernummer plus eins. Bürger 4 hat also die Kennung `worker: 5`. Während der Planung darf nur ein Auftrag desselben Bürgers das Ziel ersetzen. Die Reihenfolge in `workers` bleibt konstant. Für ältere Clients enthält `worker` im Antwortpaket weiterhin den ersten Bürger.

Mit gesetzter `EARTH_URL` lassen sich die Fälle aus [#512](https://github.com/flathack/Dawn-to-Orbit/issues/512) in zwei Browserprofilen prüfen. Ohne `SCOUT` startet Bürger 1.

| Test | Beobachtung |
| --- | --- |
| `GPU=1 SCOUT=2 node tests/district-recall.mjs` | Der Zuschauer wechselt während des Marsches zweimal vom Bauplan in die 3D-Ansicht. Die Kamera folgt Bürger 2. Der Besitzer ruft ihn vor Ankunft zurück. |
| `GPU=1 SCOUT=3 node tests/district-patrol.mjs` | Bürger 3 erkundet am Nordpol und wechselt auf einer zweiten Route den Sektor. Für den Südpol zusätzlich `SOUTH=1` setzen. |
| `GPU=1 SCOUT=4 node tests/district-travel.mjs` | Nach einem Zielwechsel erreicht [Bürger 4 sein Fernziel](bilder/fernziel-512.jpg) nach 608,5 m. Der Test prüft anschließend die Rückkehr zum eigenen Platz und die Ablieferung von zehn Holz. |

### Was geprüft wird

Der Server prüft Raum, Platz, Bürger, Himmelskörper und die normierte Zielrichtung. Der Atlas zeigt das öffentliche Gelände. Ein Marsch darf in unbekanntes Gebiet führen. Die Simulation begrenzt den nächsten Schritt auf Sichtweite und Laufgeschwindigkeit. Gegner und gegnerischer Kriegsnebel fehlen in dieser Testsiedlung.

Die Wegsuche prüft zunächst den direkten Großkreisbogen. Steht ein Hindernis im Weg, untersucht sie alternative Richtungen mit kürzeren Schritten im Lager und an Küsten. Ein Hindernis blockiert auch dann, wenn nur das Innere eines Wegstücks seinen Schutzabstand verletzt. Der Körperradius beträgt 35 cm. Nur die Suche fasst benachbarte Kandidaten zusammen. Befehlsziel, Bewegung und Gebäude bleiben frei positioniert. Die Suche endet nach höchstens 4.096 entnommenen Kandidaten. Ein abgelehnter Auftrag beweist daher keine vollständige Trennung der Landflächen.

Ab 85 m vom Zentrum wechselt die 3D-Ansicht zu einem mitgeführten Höhenfeld. Der Browser berechnet das nächste Fenster in einem Web Worker mit demselben WASM-Kern. Ein Fenster enthält 129 × 129 Höhenproben. Bei der Heimkehr übernimmt die Siedlungsansicht innerhalb von 70 m. Im Fernbereich bleiben [Gras, Felsen und Wald](bilder/fernweg-501.jpg) sowie die [Wasseroberfläche](bilder/kueste-501.jpg) sichtbar. Bäume außerhalb der Siedlung sind Kulisse. Die lokalen Fenster teilen ihre Verteilung auf einem Marsch. Die Wiederkehr nach einer ganzen Weltumrundung ist noch ungeprüft.

Bei zwei Full-HD-Profilen mit Startwert 42, Platz 1 und Radius 2.048 m führte der Marsch über 604,66 m. Nach Rückruf lieferte der Bürger zehn Holz. Im ersten Fenster betrug der Median 16,7 ms, das 95. Perzentil 17,2 ms. Am Ziel meldeten die beiden JavaScript-Heaps 87,4 und 86,5 MB. Der gemeinsame Chromium-GPU-Prozess belegte 756 MiB Grafikspeicher. Messung mit `GPU=1 NVIDIA=1 node tests/district-travel.mjs` auf einer RTX 5070 Ti unter Vulkan.

### Wald im Fernbereich

[Die dekorativen Baumgruppen](../web/planet-cover.js) teilen sich die Blatttextur aus Rust mit dem erntbaren Wald. Pro Astende zeigen je ein Blattbüschel nach oben und eines zur Seite. Neigung und Länge variieren. Die drei Kronenformen haben je 384 Dreiecke und bleiben entlang der Fahrt gleich. Die zwölf auswählbaren Bäume am Lager behalten ihre eigenen Geometrien mit 192 bzw. 768 Dreiecken pro Krone.

Alle zehn Meter aktualisiert die Ansicht die Baumpositionen im Umkreis von 100 m. Die freie Baufläche und Gewässer bleiben ausgespart. Zwischen 68 und 90 m vom verfolgten Bürger blendet der Shader Stamm und Blätter gemeinsam aus. So erreicht der Baum den unsichtbaren Bereich vor dem nächsten Wechsel des Ausschnitts. Bei Kantenglättung über mehrere Abtastpunkte pro Pixel nutzt der Shader Alpha-to-Coverage. Ohne diese Funktion verteilt er den Übergang auf einzelne Bildpunkte. Bei starker Vergrößerung kann dann ein Raster sichtbar bleiben.

Der [Regressionstest](../tests/planet-woodland.test.js) nutzt eine ebene, vollständig trockene Testfläche mit Startwert 42. Eine Variante benötigt dort 385 Instanzen. Mit der bisherigen Obergrenze von 240 fehlten 145 Bäume, auch nahe der Kamera. Die neue Obergrenze folgt aus der maximalen Zahl der Zellen im Ausschnitt. Der Test prüft 724 Positionen, die Bewegung innerhalb des Ausschnitts und den Wechsel über seine Grenze. Auf echtem Gelände variiert die Zahl mit Küsten und Gebäuden.

Für die Vergleichsfahrt `EARTH_URL` auf die laufende Instanz setzen und `GROVE_SAMPLE=1 GPU=1 NVIDIA=1 node tests/district-travel.mjs` ausführen. Dieser Modus endet nach der Messung im Fernbereich. Ohne `GROVE_SAMPLE` läuft die vollständige Reise einschließlich Rückruf. Der Vergleich nutzt Startwert 42, Platz 1, Radius 2.048 m, zwei Full-HD-Profile in Chromium 161 mit Vulkan auf einer RTX 5070 Ti und 650 Bildintervalle im Fenster des Besitzers. Die Kameras folgen einem laufenden Bürger. Die Aufnahmezeitpunkte können um einzelne Simulationsschritte abweichen. Die Speicherwerte sind Momentaufnahmen beider JS-Heaps und des gemeinsamen GPU-Prozesses nach der Messung.

| Fahrt | FPS | Median ms | P95 ms | Maximum ms | Besitzer MB | Zuschauer MB | GPU MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Vorher](bilder/509-fahrt-alt.jpg) | 60,0 | 16,7 | 17,1 | 20,9 | 92,0 | 91,0 | 781 |
| [Nachher](bilder/509-fahrt.jpg) | 60,0 | 16,7 | 17,1 | 24,3 | 91,9 | 91,5 | 761 |

Die [vier festen Kameras](#materialien-und-horizont) liefen jeweils in einem einzelnen Browserprofil mit derselben Auflösung. Pro Blickwinkel misst der Test 120 Intervalle.

| Ansicht | Stand 5f2e189 | Neue Kronen | FPS vorher / nachher | P95 vorher / nachher in ms |
| --- | --- | --- | ---: | ---: |
| Übersicht | [Vorher](bilder/509-camp-alt.jpg) | [Nachher](bilder/509-camp.jpg) | 60 / 60 | 16,8 / 16,7 |
| Horizont | [Vorher](bilder/509-horizon-alt.jpg) | [Nachher](bilder/509-horizon.jpg) | 60 / 60 | 16,7 / 16,7 |
| Wald | [Vorher](bilder/509-grove-alt.jpg) | [Nachher](bilder/509-grove.jpg) | 60 / 60 | 16,7 / 16,8 |
| Bürger | [Vorher](bilder/509-citizen-alt.jpg) | [Nachher](bilder/509-citizen.jpg) | 60 / 60 | 16,7 / 16,8 |

Beim ersten Wechsel ins mitgeführte Gelände meldeten beide Browser 741 dekorative Bäume statt 555 im Instanzpuffer. Dazu gehören die im Übergang ausgeblendeten Bäume. Der Median und das 95. Perzentil der Fahrt blieben gleich. Das längste Intervall stieg um 3,4 ms. Die beiden Einzelmessungen des GPU-Prozesses erlauben keine Aussage über eine dauerhafte Speicherersparnis.

### Messung und Wiederholung

Mit gesetzter `EARTH_URL` prüft `node tests/district-recall.mjs` die Zielwahl, einen Neubau und den Rückruf vor Ankunft in zwei Browserprofilen. Der [Langstreckentest](../tests/district-travel.mjs) läuft mit `GPU=1 node tests/district-travel.mjs` bei Standardtempo rund sechs Minuten. Er vergleicht Besitzer und Zuschauer, wechselt das Ziel unterwegs, prüft den Halt am Ziel und ruft den Bürger zur ersten Holzlieferung zurück.

Für den Vergleich liefen zwei Chromium-Profile mit 1.920 × 1.080 Pixeln und Vulkan auf einem Rechner mit RTX 5070 Ti. Die Kamera folgte dem Bürger auf Platz 1 bei Startwert 42 und Radius 2.048 m. Beide Stichproben umfassen je 650 Bildintervalle ab dem Wechsel in den Fernbereich.

| Berechnung | Median | 95. Perzentil | Längstes Intervall | Gemeldeter JS-Heap vorher / nachher |
| --- | ---: | ---: | ---: | ---: |
| Im Hauptthread | 16,7 ms | 17,2 ms | 78,3 ms | 97,4 / 97,4 MB |
| Mit Web Worker | 16,6 ms | 18,6 ms | 25,1 ms | 97,4 / 97,4 MB |

Der längste Ausreißer fiel im zweiten Lauf kleiner aus, das 95. Perzentil war höher. Die gerundeten Werte von `performance.memory` beziehen sich auf den Browserkontext. Sie enthalten keine belastbare Messung des GPU-Speichers oder des Gesamtbedarfs beider Profile.

Mit `cargo run --release --locked -p earth-sim --example expedition` lassen sich Planung und reine Simulation getrennt messen. Im ersten lokalen Durchlauf vor der Optimierung brauchte die Routenberechnung für 550 m auf dem Heimatplaneten 0,30 ms und für 1.500 m auf dem großen Planeten 0,27 ms. Die 275-m-Strecke um die Küste auf dem Mond erforderte 937 ms, der Rückruf 309 ms. Diese Einzelmessungen umfassen weder die Erzeugung des Startlagers noch die Netzwerkzeit. Die Wegsuche verwirft inzwischen zuerst Kollisionen und testet den erforderlichen Abstand zur Küste an ausgewählten Punkten. Nur eine vollständige Prüfung des Wegstücks kann es freigeben. Drei Wiederholungen auf demselben Rechner ergaben für den Mond 88,4 bis 88,8 ms für den Hinweg und 19,3 bis 20,7 ms beim Rückruf. Es blieb bei 984 und 952 Schritten.

### Wegsuche in Abschnitten

Der [Rust-Kern](../crates/earth-sim/src/globe/district/logging/expedition.rs) unterbricht die Suche vor dem nächsten Bogen nach 512 Bogenprüfungen oder mindestens 16.000 Höhenproben. Einen begonnenen Bogen prüft er vollständig. Bei einem blockierten Direktweg kann er zusätzlich einen geschlossenen Wasserring um das Ziel nachweisen. Dazu muss sogar die maximal mögliche Höhe zwischen benachbarten Messpunkten unter dem Meeresspiegel liegen. Ein negatives Ergebnis dieser Prüfung lässt die normale Wegsuche weiterlaufen.

Der [Server](../crates/earth-server/src/district.rs) plant mit einem separaten Intervall von 8 ms. Eine neue Zielangabe ersetzt die laufende Suche ab der zuletzt veröffentlichten Position. Die Meldung `{"planning":true}` gilt nur für den Auftraggeber. Bei Ablehnung bleibt der bisherige Auftrag erhalten. Ein Bau mit neuer Route wird erst nach abgeschlossener Prüfung veröffentlicht. Der Reisende wartet während der Planung. Andere Räume laufen unabhängig weiter.

Seit [#518](https://github.com/flathack/Dawn-to-Orbit/issues/518) laufen auch bestehende Lageraufträge derselben Sitzung während der Suche weiter. Der Server sendet solche Zwischenstände mit `campUpdate: true` an Besitzer und Zuschauer. Sie enthalten den laufenden Holzbestand und die zuletzt bestätigte Reiseroute. Ein Zwischenstand bestätigt weder das neue Ziel noch ein geplantes Gebäude. Während der Fernwegsuche ist die Auswahl beim Besitzer kurz gesperrt. Er kann für denselben Bürger ein anderes Ziel setzen.

Die Suche verwendet eine Kopie des Ausgangszustands. Vor dem Übernehmen prüft der Server die neue Strecke gegen versetzte Bürger und den Bauplatz gegen alle aktuellen Positionen. Läuft ein Bürger während der Suche in die geplante Strecke einer Fernreise, wartet er ab diesem Schritt an seiner aktuellen Position. Der Server berechnet den Weg um ihn herum neu ([#522](https://github.com/flathack/Dawn-to-Orbit/issues/522)). Jeder der drei anderen Bürger kann pro Auftrag höchstens eine solche Neuberechnung auslösen. Bei Abschluss, Abbruch oder Zielwechsel endet die Wartezeit. Bleibt das Ziel selbst besetzt oder ist kein Weg möglich, wird der Auftrag abgelehnt. Die bisherige Route, der erreichte Arbeitsfortschritt und die Lieferungen bleiben bestehen. Die Rust-Tests prüfen auch einen während der Suche belegten Bauplatz und einen besetzten Zielpunkt.

Mit gesetzter `EARTH_URL` bei Standardtempo prüft `node tests/district-live-planning.mjs` die [gleichzeitige Arbeit im selben Lager](../tests/district-live-planning.mjs). Bürger 1 fällt Holz. Für Bürger 4 wird eine lange Küstenroute mehrmals angefordert. Der Test vergleicht die Zwischenstände mit dem Zustand bei Annahme der Route und prüft beim Zuschauer die Holzlieferung nach dem Rückruf.

| Strecke | Dauer vor Aufteilung | Rechenzeit danach | Abschnitte | Längster Abschnitt | Bewegungsschritte |
| --- | ---: | ---: | ---: | ---: | ---: |
| Heimatplanet 550 m | 0,28 ms | 0,29 ms | 2 | 0,28 ms | 1.578 |
| Rückruf | 2,06 ms | 2,28 ms | 6 | 0,54 ms | 1.601 |
| Mond 275 m | 83,71 ms | 85,61 ms | 59 | 2,93 ms | 984 |
| Rückruf | 18,85 ms | 19,22 ms | 26 | 2,61 ms | 952 |
| Großer Planet 1.500 m | 0,23 ms | 0,27 ms | 2 | 0,26 ms | 4.215 |
| Rückruf | 2,79 ms | 3,05 ms | 7 | 0,50 ms | 4.246 |

Einzelmessungen desselben Release-Beispiels auf derselben Maschine, jeweils verstrichene Zeit ohne Pausen zwischen den Abschnitten. Die längste gemessene Zeit ist keine Echtzeitgarantie. Bei der Mondroute vergleicht der Rust-Test jeden Schritt mit der synchron berechneten Route.

Der [Browsertest](../tests/district-planning.mjs) verwendet den Mond mit Radius 384 m, Startwert 2 und Platz 8. Das Ziel nach einer Drehung um 240° und 948 m liegt auf einer getrennten Insel. Alle acht Aufträge wurden abgelehnt, der Bürger blieb unverändert. Nach 24 schnellen Zielwechseln erhielt Chromium in drei Durchläufen nach 475 bis 476 ms die 337,53 m lange Route um die Küste. Ein zweiter Raum lief währenddessen je fünf Schritte weiter. Diese Zeiten enthalten die geplanten Warteintervalle und die lokale WebSocket-Verbindung.

## Wie die Küste geprüft wird

Version 1 kombiniert fünf räumliche Rauschfelder. Der Schlüssel berücksichtigt Startwert und Himmelskörper-ID. Die Abtastung folgt der Richtung vom Mittelpunkt zur Oberfläche. Identische Richtungen an benachbarten Sektorgrenzen ergeben dieselbe Höhe. Der Meeresspiegel liegt bei null Metern.

Ein direkter Marsch arbeitet auf dem kürzesten Großkreisbogen. Der Kern begrenzt die nächste Schrittweite anhand der aktuellen Höhe und der maximal möglichen Änderung des Höhenfelds. So erkennt er Wasser zwischen zwei trockenen Punkten. An der Küste endet der Weg vorsichtig auf der Landseite. Nach höchstens 4.096 Prüfschritten meldet der Kern bei Bedarf eine Teilstrecke zum Fortsetzen. Derzeit werden weder Umwege noch die Breite einer Formation oder die Steigung berücksichtigt. Die Weglänge bezieht sich auf den Kugelradius ohne Höhenunterschiede.

Für [#499](https://github.com/flathack/Dawn-to-Orbit/issues/499) prüft `Surface::walk_disc` den gesamten Körperradius. Der Algorithmus zieht den maximalen Höhenverlust bis zum Rand vom verfügbaren Höhenabstand zum Wasser ab. Dadurch kann er auf flachen Ufern früh stoppen. Die Atlasvorschau zeigt weiter den Weg eines Punkts.

Der [Rust-Test](../crates/earth-sim/src/globe/surface.rs) startet auf dem Mond mit 384 m Radius jeweils 18 m vom Zentrum in Marschrichtung. Mit 35 cm Körperradius und Schritten von höchstens 36 cm führt die Nordroute ab Platz 8 bei Startwert 2 über den Nordpol und die Südroute ab Platz 3 bei Startwert 22 über den Südpol. Beide enden 20 m hinter dem Pol. Bei Startwert 0 führt ein 65 m langer Südmarsch ab Platz 3 über eine Würfelkante. Diese Tests prüfen Gelände und Richtung. Der [Marschbefehl](../crates/earth-sim/src/globe/district/logging/patrol.rs) ergänzt den Anmarsch, die Kollisionsprüfung und den Rückweg.

## Vor dem Start

Neue freie Partien starten in der Kartenauswahl mit **Kugelplanet**. Eine bereits gespeicherte Auswahl hat Vorrang. Alte Spielstände ohne Kartenform bleiben rechteckig. Die [Kugelwahl](../tests/globe-lobby.mjs) startet einen eigenen Raum für zwei Spieler mit Startwert und Startepoche. Der [rechteckige Spielmodus](../tests/map-shape-lobby.mjs) prüft weiterhin `mapShapeVersion: 1` und akzeptiert keine Kugelwelt im bestehenden Raum. Einladungen zu Kugelpartien und rechteckigen Zufallskarten enthalten die Form und ihre Version. Die Werte im Link dienen der Anzeige. Maßgeblich sind der jeweilige Spielserver und sein gespeicherter Zustand. Auf der Kugel wird der Link nach dem Beitritt oder Wiederverbinden mit den tatsächlichen Angaben aktualisiert. Alte Speicherstände, Replays und feste Szenarien ohne Angabe behalten ihre bisherigen rechteckigen Grenzen.

Beim direkten Beitritt zur Kugelpartie berechnet der Browser das Gelände erst mit den Serverdaten (#574). Die Atlasvorschau bleibt für die freie Erkundung verfügbar. Beim Wiederbeitritt auf Rechteckkarten prüft der Browsertest zusätzlich den neuen WebSocket, laufende Spieltakte auf beiden Seiten, die sichtbare Spielerzahl und das erste Spielbild des Gasts (#573).

Auf einem Planeten gibt es keinen Kartenrand. Eine Einheit kann nach Norden über den Pol und auf der anderen Seite weitergehen. Ein Verband direkt jenseits der Datumsgrenze kann näher sein als ein Ziel in der Mitte der Übersicht. Bei der klassischen Karte endet die Bewegung weiterhin am Rand.

## Maßstab und Oberfläche

Eine Welteinheit bleibt ein Meter. Der Radius bestimmt hier Umfang und Fläche. Als Größenbeispiel hat ein Planet mit 2.048 m Radius rund 12,87 km Umfang und 52,71 km² Oberfläche. Die bisherige rechteckige Größe Welt bietet 9,44 km². Der Beispielradius ist ein Testwert. Spielbare Größen hängen von Nutzfläche, Marschzeiten, Ressourcenverteilung, Netzlast und Bildrate ab. Gebäude bleiben frei platzierbar. Ein großes Bauwerk muss über eine Sektorgrenze hinweg dieselbe zusammenhängende Baufläche beanspruchen.

Der [Rust-Kern](../crates/earth-sim/src/globe.rs) speichert die Himmelskörper-ID, den Radius, die lokale Richtung nach oben und die tangentiale Blickrichtung. Beide Richtungen drehen sich bei jedem Schritt um denselben Winkel. Dadurch bleibt die Bewegung an beiden Polen definiert. Ein Rechtsdrehen bezieht sich auf die aktuelle Blickrichtung. Freier Marsch kann mehrere Umläufe fortgesetzt werden. Ein Zielbefehl nimmt den kürzesten Bogen und hält am Ziel. Bei exakt gegenüberliegenden Punkten legt die bisherige Marschrichtung den Weg fest. Hindernisse erfordern zusätzlich eine Wegsuche auf der Oberfläche.

Die gemeinsamen Kugelregeln für sektorübergreifende Gebäude, Großkreis-Straßen, Formationen über Pole, Kollision, Sicht, Waffenreichweiten, Geschossflug und KI-Zielwahl liegen in [field.rs](../crates/earth-sim/src/globe/field.rs) (#486). Einheiten auf einem anderen Himmelskörper bleiben für Sicht, Kollision, Reichweite, Geschosse und KI getrennt. Die [Rust-Tests](../crates/earth-sim/tests/globe_field.rs), der [Node/WASM-Abgleich](../tests/globe-field.test.js) und der [Chromium-Vergleich](../tests/globe-field-browser.mjs) gegen [examples/globe_field.rs](../crates/earth-sim/examples/globe_field.rs) prüfen alle drei Radien (384, 2.048 und 12.000 m) bitgenau.

Für eine Straße und ein Gebäude gilt in beiden Baureihenfolgen dieselbe Abstandsprüfung ([#527](https://github.com/flathack/Dawn-to-Orbit/issues/527)). Bei runden Gebäuden zählt der kürzeste Abstand zum Großkreisbogen einschließlich beider Endpunkte. Bei gedrehten Rechtecken unterteilt die Prüfung den Bogen nur in den Bereichen, in denen eine Berührung möglich bleibt. Unklare Abschnitte von höchstens einem Millimeter Länge gelten vorsichtshalber als belegt. Die Geländedaten müssen zum gewählten Himmelskörper gehören. Bei zwei runden Gebäuden gilt unabhängig von der Drehung der Abstand beider Mittelpunkte auf der Kugel. Zwischen ihren Außenkanten bleiben mindestens 25 cm frei ([#528](https://github.com/flathack/Dawn-to-Orbit/issues/528)).

Auch bei zwei gedrehten Rechtecken gilt der Abstand von 25 cm ([#529](https://github.com/flathack/Dawn-to-Orbit/issues/529)). Die Prüfung vergleicht die gekrümmten Kanten beider Gebäude in 3D und erkennt vollständig eingeschlossene Grundflächen. Bei unklaren Abständen werden die Kanten weiter unterteilt. Im Grenzbereich kann ein Abstand von bis zu 0,1 mm über dem Mindestmaß als belegt gelten. Die Geländeprüfung für Wasser und Gefälle verwendet weiterhin Messpunkte.

## Mehrere Himmelskörper

Späte Epochen sollen Erkundung, Transport, Besiedlung und Kämpfe auf weiteren Planeten und Monden innerhalb derselben laufenden Partie erlauben. Eine Stadt produziert weiter, während der Spieler einen anderen Himmelskörper betrachtet. Identische lokale Koordinaten auf zwei Planeten ergeben keinen gemeinsamen Standort. Bodenbewegung, Nahkampf und Sicht bleiben lokal. Verbindungen zwischen Oberflächen benötigen gesonderte Reisebefehle und einen speicherbaren Transferzustand. Die bisherigen beiden Kreise im [Orbitalszenario](../crates/earth-sim/src/orbit/space.rs) bilden diese Mechanik noch nicht ab.

Der deterministische Rust-Kern in [system.rs](../crates/earth-sim/src/globe/system.rs) simuliert Heimatplanet (2.048 m), Mond (384 m) und zweiten Planeten (2.048 m) gleichzeitig auf eigenen `Surface`-Oberflächen. Kameraschwenks (`SetCamera`) verändern den Simulationszustand nicht. Interplanetare Transfers (`LaunchTransfer`) erfordern Epoche 15, Raumfahrtfreischaltung, einen Startplatz auf dem Ursprungskörper und trockenes Landeziel, werden im JSON-Spielstand samt Restlaufzeit gespeichert und schützen die Passagiere im Flug gegen Oberflächenangriffe und falsche Niederlagen. Die [Rust-Tests](../crates/earth-sim/tests/multi_body.rs), der [Node/WASM-Abgleich](../tests/multi-body.test.js) und der [Chromium-Vergleich](../tests/multi-body-browser.mjs) gegen das [native Beispiel](../crates/earth-sim/examples/multi_body.rs) prüfen vier Startwerte (`0`, `2`, `7`, `42`) bitgenau. Die Einbindung in reguläre Mehrspielerpartien und die 3D-Kameraumschaltung im Browser bleiben in #489 offen.

Im Mehrkörper-Kern reserviert ein Bauauftrag die Grundfläche auf dem gewählten Himmelskörper sofort. Für bestehende Gebäude und reservierte Flächen nutzt der Auftrag dieselbe Abstandsprüfung wie die freie Platzierung. Der Abstand von 25 cm gilt zwischen Fundamenten. Bäume und Mineralvorkommen behalten ihren bisherigen Platzbedarf ([#530](https://github.com/flathack/Dawn-to-Orbit/issues/530)). Eine zweite, überlappende Baustelle wird vor dem Abzug der Rohstoffe abgelehnt. Ein anderer Auftrag für den Bauarbeiter gibt den Platz frei. Die Reservierung bleibt beim Speichern und Laden erhalten. Auch Passagiere im Flug behalten ihre Objekt-ID. Der Import prüft die Eindeutigkeit der IDs von Objekten, Himmelskörpern und Reisen ([#525](https://github.com/flathack/Dawn-to-Orbit/issues/525)).

## Arbeitspakete und Abnahme

[Release-Anforderung #484](https://github.com/flathack/Dawn-to-Orbit/issues/484)

| Arbeit | Abnahme |
| --- | --- |
| [#485 Geometrie](https://github.com/flathack/Dawn-to-Orbit/issues/485) | Umläufe, Polübergänge, kürzeste Wege, Trennung der Himmelskörper und gleiche Ergebnisse in Rust und WASM |
| [#486 Simulation](https://github.com/flathack/Dawn-to-Orbit/issues/486) | Gelände, freie Platzierung, Wegsuche, Sicht, Wirtschaft, Kampf und KI auch über Sektorgrenzen |
| [#487 Darstellung](https://github.com/flathack/Dawn-to-Orbit/issues/487) | Drehbare Kamera, Horizont, Auswahl, Schatten und fließender Übergang von der Übersicht zur Siedlung |
| [#488 Kartenwahl](https://github.com/flathack/Dawn-to-Orbit/issues/488) | Beide Formen vor dem Start wählbar, deutsche und englische Oberfläche, Serverprüfung, Speicherstände und Replay |
| [#489 Mehrere Welten](https://github.com/flathack/Dawn-to-Orbit/issues/489) | Gleichzeitige Simulation mehrerer Planeten und Monde, Reisen, KI und vollständige Partien mit Sieg, Wiederbeitritt und Replay |

## Reproduzierbare Prüfung der Geometrie

```sh
cargo test --locked -p earth-sim --test globe --test surface
npm run build:kernel
node --test tests/globe.test.js
docker compose up -d --build --wait
node tests/globe-browser.mjs
node tests/planet-atlas.mjs
node tests/district.mjs
node tests/district-logging.mjs
node tests/district-crew.mjs
node tests/district-walk.mjs
SMOKE=1 node tests/district-view.mjs
GPU=1 node tests/district-view.mjs
```

Der Vergleich in `globe-browser.mjs` lädt den ausgelieferten WASM-Kern in Chromium und vergleicht 48 Routen mit dem [nativen Rust-Programm](../crates/earth-sim/examples/globe.rs). Für einen abweichenden Serverport vorher `EARTH_URL` setzen. Die Tests verwenden drei Radien, unterschiedliche Startwinkel, Vorwärts- und Rückwärtsschritte und Zielbefehle. Die Rechenfunktionen für Sinus, Kosinus und Winkel stammen auf beiden Plattformen aus derselben Rust-Bibliothek. [144 weitere Vergleichsfälle](../crates/earth-sim/examples/surface.rs) prüfen Höhen und Landwege an Polen, Sektorgrenzen und Datumsgrenze. In Chromium stimmten alle Ergebnisse mit der nativen Berechnung überein.

Bei Startwert 42 endete die 623,70 m lange direkte Strecke der abgebildeten Vorschau nach 390,96 m an der Küste. Die Rotation erreichte in 120 angeforderten Bildern 60 FPS auf Ryzen 7 7800X3D und RTX 5070 Ti mit Chromium/Vulkan, Browserfenster 1.440 × 900 und Zeichenfläche 1.072 × 882. Die Messung gilt ausschließlich für die Vorschau. Mit `GPU=1 node tests/planet-atlas.mjs` nachmessen. Die mobile Bedienung wurde mit emuliertem Touch bei 390 × 844 geprüft.

### Angriffe auf anderen Welten (#619)

Nehmen eigene Einheiten oder Gebäude auf einer anderen Welt Schaden, zeigt das HUD für 120 Spielschritte den letzten Treffer je Welt an. Ein Klick springt zur betroffenen Stelle, auch nach dem Verlust der Einheit. Die Meldung verrät keine gegnerischen Positionen und wird nicht gespeichert.
