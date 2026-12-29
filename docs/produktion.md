# Produktionsplan

## 1. Grafikmuster vor Serienproduktion

Vorgeschlagene Richtung für die erste Szene ist eine bronzezeitliche Siedlung an einer felsigen Flussmündung. Verwitterte Holzbalken tragen ein Schilfdach, ein niedriger Bruchsteinsockel gleicht das Gelände aus. Eine Feuerstelle, Holzstapel und ein Trampelpfad machen den Arbeitsbereich erkennbar. Gras geht an den Laufwegen in feuchte Erde über. Gedämpfte Naturfarben, kleine gefärbte Stoffbahnen und gerichtetes Seitenlicht sorgen für erkennbare Fraktionen und lesbare Silhouetten.

Zunächst nur eine Halle, einen animierten Siedler, eine Baumgruppe und ein Stück Ufer in der Spielkamera prüfen. Ein Vergleich bei normaler Spielhöhe und im Nahzoom soll zeigen, ob Größenverhältnisse, Oberflächen und Lesbarkeit stimmen. Die aktuelle Testgrafik dient ausschließlich der Mechanikprüfung.

## 2. Asset-Workflow

Der [Blender- und WASM-Importtest](asset-import.md) prüft die ersten Projektmodelle für den Rust-Client.

- Blender in Metern, Godot mit einer Einheit pro Meter. Ursprung am Boden, bei Figuren zwischen den Füßen. Gebäude mit dokumentierter Grundfläche, Eingang und Sammelpunkt.
- Eigene Quellen außerhalb des öffentlichen Repos aufbewahren. Für das Spiel glTF 2.0 als GLB mit angewendeter Skalierung exportieren. Albedo ohne eingebackene Beleuchtung, Normalen und ORM für PBR. Die erste Figur benötigt Idle, Laufen, Fällen und Steinabbau.
- Pro Modell Herkunft, Urheber, Lizenz, Bearbeitungen und Freigabe zur Weitergabe in assets/catalog.csv dokumentieren. Keine Installationsmedien in Git ablegen.
- Importierte Modelle mit einer Godot-Szene umgeben. Den jeweiligen Zweig in assets/models.gd ersetzen und Auswahlring, Position, Blickrichtung und Kameradistanz prüfen.
- Vor großen Paketen Speicherbedarf und Git-LFS-Konfiguration klären. Instanzen für Vegetation und Detailstufen anhand einer dicht bebauten Testkarte messen.

## 3. Spielsysteme

1. Freie Kamera, Rahmenauswahl, Wegfindung, Kollisionen und Bauflächen auf einer größeren Karte testen.
2. Rohstofftransport mit Lagern und Bauzeiten ergänzen. Einheitenproduktion und Angriffsbefehle gegen eine gegnerische Siedlung umsetzen.
3. Epochen und Technologien in Daten auslagern. Übergänge von frühen Siedlungen über Industrialisierung bis zur Zukunft mit eigenen Einheiten und Wirtschaftsregeln entwerfen.
4. Spielstände, KI, Lasttests und Windows-/Linux-Exporte absichern. Vor Mehrspielerentwicklung die Reproduzierbarkeit der Simulation mit aufgezeichneten Befehlen testen.
