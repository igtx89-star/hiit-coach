# HIIT-Coach

Coach und Timer für hochintensives Intervalltraining. Läuft im Browser, lässt sich auf Android als App installieren und funktioniert danach ohne Internet.

## Aufs Handy bringen

1. Einmalig auf GitHub: **Settings → Pages → Build and deployment**, als Source „Deploy from a branch“, dann `main` und `/ (root)` wählen und speichern.
2. Nach ein bis zwei Minuten auf dem Handy in Chrome <https://igtx89-star.github.io/hiit-coach/> öffnen.
3. Auf „App installieren“ tippen. Erscheint der Knopf nicht, im Chrome-Menü (⋮) „Zum Startbildschirm hinzufügen“ und dann „Installieren“ wählen.

## Gut zu wissen

- Das Trainingslog liegt nur auf dem Gerät. Wer die Browserdaten löscht, löscht auch das Log.
- Sprachansagen kommen von der Sprachausgabe des Handys. Ohne Internet braucht sie eine heruntergeladene deutsche Stimme.
- Eine neue Version wird beim Start im Hintergrund geladen und erscheint beim nächsten Öffnen.

## Entwickeln

Kein Build, keine Abhängigkeiten. Zum Ausprobieren `python3 -m http.server` starten und <http://localhost:8000> öffnen.

- `coach.js`: Trainingsregeln, Level und Übungen. Die englischen Schlüssel in `MOVES` sind gespeichert und dürfen sich nicht ändern.
- `app.js`: Oberfläche, Timer und Speichern.
- `pwa.js`, `sw.js`: Installation und Offline-Betrieb. Neue Dateien der App müssen in `FILES` in `sw.js` stehen.

Schriften: Barlow und Barlow Condensed, [SIL Open Font License](fonts/OFL.txt).
