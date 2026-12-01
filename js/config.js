// Globale Konfiguration & Spieldaten. Neue Gebäude/Rohstoffe hier eintragen.
window.G = window.G || {};

G.CFG = {
  MAP_SIZE: 72,          // Kartengröße in Kacheln (Hauptinsel + ferne Insel)
  MAIN_C: 22,            // Mitte der Hauptinsel
  MAIN_R: 18.5,          // Radius der Hauptinsel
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
  VEIN_AMOUNT: 30,       // Erz/Kohle pro Ader im Gebirge
  HOUSE_CHECK: 10,       // Sekunden: Wohnhaus prüft, ob es aufsteigen kann
  HAPPY_TIME: 60,        // Sekunden, bis die Zufriedenheit von leer auf voll steigt (oder umgekehrt)
  LEAVE_INTERVAL: 30,    // Sekunden zwischen zwei Wegzügen aus einem unversorgten Haus
  AUTOSAVE: 20,          // Sekunden zwischen automatischen Speicherungen
  SPEEDS: [1, 2, 4],     // wählbare Spielgeschwindigkeiten
  DAY_LENGTH: 300,       // Sekunden für einen Tag-Nacht-Wechsel
  SHIP_SPEED: 2.6,       // Kacheln pro Sekunde auf dem Wasser
  SCOUT_SIGHT: 4,        // Sichtradius des Spähers
  TRADE_INTERVAL: 10,    // Sekunden zwischen automatischen Markt-Geschäften
  TAX_GOLD: 2,           // Gold, das ein Kaufmannshaus pro Bedarfsrunde zahlt
  // Expedition zur fernen Insel: wer mitfährt und was sie kostet
  EXPEDITION: { residents: 3, builders: 1, cost: { wood: 8, tools: 2 } },
};

// Rohstoff-Kategorien und Untergruppen
G.RES_CATS = {
  material: 'Baumaterialien & Waren',
  food: 'Nahrungsmittel',
};
G.RES_SUBS = {
  build: 'Baustoffe', metal: 'Bergbau & Metall', textile: 'Textil', trade: 'Handel',
  eat: 'Essbar', ingredient: 'Zutaten', drink: 'Getränke & Gewürze',
};
// Rohstoffe. food = Sekunden, die ein Stück satt hält (essbar)
G.RESOURCES = {
  wood:   { name: 'Holz',     cat: 'material', sub: 'build', start: 10 },
  stone:  { name: 'Stein',    cat: 'material', sub: 'build', start: 6 },
  tools:  { name: 'Werkzeug', cat: 'material', sub: 'metal', start: 8 },
  ore:    { name: 'Erz',      cat: 'material', sub: 'metal', start: 0 },
  coal:   { name: 'Kohle',    cat: 'material', sub: 'metal', start: 0 },
  iron:   { name: 'Eisen',    cat: 'material', sub: 'metal', start: 0 },
  wool:   { name: 'Wolle',    cat: 'material', sub: 'textile', start: 0 },
  cloth:  { name: 'Stoff',    cat: 'material', sub: 'textile', start: 0 },
  gold:   { name: 'Gold',     cat: 'material', sub: 'trade', start: 0 },
  bread:  { name: 'Brot',     cat: 'food', sub: 'eat', food: 150, start: 0 },
  cheese: { name: 'Käse',     cat: 'food', sub: 'eat', food: 120, start: 0 },
  meat:   { name: 'Fleisch',  cat: 'food', sub: 'eat', food: 100, start: 0 },
  fish:   { name: 'Fisch',    cat: 'food', sub: 'eat', food: 60, start: 0 },
  wheat:  { name: 'Weizen',   cat: 'food', sub: 'ingredient', start: 0 },
  flour:  { name: 'Mehl',     cat: 'food', sub: 'ingredient', start: 0 },
  milk:   { name: 'Milch',    cat: 'food', sub: 'ingredient', start: 0 },
  water:  { name: 'Wasser',   cat: 'food', sub: 'ingredient', start: 0 },
  beer:   { name: 'Bier',     cat: 'food', sub: 'drink', start: 0 },
  spice:  { name: 'Gewürze',  cat: 'food', sub: 'drink', start: 0 },
};
// Marktpreise in Gold: Verkaufen bringt den Preis, Kaufen kostet das Doppelte
G.PRICES = { wood: 2, stone: 2, tools: 8, ore: 3, coal: 3, iron: 6, wool: 3, cloth: 7, bread: 4, cheese: 4, meat: 3, fish: 2,
  wheat: 1, flour: 2, milk: 1, water: 1, beer: 4, spice: 10 };

// Gebäude-Kategorien für das Baumenü
G.BUILD_CATS = {
  material: 'Baumaterial',
  food: 'Nahrung',
  living: 'Wohnen & Waren',
  logistics: 'Lager & Transport',
  military: 'Militär',
};

// Gebäude-Definitionen. job = Beruf (Logik in entities.js -> JOBS)
// inputs = Zutaten pro Arbeitsgang ({ food: 1 } = beliebige Nahrung), outPer = Waren pro Arbeitsgang
// terrain: 'mountain' = nur im Gebirge baubar; unlock: 'citizens' = erst mit einem Bürgerhaus
G.BUILDINGS = {
  hq: { name: 'Hauptquartier', size: 2, sight: 7, buildable: false, storage: true,
    // Ausbaustufen: cap = Platz pro Rohstoff, house = Wohnplätze, cost = Kosten für diese Stufe
    levels: [{ cap: 40, house: 15 }, { cap: 80, house: 20, cost: { wood: 12, stone: 8 } }, { cap: 120, house: 25, cost: { wood: 20, stone: 15 } }] },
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
  coalmine: {
    name: 'Kohlemine', cat: 'material', desc: 'Nur im Gebirge. Bergleute fördern Kohle aus einer Kohleader in Reichweite.',
    size: 1, sight: 4, buildable: true, cost: { wood: 6, stone: 2 }, buildTime: 16, terrain: 'mountain',
    job: 'miner', jobName: 'Bergmann', produces: 'coal', inputs: {}, outPer: 2, vein: 'coal', from: ['coalVein', 'Kohleader'], workRadius: 2, workTime: 8, restTime: 1.5,
  },
  oremine: {
    name: 'Erzmine', cat: 'material', desc: 'Nur im Gebirge. Bergleute fördern Erz aus einer Erzader in Reichweite.',
    size: 1, sight: 4, buildable: true, cost: { wood: 6, stone: 2 }, buildTime: 16, terrain: 'mountain',
    job: 'miner', jobName: 'Bergmann', produces: 'ore', inputs: {}, outPer: 2, vein: 'ore', from: ['oreVein', 'Erzader'], workRadius: 2, workTime: 8, restTime: 1.5,
  },
  smelter: {
    name: 'Schmelze', cat: 'material', desc: 'Schmilzt Erz mit Kohle zu Eisen.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 6 }, buildTime: 18,
    job: 'smelter', jobName: 'Schmelzer', produces: 'iron', inputs: { ore: 1, coal: 1 }, workTime: 9, restTime: 1.5,
  },
  toolsmith: {
    name: 'Werkzeugschmied', cat: 'material', desc: 'Schmiedet aus Eisen und Holz Werkzeug. Jeder neue Arbeiter braucht eins.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 4 }, buildTime: 16,
    job: 'smith', jobName: 'Schmied', produces: 'tools', inputs: { iron: 1, wood: 1 }, workTime: 10, restTime: 1.5,
  },
  fisher: {
    name: 'Fischerhütte', cat: 'food', desc: 'Ein Fischer angelt an Ufern in der Nähe. Braucht kein Werkzeug – gut für den Anfang.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 13, noTool: true,
    job: 'fisher', jobName: 'Fischer', produces: 'fish', from: ['water', 'Ufer'], workRadius: 4, workTime: 6, restTime: 3,
  },
  hunter: {
    name: 'Jagdhaus', cat: 'food', desc: 'Ein Jäger jagt Wild in der Umgebung und liefert Fleisch.',
    size: 1, sight: 5, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 12,
    job: 'hunter', jobName: 'Jäger', produces: 'meat', from: ['deer', 'Wild'], workRadius: 7, workTime: 2.4, restTime: 4,
  },
  well: {
    name: 'Brunnen', cat: 'food', desc: 'Liefert Wasser für Bäckerei, Brauerei und Eselfarm. Kann überall stehen.',
    size: 1, sight: 3, buildable: true, cost: { wood: 2, stone: 3 }, buildTime: 10,
    job: 'waterman', jobName: 'Brunnenwart', produces: 'water', inputs: {}, workTime: 5, restTime: 1,
  },
  farm: {
    name: 'Getreidefarm', cat: 'food', desc: 'Ein Bauer legt rundherum Weizenfelder an und erntet sie. Lass Platz um die Farm frei.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 1 }, buildTime: 14,
    job: 'farmer', jobName: 'Bauer', produces: 'wheat', from: ['field', 'Feld'], workRadius: 2, maxFields: 6, workTime: 3.5, restTime: 2,
  },
  mill: {
    name: 'Windmühle', cat: 'food', desc: 'Der Müller mahlt Weizen zu Mehl. Groß: braucht 2×2 Felder.',
    size: 2, sight: 5, buildable: true, cost: { wood: 8, stone: 4 }, buildTime: 24,
    job: 'miller', jobName: 'Müller', produces: 'flour', inputs: { wheat: 1 }, workTime: 6, restTime: 1.5,
  },
  bakery: {
    name: 'Bäckerei', cat: 'food', desc: 'Der Bäcker backt aus Mehl und Wasser Brot. Brot macht am längsten satt.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 3 }, buildTime: 16,
    job: 'baker', jobName: 'Bäcker', produces: 'bread', inputs: { flour: 1, water: 1 }, workTime: 7, restTime: 1.5,
  },
  cowfarm: {
    name: 'Kuhfarm', cat: 'food', desc: 'Ein Hirte hält drei Kühe und melkt sie. Liefert Milch.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 2 }, buildTime: 15,
    job: 'herder', jobName: 'Hirte', produces: 'milk', from: ['cow', 'Kuh'], animal: 'cow', animals: 3, workRadius: 2, workTime: 4, restTime: 4,
  },
  dairy: {
    name: 'Käserei', cat: 'food', desc: 'Ein Käser macht aus Milch Käse.',
    size: 1, sight: 4, buildable: true, cost: { wood: 4, stone: 3 }, buildTime: 15,
    job: 'cheesemaker', jobName: 'Käser', produces: 'cheese', inputs: { milk: 1 }, workTime: 8, restTime: 1.5,
  },
  brewery: {
    name: 'Brauerei', cat: 'food', desc: 'Braut aus Weizen und Wasser Bier. Bürger wollen Bier.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 3 }, buildTime: 16,
    job: 'brewer', jobName: 'Brauer', produces: 'beer', inputs: { wheat: 1, water: 1 }, workTime: 9, restTime: 1.5,
  },
  house: {
    name: 'Wohnhaus', cat: 'living', desc: 'Sobald es fertig ist, ziehen 4 Bauern ein. Die Bewohner verbrauchen laufend Nahrung – gut versorgte Häuser wachsen und steigen auf.',
    size: 1, sight: 3, buildable: true, cost: { wood: 3, stone: 1 }, buildTime: 10, house: true,
    // Bedürfnisse wie bei Anno: rate = Stück pro Minute und Haus, 'food' = beliebige Nahrung,
    // 'cheese|meat' = Käse oder Fleisch, bonus = zusätzliche Wohnplätze (kein Pflichtbedürfnis)
    tiers: [
      { name: 'Bauernhaus', who: 'Bauern', slots: 4, needs: [{ k: 'food', rate: 1 }] },
      { name: 'Bürgerhaus', who: 'Bürger', slots: 6, upCost: { wood: 2, stone: 1 },
        needs: [{ k: 'food', rate: 1 }, { k: 'bread', rate: 0.5 }, { k: 'cheese|meat', rate: 0.5 }, { k: 'beer', rate: 0.5 }, { k: 'cloth', rate: 0.25, bonus: 2 }] },
      { name: 'Kaufmannshaus', who: 'Kaufleute', slots: 8, upCost: { wood: 2, stone: 2, gold: 2 }, tax: 2,
        needs: [{ k: 'food', rate: 1 }, { k: 'bread', rate: 0.5 }, { k: 'cheese|meat', rate: 0.5 }, { k: 'beer', rate: 0.5 }, { k: 'cloth', rate: 0.5 }, { k: 'spice', rate: 0.5 }] },
    ],
  },
  sheepfarm: {
    name: 'Schäferei', cat: 'living', desc: 'Ein Schäfer hält drei Schafe und schert sie. Liefert Wolle.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 2 }, buildTime: 14, unlock: 'citizens',
    job: 'shepherd', jobName: 'Schäfer', produces: 'wool', from: ['sheep', 'Schaf'], animal: 'sheep', animals: 3, workRadius: 2, workTime: 4, restTime: 4,
  },
  weaver: {
    name: 'Weberei', cat: 'living', desc: 'Webt aus Wolle Stoff. Bürgerhäuser mit Stoff bekommen 2 Wohnplätze mehr.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 3 }, buildTime: 15, unlock: 'citizens',
    job: 'weaverJob', jobName: 'Weber', produces: 'cloth', inputs: { wool: 1 }, workTime: 8, restTime: 1.5,
  },
  warehouse: {
    name: 'Lagerhaus', cat: 'logistics', desc: 'Weiteres Lager. Träger bringen Waren zum nächsten Lager, so werden die Wege kürzer.',
    size: 1, sight: 5, buildable: true, cost: { wood: 6, stone: 4 }, buildTime: 18, storage: true,
    levels: [{ cap: 30, house: 5 }, { cap: 60, house: 5, cost: { wood: 8, stone: 6 } }, { cap: 90, house: 5, cost: { wood: 14, stone: 10 } }],
  },
  market: {
    name: 'Markt', cat: 'logistics', desc: 'Handel mit Gold: Überschüsse verkaufen, knappe Waren kaufen – per Knopf oder automatisch.',
    size: 1, sight: 4, buildable: true, cost: { wood: 6, stone: 4 }, buildTime: 16, market: true,
  },
  harbor: {
    name: 'Hafen', cat: 'logistics', desc: 'Nur an der Küste. Mit Schiff: Expedition zur fernen Insel, Siedler und Handwerker übersetzen.',
    size: 1, sight: 6, buildable: true, cost: { wood: 10, stone: 4 }, buildTime: 20, terrain: 'coast', storage: true, harbor: true,
    levels: [{ cap: 20, house: 0 }],
  },
  kontor: {
    name: 'Kontor', desc: 'Hafen und Lager auf der fernen Insel.', size: 1, sight: 7, buildable: false, storage: true, harbor: true,
    levels: [{ cap: 20, house: 4 }],
  },
  goldmine: {
    name: 'Goldmine', cat: 'material', desc: 'Nur im Gebirge der fernen Insel. Bergleute fördern Gold aus einer Goldader.',
    size: 1, sight: 4, buildable: true, cost: { wood: 6, stone: 3 }, buildTime: 18, terrain: 'mountain', island: 2,
    job: 'miner', jobName: 'Bergmann', produces: 'gold', inputs: {}, vein: 'gold', from: ['goldVein', 'Goldader'], workRadius: 2, workTime: 10, restTime: 1.5,
  },
  spicefarm: {
    name: 'Gewürzplantage', cat: 'food', desc: 'Nur auf der fernen Insel. Baut Gewürze an – Kaufleute verlangen danach.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 2 }, buildTime: 15, island: 2,
    job: 'spicer', jobName: 'Gewürzbauer', produces: 'spice', inputs: {}, workTime: 14, restTime: 2,
  },
  watchtower: {
    name: 'Wachturm', cat: 'military', desc: 'Sieht sehr weit. Ein Späher zieht von hier los und erkundet unbekanntes Land.',
    size: 1, sight: 13, buildable: true, cost: { wood: 6, stone: 6 }, buildTime: 20,
    job: 'scout', jobName: 'Späher', produces: null, from: ['fog', 'unerforschte Felder'], workRadius: 22, workTime: 1.5, restTime: 5,
  },
  donkeyfarm: {
    name: 'Eselfarm', cat: 'logistics', desc: 'Züchtet aus 2 Weizen und Wasser einen Esel. Esel tragen 2 Waren und sind schneller als Träger.',
    size: 1, sight: 4, buildable: true, cost: { wood: 5, stone: 2 }, buildTime: 15,
    job: 'breeder', jobName: 'Eselzüchter', produces: 'donkey', inputs: { wheat: 2, water: 1 }, workTime: 20, restTime: 2,
  },
};
G.UNLOCKS = { citizens: '1 Bürgerhaus' };

// Startbevölkerung im Hauptquartier (freie Bewohner arbeiten als Träger)
G.START_POP = { residents: 10, builders: 2 };

const hasDone = (s, type) => s.buildings.some(b => b.type === type && b.state === 'done');
// Aufgaben (Quests) – werden der Reihe nach abgearbeitet
G.QUESTS = [
  { text: 'Baue eine Holzfällerhütte in der Nähe des Waldes.',
    done: s => s.buildings.some(b => b.type === 'lumberjack') },
  { text: 'Warte, bis die Handwerker die Hütte errichtet haben.',
    done: s => hasDone(s, 'lumberjack') },
  { text: 'Ein Bewohner zieht ein und wird Holzfäller. Dafür braucht er ein Werkzeug.',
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
  { text: 'Baue einen Brunnen. Bäcker und Brauer brauchen Wasser.',
    done: s => hasDone(s, 'well') },
  { text: 'Baue eine Bäckerei und backe 5 Brot.', goal: 5,
    progress: s => s.stats.bread, done: s => s.stats.bread >= 5 },
  { text: 'Baue ein Wohnhaus. Sobald es fertig ist, ziehen 4 neue Bewohner ein.',
    done: s => hasDone(s, 'house') },
  { text: 'Versorge deine Wohnhäuser mit Nahrung – dann ziehen neue Bewohner ein.',
    done: s => s.stats.born >= 1 },
  { text: 'Baue ein Lagerhaus, damit die Träger kürzere Wege haben.',
    done: s => hasDone(s, 'warehouse') },
  { text: 'Baue ein Jagdhaus und erjage 3 Fleisch.', goal: 3,
    progress: s => s.stats.meat, done: s => s.stats.meat >= 3 },
  { text: 'Baue eine Kuhfarm und eine Käserei. Mache 3 Käse.', goal: 3,
    progress: s => s.stats.cheese, done: s => s.stats.cheese >= 3 },
  { text: 'Baue im Gebirge eine Kohlemine und eine Erzmine.',
    done: s => hasDone(s, 'coalmine') && hasDone(s, 'oremine') },
  { text: 'Baue Schmelze und Werkzeugschmied. Stelle 3 Werkzeuge her.', goal: 3,
    progress: s => s.stats.tools, done: s => s.stats.tools >= 3 },
  { text: 'Baue eine Brauerei und braue 3 Bier.', goal: 3,
    progress: s => s.stats.beer, done: s => s.stats.beer >= 3 },
  { text: 'Ein zufriedenes Wohnhaus steigt zum Bürgerhaus auf (Brot, Käse oder Fleisch und Bier im Lager).',
    done: s => s.buildings.some(b => b.type === 'house' && b.tier === 2) },
  { text: 'Bürger schalten die Weberei frei. Webe 3 Stoff.', goal: 3,
    progress: s => s.stats.cloth, done: s => s.stats.cloth >= 3 },
  { text: 'Baue eine Eselfarm und züchte deinen ersten Esel.',
    done: s => s.stats.donkey >= 1 },
  { text: 'Baue einen Wachturm. Sein Späher erkundet die Insel.',
    done: s => hasDone(s, 'watchtower') },
  { text: 'Baue einen Hafen an der Küste.',
    done: s => hasDone(s, 'harbor') },
  { text: 'Schicke im Hafen eine Expedition zur fernen Insel im Südosten.',
    done: s => hasDone(s, 'kontor') },
  { text: 'Baue auf der fernen Insel eine Gewürzplantage und eine Goldmine.',
    done: s => hasDone(s, 'spicefarm') && hasDone(s, 'goldmine') },
  { text: 'Baue einen Markt und verkaufe Überschüsse für Gold.',
    done: s => hasDone(s, 'market') && (s.stats.sold || 0) >= 1 },
  { text: 'Ein zufriedenes Bürgerhaus wird zum Kaufmannshaus (zusätzlich Stoff, Gewürze und Gold).',
    done: s => s.buildings.some(b => b.type === 'house' && b.tier === 3) },
];
