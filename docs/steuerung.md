# Steuerung im Browser

Das Tastatursymbol oben rechts öffnet die [Steuerung](bilder/steuerung/de-controls.jpg). Hier lassen sich zwölf Tasten und die Größe der Spielanzeige ändern. Die Wahl einer bereits belegten Taste tauscht die beiden Zuordnungen. **Speichern** übernimmt die Änderung für diesen Browser, auch nach einem Neuladen und Sprachwechsel. **Standardbelegung** stellt vor dem Speichern die Vorgaben wieder her. **Abbrechen** verwirft den Entwurf.

Unter [Ton und Untertitel](ton.md) lassen sich Musik, Umgebung, Effekte, Bedienung und Sprachmeldungen getrennt einstellen.

## Einheiten und Gruppen

- Linksklick wählt ein Ziel, ein gezogener Rahmen eigene bewegliche Einheiten. Strg + Klick oder Strg + Rahmen erweitert die Auswahl. Doppelklick wählt eigene Einheiten desselben Typs im Bildausschnitt.
- Umschalt + Ziffer speichert die eigene Auswahl in einer von zehn Gruppen. Eine Ziffer ruft die Gruppe ab. Zweimal dieselbe Ziffer innerhalb von 400 ms zentriert die Kamera auf den noch vorhandenen Mitgliedern. Die Gruppen gelten für die laufende Seite.
- Rechtsklick erteilt den zum Ziel passenden Auftrag, etwa Bewegung, Sammeln, Reparatur oder Angriff. Umschalt + Rechtsklick hängt Wegpunkte an. Strg + Rechtsklick auf den Boden lässt Truppen unterwegs angreifen. Rechtsziehen bestimmt die Blickrichtung am Ziel.
- Auf der Minikarte springt die Kamera mit Linksklick zum Ziel. Ein Rechtsklick schickt die Auswahl dorthin oder setzt den Sammelpunkt eines Produktionsgebäudes. Die Größe der Oberfläche verändert die Zielposition nicht.
- Gebäude folgen dem freien Klickpunkt. Die Bauprüfung im Rust-Kern, die Platzierung in der Welt und das Replay verwenden weiterhin Nachkommastellen. Die Anzeige nennt benötigte Kasernen für den Epochenwechsel, Baufortschritt und die Restzeit des ersten Auftrags. Ein Balken zeigt den Fortschritt von Bau, Forschung oder Produktion.

| Standard | Aktion |
| --- | --- |
| W, A, S, D | Kamera verschieben |
| Q, E | Kamera drehen |
| Mausrad | Zoomen |
| Leertaste | Stadtzentrum oder Hauptstadt auswählen und zentrieren |
| M | Formation wählen |
| P | Anhalten |
| Z | Patrouillenziel wählen |
| Alt + G | Position bewachen |
| Entf | Ausgewählte eigene Baustelle abbrechen |
| Esc | Zielwahl oder Bauvorschau abbrechen |

Die [Referenz](recherche/bewegung.md#auswahl-und-befehle) verwendet Strg + Ziffer. Diese Kombination bleibt im Browser für den Tabwechsel frei. Z führt in Flusswacht zur manuellen Zielwahl. Der Doppelklick arbeitet mit den in den Bildausschnitt projizierten Einheitenpositionen, auch wenn ein Dach einen Teil der Gruppe verdeckt. Die Zuordnung der Kamera- und Aktionstasten bietet Buchstaben, Pfeiltasten, Leertaste, Entf und Alt + G. Gruppen, Mausgesten, Esc und Chat behalten ihre festen Funktionen.

## Browserprüfung zu #79

Nach `npm ci`, `npm run build:kernel` und dem Compose-Start führen `node --test tests/controls.test.js`, `node tests/controls.mjs` und `node tests/traffic.mjs` die Eingabeprüfungen aus. Der Browsertest zeichnet die tatsächlich gesendeten Spielbefehle auf und liest die auf der Minikarte gezeichnete Kameraposition. Bei jeder Größe prüft er, dass Kamerasprung und Sammelpunkt dieselbe Zielstelle treffen. Das Protokoll enthält keine Zugangsdaten.

Mit Chromium 161, Vulkan, RTX 4090 und Ryzen 9 9900X3D wurden Deutsch und [Englisch](bilder/steuerung/en-controls.jpg) bei [1280 × 800 und 100 %](bilder/steuerung/de-1280.jpg), 1024 × 640 und 115 %, [800 × 600 und 125 %](bilder/steuerung/de-800.jpg) und [640 × 480 und 85 %](bilder/steuerung/en-640.jpg) geprüft. Keine horizontale Überbreite der geprüften Bereiche. Bei wenig Höhe scrollt die Aktionsliste vertikal. Die acht Stichproben über jeweils 30 Bildintervalle ergaben rund 60 Bilder/s. Die Bildschirmfotos unter `build/controls/` zeigen eine geänderte Belegung mit Pfeil nach oben und X.
