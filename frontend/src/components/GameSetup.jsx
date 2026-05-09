import { useState, useEffect } from 'react'

const GAME_TYPES = [
  { id: 'catan', name: '卡坦岛', icon: '🏝️', description: '文明建设类桌游', color: 'from-amber-400 to-orange-500' },
  { id: 'splendor', name: '璀璨宝石', icon: '💎', description: '资源收集类桌游', color: 'from-blue-400 to-indigo-500' }
]

const TIMER_PRESETS = [
  { label: '5分钟', value: 300 },
  { label: '10分钟', value: 600 },
  { label: '15分钟', value: 900 },
  { label: '20分钟', value: 1200 },
  { label: '30分钟', value: 1800 },
  { label: '自定义', value: 'custom' }
]

export default function GameSetup({ onStart }) {
  const [selectedGame, setSelectedGame] = useState(null)
  const [players, setPlayers] = useState([])
  const [newPlayerName, setNewPlayerName] = useState('')
  const [loading, setLoading] = useState(false)
  const [existingPlayers, setExistingPlayers] = useState([])
  const [timerEnabled, setTimerEnabled] = useState(false)
  const [selectedTimerPreset, setSelectedTimerPreset] = useState(300)
  const [customTimerMinutes, setCustomTimerMinutes] = useState(10)
  const [autoSwitchTurn, setAutoSwitchTurn] = useState(false)

  useEffect(() => {
    fetch('/api/players')
      .then(res => res.json())
      .then(setExistingPlayers)
  }, [])

  const addPlayer = async () => {
    if (!newPlayerName.trim()) return
    
    const response = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newPlayerName.trim() })
    })
    const player = await response.json()
    
    if (!players.find(p => p.id === player.id)) {
      setPlayers([...players, player])
    }
    setNewPlayerName('')
  }

  const removePlayer = (playerId) => {
    setPlayers(players.filter(p => p.id !== playerId))
  }

  const movePlayer = (index, direction) => {
    const newPlayers = [...players]
    const newIndex = index + direction
    if (newIndex < 0 || newIndex >= players.length) return
    
    ;[newPlayers[index], newPlayers[newIndex]] = [newPlayers[newIndex], newPlayers[index]]
    setPlayers(newPlayers)
  }

  const getTimerDuration = () => {
    if (selectedTimerPreset === 'custom') {
      return customTimerMinutes * 60
    }
    return selectedTimerPreset
  }

  const startGame = async () => {
    if (!selectedGame || players.length < 2) return
    
    setLoading(true)
    try {
      const response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameType: selectedGame,
          players,
          timerEnabled,
          timerDuration: getTimerDuration(),
          autoSwitchTurn,
          turnOrder: players.map((_, i) => i)
        })
      })
      const game = await response.json()
      onStart(game)
    } catch (error) {
      console.error('Failed to start game:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-xl font-bold text-gray-800 mb-4">🎮 选择游戏类型</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GAME_TYPES.map(game => (
            <button
              key={game.id}
              onClick={() => setSelectedGame(game.id)}
              className={`relative overflow-hidden rounded-2xl p-6 text-left transition-all transform hover:scale-105 ${
                selectedGame === game.id
                  ? 'ring-4 ring-indigo-500 shadow-xl'
                  : 'shadow-md hover:shadow-lg'
              }`}
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${game.color} opacity-20`} />
              <div className="relative">
                <span className="text-4xl">{game.icon}</span>
                <h3 className="text-xl font-bold text-gray-800 mt-2">{game.name}</h3>
                <p className="text-gray-600">{game.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold text-gray-800 mb-4">⏱️ 计时模式</h2>
        <div className="bg-white rounded-2xl p-6 shadow-md space-y-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={timerEnabled}
              onChange={(e) => setTimerEnabled(e.target.checked)}
              className="w-5 h-5 text-indigo-600 rounded focus:ring-indigo-500"
            />
            <span className="text-lg font-medium text-gray-700">启用回合计时</span>
          </label>

          {timerEnabled && (
            <div className="space-y-4 pl-8">
              <div>
                <p className="text-sm text-gray-500 mb-2">每位玩家回合时间：</p>
                <div className="flex flex-wrap gap-2">
                  {TIMER_PRESETS.map(preset => (
                    <button
                      key={preset.value}
                      onClick={() => setSelectedTimerPreset(preset.value)}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        selectedTimerPreset === preset.value
                          ? 'bg-indigo-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                
                {selectedTimerPreset === 'custom' && (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={customTimerMinutes}
                      onChange={(e) => setCustomTimerMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-20 px-3 py-2 border border-gray-200 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="text-gray-600">分钟</span>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSwitchTurn}
                  onChange={(e) => setAutoSwitchTurn(e.target.checked)}
                  className="w-5 h-5 text-indigo-600 rounded focus:ring-indigo-500"
                />
                <span className="text-gray-700">时间结束后自动切换到下一位玩家</span>
              </label>
            </div>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold text-gray-800 mb-4">👥 添加玩家（可拖拽调整回合顺序）</h2>
        
        {existingPlayers.length > 0 && (
          <div className="mb-4">
            <p className="text-sm text-gray-500 mb-2">快速添加历史玩家：</p>
            <div className="flex flex-wrap gap-2">
              {existingPlayers
                .filter(ep => !players.find(p => p.id === ep.id))
                .slice(0, 6)
                .map(player => (
                  <button
                    key={player.id}
                    onClick={() => setPlayers([...players, player])}
                    className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded-full text-sm text-gray-700 transition-colors"
                  >
                    {player.name}
                  </button>
                ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={newPlayerName}
            onChange={(e) => setNewPlayerName(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && addPlayer()}
            placeholder="输入玩家姓名..."
            className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={addPlayer}
            className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors"
          >
            添加
          </button>
        </div>

        <div className="space-y-2">
          {players.map((player, index) => (
            <div
              key={player.id}
              className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl shadow-sm"
            >
              <span className="w-8 h-8 bg-gradient-to-br from-indigo-400 to-purple-500 rounded-full flex items-center justify-center text-white text-sm font-medium">
                {index + 1}
              </span>
              <span className="font-medium text-gray-700 flex-1">{player.name}</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => movePlayer(index, -1)}
                  disabled={index === 0}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  ↑
                </button>
                <button
                  onClick={() => movePlayer(index, 1)}
                  disabled={index === players.length - 1}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  ↓
                </button>
              </div>
              <button
                onClick={() => removePlayer(player.id)}
                className="text-gray-400 hover:text-red-500 transition-colors ml-2"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {players.length === 0 && (
          <p className="text-gray-400 text-center py-8">请至少添加 2 名玩家开始游戏</p>
        )}
        
        {players.length > 0 && players.length < 2 && (
          <p className="text-amber-500 text-center py-4">还需要添加 {2 - players.length} 名玩家</p>
        )}
      </section>

      <button
        onClick={startGame}
        disabled={!selectedGame || players.length < 2 || loading}
        className={`w-full py-4 rounded-2xl text-xl font-bold transition-all ${
          selectedGame && players.length >= 2 && !loading
            ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:shadow-xl hover:scale-102'
            : 'bg-gray-200 text-gray-400 cursor-not-allowed'
        }`}
      >
        {loading ? '加载中...' : `开始游戏 (${players.length} 人)${timerEnabled ? ' ⏱️' : ''}`}
      </button>
    </div>
  )
}
