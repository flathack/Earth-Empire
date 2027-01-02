# Tempel, Priester und Propheten

Ab der Vorzeit können Bürger in beiden Profilen einen Tempel frei bauen. Das achteckige Gebäude mit Säulen, glasiertem Dach und Teambannern belegt einen Baukreis von 2 m. Ein ausgewählter Tempel zeigt seinen Schutzradius, eine ausgewählte Einheit ihre Reichweite. Priester tragen hellen Stoff, Propheten Violett.

![Tempel mit Schutzkreis und den ersten beiden Forschungen](bilder/tempel.jpg)

- **Priester** auswählen und einen sichtbaren Gegner in Reichweite rechts anklicken. Ein geeigneter Soldat wechselt nach drei Sekunden die Seite. Hat der Verteidiger [Bekehrungswiderstand](zivilisationen.md#allgemeine-boni) gewählt, dauert es 4,5 Sekunden. Verlust von Sicht oder Reichweite, Universitätsschutz, Tod, Bewegung, Stopp oder fehlende freie Plätze unterbrechen die Bekehrung. Der neue Besitzer braucht Platz einschließlich aller reservierten Einheiten.
- **Propheten** auswählen und ein sichtbares Gebäude oder Schiff für den Feuersturm oder einen Landpunkt für das Erdbeben anklicken. Der Feuersturm trifft Gebäude und Schiffe. Mauern, Tore und Türme bleiben verschont. Das Erdbeben trifft Gebäude und Befestigungen. **Beide Fähigkeiten können eigene und verbündete Ziele beschädigen.** Jeder fertige Tempel schützt die Umgebung unabhängig vom Besitzer. Der erste Impuls folgt nach einer Sekunde. Eine Unterbrechung davor verbraucht die reservierte Energie. Ein ausgelöstes Gebiet bleibt nach dem Tod des Propheten bestehen.

![Prophet nach dem ersten Impuls mit Reichweite, Energievorrat und Erholung](bilder/sturm.jpg)

## Feuersturm

Mit **Feuersturm** klickst du ein sichtbares Gebäude oder Schiff in Reichweite an. Der Kreis folgt dem Ziel. Freies Gelände, Baupläne, Tempel, Mauern, Tore und Türme sind ausgeschlossen. Verliert der Prophet vor dem ersten Treffer Sicht oder Reichweite, endet der Auftrag. Die reservierte Energie bleibt verbraucht. Nach dem ersten Treffer brennt das Ziel auch dann weiter, wenn der Prophet stirbt. Ein fahrendes Schiff nimmt den Brand mit.

Die erste Sekunde trifft ausschließlich das gewählte Ziel. Bei jedem weiteren Impuls kann der Brand auf ungeschützte Gebäude im Umkreis von 5 m um ein brennendes Objekt überspringen. Neue Brände übernehmen die verbleibende Zeit. Dadurch endet die Kette mit dem vierten Impuls. Schiffe können Gebäude entzünden, fangen aber nur durch direkte Zielwahl Feuer. Der Schutzkreis eines fertigen Tempels löscht den Brand. Im Kriegsnebel verraten weder die letzte bekannte Gebäudeposition noch der Partikeleffekt den aktuellen Brandzustand.

Die [Tests](../tests/calamities.test.js) prüfen eine Gebäudereihe in beiden Reihenfolgen. Die ersten vier Gebäude verlieren 24, 18, 12 und 6 TP. Das fünfte bleibt unbeschädigt. Reichweite, Übertragungszeit und Schadenswerte sind vorläufige Regeln für die neue Umsetzung. Das Handbuch bestätigt die mögliche Ausbreitung auf benachbarte Gebäude, die Patchhinweise in Abschnitt M korrigieren die Zieltypen.

![Feuersturm am Rathaus in der Flusssiedlung](bilder/steuerung/feuersturm.jpg)

Am 30.12.2026 bestätigte `node tests/temple.mjs` im Docker-Browser die Ablehnung eines freien Punkts, Abbruch mit Esc, Treffer am Rathaus und ein anschließendes Erdbeben. Die Prüfsummen von Spielstand und Replay stimmten in zwei erfolgreichen Durchläufen überein (EE nach 527 und 504, AoC nach 535 und 505 Takten). Mit dem überarbeiteten Flammeneffekt zeigten beide Browser kurzzeitig 60 FPS bei 1280 × 800 auf Ryzen 7 7800X3D, RTX 5070 Ti und Chromium 151 mit Vulkan.

### Ortungsverlust während der Auslösung

Ein Feuersturm auf ein gegnerisches Jagd-U-Boot setzt einen sichtbaren Kontakt voraus. Verliert der Spieler die Ortung, entfernt der Server beim Versand auch den Zielauftrag des eigenen Propheten aus der Ansicht. Das gilt selbst bei einer noch nicht aktualisierten Sichtmaske. Die Filterung verändert weder die Simulation noch das Replay. Dasselbe gilt für die Pest bei einem wieder verborgenen Gesandten.

Im [Test für EE und AoC](../tests/calamities.test.js) ortet ein eigenes Jagd-U-Boot der ersten Stufe das Ziel in 8 m Entfernung. Bei einer Testverschiebung auf 8,001 m enthalten weder die Einzelansicht noch die gemeinsam berechneten Spieleransichten den gegnerischen Kontakt für den Zaubernden. Der Besitzer sieht sein Schiff weiterhin. Im gesonderten Verlauf mit aufgezeichnetem Fahrbefehl endet die Auslösung vor dem ersten Treffer. Die 40 Energie bleiben verbraucht, das Ziel behält 1.000 TP. Spielstand und Replay stimmen überein. Der [Gesandtentest](../tests/emissaries.test.js) prüft in AoC die Grenze von 2 auf 2,001 m.

Diese Werte beschreiben die Projektregeln. Der Vergleich mit den Gold-Editionen in [#241](https://github.com/flathack/Dawn-to-Orbit/issues/241) bleibt offen.

## Hurrikan

Wähle auf einer Wasserkarte den Propheten, dann **Hurrikan** und eine schiffbare Stelle in Reichweite. Der Wirbel trifft ausschließlich Schiffe, auch eigene und verbündete. Jeder fertige Tempel schützt Schiffe in seinem Umkreis.

Mit **Hurrikan lenken** wählst du einen neuen Zielpunkt auf dem Wasser. Der Wirbel folgt einer geraden Strecke und hält am Ziel. Inseln und die Furt sperren die Strecke. Kursänderungen kosten keine weitere Energie. Du kannst sie bis zum letzten Impuls wiederholen, solange der Prophet lebt. Die Gegenseite sieht den Wirbel nur im Sichtbereich und erhält weder den Zielpunkt noch die Kennung des Propheten.

![Aktiver Hurrikan am Fluss mit Kurswahl](bilder/steuerung/hurrikan.jpg)

## Vulkan

Wähle einen Propheten mit voller Energie, dann **Vulkan** und einen Punkt auf Land oder Wasser. Der äußere Kreis zeigt, wie weit die Einschläge reichen können. Ein Feuerball beschädigt nur Ziele im Umkreis seines Aufpralls. Einheiten können ausweichen. Eigene und verbündete Einheiten, Schiffe und Gebäude sind ebenfalls gefährdet. Der Tempelschutz gilt bei jedem Einschlag am aktuellen Ort des Ziels.

| EE auf Land | AoC im Fluss |
| --- | --- |
| ![Vulkan am Ufer](bilder/steuerung/vulkan.jpg) | ![Vulkan im Wasser](bilder/steuerung/volcano.jpg) |

Das Handbuch S. 132–134 beschreibt Gelände, Feuerbälle, Schaden für beide Seiten und Tempelschutz. Für die freien Partien ab Version 5 gelten vorläufig 100 Energie, acht Feuerbälle in fester Reihenfolge, 7 m Gesamtradius, 2 m Einschlagradius und 24 Schaden je Treffer. Nach einer Sekunde entsteht der Krater. Von Sekunde zwei bis neun trifft jede Sekunde ein Feuerball. Der Krater verschwindet mit dem letzten Treffer und verändert keine Wege. Die Werte, das Einschlagmuster, die betroffenen Zieltypen und die Dauer sind noch mit beiden Originalprofilen abzugleichen.

`node tests/temple.mjs --volcano` prüfte am 30.12.2026 auf dem Docker-Server die deutsche und englische Steuerung. Die Replay-Prüfsummen stimmten bei EE nach 496 und bei AoC nach 495 Takten mit dem jeweiligen Spielstand überein. Beide Browser zeigten bei der Aufnahme 60 FPS (1280 × 800, Chromium 151, Vulkan, RTX 5070 Ti, Ryzen 7 7800X3D). Das sind Momentaufnahmen. [Der 3D-Test](../tests/volcano.test.js) prüft alle acht Aufprallpositionen beim Zurückspringen am Kartenrand.

## Malaria und Pest

Für **Malaria** klickst du auf einen Landpunkt. Betroffene Truppen tragen einen gelben Ring. Sie verlieren Lebenspunkte, behalten aber mindestens einen. Für **Pest** klickst du direkt auf eine sichtbare Landtruppe. Verschwindet sie während der Auslösung aus der Sicht oder verlässt sie die Reichweite, endet der Auftrag. Die reservierte Energie bleibt verbraucht. Ein violetter Ring kennzeichnet die Pest. Sie kann auf benachbarte Truppen übergehen und tödlich enden.

Beide Effekte folgen ihren Trägern. Die Auswahl zeigt den Namen und die verbleibende Zeit. Eigene und verbündete Truppen können ebenfalls betroffen sein. Einheiten mit einem der beiden Effekte können kein Transportboot betreten. Tempel schützen vor der Wirkung und der Weitergabe. Im Schutzkreis läuft die Restzeit weiter. Ein Hospital heilt nach dem Schadensimpuls, entfernt den Effekt aber nicht.

| Vorläufige Spielwerte | Malaria | Pest |
| --- | --- | --- |
| Energie | 50 | 75 |
| Ziel | Gruppe im Umkreis von 4 m | Eine sichtbare Landtruppe |
| Dauer | 8 s | bis zu 20 s |
| Schaden pro Sekunde | 6 TP | 5 % der maximalen TP, aufgerundet |
| Weitergabe | keine | einmal je Träger nach 2 s im Umkreis von 2 m |

Die Pest ersetzt Malaria. Eine laufende Pest lässt sich nicht durch erneutes Auslösen verlängern. Das Handbuch beschreibt die Zielarten, den Ausschluss von Cybers, die unterschiedliche tödliche Wirkung, Tempelschutz und das Transportverbot. Die Zahlenwerte, der Umgang mit mehreren Effekten und die Heilungsreihenfolge sind eigene Testregeln bis zum Vergleich unter [#241](https://github.com/flathack/Dawn-to-Orbit/issues/241). Die Cyber-Ausnahme ist mit einer markierten Testeinheit geprüft. Die vollständige Einbindung der Cyber-Einheiten und die Besetzung von Festungen stehen aus.

| Malaria in EE | Pest in AoC |
| --- | --- |
| ![Gruppeneffekt mit Restzeit](bilder/steuerung/malaria.jpg) | ![Weitergabe der Pest an eine Nachbareinheit](bilder/steuerung/plague.jpg) |

Am 30.12.2026 bestätigte `node tests/temple.mjs --status` im Docker-Browser drei markierte Einheiten bei Malaria in EE und den Übergang der Pest von einer auf zwei Einheiten in AoC. Die Prüfsummen von Spielstand und Replay stimmten in zwei Durchläufen überein (EE nach 517 und 524, AoC nach 657 und 663 Takten). Bei den zweiten Aufnahmen zeigten beide Browser kurzzeitig 60 FPS bei 1280 × 800 mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D.

## Tempelschutz bei der Zielwahl

Sobald du eine Katastrophe auswählst, markieren dünne grüne Kreise den bekannten Schutz fertiger Tempel. Der Mittelpunkt des Ziels muss außerhalb dieser Kreise liegen. Ein Klick in einen geschützten Bereich lässt die Zielwahl offen. Du behältst die Energie und kannst direkt auf eine freie Stelle wechseln.

| Geschützter Mittelpunkt | Zulässiger Mittelpunkt |
| --- | --- |
| ![Abgelehntes Erdbeben unter Tempelschutz](bilder/steuerung/tempelschutz.jpg) | ![Gültiges Ziel nach dem Wechsel](bilder/steuerung/tempelziel.jpg) |

Der eigene Kreis berücksichtigt die Forschung **Zuflucht**. Bei sichtbaren fremden Tempeln gilt in der Vorschau nur der Grundradius von 8 m. Ein früher gesehenes Gebäude im Kriegsnebel verrät keinen aktuellen Schutz. Die Regeln gelten für alle sechs Anrufungen in freien Partien ab Version 8. Das Lenken eines bereits aktiven Hurrikans bleibt möglich.

Nach der Wirkzeit von einer Sekunde prüft der Server den Mittelpunkt erneut mit allen tatsächlich bestehenden Schutzkreisen. Liegt er inzwischen oder wegen eines verdeckten Tempels im Schutzbereich, bleibt die Wirkung aus. Energie und Erholungszeit bleiben verbraucht. Ein gültiger Mittelpunkt kann einen Teil des Schutzkreises überdecken. Jedes Objekt im Kreis ist weiterhin geschützt.

Am 30.12.2026 bestätigte `node tests/temple.mjs` im Docker-Browser die Ablehnung im eigenen Schutzkreis, unveränderte Energie und den Wechsel auf ein gültiges Ziel. Die Aufnahmen zeigen 60 FPS in EE und 59 FPS in AoC beim abgelehnten Ziel, jeweils bei 1280 × 800 auf Ryzen 7 7800X3D, RTX 5070 Ti und Chromium 151 mit Vulkan. Das sind Momentaufnahmen. Die Replays stimmten nach 518 bzw. 520 Takten mit den Spielständen überein. Auch acht weitere Partien einschließlich der Optionen `--hurricane`, `--volcano` und `--status` ergaben identische Prüfsummen.

Das Handbuch beschreibt den Hinweis bei der Zielwahl nahe einem Tempel. Der Umgang mit verdeckten Tempeln, fremder Forschung und Kosten beim Abbruch ist eine eigene Entscheidung bis zum Originalvergleich unter #241.

## Ziele und Wartezeit

Der goldene Kreis um einen ausgewählten Propheten zeigt die Reichweite bis zum Mittelpunkt des Ziels. Wähle **Feuersturm**, **Erdbeben**, **Hurrikan**, **Vulkan**, **Malaria** oder **Pest**. Der zweite Kreis folgt dem Mauszeiger und zeigt den Wirkungsradius. Türkis bedeutet, dass der Mittelpunkt erreichbar ist. Orange markiert ein ungültiges Ziel. Die Farbe berücksichtigt Entfernung, Kartengrenze, bekannte Schutzkreise und je nach Fähigkeit die Land- oder Wasserfläche. Sie verrät keine verdeckten Einheiten oder Schutzgebiete. Ein ungültiger Klick lässt die Zielwahl offen. Mit **Esc** kannst du sie vor dem Auslösen ohne Energieverlust abbrechen.

Die Schaltfläche zeigt die verbleibenden Sekunden beim aktuellen Spieltempo. Die Befehlshilfe nennt zusätzlich die fehlende Energie. Auf [Touchgeräten](bilder/steuerung/prophet-touch.jpg) siehst du beide Werte ohne Mauszeiger. Erholung und Regeneration laufen gleichzeitig. Der Rust-Kern berücksichtigt den nächsten vollen Sekundenwechsel der Partie sowie die aktuelle Forschungsstufe. Bei einer neuen Forschung oder einem anderen Auftrag aktualisiert sich die Prognose. Der Server prüft beim Auslösen Reichweite, Erholung und Energie erneut.

![Erdbeben vor der Auslösung mit Reichweite und Wirkungsradius](bilder/steuerung/erdbeben.jpg)

![Restzeit bis zum nächsten Feuersturm und fehlende Energie nach dem Erdbeben](bilder/steuerung/energie.jpg)

## Stand der Spielregeln

Die lokalen Tabellen beider Profile bestätigen die Bauwerte und die Ausbildung im Tempel. Ein Simulationstakt entspricht bei diesen Aufträgen 500 Rohzeiteinheiten. Die [Rust-Preise](../crates/earth-sim/src/faith.rs) der 28 gemeinsamen Forschungsstufen verwenden Nahrung und Gold. Jede Stufe benötigt 30 Takte. Für die Steigerungen von TP, Tempo und Reichweite der Einheiten sowie das [kontrollierte Gefecht](faehigkeiten.md) fehlen Vergleichspartien.

| Auftrag | Kosten | Takte | Grund-TP |
|---|---|---:|---:|
| Tempel | 225 Holz, 50 Stein | 200 | 1.000 |
| Priester | 50 Nahrung, 125 Gold | 90 | 100 |
| Prophet | 200 Nahrung, 200 Gold | 100 | 150 |

| Wirkung | Epochen | Startwert und Änderung |
|---|---|---|
| Propheten-TP | I, V, VIII, XV (AoC) | 150, je +15 |
| Prophetentempo | I, IV, VII | 3 m/s, je +0,2 m/s |
| Aktionsradius | II, V, VII | 16 m, je +2 m |
| Tempelschutz | II, IV, VI, IX | 8 m, je +1 m |
| Priester-TP | II, VI, IX, XII, XV (AoC) | 100, je +10 |
| Priestertempo | III, VI, X, XIII | 3,2 m/s, je +0,2 m/s |
| Bekehrungsreichweite | III, V, VIII, XI | 8 m, je +1 m |
| Priester als Ziel | VII | Unabhängige Freigabe |
| Gebäude als Ziel | VIII | Unabhängige Freigabe |
| Erholung des Priesters | XIV | 6 auf 4 Sekunden |

Alle Stufen aus früheren Epochen gelten bei spätem Start. Aktuelle und neue Einheiten verwenden die gleichen Verbesserungen. Bei geänderten maximalen TP bleibt die Lebensfraktion aufgerundet erhalten. Propheten regenerieren alle zehn Takte zwei Energie bis 100. Mit Standhaftigkeit 4 steigt die Rate auf drei. Eine Universität der Zielseite schützt vor Bekehrung. Die Gebäudefreigabe gilt im Szenario für fertige Kasernen, Bogenschießplätze, Wohnhäuser, Universitäten, Hospitäler und Tempel. Laufende Aufträge und Sammelpunkte des alten Besitzers werden entfernt. Zentren, Baustellen, Wirtschaftsgebäude und Schiffe bleiben ausgenommen. Priester und Propheten können derzeit keine Transportboote nutzen.

[Der Rust-Kern](../crates/earth-sim/src/faith.rs) prüft Stufen, Berechtigungen, Reichweiten, Erholung, Energie und Schadensimpulse. Der Host löst Bekehrungen in stabiler Einheitenreihenfolge nach Bewegung und Produktion auf. Neue freie Partien beider Profile tragen `faith: 8`. Version 7 prüft den Tempelschutz erst beim Treffer. Version 6 behält die freie Punktwahl für den Feuersturm ohne Ausbreitung. Version 5 behält die vier bisherigen Fähigkeiten ohne Malaria und Pest. Version 4 behält den Hurrikan ohne Vulkan. Version 3 behält Feuersturm und Erdbeben ohne Hurrikan. Szenarien und frühere Spielstände mit Version 1 oder 2 behalten die bisherigen Flächentreffer gegen Gegner und den Schutz durch eigene Tempel. Bestehende Spiele ohne das Feld behalten ihren bisherigen Forschungsstand. Der Server prüft Ziele gegen die Sicht und gibt Energie, Aufträge und Abklingzeit nur an den Besitzer aus.

## Messreihe für sechs Fähigkeiten

Nach `npm run build:kernel` führt `node --test --test-name-pattern="live " tests/calamities.test.js` 18 kontrollierte Versuche aus. Die Messreihe verwendet den Serverbefehl und die laufende Simulation. Sie prüft Energie in jedem Takt, die letzte Wirkung, die Radiusgrenze und einen geschützten Zielpunkt. In Epoche I regenerieren EE und AoC je 2 Energie pro Sekunde, in AoC XV mit Standhaftigkeit IV sind es 3. Die Zeiten gelten bei einfacher Geschwindigkeit für einen Auftrag mit 100 Energie zur vollen Spielsekunde.

| Fähigkeit | Kosten | Geprüfter Radius | Erster bis letzter Schaden | Wieder voll in EE und AoC I | Wieder voll in AoC XV |
| --- | ---: | --- | --- | ---: | ---: |
| Feuersturm | 40 | 5 m zum Nachbargebäude | 1–4 s | 20 s | 14 s |
| Erdbeben | 70 | 7 m | 1–3 s | 35 s | 24 s |
| Hurrikan | 80 | 3 m | 1–10 s | 40 s | 27 s |
| Vulkan | 100 | 2 m je Einschlag | 2–9 s | 50 s | 34 s |
| Malaria | 50 | 4 m | 2–9 s | 25 s | 17 s |
| Pest | 75 | 2 m zur Weitergabe | 2–21 s | 38 s | 25 s |

Die Pestzeit gilt für das erste Ziel mit 100 TP. Die Zeiten beim Vulkan beziehen sich auf verschiedene Einschlagstellen. Die Werte beschreiben den aktuellen Rust-Stand. Der [Meteorsturm](weltraum.md) gehört zum separaten Weltraummodell (#83).

## Katastrophen im Gefecht

Die [Messreihe](../tests/calamities.test.js) läuft nach `npm run build:kernel` mit `node --test tests/calamities.test.js`. Sie misst das eigene Spiel über normale Aufträge, prüft die Änderung der Lebenspunkte in jedem Takt und vergleicht den geladenen Zustand und das Replay mit dem ununterbrochenen Lauf. Die folgende Tabelle gilt bei einfacher Geschwindigkeit für EE und AoC ab Version 3.

| Fähigkeit | Energie | Radius | Impulse ab Auftrag | Schaden je Impuls | Summe |
|---|---:|---:|---|---:|---:|
| Feuersturm | 40 | 5 m | 1, 2, 3 und 4 s | 6 | 24 |
| Erdbeben | 70 | 7 m | 1, 2 und 3 s | 12 | 36 |
| Hurrikan ab Version 4 | 80 | 3 m | jede Sekunde von 1 bis 10 s | 8 | 80 |

Beim Hurrikan sind Kosten, Radius, Impulse, Schaden und Geschwindigkeit (3 m/s) vorläufige Testwerte. Der Vergleich mit beiden Originalprofilen steht aus. Der maximale Schaden gilt für ein durchgehend ungeschütztes Schiff innerhalb des beweglichen Radius.

Die Erholung dauert einschließlich Auslösung vier Sekunden. Die Regeneration läuft parallel alle zehn Takte bis zum Maximum von 100. Bei Auftrag auf der vollen Spielsekunde dauert das vollständige Nachladen nach einem Feuersturm 20 s und nach einem Erdbeben 35 s. Mit Standhaftigkeit IV in AoC dauert es 14 bzw. 24 s.

| Start in | Reichweite | Tempelschutz | Energie pro Sekunde |
|---|---:|---:|---:|
| I | 16 m | 8 m | 2 |
| III | 18 m | 9 m | 2 |
| V | 18 m | 10 m | 2 |
| VII | 20 m | 11 m | 2 |
| X sowie XIV in EE | 22 m | 12 m | 2 |
| XV in AoC nach Kauf von Standhaftigkeit IV | 22 m | 12 m | 3 |

Die 24 Kombinationen für den früheren Flächenbrand (Version 6) und das Erdbeben prüfen jeweils den exakten Rand und einen Millimeter darüber, sowohl für das Ziel als auch für Treffer und Schutz. Vier weitere Tests prüfen unter anderem Wasser, ältere Regeln, eigene und verbündete Bauwerke sowie unfertige Tempel. Die Reichweite einer Forschungsstufe gilt bei einem Start in ihrer Epoche erst nach dem Kauf.

Das Grundspielhandbuch S. 132–134 beschreibt Ziele, Schaden an beiden Seiten und Schutzgebiete. Die lokale Patchbeschreibung Abschnitt M nimmt Mauern und Türme ausdrücklich vom Feuersturm aus. Tore zählen in Flusswacht zu den Befestigungen. Die Schutzprüfung erfolgt für jedes getroffene Objekt und jeden Impuls. Reichweiten, Kosten, Regeneration und Zeiten sind Messwerte der eigenen Simulation und müssen im Original überprüft werden.

`node tools/check-calamities.mjs` vergleicht lokal die privaten Tabellen Katastrophen und Techniklinks. Alle 23 Grunddatensätze stimmen zwischen EE und AoC überein. Sechs Prophetenaktionen sind gemeinsam, die siebte in AoC ist laut Erweiterungshandbuch S. 14 der Meteorsturm gegen Raumschiffe in Epoche XV. Die unbenannten Felder F140 und F220 sind bei den mutmaßlichen Einträgen für Feuer und Erdbeben verschieden. Ihre Einheiten und Bedeutung sind ungeklärt. Weitere Fähigkeiten und der Referenzvergleich stehen in [#241](https://github.com/flathack/Dawn-to-Orbit/issues/241).

Am 30.12.2026 prüfte `node tests/temple.mjs --hurricane` in Docker die Ablehnung von Land, die Wasserwahl, eine Kursänderung und das Ende des Wirbels. Die Prüfsummen der Replays entsprachen den Spielständen bei Takt 510 (EE, Deutsch) und 509 (AoC, Englisch). Beide parallelen Browser zeigten während des Wirbels kurzzeitig 60 FPS bei 1280 × 800 mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D.

Am 30.12.2026 bestätigte `node tests/temple.mjs` in Docker die deutsche und englische Bedienung einschließlich Zielvorschau und Warnhinweis. EE und AoC erreichten in den gespeicherten Zuständen und Replays identische Prüfsummen nach 527 bzw. 529 Schritten. Bei 1280 × 800 mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D zeigte der Spielzähler während des Bebens 58 bzw. 57 FPS. Beide Tests liefen parallel. Das sind Momentaufnahmen.

## Reproduktion

- [faith/effects.rs](../crates/earth-sim/src/faith/effects.rs) führt Statusuhren und Pestausbreitung (`advance_statuses`), Gebäudebrände mit Schnappschuss-Ausbreitung (`advance_fires`) sowie fällige Katastrophenimpulse einschließlich Vulkaneinschlägen und Tempelschutz (`advance_disasters`) direkt im Rust-Kern aus.
- Der [Speichertest](../tests/faith-memory.test.js) erzwingt beim ersten Statuseffekt eine Vergrößerung des WASM-Speichers. JavaScript legt die Ansichten für Tempel, Einheiten und Katastrophen erst nach der Reservierung an. Der Test prüft auch den Folgetakt mit wiederverwendetem Speicher.
- `npm run build:kernel` und `node --test tests/faith.test.js` prüfen alle 58 Käufe über beide Profile jeweils mit Laden kurz vor Abschluss und Replay. Weitere Fälle decken beide unabhängigen Freigaben, laufende Aufträge, Unterbrechungen, Schutz und Spätstarts ab.
- `cargo build --locked -p earth-server --bin earth-web` und `EARTH_TEST_WEB="$PWD/target/debug/earth-web" node --test tests/ward-restart.mjs` prüfen das Speichern und Wiederaufnehmen einer laufenden Forschung samt Replay nach einem Prozessneustart.
- Nach `docker compose up --wait --build -d` prüft `GPU=1 node tests/temple.mjs` die Bedienung auf Deutsch und Englisch. Am 29.12.2026 bestätigten beide Profile die Ausbildung, den Anstieg von 150 auf 165 TP, die erneute Verbindung, das Abweisen eines zu weit entfernten Ziels, Esc, Sturm und das anschließende Erdbeben. Auf Linux mit Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151 und Vulkan zeigte der Spielzähler bei 1280 × 800 während des Erdbebens 27 FPS in EE und 54 FPS in AoC. Das sind Momentaufnahmen. Die zusätzlich protokollierten Browser-Bildcallbacks messen die Taktung des Browsers.
- Der Rust-Test `invocation_wait_matches_tick_by_tick_regeneration` vergleicht 36.360 Kombinationen aus Energie, Regeneration, Zeitpunkt, Erholungsdauer und Fähigkeit mit der schrittweisen Simulation. In beiden Profilen prüft `tests/faith.test.js` zusätzlich den tatsächlichen Serverbefehl in jedem Takt bis zur Freigabe.
- `GPU=1 node tests/conversion.mjs` führt pro Profil zwei getrennte Browserplätze über den Docker-Server zusammen. Ein Späher hält die Sicht nach der Bekehrung. Beide Clients meldeten den Besitzerwechsel in EE in Takt 336 und in AoC in Takt 337. Der Soldat behielt seine 85 TP. Die Prüfung vergleicht den Wechsel auf beiden Clients mit dem erwarteten Abschlusstakt und kontrolliert Kennung, Besitzer, Lebenspunkte und private Befehle.
- `node tools/check-progression.mjs --local` und `node tools/check-research.mjs` prüfen mit privaten Exporten 28 gemeinsame Stufen, 18 direkte Freischaltungen, vier Schutzradien, Preise, Zeiten, Bau und Ausbildung. Die Freigaben zur Bekehrung von Priestern und Gebäuden sind voneinander unabhängig.

## Erweiterung und offene Abweichungen

In AoC ist die Tempelforschung ab Version 2 erweitert. Epoche XV ergänzt zwei Stufen mit jeweils 30 Takten. Die lokalen Tabellen bestätigen Kosten, Dauer, Vorgänger und Wirkungsziele. Der Prüfer zählt in AoC 30 Stufen und 20 direkte Freischaltungen. EE und ältere AoC-Spielstände mit Version 1 behalten 28 Tempelstufen. Auch in Warteschlangen und Wiederholungen sind die beiden Erweiterungen dort unzulässig.

| Vorgänger | Forschung | Gold | Vorläufige Wirkung |
| --- | --- | ---: | --- |
| Priester-TP IV | Priester-TP V (außer [Gesandte](voelker.md#gesandte)) | 125 | 140 → 150 TP |
| Propheten-TP III | Propheten-TP IV | 100 | 195 → 210 TP, 3 statt 2 Energie pro Sekunde |

Verletzte behalten ihren relativen Gesundheitszustand. Neue Einheiten übernehmen die maximale Gesundheit. Die TP setzen die bisherigen Schritte fort. Der zusätzliche Aufladungswert wird einmal pro zehn Takte angewendet. Kontrollierte Vergleichspartien zur Berechnung und zum Zeitintervall sowie die Integration der Priestertürme bleiben unter [#162](https://github.com/flathack/Dawn-to-Orbit/issues/162) offen.

`GPU=1 node tests/space-temple.mjs` prüft beide Käufe und die Wiederverbindung auf Deutsch und Englisch gegen Docker. `tests/ward-restart.mjs` unterbricht jeden Auftrag mit einem Serverneustart.

### Restzeit während Standhaftigkeit IV

In AoC XV berücksichtigt die Anzeige für den ausgewählten Propheten bereits eine laufende Forschung von Standhaftigkeit IV. Bei gleichzeitigem Abschluss und Energieimpuls gelten schon drei Energiepunkte. Vorherige Forschungsaufträge im selben Tempel zählen zur Wartezeit. Steht eine Ausbildung davor, kann ein blockierter Ausgang sie verzögern. In diesem Fall rechnet die Anzeige bis zum Ende der Ausbildung mit der bisherigen Rate. Bei Abbruch oder Verlust des Tempels wird die Prognose mit dem nächsten Spielzustand aktualisiert. Die Simulation und die gespeicherten Regeln bleiben unverändert.

Der [kontrollierte Durchlauf](../tests/faith.test.js) beginnt auf einem vollen Sekundentakt in Epoche XV. Ein Priester mit 71 von 140 TP und ein Prophet mit 98 von 195 TP erhalten nacheinander Fasten V und Standhaftigkeit IV. Nach 60 Takten haben sie 77 von 150 und 106 von 210 TP. Der Prophet beginnt mit leerem Vorrat und hat nach fünf Impulsen zu zwei und einem zu drei Punkten 13 Energie. Die Anzeige stimmt über alle 350 Takte bis zur vollständigen Aufladung. Der Spielstand unmittelbar vor dem zweiten Abschluss und das Replay ergeben die gleichen Prüfsummen wie der fortlaufende Versuch.

Nach `npm run build:kernel` mit `node --test tests/faith.test.js` wiederholen. Der [Browsertest](../tests/fortitude.mjs) löst in einer eigenen Partie den Vulkan aus und prüft auf Deutsch und Englisch die Restzeit mit und ohne laufende Forschung. Mit dem Spielserver auf Port 8080 über `GPU=1 node tests/fortitude.mjs` starten. Diese Vergleichswerte gelten für die Projektregeln. Die Originalmessung bleibt offen.
