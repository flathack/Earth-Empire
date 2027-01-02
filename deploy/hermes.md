# Private Testversion

Der Spielserver läuft auf hermes-srv unter http://hermes-srv:32944/ im Tailscale-Netz. Der Zugriff setzt einen berechtigten Rechner im selben Netz und Namensauflösung voraus. Docker bindet den Port ausschließlich an die Tailscale-IPv4-Adresse. Die Anwendung selbst hat keine zusätzliche Anmeldung. Alle Geräte mit Netzwerkzugriff auf diesen Port können spielen und die ausgelieferten Grafikdateien laden.

## Wichtige Änderungen ausliefern

1. Einen konkret geprüften Stand wählen. Vor dem Build die aktive Vorschau mit `ssh hermes-srv 'cd ~/earth-empire && cat current.env'` vergleichen. Solange die lokale Modellintegration aus #572 und #596 separat entwickelt wird, den neuen Spielstand in einem eigenen Worktree mit der geprüften Vorschau kombinieren. Die Vorschau enthält die Lader für Gebäude und Figuren. Eine reine main-Version kann diese Lader noch vermissen.
2. Im geprüften Worktree unter einem neuen, eindeutigen Tag bauen. Der Docker-Kontext darf keine privaten Originaldateien oder Zugänge enthalten. Das Image bleibt lokal und wird direkt über SSH übertragen.
3. Das Skript aus dem Projektstamm auf nasa-cachy starten. Bestehende Modellverzeichnisse werden weiterverwendet.

```bash
release="$(git rev-parse --short=12 HEAD)-preview"
docker build -t "dawn-to-orbit:$release" .
deploy/hermes.sh "$release"
```

Der Dienst verwendet das Compose-Projekt `earth-empire` und das Volume `earth-empire_matches`. Beide tragen absichtlich noch den früheren Projektnamen, denn darin liegen die Spielstände. Der Healthcheck läuft nach dem Start. Bei einem Fehler versucht das Skript die vorherige Konfiguration wiederherzustellen. Bei Exit 75 bestehen noch TCP-Verbindungen. Nach Ende der Partie denselben Befehl wiederholen. Keine Volumes entfernen. Die Sicherungen vor Updates liegen auf dem Server unter `~/earth-empire/backups`. Sie enthalten private Spielstände und gehören nicht ins Repository.

## Modelle

Beim ersten Start oder beim Wechsel der Modelle den Namen eines neuen Verzeichnisses als zweites Argument angeben, etwa `deploy/hermes.sh "$release" assets-617`. Es liegt unter `~/earth-empire/` und enthält die beiden schreibgeschützt eingebundenen Verzeichnisse `model-preview` und `actor-preview`. Jeweils nur den geprüften öffentlichen Export mit index.json und dem darin referenzierten Versionsordner übertragen. Keine Arbeitsverzeichnisse, älteren Exporte oder Originalspieldaten hochladen.

## Live prüfen

```bash
export EARTH_URL=http://hermes-srv:32944 GPU=1
curl -fsS "$EARTH_URL/health"
node tests/globe-hud.mjs
node tests/globe-profile.mjs
node tests/home.mjs
```

Die Browserprüfungen eröffnen eigene Testpartien. Bei einer Regression die vorherige Image- und Modellversion aus `previous.env` ermitteln und nach Prüfung der Spielstandkompatibilität mit demselben Skript ausliefern. Keine älteren Spielstände ungefragt über laufende Daten kopieren.
