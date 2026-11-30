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
  FIELD_SOWN_TIME: 25,   // Sekunden: gesät -> wächst
  FIELD_GROW_TIME: 35,   // Sekunden: wächst -> reif
  MEAL_INTERVAL: 150,    // Sekunden, die ein Brot satt hält (Maßstab für "Brot-Einheiten")
  HUNGRY_FACTOR: 1.6,    // hungrige Arbeiter brauchen so viel länger
  BIRTH_BREAD: 3,        // Nahrung (in Brot-Einheiten) pro neuem Bewohner
  OUT_MAX: 6,            // so viele Waren stapeln sich höchstens vor einem Betrieb
  IN_BUFFER: 3,          // Vorrat an Zutaten, den Träger einem Verarbeiter bringen
  DONKEY_SPEED: 1.6,     // Esel laufen so viel schneller als Menschen
  DONKEY_LOAD: 2,        // Waren pro Esel
  MAX_DONKEYS: 10,
  DEER_MAX: 8,           // Wild auf der Insel
  DEER_RESPAWN: 40,      // Sekunden bis neues Wild erscheint
  BIRTH_INTERVAL: 20,    // Sekunden zwischen zwei neuen Bewohnern
  UPGRADE_TIME: 16,      // Sekunden Bauzeit für eine Ausbaustufe
  REFUND: 0.5,           // Anteil der Baukosten beim Abriss fertiger Gebäude
};

// Rohstoff-Kategorien
G.RES_CATS = {
  material: 'Baumaterialien',
  food: 'Nahrungsmittel',
};
// Rohstoffe. food = Sekunden, die ein Stück satt hält (essbar); ohne food = Zutat zum Weiterverarbeiten
G.RESOURCES = {
  wood:   { name: 'Holz',   cat: 'material', start: 10 },
  stone:  { name: 'Stein',  cat: 'material', start: 6 },
  bread:  { name: 'Brot',   cat: 'food', food: 150, start: 0 },
  cheese: { name: 'Käse',   cat: 'food', food: 120, start: 0 },
  meat:   { name: 'Fleisch', cat: 'food', food: 100, start: 0 },
  fish:   { name: 'Fisch',  cat: 'food', food: 60, start: 0 },
  wheat:  { name: 'Weizen', cat: 'food', start: 0 },
  flour:  { name: 'Mehl',   cat: 'food', start: 0 },
  milk:   { name: 'Milch',  cat: 'food', start: 0 },
};

// Gebäude-Kategorien für das Baumenü
G.BUILD_CATS = {
  material: 'Baumaterial',
  food: 'Nahrung',
  logistics: 'Lager & Transport',
};

// Gebäude-Definitionen. job = Beruf des Bewohners (Logik in entities.js -> JOBS)
G.BUILDINGS = {
  hq: { name: 'Hauptquartier', size: 2, sight: 7, buildable: false, storage: true,
    // Ausbaustufen: cap = Platz pro Rohstoff, house = Wohnplätze, cost = Kosten für diese Stufe
    levels: [{ cap: 40, house: 25 }, { cap: 80, house: 40, cost: { wood: 12, stone: 8 } }, { cap: 120, house: 55, cost: { wood: 20, stone: 15 } }] },
  lumberjack: {
    name: 'Holzfällerhütte', cat: 'material', desc: 'Ein Holzfäller fällt Bäume in der Nähe und liefert Holz.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 2 }, buildTime: 14,
    job: 'woodcutter', jobName: 'Holzfäller', produces: 'wood', from: ['tree', 'Baum'], workRadius: 5, workTime: 4.5, restTime: 2.5,
  },
  forester: {
    name: 'Försterhaus', cat: 'material', desc: 'Ein Förster pflanzt neue Bäume, die mit der Zeit heranwachsen.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4 }, buildTime: 12,
    job: 'forester', jobName: 'Förster', produces: null, from: ['sapling', 'Setzling'], workRadius: 4, workTime: 3, restTime: 4,
  },
  quarry: {
    name: 'Steinbruch', cat: 'material', desc: 'Ein Steinmetz schlägt Steine aus Felsen in der Nähe.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5 }, buildTime: 15,
    job: 'stonecutter', jobName: 'Steinmetz', produces: 'stone', from: ['rock', 'Fels'], workRadius: 4, workTime: 5, restTime: 3,
  },
  fisher: {
    name: 'Fischerhütte', cat: 'food', desc: 'Ein Fischer angelt an Ufern in der Nähe. Am besten an einem See bauen.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 13,
    job: 'fisher', jobName: 'Fischer', produces: 'fish', from: ['water', 'Ufer'], workRadius: 4, workTime: 6, restTime: 3,
  },
  farm: {
    name: 'Getreidefarm', cat: 'food', desc: 'Ein Bauer legt rundherum Weizenfelder an und erntet sie. Lass Platz um die Farm frei.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 14,
    job: 'farmer', jobName: 'Bauer', produces: 'wheat', from: ['field', 'Feld'], workRadius: 2, maxFields: 6, workTime: 3.5, restTime: 2,
  },
  mill: {
    name: 'Windmühle', cat: 'food', desc: 'Der Müller mahlt Weizen zu Mehl. Träger bringen ihm den Weizen. Groß: braucht 2×2 Felder.',
    size: 2, sight: 5, buildable: true, cost: { wood: 8, stone: 4 }, buildTime: 24,
    job: 'miller', jobName: 'Müller', produces: 'flour', input: 'wheat', workTime: 6, restTime: 1.5,
  },
  bakery: {
    name: 'Bäckerei', cat: 'food', desc: 'Der Bäcker backt aus Mehl Brot. Brot macht am längsten satt.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 3 }, buildTime: 16,
    job: 'baker', jobName: 'Bäcker', produces: 'bread', input: 'flour', workTime: 7, restTime: 1.5,
  },
  hunter: {
    name: 'Jagdhaus', cat: 'food', desc: 'Ein Jäger jagt Wild in der Umgebung und liefert Fleisch.',
    size: 1, sight: 5, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 12,
    job: 'hunter', jobName: 'Jäger', produces: 'meat', from: ['deer', 'Wild'], workRadius: 7, workTime: 2.4, restTime: 4,
  },
  cowfarm: {
    name: 'Kuhfarm', cat: 'food', desc: 'Ein Hirte hält drei Kühe und melkt sie. Liefert Milch.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 2 }, buildTime: 15,
    job: 'herder', jobName: 'Hirte', produces: 'milk', from: ['cow', 'Kuh'], cows: 3, workRadius: 2, workTime: 4, restTime: 4,
  },
  dairy: {
    name: 'Käserei', cat: 'food', desc: 'Ein Käser macht aus Milch Käse. Träger bringen ihm die Milch.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 3 }, buildTime: 15,
    job: 'cheesemaker', jobName: 'Käser', produces: 'cheese', input: 'milk', workTime: 8, restTime: 1.5,
  },
  warehouse: {
    name: 'Lagerhaus', cat: 'logistics', desc: 'Weiteres Lager. Träger bringen Waren zum nächsten Lager, so werden die Wege kürzer.',
    size: 1, sight: 5, buildable: true, cost: { wood: 6, stone: 4 }, buildTime: 18, storage: true,
    levels: [{ cap: 30, house: 10 }, { cap: 60, house: 15, cost: { wood: 8, stone: 6 } }, { cap: 90, house: 20, cost: { wood: 14, stone: 10 } }],
  },
  donkeyfarm: {
    name: 'Eselfarm', cat: 'logistics', desc: 'Züchtet aus 2 Weizen einen Esel. Esel tragen 2 Waren und sind schneller als Träger.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 2 }, buildTime: 15,
    job: 'breeder', jobName: 'Eselzüchter', produces: 'donkey', input: 'wheat', inputPer: 2, workTime: 20, restTime: 2,
  },
};

// Startbevölkerung im Hauptquartier (freie Bewohner arbeiten als Träger)
G.START_POP = { residents: 10, builders: 2 };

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
  { text: 'Baue eine Getreidefarm mit Platz für Felder rundherum.',
    done: s => hasDone(s, 'farm') },
  { text: 'Ernte 5 Weizen.', goal: 5,
    progress: s => s.stats.wheat, done: s => s.stats.wheat >= 5 },
  { text: 'Baue eine Windmühle, die Weizen zu Mehl mahlt.',
    done: s => hasDone(s, 'mill') },
  { text: 'Baue eine Bäckerei und backe 5 Brot.', goal: 5,
    progress: s => s.stats.bread, done: s => s.stats.bread >= 5 },
  { text: 'Satte Arbeiter schaffen mehr. Mit genug Nahrung im Lager kommt ein neuer Bewohner.',
    done: s => s.stats.born >= 1 },
  { text: 'Baue ein Lagerhaus, damit die Träger kürzere Wege haben.',
    done: s => hasDone(s, 'warehouse') },
  { text: 'Baue ein Jagdhaus und erjage 3 Fleisch.', goal: 3,
    progress: s => s.stats.meat, done: s => s.stats.meat >= 3 },
  { text: 'Baue eine Kuhfarm und eine Käserei. Mache 3 Käse.', goal: 3,
    progress: s => s.stats.cheese, done: s => s.stats.cheese >= 3 },
  { text: 'Baue eine Eselfarm und züchte deinen ersten Esel.',
    done: s => s.stats.donkey >= 1 },
];
