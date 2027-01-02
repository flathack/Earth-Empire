# Steuerung im Browser

Das Tastatursymbol oben links öffnet die [Steuerung](bilder/steuerung/de-controls.jpg). Hier lassen sich 23 Tasten und die Größe der Spielanzeige ändern. Die Wahl einer bereits belegten Taste tauscht die beiden Zuordnungen. **Speichern** übernimmt die Änderung für diesen Browser, auch nach einem Neuladen und Sprachwechsel. **Standardbelegung** stellt vor dem Speichern die Vorgaben wieder her. **Abbrechen** verwirft den Entwurf.

Unter [Ton und Untertitel](ton.md) lassen sich Musik, Umgebung, Effekte, Bedienung und Sprachmeldungen getrennt einstellen.

![Stadtzentrum mit Auswahl links, Befehlen und Vorräten unten sowie Minikarte rechts](bilder/steuerung/spielansicht.jpg)

Oben rechts wechselt ein Klick auf die Spielzeit zwischen Zeit mit Spieltempo und der [Bildrate](bilder/steuerung/bildrate.jpg). Der Zähler misst pro Sekunde die tatsächlich gezeichneten 3D-Bilder. F11 bleibt für den Vollbildmodus des Browsers frei. Die Aufnahme zeigt 30 FPS bei 1280 × 720 in Chromium 151 mit Vulkan auf einem Ryzen 7 7800X3D mit RTX 5070 Ti. Das ist eine Momentaufnahme beim Spielstart.

## Lobby, Kampagnen und Editor

Oben links öffnet der Raumname die [Lobby](bilder/steuerung/menue-lobby.jpg), sobald die Partie bereit ist. Links stehen die Karten- und Spielregeln. Rechts wählst du dein Volk und startest gegen den Computer oder trittst einem Raum bei. [Auf schmalen Bildschirmen](bilder/steuerung/menue-kompakt.jpg) stehen die Spielmodi unter den Regeln. Zum gemeinsamen Spielen denselben Raumnamen in getrennten Browserprofilen verwenden.

Über **Oberfläche** änderst du die Größe direkt in der Lobby, bei den [Kampagnen](bilder/steuerung/menue-campaigns.jpg) und im [Szenarioeditor](bilder/steuerung/menue-editor.jpg). Zur Wahl stehen 85, 100, 115 und 125 %. Die Auswahl wird sofort in diesem Browserprofil gespeichert und gilt auch für die Spielanzeige. Ein Wechsel der Größe erhält eigene Tastenbelegungen und laufende Eingaben. Im Steuerungsdialog gilt weiterhin **Speichern**.

Mit laufendem Docker-Server und gesetzter `EARTH_URL` prüft `node tests/menu-scale.mjs` alle drei Ansichten in Deutsch und Englisch bei sechs Fenstergrößen von 390 × 844 bis 2560 × 1440. Der Test wechselt die Größe, prüft überlaufende Bedienelemente und kehrt mit eigener Tastenbelegung ins Spiel zurück. Aufnahmen liegen in `build/menus`. Die verlinkten Full-HD-Bilder entstanden bei 115 % in Chromium auf einer RTX 5070 Ti. Die Bildrate der Spielszene wird getrennt gemessen.

## Bürger ausbilden

Wähle mit der Leertaste das Stadtzentrum aus und drücke **V** einmal pro Bürger. Im Hinweis der Schaltfläche steht die aktuell belegte Taste neben der Ausbildungsdauer. Wenn die Schaltfläche gesperrt ist, führt auch die Taste keinen Auftrag aus. Wer **V** schon anderweitig verwendet, behält die bisherige Belegung. Das Spiel weist der Ausbildung dann eine freie Taste zu.

## Einheiten und Gruppen

- **Untätig** unter der Minikarte wählt den nächsten eigenen Bürger ohne Auftrag und zentriert ihn. Umschalt + Klick fügt ihn zur eigenen Auswahl hinzu. Der Rust-Kern wechselt in der Reihenfolge der Einheiten-IDs und beginnt nach der letzten wieder vorn. Ein angehaltener Träger mit Ladung kann ebenfalls einen Auftrag erhalten.

- Linksklick wählt ein Ziel, ein gezogener Rahmen eigene bewegliche Einheiten. Strg + Klick oder Strg + Rahmen erweitert die Auswahl. Doppelklick wählt eigene Einheiten desselben Typs im Bildausschnitt.
- Umschalt + Ziffer speichert die eigene Auswahl in einer von zehn Gruppen. Eine Ziffer ruft die Gruppe ab. Zweimal dieselbe Ziffer innerhalb von 400 ms zentriert die Kamera auf den noch vorhandenen Mitgliedern. Die zehn Schaltflächen unten verwenden dieselben Gruppen. Umschalt + Klick speichert, Klick ruft ab und Doppelklick zentriert. Die Gruppen gelten für die laufende Seite.
- Rechtsklick erteilt den zum Ziel passenden Auftrag, etwa Bewegung, Sammeln, Reparatur oder Angriff. Umschalt + Rechtsklick hängt Wegpunkte an. Strg + Rechtsklick auf den Boden lässt Truppen unterwegs angreifen. Rechtsziehen bestimmt die Blickrichtung am Ziel.
- Einen Strategen auswählen und **C** für den [Schlachtruf](faehigkeiten.md#schlachtruf) drücken. Ein Linksklick auf eine feindliche Landeinheit bestimmt das Ziel. Esc beendet die Zielwahl.
- Das **Auge** unter der Minikarte wechselt zwischen Automatik, durchsichtig und blickdicht. Die Automatik prüft die Sichtlinie von der Kamera zum Oberkörper jeder sichtbaren Einheit. Ein Dach oder Baum in dieser Linie wird [nur um die Figur herum durchlässig](#verdeckte-einheiten). Ein Klick trifft dann die Einheit dahinter. Ohne Einheit am Mauszeiger bleibt das Gebäude oder der Baum anwählbar. F5 bleibt im Browser zum Neuladen frei.
- Die [Flagge unter der Minikarte](teamspiel.md#signal-auf-der-minikarte) setzt per Linksklick auf Karte oder Welt einen Treffpunkt für das eigene Team. Esc bricht die Zielwahl ab.
- Auf der Minikarte springt die Kamera mit Linksklick zum Ziel. Ein Rechtsklick schickt die Auswahl dorthin oder setzt den Sammelpunkt eines Produktionsgebäudes. Die Größe der Oberfläche verändert die Zielposition nicht.
- Gebäude folgen dem freien Klickpunkt. Die Bauprüfung im Rust-Kern, die Platzierung in der Welt und das Replay verwenden weiterhin Nachkommastellen. Die Anzeige nennt benötigte Kasernen für den Epochenwechsel, Baufortschritt und die Restzeit des ersten Auftrags. Ein Balken zeigt den Fortschritt von Bau, Forschung oder Produktion.

| Standard | Aktion |
| --- | --- |
| W, A, S, D | Kamera verschieben |
| Q, E | Kamera drehen |
| Mausrad | Zoomen |
| Leertaste | Stadtzentrum oder Hauptstadt auswählen und zentrieren |
| V | Einen Bürger im ausgewählten Stadtzentrum oder in der Hauptstadt ausbilden |
| N | Nächste Epoche im Stadtzentrum oder in der Hauptstadt in Auftrag geben |
| K | Laufenden Auftrag im ausgewählten Gebäude abbrechen |
| C | Schlachtruf des Strategen vorbereiten |
| B | Dauerhafte Haltung für eigene Soldaten wählen |
| M | Formation wählen |
| P | Anhalten |
| Z | Patrouillenziel wählen |
| Alt + G | Position bewachen |
| Entf | Ausgewählte eigene Baustelle abbrechen |
| Esc | Zielwahl oder Bauvorschau abbrechen |

Die [Referenz](recherche/bewegung.md#auswahl-und-befehle) verwendet Strg + Ziffer. Diese Kombination bleibt im Browser für den Tabwechsel frei. Z führt in Flusswacht zur manuellen Zielwahl. Der Doppelklick arbeitet mit den in den Bildausschnitt projizierten Einheitenpositionen, auch wenn ein Dach einen Teil der Gruppe verdeckt. Die Zuordnung der Kamera- und Aktionstasten bietet Buchstaben, Pfeiltasten, Leertaste, Entf und Alt + G. Gruppen, Mausgesten, Esc und Chat behalten ihre festen Funktionen.

## Browserprüfung zu #79

Nach `npm ci`, `npm run build:kernel` und dem Compose-Start führen `node --test tests/controls.test.js`, `node tests/controls.mjs` und `node tests/traffic.mjs` die Eingabeprüfungen aus. Der Browsertest zeichnet die tatsächlich gesendeten Spielbefehle auf und liest die auf der Minikarte gezeichnete Kameraposition. Bei jeder Größe prüft er, dass Kamerasprung und Sammelpunkt dieselbe Zielstelle treffen. Das Protokoll enthält keine Zugangsdaten.

Mit Chromium 161, Vulkan, RTX 4090 und Ryzen 9 9900X3D wurden Deutsch und [Englisch](bilder/steuerung/en-controls.jpg) bei [1280 × 800 und 100 %](bilder/steuerung/de-1280.jpg), 1024 × 640 und 115 %, [800 × 600 und 125 %](bilder/steuerung/de-800.jpg) und [640 × 480 und 85 %](bilder/steuerung/en-640.jpg) geprüft. Keine horizontale Überbreite der geprüften Bereiche. Bei wenig Höhe scrollt die Aktionsliste vertikal. Die acht Stichproben über jeweils 30 Bildintervalle ergaben rund 60 Bilder/s. Die Bildschirmfotos unter `build/controls/` zeigen eine geänderte Belegung mit Pfeil nach oben, X, T, U und J. Nach dem Neuladen löste V keinen Auftrag mehr aus. T sendete genau einen Ausbildungsauftrag für einen Bürger. J brach ihn ab und die 50 Nahrung wurden erstattet. Die zuvor belegten Tasten K und V blieben wirkungslos. Der Test mit der Standardbelegung in `tests/ui-commands.mjs` ergänzt per V den fünften wartenden Bürger nach dem Entfernen eines Auftrags.

## Gestaltungsziel für die Spieloberfläche

[Aufgabe #166](https://github.com/flathack/Dawn-to-Orbit/issues/166) beschreibt den Umbau. Auswahl und Minikarte rahmen die Befehle und Vorräte ein. Die [Forschungsreihe und ihre Stufe](#forschung-und-warteschlange) sind am Symbol erkennbar. Für die neue Fassung gilt die Aufteilung im lokal bereitgestellten Handbuch `Manual.pdf`, Kapitel IV, gedruckte Seiten 40–50. Die Übersicht steht auf PDF-Seite 41.

| Bereich | Ziel für die laufende Partie |
| --- | --- |
| Obere Leiste | Links Spielmenü, Diplomatie, Tribute und Zivilisation. Mittig die Epoche. Rechts Zeit, Tempo, Meldungen, Chat und Missionsziel. |
| Links unten | Erhöhtes Auswahlfeld mit eigenem Porträt, Name, Trefferpunkten, Werten und Verbesserungen. Bei Gruppen und Transportern die Mitglieder oder Fracht anzeigen. |
| Mitte unten | Aktionssymbole neben der Auswahl, anschließend Bau, Ausbildung, Forschung und Epochenwechsel. Aufträge mit Anzahl, Fortschritt und Abbruch. Kurzinfo links unten mit Kosten, Voraussetzungen und Taste. |
| Unterer Streifen | Nahrung, Holz, Stein, Gold, Eisen und Bevölkerung in fester Reihenfolge. Zehn anklickbare Kontrollgruppen mit Belegung. |
| Rechts unten | Erhöhte quadratische Minikarte mit Sicht und Kameraausschnitt. Darunter untätige Bürger, Transparenz verdeckender Objekte und Signale für Verbündete. |

Die beiden Seitenfelder rahmen eine flache Mitte ein. Die Karte bleibt bis unmittelbar an die Bedienfelder sichtbar. Ein Wechsel der Auswahl darf Minikarte, Vorräte und Gruppen nicht verschieben. Einheiten hinter Bäumen oder Gebäuden bleiben nur im Rahmen der vom Server freigegebenen Sicht auswählbar. Gebäude folgen weiterhin dem freien Weltpunkt.

Für die moderne Fassung sind fein ausgearbeitete eigene Porträts, realistische Werkzeuge und Materialien, dezente Metallkanten, klare Ziffern und scharfe, skalierbare Schrift vorgesehen. Verfügbare, gesperrte, aktive und vorgemerkte Befehle unterscheiden sich auch ohne Farberkennung. Auf kleinen Bildschirmen dürfen zusätzliche Befehle umblättern. Auswahl, Vorräte und Minikarte bleiben erreichbar.

Bei der Abnahme dieselbe Spielsituation vor und nach dem Umbau aufnehmen. Bürger mit Baumenü, gemischte Gruppe, Stadtzentrum mit Warteschlange, Tempel mit Forschung und beladener Transporter decken die wichtigsten Wechsel ab. Die lokale Referenz und die eigenen Renderings nebeneinander prüfen. Nur eigene Aufnahmen veröffentlichen.

### Befehlssymbole und Zielwahl

![Elf Befehle in Farbe und mit Schloss in der kompakten Leiste](bilder/steuerung/befehle-klein.png)

Die obere Zeile zeigt die Zeichnungen vergrößert. Darunter stehen die verfügbaren und die gesperrten Befehle mit 22 Pixeln. In der [normalen Leiste](bilder/steuerung/befehle-normal.png) sind es 28 Pixel vor Anwendung der gewählten Anzeigegröße.

- **Doppelrahmen** bedeutet, dass der nächste Klick auf die Karte ein [Ziel für diesen Befehl](bilder/steuerung/befehle-ziel.jpg) wählt. Beim Flugplatz ist nur die ausgewählte Maschine markiert. Esc hebt die Zielwahl auf. Mit gedrückter Umschalttaste bleibt der Bauauftrag nach dem Platzieren aktiv.
- **Schloss rechts oben** kennzeichnet eine Sperre. Ein [Prophet](bilder/steuerung/befehle-wartezeit.jpg) zeigt zusätzlich die Wartezeit. Die Taste bleibt links unten sichtbar. Bei der Ausbildung steht die Zahl vorgemerkter Aufträge links oben.
- Die vier [Flugbefehle](bilder/steuerung/befehle-jaeger.jpg) zeigen Flugzeug, Rangabzeichen, Zielkreuz und Rückkehr zum Hangar. Die weiteren Motive stehen für Einberufung, Brandpfeile, Heilung, Malaria, Pest, Vulkan und Hurrikan.

Bei laufendem Docker-Server prüft `node tests/ability-art.mjs` die elf Felder des [Symbolbogens](../web/ability-art.svg), ihre Belegung, beide Größen und den Wechsel zum Schloss. `GPU=1 node tests/ui-commands.mjs` prüft die Zielwahl für alle sechs Prophetenfähigkeiten und mehrere frei gesetzte Kasernen. Mit `TOUCH=1` werden die Fähigkeiten angetippt. `GPU=1 node tests/airfield.mjs` prüft Sperre, Abbruch, erneute Freigabe und Patrouillenziel. Für diese Aufrufe `EARTH_URL` auf denselben Server setzen.

In Chromium 161 mit einer RTX 5070 Ti erreichten die beiden Tastaturtests bei 1280 × 800 und die Flugplatztests bei 1920 × 1080 jeweils rund 60 Bilder/s. Diese Werte gelten für die kleinen Testszenen.

### Prüfung der ersten Ausbaustufe

Die Symbole in [stock-art.svg](../web/stock-art.svg) und [hud-relief.svg](../web/hud-relief.svg) sind eigene Vektorzeichnungen. Ohne Auswahl bleibt das Stadtwappen sichtbar. [Befehle](../web/action-art.svg) und [Gebäude](../web/build-art.svg) verwenden eigene Symbolleisten. Mit Maus und Tastatur zeigt die [kompakte Bürgerleiste](bilder/steuerung/bauen.jpg) Name, Kosten oder belegte Taste links über der Auswahl an, sobald der Mauszeiger oder Tastaturfokus auf einem Symbol steht. Mit Tab und Umschalt + Tab wechselst du zwischen den Befehlen. Enter aktiviert den gewählten Befehl, Esc bricht die Bauplatzwahl ab.

Auf [Touchgeräten](bilder/steuerung/bauen-touch.jpg) bleiben die Beschriftungen direkt am Symbol. Wische in der Befehlsliste nach oben, um weitere Gebäude zu sehen. Bei der Forschung unterscheiden die sichtbaren Namen auch Befehle mit demselben Symbol. Am [Hafen](bilder/steuerung/hafen.jpg) sind Fischerboot und Transportboot getrennt gekennzeichnet.

Nach dem Docker-Start prüft `GPU=1 node tests/hud.mjs` die Anordnung, die Auswahl freier Bürger, Gruppen und die stabile Position der Anzeigen in Deutsch und Englisch bei 390 × 844, 640 × 480, 800 × 600, 1280 × 720, 1920 × 1080 und 2560 × 1440. `node tests/controls.mjs` prüft zusätzlich die vier Skalierungen aus #79, Kamerasprünge, Sammelpunkte und Ausbildungsfortschritt. Mit Chromium 151, Vulkan, Ryzen 7 7800X3D und RTX 5070 Ti ergaben die acht kurzen Messungen in der Siedlung jeweils rund 60 Bilder/s über 30 Bildintervalle. Für große Gefechte ist eine eigene Messung erforderlich.

### Verdeckte Einheiten

Bei automatischer Sicht bleiben Dach und Fassade außerhalb der verdeckten Figuren sichtbar. Der [Rust-Kern](../crates/earth-sim/src/cutaway.rs) zeichnet ovale Bereiche für die sichtbaren Einheiten in eine Tiefenmaske mit 384 × 216 Punkten. Wo sie sich überschneiden, gilt die größte Entfernung entlang der Blickrichtung. Das [WebGL-Modul](../web/occlusion.js) vergleicht die Tiefe jedes betroffenen Fragments mit vier benachbarten Maskenwerten und glättet den Übergang. Die Auswahl prüft die Tiefe am angeklickten Maskenpunkt. Der Modus „Durchsichtig“ wirkt weiterhin auf ganze Gebäude und Baumkronen.

[Flusssiedlung vor #238](bilder/steuerung/sight-before.jpg) · [Automatik nach #238](bilder/steuerung/sight-fullhd.jpg)

Die Reihenfolge der Sichtmodi folgt dem Abschnitt „Hidden Units“ im lokalen Handbuch. `node tests/occlusion.mjs` klickt bei 1280 × 720 viermal auf denselben Punkt. Die Auswahl wechselt von Bürger zu Bürger, Stadtzentrum und zurück zum Bürger. [Automatik](bilder/steuerung/sight-auto.jpg) und [blickdichte Dächer](bilder/steuerung/sight-solid.jpg) zeigen die Sicht vor dem jeweiligen Klick. `node --test tests/occlusion.test.js` prüft zusätzlich Bäume, geteilte Materialien, die Geländegrenze und das Entfernen einer Einheit aus der Sicht.

Der [Full-HD-Test](../tests/sight-fullhd.mjs) vergleicht bei 1920 × 1080 die mittlere absolute Abweichung der RGBA-Kanäle von der blickdichten Ansicht. Im Docker-Test lag sie in der Dachmitte bei 0,02 von 255 in der Automatik und bei 27,73 im manuellen Durchsichtmodus. Am Dachrand mit Bürgern betrug sie in der Automatik 10,53. Bei der Gegenprobe mit dem alten Modul aus `2e08f9d` betrug die Abweichung in der Dachmitte in beiden Modi 27,73.

`node tests/sight-fullhd.mjs` zählt zweimal fünf Sekunden lang Renderaufrufe der Flusssiedlung. Am 30.12.2026 ergaben sich in Chromium 151.0.7922.34 unter Linux mit Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D zunächst 58,6 und 58,8 Bilder/s vor dem Umbau. Nach dem Umbau lieferte das Compose-Image 44,2 und 37,6 Bilder/s. Bei wechselnder paralleler Last ergab der direkte Nachtest mit demselben Image und dem alten Sichtmodul 40,3 und 45,8, mit dem neuen Modul 44,5 und 39,6 Bilder/s. Die Messung belegt weder stabile 60 Bilder/s noch einen isolierten Leistungsunterschied der beiden Versionen.

### Porträts für Auswahl und Ausbildung

[65 Motive](../web/portraits.webp) und [drei Befestigungssymbole](../web/fort-art.svg) zeigen die 21 aktuellen Gebäude einschließlich der sechs [Weltwunder](wunder-effekte.md), beide Bootstypen, Bürger, Priester, Propheten, 39 militärische Fußtruppen und drei Bogenschützen auf Streitwagen, Pferd oder Elefant. In der [Kaserne](bilder/steuerung/kaserne.jpg) zeigt der Auftrag das Porträt der künftigen Einheit. Das gleiche Motiv erscheint nach der Auswahl links unten. Die Gesichter sind Typbilder, keine individuellen Abbilder der Figuren in der Welt.

Die [Zuordnung](../web/portraits.js) ist in beiden Sprachen und Regelversionen identisch. Sie folgt den Kennungen der Spielobjekte. Neue Typen brauchen einen eigenen Eintrag. Der Test `node --test tests/portraits.test.js` vergleicht die Liste mit beiden Katalogen.

Nach `npm ci` und dem Start der aktuellen Compose-Version erzeugt `node tools/portraits.mjs` die WebP-Datei. `ONLY=town,capital` zeichnet nur einzelne Bilder neu. Der Export nutzt Chromium mit SwiftShader und rendert die Gebäude und Boote aus den Projektmodellen. Die 42 fiktiven Personen stammen aus einem eigens mit ImageGen erstellten [Porträtbogen](../tools/art/people.png). Die Quelldatei bleibt außerhalb des Docker-Images. Zur Laufzeit lädt der Browser eine Bilddatei mit 144 × 144 Pixeln pro Motiv. Die Darstellung benötigt keine zusätzliche 3D-Kamera.

### Gruppen und Passagiere

Bei einer [Mehrfachauswahl](bilder/steuerung/gruppe.jpg) zeigt das linke Feld die gemeinsamen Trefferpunkte und bis zu vier Mitglieder pro Seite. Die kleinen Balken zeigen die Gesundheit der einzelnen Einheiten. Mit den Pfeilen blätterst du durch die Auswahl. Ein Klick auf ein Porträt wählt die betreffende Einheit allein aus. Die gespeicherte Kontrollgruppe bleibt erhalten.

Beim [Transportboot](bilder/transport/an-bord.jpg) stehen die Porträts für die Passagiere. Ein Klick auf einen Passagier ändert die Auswahl des Boots nicht. Nur der Eigentümer sieht die Ladung. Mit **Ausladen** wählst du das Zielufer für die gesamte Gruppe. Halte den Zeiger über das Ufer. Türkise Ringe zeigen sofort verfügbare Plätze, goldene Ringe eine mögliche Landung nach der Anfahrt. Ein rotes Kreuz bedeutet, dass das Ziel unerreichbar ist oder der Platz nicht für alle reicht. In neuen Partien fährt das Boot von selbst zum gewählten Ufer. **Anhalten** bricht die Fahrt ab. [Ablauf und Grenzen der Überfahrt](ernte.md#überfahrt-prüfen).

Grundlage sind die Abschnitte „Unit/Cargo Display“ und „Selecting Units“ des lokalen Handbuchs. Die Aufteilung auf vier Porträts je Seite und die Summenanzeige sind eigene Entscheidungen für die Browseransicht.

## Eigene Zivilisation

In Partien mit Zivilisationswahl öffnet das Säulensymbol oben links die Übersicht. Sie zeigt die eigene Vorgabe oder den eigenen Entwurf, das Profil, die ausgegebenen Punkte und alle gewählten Boni. Die Werte stammen aus der vom Server bestätigten Auswahl und dem Rust-Kern. Ändern lässt sich die Wahl nur vor dem Start in der Lobby. Mit Escape oder „Schließen“ geht es zurück zur laufenden Partie.

![Eigene Zivilisation mit sieben aktiven Boni](bilder/steuerung/zivilisation.jpg)

Der Docker-Test `tests/civilizations.mjs` prüft mit zwei Browser-Clients einen deutschen EE-Entwurf und eine englische AoC-Vorgabe nach erneutem Laden. Bei 390, 640 und 1280 Pixeln Breite blieben die Boni lesbar und die Schaltfläche erreichbar. Nach Schließen des Fensters bei 1280 × 800 erreichten beide kleinen Partien 60 FPS auf Ryzen 7 7800X3D und RTX 5070 Ti in Chromium 151 mit Vulkan.

## Nachrichten und Missionsziele

Nach der ersten Nachricht erscheint oben rechts ein Uhrensymbol. Ein Klick darauf oder **Bild auf** öffnet die bisherigen Nachrichten mit Spielzeit. **Esc** schließt das Fenster. Beim Lesen älterer Zeilen bleibt die Position erhalten. Am unteren Ende folgt der Verlauf neuen Einträgen. Im Chat-Eingabefeld und in anderen Dialogen behält die Taste ihre übliche Funktion.

![Verlauf aus Sicht des dritten Spielers](bilder/steuerung/verlauf.jpg)

Der Verlauf enthält die in diesem Tab empfangenen Spielnachrichten, Tributmeldungen und angezeigten Szenariodialoge. Die Lobby bleibt getrennt. Beim Wechsel zum Beobachter wird der Verlauf gelöscht. Nach dem Neuladen stehen alte Chats nicht mehr zur Verfügung. Ein Szenario kann die zuletzt aktive Meldung erneut anzeigen. Für Chat und Tribut ist die Zeit der letzte im Browser bekannte Spielstand bei Empfang.

In einem Szenario blendet die Flagge oben rechts die Missionsziele ein oder aus. Bei einer neuen Meldung im zugeklappten Fenster wird die Flagge hervorgehoben. Zum Kapitelende öffnet sich die Übersicht wieder, damit Neustart und nächstes Kapitel erreichbar sind.

Grundlage sind das lokale Grundspielhandbuch, S. 48, und die Tastentabelle im Anhang. Der Client verwendet die vom Server zugestellten Nachrichten. Ein vollständiges Archiv früherer Sitzungen ist nicht vorgesehen.

Die Docker-Prüfung mit drei Clients bei 1366 × 768 in `tests/team-browser.mjs` vergleicht den Verlauf verschiedener Empfänger und prüft das Löschen nach Aufgabe. `tests/scenario-language.mjs` prüft beide Sprachen bei 390 × 844 und 1280 × 800. In diesen vier Szenariotests wurden jeweils 60 FPS gemessen (Chromium 151, Vulkan, RTX 5070 Ti, Ryzen 7 7800X3D).

## Soldaten führen

Wähle einen [Soldaten oder eine reine Soldatengruppe](bilder/steuerung/haltung.jpg) aus. **B** öffnet die [Haltung](bewegung.md#dauerhafte-haltungen-in-bewegungsversion-8). **M** öffnet die acht Formationen. Die beiden achteckigen Symbole zeigen die bestätigte Wahl. Bei gemischten Haltungen kannst du allen ausgewählten Soldaten gemeinsam eine neue zuweisen.

**Wache halten** gilt nach einem Ortswechsel weiter. **Alt + G** gibt den bisherigen einzelnen Wachbefehl am aktuellen Ort. Das Tastatursymbol oben links erlaubt eine andere Belegung für B. Ist B in einem alten Profil bereits vergeben, bleibt die alte Taste erhalten und die Haltung bekommt eine freie Taste.

## Gebäudereparatur

Wähle ein beschädigtes eigenes Gebäude. Über der Auswahl siehst du die geschätzten Kosten bis zur vollständigen Reparatur mit einem Bürger. **Mindestvorrat** gibt an, was vor Beginn im Lager liegen muss. **Abzug** zeigt, was davon verbraucht wird. **Fehlt** nennt den Fehlbetrag.

Wähle einen oder mehrere Bürger und klicke mit der rechten Maustaste auf das Gebäude. Die Meldung berechnet die Kosten für die gewählte Gruppe. Treffen die Bürger zu unterschiedlichen Zeiten ein, wechseln sie die Arbeit oder nimmt das Gebäude weiteren Schaden, kann der Verbrauch abweichen. Fehlt vor einem Arbeitsschritt Material, endet der Auftrag des betroffenen Bürgers.

![Vorschau einer Kaserne mit fehlendem Holz](bilder/steuerung/reparatur.jpg)

## Flotte aufrüsten

Wähle einen fertigen Hafen und die nächste Stufe für Fischerboote, Transporter oder Fregatten. Der Auftrag gilt für alle eigenen Schiffe derselben Klasse, auch auf anderen Gewässern. Ein zweiter Hafen kann dieselbe Aufrüstung nicht gleichzeitig starten.

Beim Abschluss bleibt der Anteil der Trefferpunkte gerundet erhalten. Eine Aufrüstung repariert also kein beschädigtes Schiff. Fracht, Passagiere, Ziele und laufende Befehle bleiben an Bord. Später fertiggestellte Schiffe starten mit der neuen Stufe.

## Reparaturbereich im Hafen

Wähle einen fertigen eigenen Hafen. Der türkise Kreis zeigt, wo Fischer- und Transportboote repariert werden. Entscheidend ist der Mittelpunkt des Schiffs. In der Auswahl steht **Im Reparaturbereich**, sobald ein eigener oder beidseitig verbündeter Hafen das Schiff erreicht. Ein volles Schiff behält diesen Hinweis. Die Anzeige nennt keine fremden Forschungsstufen. Die [Aufwertungen](epochen.md#schiffsreparatur) erforschst du an der Universität.

![Ausgewählter Hafen mit Reparaturbereich am Flussufer](bilder/steuerung/hafenradius.jpg)

## Propheten

Wähle einen einzelnen eigenen Propheten. Die Taste öffnet die Zielvorschau. Klicke anschließend auf das gewünschte Ziel oder brich mit **Esc** ab. Ein gesperrter Befehl bleibt auch per Tastatur gesperrt.

| Taste | Fähigkeit |
|---|---|
| F | Feuersturm |
| R | Erdbeben |
| H | Hurrikan auslösen oder lenken |
| L | Vulkan |
| I | Malaria |
| T | Pest |

Die aktuelle Taste steht direkt am Symbol der Fähigkeit. Längere Belegungen wie die Leertaste stehen neben der Beschriftung. Bestehende eigene Belegungen bleiben erhalten. Ist eine Vorgabe schon vergeben, weist das Spiel der neuen Fähigkeit eine freie Taste zu.

Alle sechs Fähigkeiten zeigen ihre Energiekosten und bei laufender Erholung die [Wartezeit](tempel.md#ziele-und-wartezeit). Auf [Touchgeräten](bilder/steuerung/prophet-touch.jpg) steht auch die fehlende Energie direkt auf der Schaltfläche. Die goldene Zeitangabe verschwindet, sobald die Fähigkeit wieder verfügbar ist. Einen aktiven [Hurrikan lenken](bilder/steuerung/prophet-lenken.jpg) kostet keine zusätzliche Energie.

Mit laufendem Docker-Server und gesetzter `EARTH_URL` prüft `GPU=1 node tests/ui-commands.mjs` die [Desktopansicht](bilder/steuerung/prophet-en.jpg). Mit `TOUCH=1 GPU=1 node tests/ui-commands.mjs` öffnet Chromium die sechs Zielvorschauen durch simuliertes Antippen. Beide Läufe prüfen in EE auf Deutsch und in AoC auf Englisch den Tausch auf Y und Leertaste, alle sechs sichtbaren Wartezeiten nach dem Erdbeben sowie die Position der Schaltflächen innerhalb der Befehlsleiste. Die vier kurzen Messungen bei 1280 × 800 auf der RTX 5070 Ti mit Vulkan erreichten jeweils 60 FPS über 30 Bildintervalle. Die Messung gilt für die Siedlung in dieser Testsituation.

Am 30.12.2026 öffnete `GPU=1 node tests/ui-commands.mjs` in EE (DE) und AoC (EN) alle sechs Zielvorschauen per Taste und brach sie mit Esc ab. Nach dem Wechsel von R auf Y sendete die Zielbestätigung genau ein Erdbeben. Die gesperrte Taste löste keinen weiteren Auftrag aus. Die kurzen Messungen bei 1280 × 800 ergaben je 60 FPS in Chromium 161 mit Vulkan auf Ryzen 9 9900X3D und RTX 4090 am nativen Rust-Server. `node tests/controls.mjs` prüfte den Tastentausch nach Neuladen und die Dialogbreite bis 640 × 480. Bei 1280 × 800 waren die Speicherschaltflächen in beiden Sprachen ohne Scrollen sichtbar.

## Epochenwechsel

Wähle ein Stadtzentrum oder eine Hauptstadt. Mit **N** gibst du den Aufstieg in Auftrag. Solange die Schaltfläche gesperrt ist, sendet auch die Taste keinen Befehl. Beim Namen der nächsten Epoche steht die Zahl deiner fertigen Kasernen im Verhältnis zum Bedarf. Für den ersten Aufstieg zählen zwei, für den zweiten vier. Die Startkaserne zählt mit. Zeige auf den Befehl, um Kosten, Dauer und den aktuellen Sperrgrund zu sehen. Wenn nur noch Rohstoffe fehlen, zeigt die Hilfe den Fehlbetrag je Rohstoff. Auf Touchgeräten steht der Sperrgrund im Befehlsfeld.

Der Epochenwechsel läuft direkt nach dem aktiven Auftrag und vor den übrigen wartenden Aufträgen. Auch bei mehreren Stadtzentren kann nur ein Aufstieg gleichzeitig geplant sein. Nach Erreichen der eingestellten letzten Epoche entfällt der Befehl. Die Kasernenregel gilt für das aktuelle Flussszenario.

[Aufstieg zur Bronzezeit mit Restzeit und Abbruch](bilder/steuerung/aufstieg.jpg)

Am 30.12.2026 prüfte `GPU=1 node tests/age-hud.mjs` am lokalen Rust-Server die Tasten N und K in beiden Profilen. Vor der zweiten Kaserne, bei bereits eingereihtem Aufstieg und nach dem Abschluss löste N keinen weiteren Auftrag aus. K brach den laufenden Aufstieg ab und blieb bei leerer Warteschlange wirkungslos. Der anschließende Aufstieg per Klick gelang in beiden Profilen. Chromium 161 mit Vulkan zeigte bei 1280 × 800 auf Ryzen 9 9900X3D und RTX 4090 jeweils 60 FPS in der Momentaufnahme. Eigene Belegungen von N oder K bleiben erhalten. In diesem Fall weist das Spiel den neuen Befehlen freie Tasten zu.

Am 29.12.2026 prüfte `node tests/age-hud.mjs` im Chromium-Browser gegen Docker Compose den Bau der zweiten Kaserne, Abbruch, Neustart und Abschluss für Bronzezeit (EE) und Weltraumzeitalter (AoC). Bei 1280 × 800 auf Ryzen 7 7800X3D und RTX 5070 Ti zeigte der Spielzähler vor den Aufnahmen 36 bzw. 37 FPS. Während der AoC-Aufnahme sank die Anzeige auf 19 FPS. Das sind Momentwerte in der kleinen Siedlung. Das Ziel von stabilen 60 FPS bleibt offen.

## Ausbildung und Aufwertungen

Im Stall, am Bogenschießplatz, in der Kaserne und in der Belagerungswerkstatt steht der Sperrgrund direkt unter dem Preis. Die Leiste prüft zuerst die Warteschlange. Eine bereits beauftragte Aufwertung ist auch in einem zweiten Gebäude gesperrt. Für die Ausbildung zählt die freie Bevölkerung nach Abzug der reservierten Plätze. Bei Rohstoffmangel zeigt die zweite Zeile nur die noch fehlenden Mengen. Eine Lieferung oder Rückzahlung aktualisiert die Anzeige ohne erneute Auswahl.

![Am Stall fehlen 60 Gold für einen weiteren Kriegselefanten](bilder/steuerung/stall-fehlbetrag.jpg)

Im Beispiel kosten sechs Kriegselefanten zusammen 480 Gold. Von 500 Gold bleiben 20. Für einen weiteren Elefanten fehlen 60. **Abbrechen** erstattet 80 Gold und gibt zwei Plätze frei. Der Auftrag ist bei 100 Gold wieder verfügbar.

`node --test tests/military-hud.test.js` vergleicht die Sperrgründe in beiden Profilen mit dem Server. `LITE=1 node tests/military-hud.mjs` prüft das Beispiel im Browser auf Deutsch und Englisch. Die Aufnahme entstand mit SwiftShader in 1280 × 800. `node tests/research-hud.mjs` prüft die gemeinsame Warteschlange mit Forschung und Bürgerausbildung in 1280 × 720 sowie den Wechsel zur schmalen Ansicht.

### Hafen, Tempel und Stadtzentrum

Eine [laufende Schiffsaufwertung](bilder/steuerung/hafen-auftrag.jpg) kannst du nicht doppelt bestellen. Diese Sperre gilt in allen eigenen Häfen für dieselbe Aufwertung. Andere Schiffstypen bleiben verfügbar. Aufwertungen belegen einen Platz in der Warteschlange, aber keinen zusätzlichen Bevölkerungsplatz. Nach dem Bau eines Hafens für 175 Holz bleiben bei normalen Startvorräten 375 Holz. Ein Transportboot kostet 250 Holz. Für das [zweite Boot fehlen 125 Holz](bilder/steuerung/hafen-holz.jpg).

Im Stadtzentrum sperrt der achte Auftrag weitere Bürger und Helden. Der Tempel zeigt den Fehlbetrag je Einheit an. Bei 100 Gold fehlen ohne Boni 25 Gold für einen Priester und 100 Gold für einen Propheten. Nach einem Abbruch werden die tatsächlich bezahlten Rohstoffe erstattet.

Der [Rust-Kern](../crates/earth-sim/src/production.rs) prüft den Platz in der Warteschlange, bereits erteilte Aufträge und freie Bevölkerung. Die [Auftragsprüfung](../tests/production-orders.test.js) vergleicht den angezeigten Grund mit der Antwort des Servers in beiden Profilen. Mit laufendem Docker-Server prüfen `LITE=1 node tests/dock-hud.mjs` und `LITE=1 node tests/town-production.mjs` die Anzeige und die Rückzahlungen in Deutsch und Englisch.

### Baukosten, Bauabbruch und End-to-End-Befehlsprüfung (#166)

Auch die Bauschaltflächen der Bürger sowie die Auswahlkarten für Befestigungen und Weltwunder prüfen knappe Vorräte über dieselbe Rust-Funktion (`missing_resources`) einschließlich Metallurgie. Bei Rohstoffmangel werden nicht bezahlbare Bauten gesperrt und zeigen den exakten Fehlbetrag je Rohstoff in der Hilfe (`#action-help`), im Tooltip und auf Touchgeräten direkt am Feld. Nach Lieferungen oder Rückzahlungen aktualisiert sich die Sperre ohne Fokusverlust. An einer ausgewählten Baustelle nennt **Bau abbrechen** jetzt die aktive Belegung der Abbruchtaste (Standard **Entf** / **Delete**).

![Bauleiste mit gesperrter Kaserne und fehlenden 125 Holz](bilder/steuerung/bau-fehlbetrag.jpg)

`GPU=1 node tests/ui-commands.mjs` prüft für EE (DE) und AoC (EN) über echte WebSocket-Befehle den Auswahlwechsel (Kontrollgruppe, Mitgliederfeld, `Leertaste`), freie Gebäudeplatzierung mit Nachkommastellen, Bausperren mit Fehlbetrag, Bauabbruch per `Entf` mit Live-Freischaltung nach Rückzahlung, Forschung, Fünferausbildung, Warteschlangen-Bearbeitung (`dequeue`/`cancel`), Epochen-Voraussetzung sowie den Tempelbau mit Prophet und Erdbeben (`invoke`, `Esc`-Abbruch, Sperrgrund nach Energieverbrauch). Gegen den lokalen Release-Server `earth-web` in Chromium 161 mit Vulkan auf Ryzen 9 9900X3D und RTX 4090 bei 1280 × 800 erreichten die beiden Kurzläufe 58,1 bis 60 FPS (30 Bildintervalle in der Siedlung unter laufender Systemlast; kein Docker-Daemon lokal verfügbar).

## Forschung und Warteschlange

Wähle ein eigenes Gebäude aus. Bei der Forschung stehen Kosten neben dem Symbol. Zeige mit der Maus auf einen Auftrag, um Wirkung und Dauer zu sehen. Bei mehrstufiger Forschung stehen die goldenen Rauten für die angebotene Stufe. Die übrigen Rauten zeigen, wie viele Stufen in der Reihe folgen. Die beiden letzten Erweiterungsstufen bei Priestern und Propheten sind nur in AoC verfügbar.

![Stadtzentrum mit Metallverarbeitung, gehärtetem Meißel und Bürger in der Warteschlange](bilder/steuerung/forschung.jpg)

Die Reihe über den Befehlen zeigt bis zu acht Aufträge in ihrer tatsächlichen Reihenfolge. Auf schmalen Geräten lässt sich die Befehlsliste scrollen.

### Ausgänge und Produktionsabschluss

Der [Rust-Kern](../crates/earth-sim/src/production/completion.rs) prüft beim letzten Ausbildungstakt bis zu 24 Positionen am Gebäude. Er beginnt östlich des Mittelpunkts und sucht abwechselnd in beiden Richtungen in Schritten von 15 Grad. Bauhelfer weichen bei freier Platzierung zuerst in ihrer bisherigen Richtung aus. Bereits versetzte Helfer belegen ihren neuen Platz. Ein fremder, noch unsichtbarer Bauplan blockiert den Ausgang nicht.

Am Hafen zählt der Wasserzugang. Zwischen dem neuen Schiff und jedem anderen Boot muss mindestens ein Meter liegen. Ist kein Platz frei, bleibt der Auftrag für den nächsten Versuch bei einem Resttakt. Forschung, Epochenwechsel und Aufrüstungen brauchen keinen Ausgang. Pro Gebäude endet höchstens ein Auftrag je Takt. Der Adapter setzt die Wirkung sofort um, sodass ein später ausgewertetes Gebäude die neue Einheit bereits berücksichtigt.

Die [Positionsprüfung](../tests/production-exit.test.js) vergleicht alle Richtungen mit den bisherigen Koordinaten und prüft, dass wartende Aufträge ihren Fortschritt behalten.

### Warteschlange bearbeiten

Links steht die Restzeit des laufenden Auftrags. Bei mehreren Aufträgen zeigt **Gesamt ca.** rechts neben den Symbolen die geschätzte Zeit bis zum Ende der ganzen Reihe. Zeige mit der Maus auf einen einzelnen Eintrag oder fokussiere ihn mit der Tastatur, um seine eigene Fertigstellungszeit zu erfahren. Beim Abbrechen rücken die nachfolgenden Zeiten auf. Eine blockierte Ausfahrt oder eine Spielpause kann die Wartezeit verlängern.

Die [Zeitberechnung](../web/hud-time.js) verwendet das Servertempo und den Geschwindigkeitsfaktor der Solopartie. 40 Schritte dauern bei einfacher Geschwindigkeit regulär 4 Sekunden und im ruhigen Profil 10 Sekunden. Das gilt auch für Forschungsaufträge, Jägerproduktion und die Wartezeit bis zur nächsten Prophetenfähigkeit. Die Spieluhr, der Wundersieg und die Zeitangaben in der Wiederholung bleiben in Spielzeit. Fortschrittsbalken zählen weiterhin die tatsächlich abgearbeiteten Schritte.

Der [Browser-Test](../tests/queue-edit.mjs) prüft in EE auf Deutsch und AoC auf Englisch aktuelle und nachfolgende Aufträge, Abbruch, Erstattungen und Wiederbeitritt. Lokal mit Chromium 151 am Docker-Server im ruhigen Profil bei 1280 × 800 und in beiden Tempi bei 900 × 600 geprüft. [Sechs Kombinationen](../tests/hud-time.test.js) vergleichen die Anzeige mit dem Takt des Rust-Kerns. Bei einer Blockade bleibt die Schätzung auf der noch nötigen Produktionszeit.

- **Umschalt + Klick** auf eine Einheit beauftragt bis zu fünf Exemplare. Die Zahl am Symbol zählt nur wartende Einheiten dieses Typs.
- **Rechtsklick** auf das Angebot entfernt den letzten passenden wartenden Auftrag. Das funktioniert auch bei voller Reihe und bei wartender Forschung.
- **Klick oder Rechtsklick auf den Fortschrittsbalken** oder **Abbrechen** (**K**) beendet den laufenden Auftrag mit dem goldenen Rand.
- **Antippen, Anklicken oder Enter** auf einem Symbol in der Reihe entfernt genau diesen Eintrag. Alle anderen behalten ihre Reihenfolge.

Der [Rust-Kern](../crates/earth-sim/src/production/orders.rs) berechnet die bezahlbaren Aufträge einer Bestellung in einem Durchlauf. Er berücksichtigt die acht Plätze der Warteschlange, die freie Bevölkerung und das Heldenlimit. Bei Metallurgie wird für jede weitere Einheit der verbleibende Vorrat verwendet. Wer beispielsweise mit 250 Gold und 350 Eisen drei Propheten ausbildet, bezahlt für den zweiten 50 Gold und 150 Eisen. Genau diese Beträge werden bei seinem Abbruch erstattet. Der [Vergleich mit Einzelaufträgen](../tests/metallurgy.test.js) prüft auch Speicherstand und Replay.

Grundlage sind das englische EE-Handbuch S. 63–64 und das Tutorial. Die Wahl des letzten passenden Eintrags, Teilaufträge bei knappen Mitteln oder Plätzen und die volle Erstattung sind eigene Festlegungen bis zum Laufzeitvergleich. Der Server prüft für `dequeue` Position, Länge, Auftragstyp und Einheit. Beide neuen Befehle `dequeue` und `trainFive` verwenden Version 1. [Simulation und Replay](../tests/queue-edit.test.js) sowie [Browserbedienung](../tests/queue-edit.mjs) prüfen beide Profile.

Wenn ein Auftrag bereits läuft, das Gebäude keinen freien Platz mehr hat oder der Vorrat zu klein ist, ist die Forschung gesperrt. Die Hilfe nennt den Grund und bei knappen Vorräten die fehlende Menge je Rohstoff. Auf Touchgeräten steht der Grund direkt im gesperrten Feld. Neue Lieferungen aktualisieren die Anzeige. Der [Rust-Kern](../crates/earth-sim/src/production.rs) prüft in der Vorschau dieselben fünf Rohstoffe wie bei der Abbuchung.

Der [Symbolbogen](../web/research-art.svg) enthält 55 Motive mit 90 unterscheidbaren Feldern. Nach Änderungen am Katalog erzeugen `npm run build:kernel` und `node tools/research-art.mjs` die Datei erneut. Der [Katalogtest](../tests/research-art.test.js) prüft Reihenfolge und Abdeckung. Bei laufendem Docker-Server prüft `GPU=1 node tests/research-hud.mjs` alle 90 gerenderten Felder, zwei Forschungsaufträge, einen Bürger, Abbruch und Abschluss in beiden Sprachen. Die Aufnahme entstand in Chromium 151 mit Vulkan bei 1280 × 720 auf einem Ryzen 7 7800X3D mit RTX 5070 Ti. Ein separater Lauf zeigte fünf Sekunden nach dem Laden mit drei eingereihten Aufträgen 42 bis 60 gerenderte Bilder pro Sekunde (Median 53, zehn Messwerte im Abstand von 1,05 Sekunden, eine Bildschirmaufnahme während der Messung).

## Vergleich der Spielansichten

Die Tests in Chromium vergleichen fünf Auswahlen mit dem Aufbau aus Kapitel IV des lokal bereitgestellten Handbuchs. Die Ansicht wechselt während einer laufenden Partie zwischen 1280 × 720, 1920 × 1080, 2560 × 1440 und 390 × 844. Die Auswahl muss erhalten bleiben. Auf schmalen Bildschirmen sitzt die Auswahl über den Befehlen. In längeren Listen lässt sich scrollen.

| Auswahl | Prüfung | Aufruf bei laufendem Docker-Server |
| --- | --- | --- |
| Stadtzentrum, Bürger und Gruppe | Porträt, Baukosten, Kontrollgruppe, Spielzeit und Bildrate | `GPU=1 node tests/hud.mjs` |
| [Tempel](bilder/steuerung/tempel-auswahl.jpg) | Schutzradius, Forschungsauftrag, Prophet und Priester | `GPU=1 node tests/temple.mjs` |
| [Transportboot mit Passagier](bilder/steuerung/transport-kompakt.jpg) | Beladen, Wiederbeitritt, Auswahl und Ausladen | `node tests/transport.mjs` und `UI_LANG=en node tests/transport.mjs` |

Die Aufnahmen landen unter `build/hud`. Die Tests prüfen Anordnung und Bedienung in beiden Sprachen. Die visuelle Beurteilung von Material, Schrift und Symbolen erfolgt anhand der Aufnahmen. Das Referenzbild bleibt lokal.
