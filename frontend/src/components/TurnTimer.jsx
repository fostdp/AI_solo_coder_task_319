import { useState, useEffect, useCallback } from 'react'

export default function TurnTimer({ 
  gameId,
  currentTurnPlayer, 
  players, 
  timerDuration,
  autoSwitchTurn,
  timerPaused,
  onTurnEnd,
  onTimerEnd
}) {
  const [currentTime, setCurrentTime] = useState(0)
  const [localPaused, setLocalPaused] = useState(timerPaused)
  const [playSound, setPlaySound] = useState(false)

  const currentPlayer = players.find(p => p.id === currentTurnPlayer)
  const remainingFromBackend = currentPlayer?.remainingTime ?? timerDuration
  
  useEffect(() => {
    setCurrentTime(remainingFromBackend)
  }, [remainingFromBackend, currentTurnPlayer])

  useEffect(() => {
    setLocalPaused(timerPaused)
  }, [timerPaused])

  useEffect(() => {
    if (localPaused || !currentTurnPlayer) return

    const interval = setInterval(() => {
      setCurrentTime(prev => {
        if (prev <= 1) {
          clearInterval(interval)
          if (autoSwitchTurn) {
            onTimerEnd()
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [currentTurnPlayer, localPaused, autoSwitchTurn, onTimerEnd])

  useEffect(() => {
    if (currentTime <= 10 && currentTime > 0 && !localPaused && currentTurnPlayer) {
      setPlaySound(true)
      setTimeout(() => setPlaySound(false), 100)
    }
  }, [currentTime, localPaused, currentTurnPlayer])

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const getProgressPercent = () => {
    return (currentTime / timerDuration) * 100
  }

  const getTimerColor = () => {
    const percent = getProgressPercent()
    if (percent > 50) return 'bg-gradient-to-r from-green-400 to-emerald-500'
    if (percent > 25) return 'bg-gradient-to-r from-yellow-400 to-amber-500'
    return 'bg-gradient-to-r from-red-400 to-rose-500'
  }

  const isUrgent = getProgressPercent() <= 25 && !localPaused

  const handleNextTurn = () => {
    onTurnEnd(currentTime)
  }

  const togglePause = async () => {
    const endpoint = localPaused ? 'resume' : 'pause'
    await fetch(`/api/games/${gameId}/timer/${endpoint}`, { method: 'POST' })
    setLocalPaused(!localPaused)
  }

  if (!currentTurnPlayer || !currentPlayer) return null

  return (
    <div className={`bg-white rounded-2xl shadow-lg p-6 transition-all ${
      isUrgent ? 'ring-2 ring-red-400 animate-pulse' : ''
    }`}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">⏱️</span>
          <div>
            <h3 className="text-lg font-bold text-gray-800">回合计时</h3>
            <p className="text-sm text-gray-500">
              当前回合: <span className="font-semibold text-indigo-600">{currentPlayer.playerName}</span>
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={togglePause}
            className={`px-4 py-2 rounded-lg font-medium transition-all ${
              localPaused
                ? 'bg-green-100 text-green-700 hover:bg-green-200'
                : 'bg-amber-100 text-amber-700 hover:bg-amber-200'
            }`}
          >
            {localPaused ? '▶️ 继续' : '⏸️ 暂停'}
          </button>
          
          <button
            onClick={handleNextTurn}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors"
          >
            ⏭️ 下一回合
          </button>
        </div>
      </div>

      <div className="text-center mb-4">
        <div className={`text-6xl font-mono font-bold mb-2 ${
          isUrgent ? 'text-red-500' : 'text-indigo-600'
        }`}>
          {formatTime(currentTime)}
        </div>
        {localPaused && (
          <span className="inline-block px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm">
            已暂停
          </span>
        )}
        {autoSwitchTurn && !localPaused && (
          <span className="inline-block px-3 py-1 bg-indigo-100 text-indigo-600 rounded-full text-sm ml-2">
            自动切换
          </span>
        )}
      </div>

      <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
        <div 
          className={`h-full ${getTimerColor()} transition-all duration-1000 ease-linear`}
          style={{ width: `${getProgressPercent()}%` }}
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-4 text-center">
        <div className="p-3 bg-gray-50 rounded-xl">
          <p className="text-xs text-gray-500">已使用时间</p>
          <p className="font-semibold text-gray-700">
            {formatTime(timerDuration - currentTime)}
          </p>
        </div>
        <div className="p-3 bg-gray-50 rounded-xl">
          <p className="text-xs text-gray-500">本次累计</p>
          <p className="font-semibold text-gray-700">
            {formatTime(currentPlayer.totalTimeUsed || 0)}
          </p>
        </div>
        <div className="p-3 bg-gray-50 rounded-xl">
          <p className="text-xs text-gray-500">总时长</p>
          <p className="font-semibold text-gray-700">
            {formatTime(timerDuration)}
          </p>
        </div>
      </div>
    </div>
  )
}
