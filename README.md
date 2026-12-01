# Inselsiedler – Aufbau-Spiel (Demo)

Ein isometrisches Aufbau-Spiel im Pixel-Stil, inspiriert von „Die Siedler“, Age of Empires und Anno.
Läuft komplett im Browser, ohne Installation und ohne Build-Schritt. Für Touch optimiert, funktioniert aber auch mit der Maus.

## Starten

Wegen der Schriftart und für saubere Pfade am besten über einen kleinen lokalen Server:

```bash
python3 -m http.server 8000
# dann im Browser: http://localhost:8000
```

Zum Testen geht es schneller mit `?speed=5` (z. B. `http://localhost:8000/?speed=5`), `?neu` startet ohne gespeicherten Spielstand.

**Spielstand:** wird automatisch alle 20 s im Browser gespeichert (und beim Schließen). Im Menü (☰) gibt es „Jetzt speichern“, „Neu starten“,
Ton und Spielgeschwindigkeit (1×/2×/4×, auch über den Knopf oben rechts).

## Steuerung

| Aktion          | Touch                     | Maus / Tastatur              |
|-----------------|---------------------------|------------------------------|
| Karte bewegen   | mit einem Finger wischen  | ziehen, Pfeiltasten / WASD   |
| Zoomen          | Pinch, Knöpfe + / −       | Mausrad, + / −               |
| Gebäude wählen  | antippen                  | anklicken                    |
| Bauen           | „Bauen“ → Gebäude → Feld antippen → ✓ | Feld anklicken (platziert direkt), Esc bricht ab |
| Straße bauen    | „Bauen“ → Straße → Start antippen → Ziel antippen → ✓ | Start und Ziel anklicken → ✓ |
| Abreißen        | Abriss-Knopf neben „Bauen“ → Gebäude/Straße antippen → ✓, oder im Infofenster „Abreißen“ (2× tippen) | genauso |

## Spielablauf

Hauptquartier auf einer Insel, Nebel des Krieges. Östlich liegt ein Wald, im Norden ein Steinvorkommen, im Südwesten ein See.
Jedes Gebäude wird von einem Handwerker gebaut (Fundament → Gerüst → Haus), danach zieht ein Bewohner ein und übernimmt den Beruf.

| Gebäude          | Kosten          | Beruf      | Arbeit |
|------------------|-----------------|------------|--------|
| Holzfällerhütte  | 4 Holz, 2 Stein | Holzfäller | fällt Bäume → Holz |
| Försterhaus      | 4 Holz          | Förster    | pflanzt Setzlinge, die zu Bäumen heranwachsen |
| Steinbruch       | 5 Holz          | Steinmetz  | schlägt Stein aus Felsen (große Felsen: 8 Stein) |
| Fischerhütte     | 4 Holz, 1 Stein | Fischer    | angelt am Ufer → Fisch |
| Getreidefarm     | 4 Holz, 1 Stein | Bauer      | legt bis zu 6 Weizenfelder rund um die Farm an, sät und erntet → Weizen |
| Windmühle (2×2)  | 8 Holz, 4 Stein | Müller     | holt Weizen von der Farm, mahlt Mehl |
| Bäckerei         | 5 Holz, 3 Stein | Bäcker     | Mehl + Wasser → Brot |
| Jagdhaus         | 4 Holz, 1 Stein | Jäger      | jagt Wild (Hirsche) → Fleisch |
| Brunnen          | 2 Holz, 3 Stein | Brunnenwart| liefert Wasser |
| Brauerei         | 5 Holz, 3 Stein | Brauer     | Weizen + Wasser → Bier |
| Kohlemine / Erzmine | 6 Holz, 2 Stein | Bergmann | nur im Gebirge: 1 Nahrung → 2 Kohle bzw. Erz aus einer Ader (je 30) |
| Schmelze         | 4 Holz, 6 Stein | Schmelzer  | Erz + Kohle → Eisen |
| Werkzeugschmied  | 5 Holz, 4 Stein | Schmied    | Eisen + Holz → Werkzeug |
| Wohnhaus         | 3 Holz, 1 Stein | –          | 4 Wohnplätze, steigt zum Bürgerhaus auf (6 Plätze, mit Stoff 8) |
| Schäferei 🔒     | 5 Holz, 2 Stein | Schäfer    | 3 Schafe → Wolle (ab 1 Bürgerhaus) |
| Weberei 🔒       | 5 Holz, 3 Stein | Weber      | Wolle → Stoff (ab 1 Bürgerhaus) |
| Kuhfarm          | 5 Holz, 2 Stein | Hirte      | hält 3 Kühe und melkt sie → Milch |
| Käserei          | 4 Holz, 3 Stein | Käser      | macht aus Milch Käse |
| Lagerhaus        | 6 Holz, 4 Stein | –          | zusätzliches Lager, kürzere Trägerwege |
| Eselfarm         | 5 Holz, 2 Stein | Eselzüchter| 2 Weizen + Wasser → Esel (max. 10) |
| Straße           | kostenlos       | –          | Figuren laufen darauf 1,8× so schnell |

**Arbeitsbereich:** Jede Hütte arbeitet in einem eckigen Feld-Quadrat rund um sich (beim Platzieren grün eingezeichnet, mit Anzahl der Bäume/Felsen/… im Bereich).
**Warnsymbole** über Gebäuden: durchgestrichene Quelle = nichts mehr in Reichweite, „?“ = Zutat oder Arbeiter fehlt, „!“ = voll bzw. Lager voll.
**Rezepte:** Baumenü und Infofenster zeigen, woraus etwas wird (z. B. 1× Mehl → 1× Brot) und wie lange es dauert.

**Lager ausbauen:** Hauptquartier und Lagerhäuser haben 3 Stufen. Jede Stufe erhöht den Platz pro Rohstoff und die Wohnplätze
(HQ: 40/80/120 Platz, 15/20/25 Wohnplätze; Lagerhaus: 30/60/90 Platz, je 5 Wohnplätze). Ist das Lager voll, bleiben Waren an den Betrieben liegen.

Im Baumenü sind die Gebäude in vier Kategorien sortiert: **Baumaterial**, **Nahrung**, **Wohnen & Waren**, **Lager & Transport**.

**Werkzeug:** Jeder neue Arbeiter braucht beim Einzug 1 Werkzeug (Start: 8) – außer dem Fischer. Beim Abriss kommt es zurück ins Lager.
**Gebirge:** Im Norden liegt ein Gebirge mit je 3 Erz- und Kohleadern. Minen gehen nur dort und brauchen Nahrung.
**Pausieren:** Jeder Betrieb lässt sich im Infofenster pausieren – Arbeiter und Werkzeug werden dann frei, Zutaten kommen keine mehr.
**Vorrang (★):** Betriebe mit Vorrang werden zuerst beliefert und zuerst mit Arbeitern besetzt.

**Wohnen (Anno-Stil):** Ist ein Wohnhaus fertig, ziehen sofort 4 neue Bewohner ein. Sie wohnen dort und arbeiten von dort aus als Träger oder übernehmen neue Arbeitsplätze (Bauernhaus). Liegen Brot, Käse oder Fleisch und Bier im Lager, steigt ein Haus
für 2 Holz + 1 Stein zum Bürgerhaus auf (+2 Bewohner, 6 Plätze). Bürger verbrauchen alle 2 min je 1 Brot, Käse/Fleisch und Bier – fehlt das
zweimal, ziehen sie aus. Mit Stoff bekommt ein Bürgerhaus 2 Plätze mehr. Das erste Bürgerhaus schaltet Schäferei und Weberei frei.

**Träger wie bei Siedler:** Fertige Waren bleiben am Betrieb liegen (max. 6). Freie Bewohner holen sie als Träger ab und bringen sie
zum nächsten Lager (Hauptquartier oder Lagerhaus) – erst dann sind sie nutzbar. Verarbeiter (Mühle, Bäckerei, Käserei, Eselfarm)
bekommen ihre Zutaten direkt geliefert. Esel sind 1,6× schneller und tragen 2 Waren.

**Rohstoffe:** *Baumaterialien & Waren* (Baustoffe, Bergbau & Metall, Textil) und *Nahrungsmittel* (essbar, Zutaten, Getränke).
Die obere Leiste zeigt Holz, Stein, Werkzeug und die Summe der essbaren Nahrung; Antippen öffnet die Lager-Übersicht.

**Essen & Bevölkerung:** Arbeiter essen, wenn sie hungrig werden, zuerst das sättigendste Essen:
Brot 2,5 min, Käse 2 min, Fleisch 1,7 min, Fisch 1 min. Ohne Essen arbeiten sie 1,6× langsamer.
Liegt genug Nahrung im Lager (in Brot gerechnet: halb so viel wie Arbeiter + 3), kommt alle 20 s ein neuer Bewohner – bis die Wohnplätze voll sind.

**Abriss:** Baustellen geben die vollen Kosten zurück, fertige Gebäude die Hälfte. Der Arbeiter kehrt als freier Bewohner ins Hauptquartier zurück, die Felder einer Farm verschwinden.

26 Aufgaben führen durch das Spiel.

## Aufbau des Codes

| Datei              | Inhalt |
|--------------------|--------|
| `js/config.js`     | **Spieldaten**: Gebäude, Kosten, Rohstoffe, Startbevölkerung, Aufgaben |
| `js/sprites.js`    | Prozedural erzeugte Pixel-Grafik (Gelände, Bäume, Häuser, Figuren, Icons) |
| `js/world.js`      | Inselgenerierung (Wald, See, Felsen), Nebel des Krieges, Wegfindung (A*), Straßen, Gelände-Cache |
| `js/entities.js`   | Spiellogik: Bauen, Straßen, Lager & Träger, Berufe (`G.JOBS`), Tiere, Essen, Natur, Effekte |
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
- Ideen: Erkundung, Jahreszeiten, Seefahrt, Militär.
