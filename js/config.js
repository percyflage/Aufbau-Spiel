// Globale Konfiguration & Spieldaten. Neue Gebäude/Rohstoffe hier eintragen.
window.G = window.G || {};

G.CFG = {
  MAP_SIZE: 44,          // Kartengröße in Kacheln
  TILE_W: 32,            // Pixelbreite einer Iso-Kachel
  TILE_H: 16,            // Pixelhöhe einer Iso-Kachel
  SEED: 1337,            // Zufalls-Seed für die Insel
  UNIT_SPEED: 1.7,       // Kacheln pro Sekunde
  UNIT_SIGHT: 2,         // Sichtradius laufender Figuren
  MIN_ZOOM: 1,
  MAX_ZOOM: 6,
};

// Rohstoffe (Reihenfolge = Anzeige in der Leiste)
G.RESOURCES = {
  wood:  { name: 'Holz',  start: 10 },
  stone: { name: 'Stein', start: 6 },
};

// Gebäude-Definitionen
G.BUILDINGS = {
  hq: {
    name: 'Hauptquartier',
    size: 2,
    sight: 7,
    buildable: false,
  },
  lumberjack: {
    name: 'Holzfällerhütte',
    desc: 'Ein Holzfäller fällt Bäume in der Nähe und liefert Holz.',
    size: 1,
    sight: 4,
    buildable: true,
    cost: { wood: 4, stone: 2 },
    buildTime: 14,        // Sekunden Bauzeit (ein Handwerker)
    job: 'woodcutter',    // Beruf des Bewohners
    workRadius: 8,        // Reichweite in Kacheln
    chopTime: 4.5,        // Sekunden pro Baum
    restTime: 2.5,        // Pause in der Hütte
  },
};

// Startbevölkerung im Hauptquartier
G.START_POP = { residents: 5, builders: 2 };

// Aufgaben (Quests) – werden der Reihe nach abgearbeitet
G.QUESTS = [
  { text: 'Baue eine Holzfällerhütte in der Nähe des Waldes.',
    done: s => s.buildings.some(b => b.type === 'lumberjack') },
  { text: 'Warte, bis die Handwerker die Hütte errichtet haben.',
    done: s => s.buildings.some(b => b.type === 'lumberjack' && b.state === 'done') },
  { text: 'Ein Bewohner zieht ein und wird Holzfäller.',
    done: s => s.buildings.some(b => b.type === 'lumberjack' && b.workerHome) },
  { text: 'Produziere 10 Holz.', goal: 10,
    progress: s => s.stats.woodProduced,
    done: s => s.stats.woodProduced >= 10 },
];
