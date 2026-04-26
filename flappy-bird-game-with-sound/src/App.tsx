import { useState, useEffect, useRef, useCallback } from 'react'

const GAME_WIDTH = 400
const GAME_HEIGHT = 600
const BIRD_SIZE = 30
const PIPE_WIDTH = 60
const PIPE_GAP = 150
const GRAVITY = 0.5
const JUMP_FORCE = -9
const PIPE_SPEED = 3

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | undefined>(undefined)
  const audioContextRef = useRef<AudioContext | null>(null)
  
  // Game state refs for direct access in game loop
  const gameStateRef = useRef({
    isPlaying: false,
    isGameOver: false,
    score: 0,
    highScore: 0,
  })
  
  const birdRef = useRef({
    x: 80,
    y: GAME_HEIGHT / 2,
    velocity: 0,
    rotation: 0,
  })
  
  const pipesRef = useRef<Array<{ x: number; gapY: number; gapHeight: number; passed: boolean }>>([])
  
  // React state for UI updates only
  const [score, setScore] = useState(0)
  const [highScore, setHighScore] = useState(0)
  const [isGameOver, setIsGameOver] = useState(false)
  const [showInstructions, setShowInstructions] = useState(true)

  // Initialize audio context
  const initAudio = useCallback(() => {
    if (!audioContextRef.current) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      audioContextRef.current = new AudioContextClass()
    }
    if (audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume()
    }
  }, [])

  // Sound effects
  const playFlapSound = useCallback(() => {
    const ctx = audioContextRef.current
    if (!ctx) return

    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    oscillator.frequency.setValueAtTime(400, ctx.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.1)
    
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15)

    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + 0.15)
  }, [])

  const playScoreSound = useCallback(() => {
    const ctx = audioContextRef.current
    if (!ctx) return

    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(587.33, ctx.currentTime)
    oscillator.frequency.setValueAtTime(783.99, ctx.currentTime + 0.1)
    
    gainNode.gain.setValueAtTime(0.2, ctx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)

    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + 0.3)
  }, [])

  const playHitSound = useCallback(() => {
    const ctx = audioContextRef.current
    if (!ctx) return

    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    oscillator.type = 'sawtooth'
    oscillator.frequency.setValueAtTime(200, ctx.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.3)
    
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)

    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + 0.3)
  }, [])

  // Main game loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const update = () => {
      const gameState = gameStateRef.current
      if (!gameState.isPlaying || gameState.isGameOver) return

      const bird = birdRef.current
      const pipes = pipesRef.current

      // Update bird physics
      bird.velocity += GRAVITY
      bird.y += bird.velocity
      bird.rotation = Math.min(Math.max(bird.velocity * 3, -30), 90)

      // Update pipes
      pipes.forEach((pipe) => {
        pipe.x -= PIPE_SPEED
      })

      // Remove off-screen pipes
      while (pipes.length > 0 && pipes[0].x < -PIPE_WIDTH) {
        pipes.shift()
      }

      // Add new pipes
      const lastPipe = pipes[pipes.length - 1]
      if (!lastPipe || lastPipe.x < GAME_WIDTH - 200) {
        const gapY = Math.random() * (GAME_HEIGHT - PIPE_GAP - 200) + 100
        pipes.push({
          x: GAME_WIDTH,
          gapY,
          gapHeight: PIPE_GAP,
          passed: false,
        })
      }

      // Check scoring
      pipes.forEach((pipe) => {
        if (!pipe.passed && pipe.x + PIPE_WIDTH < bird.x + BIRD_SIZE / 2) {
          pipe.passed = true
          gameState.score++
          setScore(gameState.score)
          if (gameState.score > gameState.highScore) {
            gameState.highScore = gameState.score
            setHighScore(gameState.highScore)
          }
          playScoreSound()
        }
      })

      // Check collisions
      const birdBottom = bird.y + BIRD_SIZE
      const birdRight = bird.x + BIRD_SIZE

      // Ground and ceiling
      if (bird.y < 0 || birdBottom > GAME_HEIGHT - 50) {
        endGame()
        return
      }

      // Pipes
      for (const pipe of pipes) {
        if (birdRight > pipe.x && bird.x < pipe.x + PIPE_WIDTH) {
          if (bird.y < pipe.gapY || birdBottom > pipe.gapY + pipe.gapHeight) {
            endGame()
            return
          }
        }
      }
    }

    const endGame = () => {
      playHitSound()
      gameStateRef.current.isPlaying = false
      gameStateRef.current.isGameOver = true
      setIsGameOver(true)
    }

    const drawCloud = (x: number, y: number, size: number) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.arc(x + size * 0.8, y - size * 0.2, size * 0.7, 0, Math.PI * 2)
      ctx.arc(x + size * 1.5, y, size * 0.8, 0, Math.PI * 2)
      ctx.arc(x + size * 0.5, y + size * 0.3, size * 0.6, 0, Math.PI * 2)
      ctx.fill()
    }

    const draw = () => {
      // Clear canvas
      ctx.fillStyle = '#87CEEB'
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)

      // Draw clouds
      drawCloud(50, 80, 40)
      drawCloud(200, 120, 50)
      drawCloud(320, 60, 35)

      // Draw ground
      ctx.fillStyle = '#8B4513'
      ctx.fillRect(0, GAME_HEIGHT - 50, GAME_WIDTH, 50)
      ctx.fillStyle = '#228B22'
      ctx.fillRect(0, GAME_HEIGHT - 50, GAME_WIDTH, 10)

      // Draw pipes
      const pipes = pipesRef.current
      pipes.forEach((pipe) => {
        // Top pipe
        const gradient1 = ctx.createLinearGradient(pipe.x, 0, pipe.x + PIPE_WIDTH, 0)
        gradient1.addColorStop(0, '#228B22')
        gradient1.addColorStop(0.5, '#32CD32')
        gradient1.addColorStop(1, '#228B22')
        ctx.fillStyle = gradient1
        
        ctx.fillRect(pipe.x, 0, PIPE_WIDTH, pipe.gapY)
        
        // Top pipe cap
        ctx.fillStyle = '#1a6b1a'
        ctx.fillRect(pipe.x - 5, pipe.gapY - 30, PIPE_WIDTH + 10, 30)

        // Bottom pipe
        ctx.fillStyle = gradient1
        ctx.fillRect(pipe.x, pipe.gapY + pipe.gapHeight, PIPE_WIDTH, GAME_HEIGHT - pipe.gapY - pipe.gapHeight - 50)
        
        // Bottom pipe cap
        ctx.fillStyle = '#1a6b1a'
        ctx.fillRect(pipe.x - 5, pipe.gapY + pipe.gapHeight, PIPE_WIDTH + 10, 30)
      })

      // Draw bird
      const bird = birdRef.current
      ctx.save()
      ctx.translate(bird.x + BIRD_SIZE / 2, bird.y + BIRD_SIZE / 2)
      ctx.rotate((bird.rotation * Math.PI) / 180)
      
      // Bird body
      const birdGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, BIRD_SIZE / 2)
      birdGradient.addColorStop(0, '#FFD700')
      birdGradient.addColorStop(1, '#FFA500')
      ctx.fillStyle = birdGradient
      ctx.beginPath()
      ctx.arc(0, 0, BIRD_SIZE / 2, 0, Math.PI * 2)
      ctx.fill()

      // Bird eye
      ctx.fillStyle = 'white'
      ctx.beginPath()
      ctx.arc(8, -5, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'black'
      ctx.beginPath()
      ctx.arc(10, -5, 4, 0, Math.PI * 2)
      ctx.fill()

      // Bird beak
      ctx.fillStyle = '#FF6347'
      ctx.beginPath()
      ctx.moveTo(12, 2)
      ctx.lineTo(22, 5)
      ctx.lineTo(12, 8)
      ctx.closePath()
      ctx.fill()

      // Bird wing
      ctx.fillStyle = '#FF8C00'
      ctx.beginPath()
      ctx.ellipse(-5, 5, 10, 6, -0.3, 0, Math.PI * 2)
      ctx.fill()

      ctx.restore()

      // Draw score
      const gameState = gameStateRef.current
      ctx.fillStyle = 'white'
      ctx.strokeStyle = 'black'
      ctx.lineWidth = 3
      ctx.font = 'bold 48px Arial'
      ctx.textAlign = 'center'
      ctx.strokeText(gameState.score.toString(), GAME_WIDTH / 2, 60)
      ctx.fillText(gameState.score.toString(), GAME_WIDTH / 2, 60)
    }

    const gameLoop = () => {
      update()
      draw()
      animationRef.current = requestAnimationFrame(gameLoop)
    }

    gameLoop()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [playFlapSound, playScoreSound, playHitSound])

  const flap = () => {
    initAudio()
    const gameState = gameStateRef.current
    
    if (gameState.isGameOver) {
      // Reset game
      birdRef.current = {
        x: 80,
        y: GAME_HEIGHT / 2,
        velocity: 0,
        rotation: 0,
      }
      pipesRef.current = []
      gameStateRef.current.isPlaying = true
      gameStateRef.current.isGameOver = false
      gameStateRef.current.score = 0
      setIsGameOver(false)
      setShowInstructions(false)
      setScore(0)
    } else if (!gameState.isPlaying) {
      gameStateRef.current.isPlaying = true
      setShowInstructions(false)
      const bird = birdRef.current
      bird.velocity = JUMP_FORCE
      bird.rotation = -20
      playFlapSound()
    } else {
      const bird = birdRef.current
      bird.velocity = JUMP_FORCE
      bird.rotation = -20
      playFlapSound()
    }
  }

  const resetGame = () => {
    initAudio()
    birdRef.current = {
      x: 80,
      y: GAME_HEIGHT / 2,
      velocity: 0,
      rotation: 0,
    }
    pipesRef.current = []
    gameStateRef.current.isPlaying = true
    gameStateRef.current.isGameOver = false
    gameStateRef.current.score = 0
    setIsGameOver(false)
    setShowInstructions(false)
    setScore(0)
  }

  useEffect(() => {
    // Keyboard handler
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault()
        flap()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [flap])

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-6">
        <h1 className="text-4xl font-bold text-white mb-2">🐦 Flappy Bird</h1>
        
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={GAME_WIDTH}
            height={GAME_HEIGHT}
            className="rounded-2xl shadow-2xl border-4 border-yellow-400 cursor-pointer"
            onClick={flap}
            tabIndex={0}
          />
          
          {isGameOver && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 rounded-2xl">
              <div className="bg-white/95 p-8 rounded-2xl text-center shadow-xl">
                <h2 className="text-3xl font-bold text-red-500 mb-4">Game Over!</h2>
                <p className="text-2xl text-gray-700 mb-2">Score: {score}</p>
                <p className="text-xl text-gray-600 mb-6">Best: {highScore}</p>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    resetGame()
                  }}
                  className="bg-gradient-to-r from-green-500 to-emerald-600 text-white px-8 py-3 rounded-full font-bold text-xl hover:scale-105 transition-transform shadow-lg"
                >
                  Play Again
                </button>
              </div>
            </div>
          )}

          {showInstructions && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 rounded-2xl">
              <div className="bg-white/95 p-8 rounded-2xl text-center shadow-xl">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">🎮 Controls</h2>
                <p className="text-gray-600 mb-1">Click or press Space to flap</p>
                <p className="text-gray-600 mb-4">Avoid the pipes!</p>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    flap()
                  }}
                  className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white px-6 py-2 rounded-full font-semibold hover:scale-105 transition-transform"
                >
                  Start Game
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 text-white">
          <div className="bg-white/20 px-4 py-2 rounded-lg">
            <span className="text-yellow-300 font-bold">Score:</span> {score}
          </div>
          <div className="bg-white/20 px-4 py-2 rounded-lg">
            <span className="text-green-300 font-bold">Best:</span> {highScore}
          </div>
        </div>

        <p className="text-white/60 text-sm">Press Space, Arrow Up, or Click to flap</p>
      </div>
    </div>
  )
}