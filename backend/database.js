const Database = require('better-sqlite3');
const path = require('path');

function createDb(dbPath = path.join(__dirname, 'boardgame.db')) {
  const db = new Database(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gameType TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      timerEnabled INTEGER DEFAULT 0,
      timerDuration INTEGER DEFAULT 300,
      autoSwitchTurn INTEGER DEFAULT 0,
      currentTurnPlayerId INTEGER,
      turnOrder TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      finishedAt DATETIME
    );

    CREATE TABLE IF NOT EXISTS game_players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gameId INTEGER NOT NULL,
      playerId INTEGER NOT NULL,
      playerName TEXT NOT NULL,
      turnOrder INTEGER,
      score INTEGER DEFAULT 0,
      scoreDetails TEXT,
      remainingTime INTEGER,
      totalTimeUsed INTEGER DEFAULT 0,
      rank INTEGER,
      FOREIGN KEY (gameId) REFERENCES games(id),
      FOREIGN KEY (playerId) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS turn_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gameId INTEGER NOT NULL,
      gamePlayerId INTEGER NOT NULL,
      turnNumber INTEGER,
      startTime DATETIME DEFAULT CURRENT_TIMESTAMP,
      endTime DATETIME,
      duration INTEGER,
      FOREIGN KEY (gameId) REFERENCES games(id),
      FOREIGN KEY (gamePlayerId) REFERENCES game_players(id)
    );
  `);

  const columns = db.prepare("PRAGMA table_info(games)").all();
  const gameCols = columns.map(c => c.name);
  
  if (!gameCols.includes('timerEnabled')) {
    db.exec(`
      ALTER TABLE games ADD COLUMN timerEnabled INTEGER DEFAULT 0;
      ALTER TABLE games ADD COLUMN timerDuration INTEGER DEFAULT 300;
      ALTER TABLE games ADD COLUMN autoSwitchTurn INTEGER DEFAULT 0;
      ALTER TABLE games ADD COLUMN currentTurnPlayerId INTEGER;
      ALTER TABLE games ADD COLUMN turnOrder TEXT;
    `);
  }

  const gpColumns = db.prepare("PRAGMA table_info(game_players)").all();
  const gpCols = gpColumns.map(c => c.name);
  
  if (!gpCols.includes('turnOrder')) {
    db.exec(`
      ALTER TABLE game_players ADD COLUMN turnOrder INTEGER;
      ALTER TABLE game_players ADD COLUMN remainingTime INTEGER;
      ALTER TABLE game_players ADD COLUMN totalTimeUsed INTEGER DEFAULT 0;
    `);
  }

  return db;
}

let dbInstance = null;

function getDb() {
  if (!dbInstance) {
    dbInstance = createDb();
  }
  return dbInstance;
}

module.exports = {
  getDb,
  createDb
};
