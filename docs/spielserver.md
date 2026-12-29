# Flusswacht im lokalen Betrieb

Der Node-Prozess liefert die Browserdateien unter `/`, den Zustandscheck unter `/health` und Spielnachrichten über `/ws`. Compose bindet nur an die lokale Loopback-Adresse. Für einen öffentlichen Betrieb fehlen vor allem TLS-Terminierung, ein Raumverzeichnis mit Zugriffskontrolle, Quoten für persistente Daten und ein Löschkonzept.

## Spielstände und Wiederholung

Jeder Raum speichert unter `/data/<Raum>.json` im Docker-Volume. Ein direkter Node-Start verwendet standardmäßig `local/saves`. Das Verzeichnis lässt sich über `SAVE_DIR` ändern. Der Server speichert alle zehn Sekunden, beim letzten Verlassen und beim regulären Herunterfahren. Ein temporäres Dokument wird nach vollständigem Schreiben umbenannt.

Der Raum enthält die Simulation, Sichtstände, die Hashwerte der Platzschlüssel und ein Protokoll angenommener Befehle. Spielstände vertraulich behandeln. Das Protokoll beginnt beim ersten Start mit Protokollunterstützung. Ältere Spielstände erhalten ihren bisherigen Zustand als Ausgangspunkt.

Mit Node 24 auf dem Host lässt sich ein Raum prüfen. Im Beispiel heißt er Flusswacht.

```sh
mkdir -p local
docker compose cp earth:/data/Flusswacht.json local/pruefung.json
node tools/verify-save.mjs local/pruefung.json
```

Der Prüfer spielt Steuerbefehle und bereits getroffene KI-Entscheidungen in der protokollierten Reihenfolge ein. Nach jeweils 100 Simulationsschritten und beim Sieg vergleicht er den Zustand mit einer gespeicherten Prüfsumme. Der erste fehlerhafte Prüfpunkt grenzt den Zeitraum des Fehlers ein. Zum Schluss vergleicht er den rekonstruierten mit dem gespeicherten Endzustand. Die Prüfung umfasst die Simulation. Kameraposition, Bildrate und grafische Animationen bleiben außerhalb des Vergleichs.

Die Befehlsliste wächst über die Dauer der Partie. Ein eigener Abspieler im Browser, automatische Archivrotation und Versionsmigrationen sind noch offen.
