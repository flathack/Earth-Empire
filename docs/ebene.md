# Ebene

[Partie mit Startwert 42 öffnen](http://127.0.0.1:8080/?room=Ebene42&mapType=plains&seed=42) oder im Raumdialog einen neuen Namen und **Ebene** wählen. Das Feld **Startwert** akzeptiert ganze Zahlen von 0 bis 4294967295. Ein leeres Feld erzeugt beim Absenden einen Zufallswert. Für einen zweiten Versuch mit derselben Landschaft einen neuen Raum mit gleicher Platzzahl und gleichem Startwert anlegen. Ein bestehender Raum behält die Einstellungen seines Gründers.

![Raumdialog für eine Ebene mit Startwert 42](bilder/ebene/setup.jpg)

## Was die Karte verändert

Das Handbuch des Grundspiels beschreibt im Abschnitt „Map Type“ auf Seite 28 flache Hügel ohne Wasser und die Suche nach Ressourcen. Die Ebene verzichtet deshalb auf Furten, Brücken und Ufer. Bürger können in der Kartenmitte bauen, Formationen können die gesamte Breite zum Marschieren nutzen. Die leichten Höhenunterschiede beeinflussen Darstellung und Mausklicks. Die Simulation rechnet weiterhin in der Ebene.

![Start im deutschen Browser mit aktiviertem Geländeüberblick](bilder/ebene/town.jpg)

Die Startkamera blickt für jeden Platz von innen auf die Bürger. Der eigene Wald liegt hinter dem Stadtzentrum. Mit Q und E lässt sich die Kamera drehen. Bei einem Verbindungsabbruch bleibt die gewählte Blickrichtung im offenen Tab erhalten.

![Gegenüberliegender Platz im englischen Browser](bilder/ebene/guest.jpg)

Die erste eigene Verteilung nutzt das vorhandene Spielfeld von 100 × 100 Spieleinheiten. Zwei bis acht Plätze verteilen sich in gleichmäßigen Winkeln um den Mittelpunkt. Jeder Platz erhält zwölf Bäume, einen Beerenstrauch und je ein Stein-, Eisen- und Goldvorkommen in derselben relativen Anordnung. Weitere Vorräte stehen im Landesinneren. Ab sieben Plätzen verkleinern sich die Baumgruppen im Zentrum, damit die Stämme getrennt bleiben. Diese Abstände und Mengen sind eigene Szenariowerte. Der Vergleich mit Verteilungen aus Referenzpartien und die sechs Kartengrößen stehen aus.

## Reproduzierbarkeit

Der Server berechnet das Layout mit Generatorversion 1 in [`earth-sim`](../crates/earth-sim/src/plains.rs). Die Simulation rundet Positionen auf Tausendstel. Spielstand und Replay enthalten den Startwert in `settings.seed` und die Version sowie den letzten Zustand in `mapGenerator`. Beim Laden wird der Generator mit der gespeicherten Platzzahl und dem Startwert erneut geprüft. Die Grafik verwendet einen separaten Zufallsstrom. Alte Flusspartien behalten ihre Kartenfelder und Bewegungsversion. Ab Bewegungsversion 5 kann eine Einheit einen besetzten Zwischenpunkt an einer Hausecke umgehen.

- `npm test` prüft unter anderem die Startflächen für zwei bis acht Plätze, beschädigte Generatorzustände, den Serverneustart mit Startwert 0 und vollständige KI-Partien für EE und AoC mit Laden bei Schritt 500 und Replay bis zum Sieg.
- `node tests/plains.mjs` prüft am laufenden Docker-Server mit Vulkan-Chromium die deutsche Lobby, den englischen Gast, Minikarte, Neuverbindung, Aufgabe und Wiedergabe sowie Einzelspieler und Rückkehr zur Flusskarte. Die PNG-Aufnahmen landen unter `build/plains`. Für eine eigene Chromium-Installation kann `CHROMIUM_PATH` gesetzt werden.

![Nahansicht der Gebäude und Einheiten](bilder/ebene/near.jpg)

Die Aufnahmen zeigen den aktuellen Browserstand bei 1280 × 800. In der Nahansicht fallen die gleichförmige Kleidung und die steifen Körperhaltungen auf. Dichte Baumkronen verdecken je nach Kamerawinkel das Gebäude. Der angestrebte fotorealistische Qualitätsstandard bleibt offen.
