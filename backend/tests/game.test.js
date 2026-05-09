const request = require('supertest');
const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');

function createTestApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const db = new Database(':memory:');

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
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      finishedAt DATETIME
    );

    CREATE TABLE IF NOT EXISTS game_players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gameId INTEGER NOT NULL,
      playerId INTEGER NOT NULL,
      playerName TEXT NOT NULL,
      score INTEGER DEFAULT 0,
      scoreDetails TEXT,
      rank INTEGER,
      FOREIGN KEY (gameId) REFERENCES games(id),
      FOREIGN KEY (playerId) REFERENCES players(id)
    );
  `);

  // 玩家管理
  app.get('/api/players', (req, res) => {
    const players = db.prepare('SELECT * FROM players ORDER BY createdAt DESC').all();
    res.json(players);
  });

  app.post('/api/players', (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Player name is required' });
    
    const existing = db.prepare('SELECT * FROM players WHERE name = ?').get(name);
    if (existing) return res.json(existing);
    
    const result = db.prepare('INSERT INTO players (name) VALUES (?)').run(name);
    const player = db.prepare('SELECT * FROM players WHERE id = ?').get(result.lastInsertRowid);
    res.json(player);
  });

  // 游戏管理
  app.post('/api/games', (req, res) => {
    const { gameType, players } = req.body;
    if (!gameType || !players || players.length < 2) {
      return res.status(400).json({ error: 'Game type and at least 2 players are required' });
    }
    
    const gameResult = db.prepare('INSERT INTO games (gameType) VALUES (?)').run(gameType);
    const gameId = gameResult.lastInsertRowid;
    
    const insertPlayer = db.prepare(`
      INSERT INTO game_players (gameId, playerId, playerName, score, scoreDetails)
      VALUES (?, ?, ?, 0, ?)
    `);
    
    players.forEach(player => {
      insertPlayer.run(gameId, player.id, player.name, JSON.stringify({}));
    });
    
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId);
    const gamePlayers = db.prepare('SELECT * FROM game_players WHERE gameId = ?').all(gameId);
    
    res.json({ ...game, players: gamePlayers });
  });

  app.get('/api/games/:id', (req, res) => {
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    
    const players = db.prepare('SELECT * FROM game_players WHERE gameId = ?').all(req.params.id);
    res.json({ ...game, players });
  });

  app.put('/api/games/:id/players/:playerId', (req, res) => {
    const { score, scoreDetails } = req.body;
    const { id, playerId } = req.params;
    
    db.prepare(`
      UPDATE game_players 
      SET score = ?, scoreDetails = ?
      WHERE gameId = ? AND id = ?
    `).run(score, JSON.stringify(scoreDetails || {}), id, playerId);
    
    const updated = db.prepare('SELECT * FROM game_players WHERE id = ?').get(playerId);
    res.json(updated);
  });

  app.post('/api/games/:id/finish', (req, res) => {
    const { id } = req.params;
    
    const players = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY score DESC, id ASC').all(id);
    
    let rank = 1;
    let prevScore = null;
    
    players.forEach((player, index) => {
      if (prevScore !== null && player.score < prevScore) {
        rank = index + 1;
      }
      db.prepare('UPDATE game_players SET rank = ? WHERE id = ?').run(rank, player.id);
      prevScore = player.score;
    });
    
    db.prepare("UPDATE games SET status = 'finished', finishedAt = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    const updatedPlayers = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY rank').all(id);
    
    res.json({ ...game, players: updatedPlayers });
  });

  // 历史记录
  app.get('/api/games', (req, res) => {
    const games = db.prepare(`
      SELECT g.*, 
             (SELECT COUNT(*) FROM game_players gp WHERE gp.gameId = g.id) as playerCount,
             (SELECT playerName FROM game_players gp WHERE gp.gameId = g.id AND gp.rank = 1) as winner
      FROM games g 
      ORDER BY g.createdAt DESC
    `).all();
    
    res.json(games);
  });

  app.get('/api/games/:id/players', (req, res) => {
    const players = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY score DESC').all(req.params.id);
    res.json(players);
  });

  return app;
}

let app;

beforeEach(() => {
  app = createTestApp();
});

describe('Player API', () => {
  test('POST /api/players - should create a new player', async () => {
    const response = await request(app)
      .post('/api/players')
      .send({ name: 'TestPlayer' });
    
    expect(response.status).toBe(200);
    expect(response.body.name).toBe('TestPlayer');
    expect(response.body.id).toBeDefined();
  });

  test('POST /api/players - should return existing player if name exists', async () => {
    const player1 = await request(app)
      .post('/api/players')
      .send({ name: 'PlayerA' });
    
    const player2 = await request(app)
      .post('/api/players')
      .send({ name: 'PlayerA' });
    
    expect(player1.body.id).toBe(player2.body.id);
  });

  test('POST /api/players - should return 400 if no name provided', async () => {
    const response = await request(app)
      .post('/api/players')
      .send({});
    
    expect(response.status).toBe(400);
  });
});

describe('Game API', () => {
  async function createTestPlayers(count = 3) {
    const players = [];
    for (let i = 0; i < count; i++) {
      const res = await request(app)
        .post('/api/players')
        .send({ name: `Player${i + 1}` });
      players.push(res.body);
    }
    return players;
  }

  async function createTestGame(gameType = 'catan', playerCount = 3) {
    const players = await createTestPlayers(playerCount);
    const gameRes = await request(app)
      .post('/api/games')
      .send({ gameType, players });
    return { players, game: gameRes.body };
  }

  test('POST /api/games - should create a new game with players', async () => {
    const { players, game } = await createTestGame('catan', 3);
    
    expect(game.id).toBeDefined();
    expect(game.gameType).toBe('catan');
    expect(game.status).toBe('active');
    expect(game.players).toHaveLength(3);
    expect(game.players[0].score).toBe(0);
  });

  test('POST /api/games - should return 400 with less than 2 players', async () => {
    const players = await createTestPlayers(1);
    const response = await request(app)
      .post('/api/games')
      .send({ gameType: 'catan', players });
    
    expect(response.status).toBe(400);
  });

  test('GET /api/games/:id - should get game with players', async () => {
    const { game } = await createTestGame('splendor', 4);
    
    const response = await request(app)
      .get(`/api/games/${game.id}`);
    
    expect(response.status).toBe(200);
    expect(response.body.id).toBe(game.id);
    expect(response.body.players).toHaveLength(4);
  });

  test('GET /api/games/:id - should return 404 for non-existent game', async () => {
    const response = await request(app)
      .get('/api/games/9999');
    
    expect(response.status).toBe(404);
  });
});

describe('Score Update (Save Logic)', () => {
  async function createTestPlayers(count = 3) {
    const players = [];
    for (let i = 0; i < count; i++) {
      const res = await request(app)
        .post('/api/players')
        .send({ name: `Player${i + 1}` });
      players.push(res.body);
    }
    return players;
  }

  async function createTestGame(gameType = 'catan', playerCount = 3) {
    const players = await createTestPlayers(playerCount);
    const gameRes = await request(app)
      .post('/api/games')
      .send({ gameType, players });
    return { players, game: gameRes.body };
  }

  test('PUT /api/games/:id/players/:playerId - should update player score', async () => {
    const { game } = await createTestGame('catan', 3);
    const gamePlayer = game.players[0];
    
    const scoreDetails = { settlement: 2, city: 1 };
    const expectedScore = 2 * 1 + 1 * 2;
    
    const response = await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: expectedScore, scoreDetails });
    
    expect(response.status).toBe(200);
    expect(response.body.score).toBe(expectedScore);
    expect(response.body.scoreDetails).toBe(JSON.stringify(scoreDetails));
  });

  test('Score update should be persisted (save logic)', async () => {
    const { game } = await createTestGame('catan', 2);
    const gamePlayer = game.players[0];
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 5, scoreDetails: { settlement: 3, city: 1 } });
    
    const gameResponse = await request(app)
      .get(`/api/games/${game.id}`);
    
    const updatedPlayer = gameResponse.body.players.find(p => p.id === gamePlayer.id);
    expect(updatedPlayer.score).toBe(5);
  });

  test('Multiple score updates should accumulate correctly', async () => {
    const { game } = await createTestGame('catan', 2);
    const gamePlayer = game.players[0];
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 3, scoreDetails: { settlement: 3 } });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 7, scoreDetails: { settlement: 3, city: 2 } });
    
    const gameResponse = await request(app)
      .get(`/api/games/${game.id}`);
    
    const updatedPlayer = gameResponse.body.players.find(p => p.id === gamePlayer.id);
    expect(updatedPlayer.score).toBe(7);
  });
});

describe('Score Rollback', () => {
  async function createTestPlayers(count = 3) {
    const players = [];
    for (let i = 0; i < count; i++) {
      const res = await request(app)
        .post('/api/players')
        .send({ name: `Player${i + 1}` });
      players.push(res.body);
    }
    return players;
  }

  async function createTestGame(gameType = 'catan', playerCount = 3) {
    const players = await createTestPlayers(playerCount);
    const gameRes = await request(app)
      .post('/api/games')
      .send({ gameType, players });
    return { players, game: gameRes.body };
  }

  test('Should allow decreasing score (rollback)', async () => {
    const { game } = await createTestGame('catan', 3);
    const gamePlayer = game.players[0];
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 5, scoreDetails: { settlement: 5 } });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 2, scoreDetails: { settlement: 2 } });
    
    const gameResponse = await request(app)
      .get(`/api/games/${game.id}`);
    
    const updatedPlayer = gameResponse.body.players.find(p => p.id === gamePlayer.id);
    expect(updatedPlayer.score).toBe(2);
  });

  test('Should allow setting score to 0 (full rollback)', async () => {
    const { game } = await createTestGame('catan', 2);
    const gamePlayer = game.players[0];
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 8, scoreDetails: { settlement: 4, city: 2 } });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 0, scoreDetails: {} });
    
    const gameResponse = await request(app)
      .get(`/api/games/${game.id}`);
    
    const updatedPlayer = gameResponse.body.players.find(p => p.id === gamePlayer.id);
    expect(updatedPlayer.score).toBe(0);
  });

  test('Should allow negative deltas on score', async () => {
    const { game } = await createTestGame('splendor', 2);
    const gamePlayer = game.players[0];
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 10, scoreDetails: { level3: 2, level2: 2 } });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${gamePlayer.id}`)
      .send({ score: 6, scoreDetails: { level3: 1, level2: 1, level1: 1 } });
    
    const gameResponse = await request(app)
      .get(`/api/games/${game.id}`);
    
    const updatedPlayer = gameResponse.body.players.find(p => p.id === gamePlayer.id);
    expect(updatedPlayer.score).toBe(6);
  });
});

describe('Ranking System', () => {
  async function createTestPlayers(count = 3) {
    const players = [];
    for (let i = 0; i < count; i++) {
      const res = await request(app)
        .post('/api/players')
        .send({ name: `Player${i + 1}` });
      players.push(res.body);
    }
    return players;
  }

  async function createTestGame(gameType = 'catan', playerCount = 3) {
    const players = await createTestPlayers(playerCount);
    const gameRes = await request(app)
      .post('/api/games')
      .send({ gameType, players });
    return { players, game: gameRes.body };
  }

  test('Should assign correct ranks when game finishes', async () => {
    const { game } = await createTestGame('catan', 3);
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[0].id}`)
      .send({ score: 10, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[1].id}`)
      .send({ score: 5, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[2].id}`)
      .send({ score: 8, scoreDetails: {} });
    
    const response = await request(app)
      .post(`/api/games/${game.id}/finish`);
    
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('finished');
    
    const ranks = response.body.players.map(p => ({ name: p.playerName, rank: p.rank, score: p.score }));
    
    expect(ranks[0].score).toBe(10);
    expect(ranks[0].rank).toBe(1);
    expect(ranks[1].score).toBe(8);
    expect(ranks[1].rank).toBe(2);
    expect(ranks[2].score).toBe(5);
    expect(ranks[2].rank).toBe(3);
  });

  test('Should handle tied scores correctly', async () => {
    const { game } = await createTestGame('splendor', 3);
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[0].id}`)
      .send({ score: 10, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[1].id}`)
      .send({ score: 10, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[2].id}`)
      .send({ score: 5, scoreDetails: {} });
    
    const response = await request(app)
      .post(`/api/games/${game.id}/finish`);
    
    const ranks = response.body.players.map(p => ({ id: p.id, rank: p.rank, score: p.score }));
    
    expect(ranks[0].rank).toBe(1);
    expect(ranks[1].rank).toBe(1);
    expect(ranks[2].rank).toBe(3);
  });

  test('Should maintain stable order for tied players (by id)', async () => {
    const { game } = await createTestGame('catan', 4);
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[0].id}`)
      .send({ score: 7, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[1].id}`)
      .send({ score: 7, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[2].id}`)
      .send({ score: 7, scoreDetails: {} });
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[3].id}`)
      .send({ score: 5, scoreDetails: {} });
    
    const response = await request(app)
      .post(`/api/games/${game.id}/finish`);
    
    const tiedPlayers = response.body.players.filter(p => p.rank === 1);
    expect(tiedPlayers).toHaveLength(3);
    
    const idsInOrder = tiedPlayers.map(p => p.id);
    for (let i = 1; i < idsInOrder.length; i++) {
      expect(idsInOrder[i]).toBeGreaterThan(idsInOrder[i - 1]);
    }
  });
});

describe('Game History', () => {
  async function createTestPlayers(count = 3) {
    const players = [];
    for (let i = 0; i < count; i++) {
      const res = await request(app)
        .post('/api/players')
        .send({ name: `Player${i + 1}` });
      players.push(res.body);
    }
    return players;
  }

  async function createTestGame(gameType = 'catan', playerCount = 3) {
    const players = await createTestPlayers(playerCount);
    const gameRes = await request(app)
      .post('/api/games')
      .send({ gameType, players });
    return { players, game: gameRes.body };
  }

  test('GET /api/games - should list all games', async () => {
    const { game: game1 } = await createTestGame('catan', 2);
    const { game: game2 } = await createTestGame('splendor', 3);
    
    await request(app)
      .post(`/api/games/${game1.id}/players/${game1.players[0].id}`)
      .send({ score: 10, scoreDetails: {} });
    await request(app).post(`/api/games/${game1.id}/finish`);
    
    const response = await request(app).get('/api/games');
    
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(2);
  });

  test('Finished games should have winner and player count', async () => {
    const { players, game } = await createTestGame('catan', 2);
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[0].id}`)
      .send({ score: 10, scoreDetails: {} });
    await request(app)
      .post(`/api/games/${game.id}/finish`);
    
    const response = await request(app).get('/api/games');
    const finishedGame = response.body.find(g => g.id === game.id);
    
    expect(finishedGame.winner).toBe(players[0].name);
    expect(finishedGame.playerCount).toBe(2);
  });

  test('GET /api/games/:id/players - should return players ordered by score', async () => {
    const { game } = await createTestGame('splendor', 3);
    
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[0].id}`)
      .send({ score: 5, scoreDetails: {} });
    await request(app)
      .put(`/api/games/${game.id}/players/${game.players[1].id}`)
      .send({ score: 12, scoreDetails: {} });
    
    const response = await request(app).get(`/api/games/${game.id}/players`);
    
    expect(response.body[0].score).toBe(12);
    expect(response.body[1].score).toBe(5);
    expect(response.body[2].score).toBe(0);
  });
});
