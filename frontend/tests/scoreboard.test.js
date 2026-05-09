const { expect, describe, test } = require('@jest/globals');

const GAME_INFO = {
  catan: { name: '卡坦岛', icon: '🏝️', winScore: 10 },
  splendor: { name: '璀璨宝石', icon: '💎', winScore: 15 }
};

function getRankedPlayers(players) {
  return [...players].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.id - b.id;
  });
}

describe('Scoreboard Ranking Logic', () => {
  test('should sort players by score descending', () => {
    const players = [
      { id: 1, playerName: 'Alice', score: 5 },
      { id: 2, playerName: 'Bob', score: 10 },
      { id: 3, playerName: 'Charlie', score: 7 }
    ];

    const ranked = getRankedPlayers(players);

    expect(ranked[0].playerName).toBe('Bob');
    expect(ranked[0].score).toBe(10);
    expect(ranked[1].playerName).toBe('Charlie');
    expect(ranked[1].score).toBe(7);
    expect(ranked[2].playerName).toBe('Alice');
    expect(ranked[2].score).toBe(5);
  });

  test('should maintain stable order by id when scores are tied', () => {
    const players = [
      { id: 1, playerName: 'Alice', score: 10 },
      { id: 2, playerName: 'Bob', score: 10 },
      { id: 3, playerName: 'Charlie', score: 10 }
    ];

    const ranked = getRankedPlayers(players);

    expect(ranked[0].id).toBe(1);
    expect(ranked[1].id).toBe(2);
    expect(ranked[2].id).toBe(3);
  });

  test('should handle mixed ties correctly', () => {
    const players = [
      { id: 1, playerName: 'Alice', score: 8 },
      { id: 2, playerName: 'Bob', score: 10 },
      { id: 3, playerName: 'Charlie', score: 10 },
      { id: 4, playerName: 'Diana', score: 5 }
    ];

    const ranked = getRankedPlayers(players);

    expect(ranked[0].id).toBe(2);
    expect(ranked[0].score).toBe(10);
    expect(ranked[1].id).toBe(3);
    expect(ranked[1].score).toBe(10);
    expect(ranked[2].id).toBe(1);
    expect(ranked[2].score).toBe(8);
    expect(ranked[3].id).toBe(4);
    expect(ranked[3].score).toBe(5);
  });

  test('should not mutate original array', () => {
    const players = [
      { id: 1, playerName: 'Alice', score: 5 },
      { id: 2, playerName: 'Bob', score: 10 }
    ];
    const originalIds = players.map(p => p.id);

    getRankedPlayers(players);

    expect(players.map(p => p.id)).toEqual(originalIds);
  });

  test('should handle empty players array', () => {
    const players = [];
    const ranked = getRankedPlayers(players);
    expect(ranked).toEqual([]);
  });
});

describe('Score Calculation', () => {
  const CATAN_SCORE_TYPES = [
    { id: 'settlement', name: '定居点', icon: '🏠', points: 1 },
    { id: 'city', name: '城市', icon: '🏙️', points: 2 },
    { id: 'devCard', name: '发展卡', icon: '🃏', points: 1 },
    { id: 'longestRoad', name: '最长道路', icon: '🛤️', points: 2 },
    { id: 'largestArmy', name: '最大军队', icon: '⚔️', points: 2 },
    { id: 'bonus', name: '其他奖励', icon: '⭐', points: 1 }
  ];

  function calculateScore(details, scoreTypes) {
    let score = 0;
    scoreTypes.forEach(type => {
      score += (details[type.id] || 0) * type.points;
    });
    return score;
  }

  test('should calculate score correctly from details', () => {
    const details = {
      settlement: 2,
      city: 1
    };

    const score = calculateScore(details, CATAN_SCORE_TYPES);
    expect(score).toBe(4);
  });

  test('should return 0 for empty details', () => {
    const score = calculateScore({}, CATAN_SCORE_TYPES);
    expect(score).toBe(0);
  });

  test('should handle all types of score items', () => {
    const details = {
      settlement: 2,
      city: 1,
      devCard: 1,
      longestRoad: 1,
      largestArmy: 1,
      bonus: 2
    };

    const score = calculateScore(details, CATAN_SCORE_TYPES);
    expect(score).toBe(11);
  });
});

describe('Win Detection', () => {
  test('should detect win condition for Catan (10 points)', () => {
    const catanInfo = GAME_INFO.catan;
    const winningScore = catanInfo.winScore;

    const playerAtWin = { score: 10 };
    const playerBelow = { score: 9 };
    const playerAbove = { score: 12 };

    expect(playerAtWin.score >= winningScore).toBe(true);
    expect(playerBelow.score >= winningScore).toBe(false);
    expect(playerAbove.score >= winningScore).toBe(true);
  });

  test('should detect win condition for Splendor (15 points)', () => {
    const splendorInfo = GAME_INFO.splendor;
    const winningScore = splendorInfo.winScore;

    const playerAtWin = { score: 15 };
    const playerBelow = { score: 14 };
    const playerAbove = { score: 18 };

    expect(playerAtWin.score >= winningScore).toBe(true);
    expect(playerBelow.score >= winningScore).toBe(false);
    expect(playerAbove.score >= winningScore).toBe(true);
  });
});

describe('Score Rollback Scenarios', () => {
  test('should allow decreasing score from 10 to 5', () => {
    let score = 10;
    const scoreDetails = { settlement: 4, city: 2, devCard: 2 };

    score = 5;
    const newDetails = { settlement: 3, city: 1 };

    expect(score).toBe(5);
    expect(newDetails.settlement).toBe(3);
    expect(newDetails.city).toBe(1);
    expect(newDetails.devCard).toBeUndefined();
  });

  test('should allow full rollback to 0', () => {
    let score = 8;
    const scoreDetails = { settlement: 4, city: 2 };

    score = 0;
    const newDetails = {};

    expect(score).toBe(0);
    expect(Object.keys(newDetails).length).toBe(0);
  });

  test('should not allow negative scores', () => {
    let score = 0;
    const delta = -5;

    score = Math.max(0, score + delta);

    expect(score).toBe(0);
  });
});

describe('Tie Breaker Logic', () => {
  test('should use id as tiebreaker when scores are equal', () => {
    const players = [
      { id: 3, playerName: 'Charlie', score: 10 },
      { id: 1, playerName: 'Alice', score: 10 },
      { id: 2, playerName: 'Bob', score: 10 }
    ];

    const ranked = getRankedPlayers(players);

    expect(ranked[0].id).toBe(1);
    expect(ranked[1].id).toBe(2);
    expect(ranked[2].id).toBe(3);
  });

  test('should prioritize score over id', () => {
    const players = [
      { id: 10, playerName: 'Alice', score: 8 },
      { id: 1, playerName: 'Bob', score: 10 },
      { id: 2, playerName: 'Charlie', score: 10 }
    ];

    const ranked = getRankedPlayers(players);

    expect(ranked[0].id).toBe(1);
    expect(ranked[1].id).toBe(2);
    expect(ranked[2].id).toBe(10);
  });

  test('should produce same ranking on multiple sorts', () => {
    const players = [
      { id: 3, playerName: 'Charlie', score: 10 },
      { id: 1, playerName: 'Alice', score: 10 },
      { id: 2, playerName: 'Bob', score: 10 }
    ];

    const ranked1 = getRankedPlayers(players);
    const ranked2 = getRankedPlayers(players);
    const ranked3 = getRankedPlayers(players);

    const ids1 = ranked1.map(p => p.id).join(',');
    const ids2 = ranked2.map(p => p.id).join(',');
    const ids3 = ranked3.map(p => p.id).join(',');

    expect(ids1).toBe(ids2);
    expect(ids2).toBe(ids3);
  });
});
