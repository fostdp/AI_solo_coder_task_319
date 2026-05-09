import { useState, useEffect } from 'react'
import GameSetup from './components/GameSetup'
import ScoreBoard from './components/ScoreBoard'
import GameHistory from './components/GameHistory'

export default function App() {
  const [currentGame, setCurrentGame] = useState(null)
  const [view, setView] = useState('setup')

  useEffect(() => {
    const savedGameId = localStorage.getItem('currentGameId')
    if (savedGameId) {
      fetch(`/api/games/${savedGameId}`)
        .then(res => res.json())
        .then(game => {
          if (game && game.status === 'active') {
            setCurrentGame(game)
            setView('score')
          }
        })
        .catch(() => {
          localStorage.removeItem('currentGameId')
        })
    }
  }, [])

  const handleGameStart = (game) => {
    setCurrentGame(game)
    localStorage.setItem('currentGameId', game.id.toString())
    setView('score')
  }

  const handleGameEnd = () => {
    setCurrentGame(null)
    localStorage.removeItem('currentGameId')
    setView('history')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100">
      <header className="bg-white shadow-lg">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
              🎲 桌游计分器
            </h1>
            <nav className="flex gap-2">
              <button
                onClick={() => setView('setup')}
                className={`px-4 py-2 rounded-lg font-medium transition-all ${
                  view === 'setup' || view === 'score'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                新游戏
              </button>
              <button
                onClick={() => setView('history')}
                className={`px-4 py-2 rounded-lg font-medium transition-all ${
                  view === 'history'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                历史记录
              </button>
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {view === 'setup' && <GameSetup onStart={handleGameStart} />}
        {view === 'score' && currentGame && (
          <ScoreBoard game={currentGame} onEnd={handleGameEnd} />
        )}
        {view === 'history' && <GameHistory />}
      </main>
    </div>
  )
}
