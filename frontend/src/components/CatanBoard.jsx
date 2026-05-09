import { useState } from 'react'

const CATAN_SCORE_TYPES = [
  { id: 'settlement', name: '定居点', icon: '🏠', points: 1 },
  { id: 'city', name: '城市', icon: '🏙️', points: 2 },
  { id: 'devCard', name: '发展卡', icon: '🃏', points: 1 },
  { id: 'longestRoad', name: '最长道路', icon: '🛤️', points: 2 },
  { id: 'largestArmy', name: '最大军队', icon: '⚔️', points: 2 },
  { id: 'bonus', name: '其他奖励', icon: '⭐', points: 1 }
]

export default function CatanBoard({ players, onUpdateScore }) {
  const [expandedPlayer, setExpandedPlayer] = useState(null)

  const parseScoreDetails = (player) => {
    try {
      return JSON.parse(player.scoreDetails || '{}')
    } catch {
      return {}
    }
  }

  const handleAdd = (player, scoreTypeId) => {
    const scoreType = CATAN_SCORE_TYPES.find(t => t.id === scoreTypeId)
    const details = parseScoreDetails(player)
    const newCount = (details[scoreTypeId] || 0) + 1
    const newDetails = { ...details, [scoreTypeId]: newCount }
    const newScore = calculateScore(newDetails)
    onUpdateScore(player.id, newScore, newDetails)
  }

  const handleSubtract = (player, scoreTypeId) => {
    const details = parseScoreDetails(player)
    const currentCount = details[scoreTypeId] || 0
    if (currentCount <= 0) return
    const newCount = currentCount - 1
    const newDetails = { ...details, [scoreTypeId]: newCount }
    const newScore = calculateScore(newDetails)
    onUpdateScore(player.id, newScore, newDetails)
  }

  const calculateScore = (details) => {
    let score = 0
    CATAN_SCORE_TYPES.forEach(type => {
      score += (details[type.id] || 0) * type.points
    })
    return score
  }

  const handleManualScore = (player, delta) => {
    const newScore = Math.max(0, player.score + delta)
    onUpdateScore(player.id, newScore, parseScoreDetails(player))
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-gray-800 mb-2">📊 记分面板（卡坦岛）</h3>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {players.map(player => {
          const details = parseScoreDetails(player)
          const isExpanded = expandedPlayer === player.id
          
          return (
            <div key={player.id} className="bg-white rounded-2xl shadow-lg overflow-hidden">
              <div 
                className="flex items-center justify-between p-4 bg-gradient-to-r from-amber-50 to-orange-50 cursor-pointer"
                onClick={() => setExpandedPlayer(isExpanded ? null : player.id)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full flex items-center justify-center text-white font-bold">
                    {player.playerName.charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-800">{player.playerName}</h4>
                    <p className="text-sm text-gray-500">点击展开详细计分</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleManualScore(player, -1) }}
                      className="w-12 h-12 bg-red-100 hover:bg-red-200 active:bg-red-300 rounded-full text-red-600 font-bold text-xl transition-colors shadow-sm"
                    >
                      −
                    </button>
                    <span className="text-4xl font-bold text-orange-600 w-16 text-center">
                      {player.score}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleManualScore(player, 1) }}
                      className="w-12 h-12 bg-green-100 hover:bg-green-200 active:bg-green-300 rounded-full text-green-600 font-bold text-xl transition-colors shadow-sm"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="p-4 border-t border-orange-100">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {CATAN_SCORE_TYPES.map(type => {
                      const count = details[type.id] || 0
                      const totalPoints = count * type.points
                      
                      return (
                        <div 
                          key={type.id}
                          className="bg-gray-50 rounded-xl p-3"
                        >
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-xl">{type.icon}</span>
                            <div>
                              <p className="font-medium text-gray-700 text-sm">{type.name}</p>
                              <p className="text-xs text-gray-400">{type.points}分/个</p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleSubtract(player, type.id)}
                                className="w-9 h-9 bg-red-100 hover:bg-red-200 active:bg-red-300 rounded-lg text-red-600 font-bold text-base transition-colors"
                              >
                                −
                              </button>
                              <span className="w-10 text-center font-bold text-gray-800 text-lg">{count}</span>
                              <button
                                onClick={() => handleAdd(player, type.id)}
                                className="w-9 h-9 bg-green-100 hover:bg-green-200 active:bg-green-300 rounded-lg text-green-600 font-bold text-base transition-colors"
                              >
                                +
                              </button>
                            </div>
                            <span className="text-sm font-bold text-orange-600">+{totalPoints}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
