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
| Straße bauen    | „Bauen“ → Straße → Start antippen → Ziel antippen → ✓ | Start und Ziel anklicken → ✓ |

## Spielablauf

Hauptquartier auf einer Insel, Nebel des Krieges. Östlich liegt ein Wald, im Norden ein Steinvorkommen, im Südwesten ein See.
Jedes Gebäude wird von einem Handwerker gebaut (Fundament → Gerüst → Haus), danach zieht ein Bewohner ein und übernimmt den Beruf.

| Gebäude          | Kosten          | Beruf      | Arbeit |
|------------------|-----------------|------------|--------|
| Holzfällerhütte  | 4 Holz, 2 Stein | Holzfäller | fällt Bäume → Holz |
| Försterhaus      | 4 Holz          | Förster    | pflanzt Setzlinge, die zu Bäumen heranwachsen |
| Steinbruch       | 5 Holz          | Steinmetz  | schlägt Stein aus Felsen (große Felsen: 8 Stein) |
| Fischerhütte     | 4 Holz, 1 Stein | Fischer    | angelt am Ufer → Fisch |
| Straße           | kostenlos       | –          | Figuren laufen darauf 1,8× so schnell |

10 Aufgaben führen durch das Spiel.

## Aufbau des Codes

| Datei              | Inhalt |
|--------------------|--------|
| `js/config.js`     | **Spieldaten**: Gebäude, Kosten, Rohstoffe, Startbevölkerung, Aufgaben |
| `js/sprites.js`    | Prozedural erzeugte Pixel-Grafik (Gelände, Bäume, Häuser, Figuren, Icons) |
| `js/world.js`      | Inselgenerierung (Wald, See, Felsen), Nebel des Krieges, Wegfindung (A*), Straßen, Gelände-Cache |
| `js/entities.js`   | Spiellogik: Bauen, Straßen, Handwerker, Bewohner, Berufe (`G.JOBS`), Natur, Effekte |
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
- Neuer Beruf: Eintrag in `G.JOBS` (`entities.js`) mit `find`, `hit`, `finish`.
- Ideen: Träger und Lager, Straßen abreißen, Nahrung (Fisch) verbrauchen, Speichern, Erkundung, Militär.
