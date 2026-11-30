# Inselsiedler – Aufbau-Spiel (Demo)

Ein isometrisches Aufbau-Spiel im Pixel-Stil, inspiriert von „Die Siedler“, Age of Empires und Anno.
Läuft komplett im Browser, ohne Installation und ohne Build-Schritt. Für Touch optimiert, funktioniert aber auch mit der Maus.

## Starten

Wegen der Schriftart und für saubere Pfade am besten über einen kleinen lokalen Server:

```bash
python3 -m http.server 8000
# dann im Browser: http://localhost:8000
```

Zum Testen geht es schneller mit `?speed=5` (z. B. `http://localhost:8000/?speed=5`).

## Steuerung

| Aktion          | Touch                     | Maus / Tastatur              |
|-----------------|---------------------------|------------------------------|
| Karte bewegen   | mit einem Finger wischen  | ziehen, Pfeiltasten / WASD   |
| Zoomen          | Pinch, Knöpfe + / −       | Mausrad, + / −               |
| Gebäude wählen  | antippen                  | anklicken                    |
| Bauen           | „Bauen“ → Gebäude → Feld antippen → ✓ | Feld anklicken (platziert direkt), Esc bricht ab |

## Demo-Ablauf

1. Hauptquartier auf einer Insel, Nebel des Krieges, daneben ein Wald.
2. Holzfällerhütte kaufen (4 Holz, 2 Stein) und auf einem freien Grasfeld platzieren.
3. Ein Handwerker läuft vom Hauptquartier los und baut die Hütte (Fundament → Gerüst → Haus).
4. Ein Bewohner zieht ein und wird Holzfäller.
5. Der Holzfäller fällt Bäume im Umkreis und bringt Holz nach Hause (Aufgabe: 10 Holz).

## Aufbau des Codes

| Datei              | Inhalt |
|--------------------|--------|
| `js/config.js`     | **Spieldaten**: Gebäude, Kosten, Rohstoffe, Startbevölkerung, Aufgaben |
| `js/sprites.js`    | Prozedural erzeugte Pixel-Grafik (Gelände, Bäume, Häuser, Figuren, Icons) |
| `js/world.js`      | Inselgenerierung, Nebel des Krieges, Wegfindung (A*), Gelände-Cache |
| `js/entities.js`   | Spiellogik: Bauen, Handwerker, Bewohner, Holzfäller, Bäume, Effekte |
| `js/render.js`     | Kamera und Zeichnen der Welt |
| `js/ui.js`         | Oberfläche: Rohstoffleiste, Aufgaben, Baumenü, Infofenster |
| `js/input.js`      | Touch-, Maus- und Tastatursteuerung |
| `js/audio.js`      | Synthetische Soundeffekte (keine Audiodateien) |
| `js/main.js`       | Start und Spielschleife |

Alle Grafiken und Sounds werden beim Start im Code erzeugt. Es gibt keine externen Bild- oder Audiodateien.

## Erweitern (Ideen)

- Neues Gebäude: Eintrag in `G.BUILDINGS` (`config.js`), Sprite in `sprites.js`, Arbeitslogik in `entities.js`.
- Neuer Rohstoff: Eintrag in `G.RESOURCES` und ein Icon in `S.icons`.
- Neue Aufgabe: Eintrag in `G.QUESTS`.
- Geplant: Förster (Bäume pflanzen – gefällte Stümpfe verschwinden derzeit nach 60 s), Steinmetz, Träger und Lager, Speichern, Erkundung, Militär.
