# Kontextverlust beim Start unter Chromium 161

Auf der RTX 4090 mit Linux-Treiber 620.85.02 verlor Chromium 161.0.8219.4 bei erzwungenem ANGLE-Vulkan den WebGL-Kontext vor dem ersten beobachteten Zeichenaufruf. Die Flusskarte aus a1727a6 lief in der normalen Desktop-Konfiguration mit ANGLE und OpenGL ES 3.2 ohne diesen Fehler. Für die lokale Partie empfiehlt sich auf diesem Gerät die Standardkonfiguration.

## Einfluss der Messung

Der Zeitpunkt einer Abfrage über das Chrome DevTools Protocol (CDP) beeinflusst den Versuch. Vier Starts mit `SystemInfo.getInfo` vor dem Öffnen der ersten Seite blieben stabil. Bei vier Starts mit später Abfrage trat der Verlust jeweils 132 bis 134 ms nach der Kontexterzeugung auf. Chromium meldete nach weiteren 1003 bis 1004 ms die Wiederherstellung. Der erste beobachtete Zeichenaufruf folgte erst danach. Das Auslesen der WebGL-Rendererkennung bei der Erzeugung allein änderte diesen Befund nicht.

| Variante | CDP vor Seitenstart | Renderer sofort lesen | Starts mit Verlust |
|---|---|---|---:|
| late | nein | nein | 2 von 2 |
| renderer | nein | ja | 2 von 2 |
| driver | ja | nein | 0 von 2 |
| both | ja | ja | 0 von 2 |

[Zehn Startprotokolle](start.json) mit je zwei Versuchen pro Vulkan-Variante und je einem Kontrolllauf über Desktop und SwiftShader. Der Softwarelauf in Lite ist separat als `software: true` ausgewiesen. Zeiten in Millisekunden ab Seitennavigation. Bei später Abfrage kann die angezeigte Karte diejenige nach Wiederherstellung sein. Die frühe Rendererabfrage bestätigte auch vor dem Verlust die RTX 4090 mit Vulkan 1.4.357.

Die Stichprobe zeigt eine Abhängigkeit vom Startablauf. Sie klärt weder den internen Treiberfehler noch die Übertragbarkeit auf andere Karten. Die optionale Abfrage im Messwerkzeug verändert den Startzeitpunkt. Der Spielclient bleibt unverändert. Ein Verlust gilt auch bei erfolgreicher Wiederherstellung als fehlgeschlagener Start.

## Kamerafahrten

Zwei reguläre Headless-Läufe mit NVIDIA-ICD scheiterten beim Start. Mit vorheriger CDP-Abfrage gelangen zwei vollständige Durchläufe bei 1920 × 1080 mit je 180 Bildintervallen pro Höhe. Die Zeitwerte messen die Bildausgabe mit dem hier beobachteten 60-Hz-Takt. Ein Software-Fallback wurde in beiden Läufen ausgeschlossen. [Geräteliste und Treiber](gpu.json) aus dem Browser. Das Versionsformat 620.85.2.0 entspricht der Vulkan-Angabe.

| Lauf | Spielhöhe p50 / p95 (ms) | Nahsicht p50 / p95 (ms) | Übersicht p50 / p95 (ms) |
|---|---:|---:|---:|
| [1](vulkan-1.json) | 16,7 / 16,8 | 16,7 / 16,7 | 16,7 / 16,7 |
| [2](vulkan-2.json) | 16,7 / 16,7 | 16,7 / 16,7 | 16,7 / 16,8 |

## Reproduktion

Bei laufendem Spielserver aus dem Projektstamm starten. Die Diagnose zeichnet Ereignisse des Spiel-Canvas und den ersten Aufruf jeder verwendeten Zeichenmethode auf. Sie wartet nach der ersten Online- oder Fehlermeldung zwei Sekunden. Für die Bildzeiten läuft der Profiler separat ohne diese Eingriffe.

```bash
npx playwright install chromium
export CHROMIUM_PATH="$(node -p "require('playwright').chromium.executablePath()")"
node tools/diagnose-webgl.mjs desktop
LITE=1 node tools/diagnose-webgl.mjs software
export VK_DRIVER_FILES=/usr/share/vulkan/icd.d/nvidia_icd.json
for pass in 1 2
do
  for probe in late driver renderer both
  do
    node tools/diagnose-webgl.mjs vulkan "$probe" || echo "Start fehlgeschlagen ($probe)"
  done
done
node tools/profile.mjs
PROFILE_GPU_INFO=1 node tools/profile.mjs
```

Die einzelnen Startberichte stehen in `build/webgl/`. Die Kamerafahrt schreibt unter `build/profile/` bei aktivierter Vorabfrage zusätzlich `gpu.json`. Vor dem nächsten Lauf die Ergebnisse sichern. Ohne `PROFILE_GPU_INFO=1` erfolgt keine CDP-Abfrage im Profiler.
