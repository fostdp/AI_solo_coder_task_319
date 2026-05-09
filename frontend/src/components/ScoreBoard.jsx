import { useState, useEffect } from 'react'
import CatanBoard from './CatanBoard'
import SplendorBoard from './SplendorBoard'
import TurnTimer from './TurnTimer'

const GAME_INFO = {
  catan: { name: '卡坦岛', icon: '🏝️', winScore: 10 },
  splendor: { name: '璀璨宝石', icon: '💎', winScore: 15 }
}

export default function ScoreBoard({ game, onEnd }) {
  const [gameData, setGameData] = useState(game)
  const [showEndConfirm, setShowEndConfirm] = useState(false)
  const [timerPaused, setTimerPaused] = useState(false)
  const [turnNumber, setTurnNumber] = useState(1)

  useEffect(() => {
    fetchGame()
  }, [game.id])

  const fetchGame = async () => {
    const response = await fetch(`/api/games/${game.id}`)
    const data = await response.json()
    setGameData(data)
  }

  const updatePlayerScore = async (playerId, score, scoreDetails) => {
    const response = await fetch(`/api/games/${game.id}/players/${playerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score, scoreDetails })
    })
    await response.json()
    await fetchGame()
  }

  const handleNextTurn = async (remainingTime) => {
    if (gameData.timerEnabled) {
      const response = await fetch(`/api/games/${game.id}/next-turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })
      const data = await response.json()
      setGameData({ ...gameData, ...data.game, players: data.players })
      setTurnNumber(data.turnNumber)
      setTimerPaused(false)
    }
  }

  const handleTimerEnd = async () => {
    if (gameData.autoSwitchTurn) {
      const response = await fetch(`/api/games/${game.id}/next-turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })
      const data = await response.json()
      setGameData({ ...gameData, ...data.game, players: data.players })
      setTurnNumber(data.turnNumber)
      setTimerPaused(false)
    }
  }

  const endGame = async () => {
    const response = await fetch(`/api/games/${game.id}/finish`, {
      method: 'POST'
    })
    const finalData = await response.json()
    setGameData(finalData)
    setShowEndConfirm(false)
    
    setTimeout(() => {
      onEnd()
    }, 3000)
  }

  const getRankedPlayers = () => {
    return [...gameData.players].sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score
      }
      return a.id - b.id
    })
  }

  const gameInfo = GAME_INFO[gameData.gameType] || GAME_INFO.catan
  const rankedPlayers = getRankedPlayers()

  const getRankBadge = (index, score, prevScore) => {
    if (index === 0) return '🥇'
    if (score === rankedPlayers[0].score) return '🥇'
    if (index === 1) return '🥈'
    if (score === rankedPlayers[1]?.score) return '🥈'
    if (index === 2) return '🥉'
    return `${index + 1}`
  }

  const isFinished = gameData.status === 'finished'

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-lg p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-5xl">{gameInfo.icon}</span>
            <div>
              <h2 className="text-2xl font-bold text-gray-800">
                {gameInfo.name}
                {gameData.timerEnabled && <span className="ml-2 text-lg">⏱️</span>}
              </h2>
              <p className="text-gray-500">
                目标分数: {gameInfo.winScore} 分
                {gameData.timerEnabled && ` · 回合: ${turnNumber}`}
              </p>
            </div>
          </div>
          {!isFinished && (
            <button
              onClick={() => setShowEndConfirm(true)}
              className="px-6 py-2 bg-red-500 text-white rounded-xl font-medium hover:bg-red-600 transition-colors"
            >
              结束游戏
            </button>
          )}
          {isFinished && (
            <div className="px-6 py-2 bg-green-100 text-green-700 rounded-xl font-medium">
              游戏已结束
            </div>
          )}
        </div>
      </div>

      {gameData.timerEnabled && !isFinished && (
        <TurnTimer
          gameId={game.id}
          currentTurnPlayer={gameData.currentTurnPlayerId}
          players={gameData.players}
          timerDuration={gameData.timerDuration || 300}
          autoSwitchTurn={gameData.autoSwitchTurn}
          timerPaused={timerPaused}
          onTurnEnd={handleNextTurn}
          onTimerEnd={handleTimerEnd}
        />
      )}

      <div className="bg-white rounded-2xl shadow-lg p-6">
        <h3 className="text-lg font-bold text-gray-800 mb-4">🏆 当前排名</h3>
        <div className="space-y-2">
          {rankedPlayers.map((player, index) => (
            <div
              key={player.id}
              className={`flex items-center gap-4 p-3 rounded-xl transition-all ${
                gameData.currentTurnPlayerId === player.id && gameData.timerEnabled && !isFinished
                  ? 'bg-gradient-to-r from-indigo-50 to-purple-50 border-2 border-indigo-300'
                  : player.score >= gameInfo.winScore && !isFinished
                    ? 'bg-gradient-to-r from-yellow-100 to-amber-100 border-2 border-yellow-400'
                    : 'bg-gray-50'
              }`}
            >
              <span className="text-2xl w-10 text-center">
                {isFinished ? (
                  player.rank === 1 ? '🥇' :
                  player.rank === 2 ? '🥈' :
                  player.rank === 3 ? '🥉' : player.rank
                ) : getRankBadge(index, player.score, index > 0 ? rankedPlayers[index-1].score : null)}
              </span>
              <span className="font-medium text-gray-800 flex-1">
                {player.playerName}
                {gameData.currentTurnPlayerId === player.id && gameData.timerEnabled && !isFinished && (
                  <span className="ml-2 px-2 py-0.5 bg-indigo-500 text-white text-xs rounded-full">
                    当前回合
                  </span>
                )}
              </span>
              <span className={`text-2xl font-bold ${
                player.score >= gameInfo.winScore ? 'text-amber-600' : 'text-indigo-600'
              }`}>
                {player.score}
              </span>
              {player.score >= gameInfo.winScore && !isFinished && (
                <span className="px-2 py-1 bg-yellow-400 text-yellow-900 text-xs font-bold rounded-full">
                  达成目标！
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {!isFinished && (
        <div className="space-y-4">
          {gameData.gameType === 'catan' && (
            <CatanBoard 
              players={gameData.players} 
              onUpdateScore={updatePlayerScore} 
            />
          )}
          {gameData.gameType === 'splendor' && (
            <SplendorBoard 
              players={gameData.players} 
              onUpdateScore={updatePlayerScore} 
            />
          )}
        </div>
      )}

      {showEndConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 max-w-md mx-4">
            <h3 className="text-xl font-bold text-gray-800 mb-4">确认结束游戏？</h3>
            <p className="text-gray-600 mb-6">结束后将自动计算最终排名并保存记录。</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowEndConfirm(false)}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-300 transition-colors"
              >
                继续游戏
              </button>
              <button
                onClick={endGame}
                className="flex-1 px-4 py-2 bg-red-500 text-white rounded-xl font-medium hover:bg-red-600 transition-colors"
              >
                确认结束
              </button>
            </div>
          </div>
        </div>
      )}

      {isFinished && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 max-w-md mx-4 text-center">
            <div className="text-6xl mb-4">🎉</div>
            <h3 className="text-2xl font-bold text-gray-800 mb-2">游戏结束！</h3>
            <div className="space-y-2 mb-6">
              {rankedPlayers.slice(0, 3).map((player, index) => (
                <div key={player.id} className="flex items-center justify-center gap-3">
                  <span className="text-2xl">
                    {index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉'}
                  </span>
                  <span className="font-medium">{player.playerName}</span>
                  <span className="font-bold text-indigo-600">{player.score} 分</span>
                </div>
              ))}
            </div>
            <p className="text-gray-500">即将跳转到历史记录...</p>
          </div>
        </div>
      )}
    </div>
  )
}
