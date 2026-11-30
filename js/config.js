// Globale Konfiguration & Spieldaten. Neue Gebäude/Rohstoffe hier eintragen.
window.G = window.G || {};

G.CFG = {
  MAP_SIZE: 44,          // Kartengröße in Kacheln
  TILE_W: 32,            // Pixelbreite einer Iso-Kachel
  TILE_H: 16,            // Pixelhöhe einer Iso-Kachel
  SEED: 1337,            // Zufalls-Seed für die Insel
  UNIT_SPEED: 1.7,       // Kacheln pro Sekunde
  ROAD_SPEED: 1.8,       // Tempo-Faktor auf Straßen
  UNIT_SIGHT: 2,         // Sichtradius laufender Figuren
  MIN_ZOOM: 1,
  MAX_ZOOM: 6,
  SAPLING_TIME: 30,      // Sekunden: Setzling -> junger Baum
  YOUNG_TIME: 35,        // Sekunden: junger Baum -> ausgewachsen
  STUMP_TIME: 60,        // Sekunden, bis ein Baumstumpf verschwindet
};

// Rohstoffe (Reihenfolge = Anzeige in der Leiste)
G.RESOURCES = {
  wood:  { name: 'Holz',  start: 10 },
  stone: { name: 'Stein', start: 6 },
  fish:  { name: 'Fisch', start: 0 },
};

// Gebäude-Definitionen. job = Beruf des Bewohners (Logik in entities.js -> JOBS)
G.BUILDINGS = {
  hq: { name: 'Hauptquartier', size: 2, sight: 7, buildable: false },
  lumberjack: {
    name: 'Holzfällerhütte', desc: 'Ein Holzfäller fällt Bäume in der Nähe und liefert Holz.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 2 }, buildTime: 14,
    job: 'woodcutter', jobName: 'Holzfäller', produces: 'wood', workRadius: 8, workTime: 4.5, restTime: 2.5,
  },
  forester: {
    name: 'Försterhaus', desc: 'Ein Förster pflanzt neue Bäume, die mit der Zeit heranwachsen.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4 }, buildTime: 12,
    job: 'forester', jobName: 'Förster', produces: null, workRadius: 6, workTime: 3, restTime: 4,
  },
  quarry: {
    name: 'Steinbruch', desc: 'Ein Steinmetz schlägt Steine aus Felsen in der Nähe.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5 }, buildTime: 15,
    job: 'stonecutter', jobName: 'Steinmetz', produces: 'stone', workRadius: 7, workTime: 5, restTime: 3,
  },
  fisher: {
    name: 'Fischerhütte', desc: 'Ein Fischer angelt an Ufern in der Nähe. Am besten an einem See bauen.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 13,
    job: 'fisher', jobName: 'Fischer', produces: 'fish', workRadius: 6, workTime: 6, restTime: 3,
  },
};

// Startbevölkerung im Hauptquartier
G.START_POP = { residents: 6, builders: 2 };

const hasDone = (s, type) => s.buildings.some(b => b.type === type && b.state === 'done');
// Aufgaben (Quests) – werden der Reihe nach abgearbeitet
G.QUESTS = [
  { text: 'Baue eine Holzfällerhütte in der Nähe des Waldes.',
    done: s => s.buildings.some(b => b.type === 'lumberjack') },
  { text: 'Warte, bis die Handwerker die Hütte errichtet haben.',
    done: s => hasDone(s, 'lumberjack') },
  { text: 'Ein Bewohner zieht ein und wird Holzfäller.',
    done: s => s.buildings.some(b => b.type === 'lumberjack' && b.workerHome) },
  { text: 'Produziere 10 Holz.', goal: 10,
    progress: s => s.stats.wood, done: s => s.stats.wood >= 10 },
  { text: 'Baue ein Försterhaus, damit der Wald nachwächst.',
    done: s => hasDone(s, 'forester') },
  { text: 'Baue einen Steinbruch bei den Felsen im Norden.',
    done: s => hasDone(s, 'quarry') },
  { text: 'Baue 5 Steine ab.', goal: 5,
    progress: s => s.stats.stone, done: s => s.stats.stone >= 5 },
  { text: 'Baue eine Fischerhütte am See im Südwesten.',
    done: s => hasDone(s, 'fisher') },
  { text: 'Fange 5 Fische.', goal: 5,
    progress: s => s.stats.fish, done: s => s.stats.fish >= 5 },
  { text: 'Baue eine Straße mit mindestens 5 Feldern. Darauf laufen alle schneller.', goal: 5,
    progress: s => s.stats.roads, done: s => s.stats.roads >= 5 },
];
