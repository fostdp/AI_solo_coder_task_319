import { useState, useEffect } from 'react'

const GAME_INFO = {
  catan: { name: '卡坦岛', icon: '🏝️', color: 'from-amber-400 to-orange-500' },
  splendor: { name: '璀璨宝石', icon: '💎', color: 'from-blue-400 to-indigo-500' }
}

export default function GameHistory() {
  const [games, setGames] = useState([])
  const [selectedGame, setSelectedGame] = useState(null)
  const [gameDetails, setGameDetails] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchGames()
  }, [])

  const fetchGames = async () => {
    setLoading(true)
    const response = await fetch('/api/games')
    const data = await response.json()
    setGames(data)
    setLoading(false)
  }

  const viewGameDetails = async (gameId) => {
    setSelectedGame(gameId)
    const response = await fetch(`/api/games/${gameId}/players`)
    const data = await response.json()
    setGameDetails(data)
  }

  const formatDate = (dateStr) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const finishedGames = games.filter(g => g.status === 'finished')

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-lg p-6">
        <h2 className="text-xl font-bold text-gray-800">📜 历史对局</h2>
        <p className="text-gray-500">共完成 {finishedGames.length} 局游戏</p>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">加载中...</div>
      ) : finishedGames.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-lg p-12 text-center">
          <div className="text-6xl mb-4">🎮</div>
          <h3 className="text-xl font-bold text-gray-800 mb-2">还没有历史对局</h3>
          <p className="text-gray-500">开始一局新游戏来记录你的精彩对局！</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {finishedGames.map(game => {
            const gameInfo = GAME_INFO[game.gameType] || GAME_INFO.catan
            
            return (
              <div 
                key={game.id}
                onClick={() => viewGameDetails(game.id)}
                className="bg-white rounded-2xl shadow-lg overflow-hidden cursor-pointer hover:shadow-xl transition-shadow"
              >
                <div className={`h-2 bg-gradient-to-r ${gameInfo.color}`} />
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{gameInfo.icon}</span>
                      <div>
                        <h3 className="font-bold text-gray-800">{gameInfo.name}</h3>
                        <p className="text-sm text-gray-500">{formatDate(game.createdAt)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-500">{game.playerCount} 人局</p>
                    </div>
                  </div>
                  
                  {game.winner && (
                    <div className="flex items-center gap-2 bg-gradient-to-r from-yellow-50 to-amber-50 rounded-xl p-3">
                      <span className="text-2xl">🏆</span>
                      <div>
                        <p className="text-sm text-amber-700">冠军</p>
                        <p className="font-bold text-amber-900">{game.winner}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {selectedGame && gameDetails && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => { setSelectedGame(null); setGameDetails(null) }}
        >
          <div 
            className="bg-white rounded-2xl max-w-md w-full max-h-[80vh] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-6 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-gray-800">对局详情</h3>
                <button
                  onClick={() => { setSelectedGame(null); setGameDetails(null) }}
                  className="text-gray-400 hover:text-gray-600 text-2xl"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              <div className="space-y-3">
                {gameDetails.map((player, index) => (
                  <div 
                    key={player.id}
                    className={`flex items-center gap-4 p-4 rounded-xl ${
                      index === 0 ? 'bg-gradient-to-r from-yellow-50 to-amber-50 border-2 border-yellow-200' : 'bg-gray-50'
                    }`}
                  >
                    <span className="text-3xl">
                      {player.rank === 1 ? '🥇' :
                       player.rank === 2 ? '🥈' :
                       player.rank === 3 ? '🥉' :
                       `#${player.rank}`}
                    </span>
                    <div className="flex-1">
                      <p className="font-bold text-gray-800">{player.playerName}</p>
                    </div>
                    <span className="text-2xl font-bold text-indigo-600">{player.score} 分</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
