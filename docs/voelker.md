# Ein Volk wählen

1. Im Spiel oben links den Raumnamen anklicken. Unter **Regelwerk** bietet das Grundspiel 21 Völker und The Art of Conquest weitere 23.
2. **Mein Volk wählen** öffnen, eine Vorlage und ihre Boni prüfen und **Übernehmen** drücken.
3. Das Volk für **Computer** wählen. Für eine große Welt **Zufallskarte** und **Titanisch (1024 m)** einstellen. **Neue Partie gegen Computer** starten.
4. Im Mehrspielerbereich die Völkerwahl für die Lobby aktivieren. Jede Person wählt ihr Volk vor dem Start. Der Gastgeber verwaltet auch die Computerplätze.

[Auswahl mit aktiven Boni](bilder/figuren/auswahl.jpg) · [Spielstart auf Titanisch](bilder/figuren/titanisch.jpg) · [Sechs Varianten der Bürger im Modellvergleich](bilder/figuren/voelker.jpg)

Die historischen Namen ergänzen die bisherigen Spielvorlagen, etwa Auenbund · Ägypter und Bergstädte · Inka. Zuordnung, Farben, Schnitte und Boni sind eigene Gestaltungsentscheidungen. Die Rust-Regeln, Kosten, Vorlagen-IDs und Speicherformate bleiben gleich. Eigene Entwürfe und Partien ohne Boni sind weiterhin möglich.

## Bürger vor dem Start ansehen

Im Dialog **Volk wählen** zeigt die Vorschau drei Bürger in den Farben des gewählten Platzes. **Andere Bürger zeigen** wechselt zwischen zwei Gruppen. Die **Vorschauepoche** startet mit der eingestellten Startepoche und lässt sich zum Vergleich wechseln. Das ändert weder die Startepoche noch die Boni. Die Vorschau ist auch in der Lobby für die selbst verwalteten Plätze verfügbar. Freie Entwürfe ohne feste Vorlage behalten den Bonus-Editor.

[Deutsche Ansicht](bilder/figuren/vorschau324.jpg) · [Englische Ansicht auf schmalem Bildschirm](bilder/figuren/vorschau324mobil.jpg)

Die Standbilder entstehen lokal bei einem Wechsel der Auswahl. Der Browser nutzt die Spielmodelle und den vorhandenen WebGL-Kontext. Eine eigene Kopie des Stoffmaterials hält die Vorschau vom Kriegsnebel der laufenden Partie unabhängig. Rust ordnet beiden Ansichten dieselben Vorlagen zu. Es werden keine neuen Daten zwischen den Spielern ausgetauscht.

## Darstellung und Grenzen

Die eigene Vorlage kombiniert acht Stofffarben und sechs Schnittvarianten. In frühen Epochen unterscheiden sich Kragen, Schulterüberwurf, Gürtel und Saum. Spätere Mäntel greifen die Farben auf. Jede Vorlage nutzt dieselben sechs individuellen Varianten für Haut, Haare und Gesicht. Die Zuordnung bleibt beim Zoomen und Arbeiten erhalten. Die sechs Körperformen stehen allen Völkern offen. Für die eigenen Bürger gibt es [neun zusätzliche Gewänder](figuren.md) bei Ägyptern (III–IV), Griechen und Römern (IV–V), Nordleuten (V–VI), Mongolen (VI), Inka (VI–VII), Japanern, Koreanern und Chinesen (VII–VIII). Die übrigen 35 Vorlagen teilen sich vorerst die allgemeinen Schnitte.

Die Spielansicht bekommt nur die eigene vollständige Vorlage. Gegnerische Kontakte behalten die neutralen Figuren mit Teamfarben. So bleiben die gegnerischen Boni verborgen. Auch eigene Entwürfe und Partien ohne Vorlage verwenden die Standardmodelle.

## Prüfung

Chromium mit Vulkan auf einer RTX 5070 Ti, 1920 × 1080 Pixel, Mittelmeer 1024 m, Startwert 42, Ägypter gegen Inka. Nach 30 Bildern Aufwärmzeit ergaben 120 Bildintervalle rund 60 Bilder pro Sekunde in der Startansicht. Die Messung erfasst die Browser-Bildfolge vor einer großen Schlacht. Der Modellvergleich zeigt sechs einzelne Spielfiguren in einer separaten Testszene.

`node --test tests/wardrobe.test.js` prüft die Namen und Vorlagen gegen Rust sowie den Modellwechsel. Mit laufendem Server prüfen `node tests/solo-civ.mjs` und `node tests/civilizations.mjs` die Auswahl und das erneute Laden.

## Prüfung der Vorschau (#324)

`node tests/solo-civ.mjs` prüft alle 44 Vorlagen in der Renaissance, einen Epochenvergleich, beide Dreiergruppen und unveränderte Starteinstellungen. Der Test zählt Farbabstufungen in jedem Bilddrittel. So fällt ein Kriegsnebel auf, der beim ursprünglichen Versuch zwei der drei Bürger als einfarbige Silhouetten darstellte. Die Ansicht wurde in Chromium mit 390 × 800, 960 × 660 und 1280 × 800 Pixeln geprüft.

`node tests/civilizations.mjs` prüft zwei Clients mit Entwurf und Vorlage, den Wechsel der Vorschauepoche und das Neuladen. Bei 1280 × 800 Pixeln meldete der kurze Test nach dem Neuladen auf der RTX 5070 Ti in beiden Partien 60 FPS. Die Vorschau selbst ist ein Standbild. `node tests/person-epochs-live.mjs` prüft fremde und eigene Figuren in beiden Regelwerken.
