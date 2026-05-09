const express = require('express');
const cors = require('cors');
const { getDb } = require('./database');

function createApp(db) {
  const app = express();
  
  app.use(cors());
  app.use(express.json());

  if (!db) {
    db = getDb();
  }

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
    const { gameType, players, timerEnabled, timerDuration, autoSwitchTurn, turnOrder } = req.body;
    if (!gameType || !players || players.length < 2) {
      return res.status(400).json({ error: 'Game type and at least 2 players are required' });
    }
    
    const gameResult = db.prepare(`
      INSERT INTO games (gameType, timerEnabled, timerDuration, autoSwitchTurn, turnOrder)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      gameType,
      timerEnabled ? 1 : 0,
      timerDuration || 300,
      autoSwitchTurn ? 1 : 0,
      JSON.stringify(turnOrder || players.map((_, i) => i))
    );
    const gameId = gameResult.lastInsertRowid;
    
    const insertPlayer = db.prepare(`
      INSERT INTO game_players (gameId, playerId, playerName, turnOrder, score, scoreDetails, remainingTime, totalTimeUsed)
      VALUES (?, ?, ?, ?, 0, ?, ?, 0)
    `);
    
    const initialTime = timerDuration || 300;
    players.forEach((player, index) => {
      insertPlayer.run(
        gameId, 
        player.id, 
        player.name, 
        index, 
        JSON.stringify({}),
        timerEnabled ? initialTime : null
      );
    });
    
    // 如果开启计时，设置当前回合玩家为第一个玩家，并开始计时
    if (timerEnabled) {
      const firstPlayer = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY turnOrder ASC LIMIT 1').get(gameId);
      if (firstPlayer) {
        db.prepare('UPDATE games SET currentTurnPlayerId = ? WHERE id = ?').run(firstPlayer.id, gameId);
        
        // 创建第一个回合日志
        db.prepare(`
          INSERT INTO turn_logs (gameId, gamePlayerId, turnNumber)
          VALUES (?, ?, 1)
        `).run(gameId, firstPlayer.id);
      }
    }
    
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId);
    const gamePlayers = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY turnOrder ASC').all(gameId);
    
    res.json({ 
      ...game, 
      timerEnabled: game.timerEnabled === 1,
      autoSwitchTurn: game.autoSwitchTurn === 1,
      turnOrder: game.turnOrder ? JSON.parse(game.turnOrder) : null,
      players: gamePlayers 
    });
  });

  app.get('/api/games/:id', (req, res) => {
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    
    const players = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY turnOrder ASC').all(req.params.id);
    res.json({ 
      ...game, 
      timerEnabled: game.timerEnabled === 1,
      autoSwitchTurn: game.autoSwitchTurn === 1,
      turnOrder: game.turnOrder ? JSON.parse(game.turnOrder) : null,
      players 
    });
  });

  app.put('/api/games/:id/players/:playerId', (req, res) => {
    const { score, scoreDetails, remainingTime, totalTimeUsed } = req.body;
    const { id, playerId } = req.params;
    
    const current = db.prepare('SELECT * FROM game_players WHERE id = ?').get(playerId);
    if (!current) return res.status(404).json({ error: 'Player not found' });
    
    const updates = [];
    const params = [];
    
    if (score !== undefined) {
      updates.push('score = ?');
      params.push(score);
    }
    if (scoreDetails !== undefined) {
      updates.push('scoreDetails = ?');
      params.push(JSON.stringify(scoreDetails || {}));
    }
    if (remainingTime !== undefined) {
      updates.push('remainingTime = ?');
      params.push(remainingTime);
    }
    if (totalTimeUsed !== undefined) {
      updates.push('totalTimeUsed = ?');
      params.push(totalTimeUsed);
    }
    
    if (updates.length > 0) {
      params.push(playerId);
      db.prepare(`UPDATE game_players SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }
    
    const updated = db.prepare('SELECT * FROM game_players WHERE id = ?').get(playerId);
    res.json(updated);
  });

  // 回合管理API
  app.post('/api/games/:id/next-turn', (req, res) => {
    const { id } = req.params;
    const { nextPlayerId } = req.body;
    
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    
    const players = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY turnOrder ASC').all(id);
    if (players.length === 0) return res.status(400).json({ error: 'No players in game' });
    
    // 结束当前回合
    const currentTurnLog = db.prepare(`
      SELECT * FROM turn_logs 
      WHERE gameId = ? AND gamePlayerId = ? AND endTime IS NULL
      ORDER BY id DESC LIMIT 1
    `).get(id, game.currentTurnPlayerId);
    
    if (currentTurnLog) {
      db.prepare(`
        UPDATE turn_logs 
        SET endTime = CURRENT_TIMESTAMP, 
            duration = CAST((julianday('now') - julianday(startTime)) * 86400 AS INTEGER)
        WHERE id = ?
      `).run(currentTurnLog.id);
      
      // 更新玩家总用时
      const duration = db.prepare(`
        SELECT CAST((julianday('now') - julianday(startTime)) * 86400 AS INTEGER as dur
        FROM turn_logs WHERE id = ?
      `).get(currentTurnLog.id);
      
      const currentPlayer = players.find(p => p.id === game.currentTurnPlayerId);
      if (currentPlayer && duration.dur) {
        const newTotal = (currentPlayer.totalTimeUsed || 0) + duration.dur;
        db.prepare('UPDATE game_players SET totalTimeUsed = ? WHERE id = ?').run(newTotal, currentPlayer.id);
      }
    }
    
    // 确定下一个玩家
    let nextPlayer;
    if (nextPlayerId) {
      nextPlayer = players.find(p => p.id === nextPlayerId);
    } else {
      const currentIndex = players.findIndex(p => p.id === game.currentTurnPlayerId);
      const nextIndex = (currentIndex + 1) % players.length;
      nextPlayer = players[nextIndex];
    }
    
    if (!nextPlayer) return res.status(400).json({ error: 'Cannot find next player' });
    
    // 更新当前回合玩家
    db.prepare('UPDATE games SET currentTurnPlayerId = ? WHERE id = ?').run(nextPlayer.id, id);
    
    // 创建新的回合日志
    const maxTurn = db.prepare('SELECT MAX(turnNumber) as maxTurn FROM turn_logs WHERE gameId = ?').get(id);
    const nextTurnNumber = (maxTurn.maxTurn || 0) + 1;
    
    db.prepare(`
      INSERT INTO turn_logs (gameId, gamePlayerId, turnNumber)
      VALUES (?, ?, ?)
    `).run(id, nextPlayer.id, nextTurnNumber);
    
    const updatedGame = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    const updatedPlayers = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY turnOrder ASC').all(id);
    
    res.json({
      game: {
        ...updatedGame,
        timerEnabled: updatedGame.timerEnabled === 1,
        autoSwitchTurn: updatedGame.autoSwitchTurn === 1,
        turnOrder: updatedGame.turnOrder ? JSON.parse(updatedGame.turnOrder) : null
      },
      players: updatedPlayers,
      currentTurnPlayer: nextPlayer,
      turnNumber: nextTurnNumber
    });
  });

  // 暂停/继续计时
  app.post('/api/games/:id/timer/pause', (req, res) => {
    const { id } = req.params;
    
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    
    if (!game.timerEnabled) return res.status(400).json({ error: 'Timer not enabled for this game' });
    
    // 结束当前回合（暂停）
    const currentTurnLog = db.prepare(`
      SELECT * FROM turn_logs 
      WHERE gameId = ? AND gamePlayerId = ? AND endTime IS NULL
      ORDER BY id DESC LIMIT 1
    `).get(id, game.currentTurnPlayerId);
    
    let elapsed = 0;
    if (currentTurnLog) {
      const duration = db.prepare(`
        SELECT CAST((julianday('now') - julianday(startTime)) * 86400 AS INTEGER as dur
        FROM turn_logs WHERE id = ?
      `).get(currentTurnLog.id);
      elapsed = duration.dur || 0;
      
      db.prepare(`
        UPDATE turn_logs 
        SET endTime = CURRENT_TIMESTAMP, duration = ?
        WHERE id = ?
      `).run(elapsed, currentTurnLog.id);
      
      const currentPlayer = db.prepare('SELECT * FROM game_players WHERE id = ?').get(game.currentTurnPlayerId);
      if (currentPlayer) {
        const newTotal = (currentPlayer.totalTimeUsed || 0) + elapsed;
        const newRemaining = Math.max(0, (currentPlayer.remainingTime || game.timerDuration) - elapsed);
        db.prepare('UPDATE game_players SET totalTimeUsed = ?, remainingTime = ? WHERE id = ?')
          .run(newTotal, newRemaining, currentPlayer.id);
      }
    }
    
    res.json({ paused: true, elapsed });
  });

  app.post('/api/games/:id/timer/resume', (req, res) => {
    const { id } = req.params;
    
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    
    if (!game.timerEnabled) return res.status(400).json({ error: 'Timer not enabled for this game' });
    
    // 创建新的回合日志继续计时
    const maxTurn = db.prepare('SELECT MAX(turnNumber) as maxTurn FROM turn_logs WHERE gameId = ?').get(id);
    const currentTurnNumber = maxTurn.maxTurn || 1;
    
    db.prepare(`
      INSERT INTO turn_logs (gameId, gamePlayerId, turnNumber)
      VALUES (?, ?, ?)
    `).run(id, game.currentTurnPlayerId, currentTurnNumber);
    
    res.json({ resumed: true });
  });

  app.post('/api/games/:id/finish', (req, res) => {
    const { id } = req.params;
    
    try {
      // 结束当前回合
      const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
      
      if (game.timerEnabled) {
        const currentTurnLog = db.prepare(`
          SELECT * FROM turn_logs 
          WHERE gameId = ? AND gamePlayerId = ? AND endTime IS NULL
          ORDER BY id DESC LIMIT 1
        `).get(id, game.currentTurnPlayerId);
        
        if (currentTurnLog) {
          db.prepare(`
            UPDATE turn_logs 
            SET endTime = CURRENT_TIMESTAMP, 
                duration = CAST((julianday('now') - julianday(startTime)) * 86400 AS INTEGER)
            WHERE id = ?
          `).run(currentTurnLog.id);
        }
      }
      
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
      
      const finalGame = db.prepare('SELECT * FROM games WHERE id = ?').get(id);
      const updatedPlayers = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY rank').all(id);
      
      res.json({ 
        ...finalGame,
        timerEnabled: finalGame.timerEnabled === 1,
        autoSwitchTurn: finalGame.autoSwitchTurn === 1,
        turnOrder: finalGame.turnOrder ? JSON.parse(finalGame.turnOrder) : null,
        players: updatedPlayers 
      });
    } catch (err) {
      console.error('Error finishing game:', err.message);
      console.error('Stack:', err.stack);
      res.status(500).json({ error: err.message });
    }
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
    
    res.json(games.map(g => ({
      ...g,
      timerEnabled: g.timerEnabled === 1,
      autoSwitchTurn: g.autoSwitchTurn === 1
    })));
  });

  app.get('/api/games/:id/players', (req, res) => {
    const players = db.prepare('SELECT * FROM game_players WHERE gameId = ? ORDER BY score DESC').all(req.params.id);
    res.json(players);
  });

  // 获取回合历史
  app.get('/api/games/:id/turns', (req, res) => {
    const turns = db.prepare(`
      SELECT tl.*, gp.playerName
      FROM turn_logs tl
      JOIN game_players gp ON tl.gamePlayerId = gp.id
      WHERE tl.gameId = ?
      ORDER BY tl.id ASC
    `).all(req.params.id);
    
    res.json(turns);
  });

  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const app = createApp();
  const PORT = 5001;
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
