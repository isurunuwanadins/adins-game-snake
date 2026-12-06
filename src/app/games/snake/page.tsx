"use client";

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Trophy,
  RotateCcw,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Settings,
  Palette,
  Zap,
  Minimize2,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Smartphone,
  Sun,
  Moon,
} from 'lucide-react';
import { 
  playEatSound, 
  playGameOverSound, 
  playStartSound, 
  isSoundEnabled 
} from '@/lib/SoundEngine';

// Teleport sound
const playWarpSound = () => {
  if (typeof window === 'undefined') return;
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1000, ctx.currentTime + 0.12);
    
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {}
};

// Bug sound
const playBugSound = () => {
  if (typeof window === 'undefined') return;
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, ctx.currentTime);
    osc.frequency.setValueAtTime(900, ctx.currentTime + 0.05);
    osc.frequency.setValueAtTime(1200, ctx.currentTime + 0.1);
    
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch (e) {}
};

type GameType = 'snake-1' | 'snake-2' | 'snake-ex' | 'snake-xenzia' | 'snake-3';

// Helper to determine wall block coordinates
function isWall(x: number, y: number, game: GameType, level: number, cols: number, rows: number): boolean {
  if (game === 'snake-1') return false; // Border is the only wall, checked dynamically

  if (game === 'snake-2') {
    if (level === 2) {
      // Box border wall
      return x === 0 || x === cols - 1 || y === 0 || y === rows - 1;
    }
    if (level === 3) {
      // Rails: parallel bars
      return (y === 3 && x >= 3 && x < cols - 3) || (y === rows - 4 && x >= 3 && x < cols - 3);
    }
    if (level === 4) {
      // Center Cross
      const midX = Math.floor(cols / 2);
      const midY = Math.floor(rows / 2);
      return (x === midX && y >= 2 && y < rows - 2) || (y === midY && x >= 3 && x < cols - 3);
    }
    if (level === 5) {
      // Apartment
      const isBorder = x === 0 || x === cols - 1 || y === 0 || y === rows - 1;
      const isDoor = x === Math.floor(cols / 2) || x === Math.floor(cols / 2) - 1 || y === Math.floor(rows / 2);
      if (isBorder && !isDoor) return true;
      // Corner interior rooms
      if (x === 3 && (y >= 2 && y <= 4)) return true;
      if (x === cols - 4 && (y >= 2 && y <= 4)) return true;
      if (x === 3 && (y >= rows - 5 && y <= rows - 3)) return true;
      if (x === cols - 4 && (y >= rows - 5 && y <= rows - 3)) return true;
    }
  }

  if (game === 'snake-ex') {
    if (level === 2) {
      // portal garden masonry block corners
      if ((x === 4 || x === 11) && (y === 4 || y === 11)) return true;
      if ((x === 4 || x === 11) && (y === 5 || y === 10)) return true;
    }
  }

  if (game === 'snake-xenzia') {
    if (level === 2) {
      // Box border wall
      return x === 0 || x === cols - 1 || y === 0 || y === rows - 1;
    }
    if (level === 3) {
      // Rails (Top and bottom solid bars)
      return y === 0 || y === rows - 1;
    }
  }

  if (game === 'snake-3') {
    if (level === 2) {
      // 4 corner stone pillars
      return (x === 3 || x === 8) && (y === 3 || y === 8);
    }
  }

  return false;
}

export default function NokiaSnakeCollection() {
  const [currentGame, setCurrentGame] = useState<GameType>('snake-2');
  const [level, setLevel] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [backlight, setBacklight] = useState<'cyan' | 'amber'>('cyan');

  // Game board constraints
  const getGridConfig = (game: GameType) => {
    switch (game) {
      case 'snake-1': return { cols: 15, rows: 15, speed: 180 };
      case 'snake-2': return { cols: 18, rows: 12, speed: 150 };
      case 'snake-ex': return { cols: 16, rows: 16, speed: 120 };
      case 'snake-xenzia': return { cols: 20, rows: 11, speed: 140 };
      case 'snake-3': return { cols: 12, rows: 12, speed: 110 };
    }
  };

  const currentConfig = getGridConfig(currentGame);
  const { cols: COLS, rows: ROWS } = currentConfig;

  // Snake states
  const [snake, setSnake] = useState<{ x: number, y: number }[]>([]);
  const [direction, setDirection] = useState<{ x: number, y: number }>({ x: 1, y: 0 });
  const [food, setFood] = useState<{ x: number, y: number }>({ x: 5, y: 5 });
  const [bug, setBug] = useState<{ x: number, y: number, timer: number } | null>(null);
  const [foodEatenCount, setFoodEatenCount] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [playerName, setPlayerName] = useState<string>('');
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [soundOn, setSoundOn] = useState<boolean>(true);

  // Reference for direction changing within same tick
  const nextDirRef = useRef<{ x: number, y: number }>({ x: 1, y: 0 });

  // Escape key to exit fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fetch High score and audio options
  // Fetch High score, audio options and visitor session
  useEffect(() => {
    setSoundOn(isSoundEnabled());
    const localHighScore = localStorage.getItem('snake_highscore');
    if (localHighScore) setHighScore(parseInt(localHighScore, 10));

    const fetchSession = async () => {
      try {
        const res = await fetch('/api/visitor/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            setPlayerName(data.visitor.username);
          } else {
            setPlayerName('');
          }
        }
      } catch (e) {}
    };
    fetchSession();

    window.addEventListener('visitor-auth-changed', fetchSession);
    return () => {
      window.removeEventListener('visitor-auth-changed', fetchSession);
    };
  }, []);

  useEffect(() => {
    initGameStates('snake-2', 1);
  }, []);

  // Initialize snake position and start direction
  const initGameStates = (game: GameType, lvl: number) => {
    const config = getGridConfig(game);
    const startSnake = [
      { x: Math.floor(config.cols / 2), y: Math.floor(config.rows / 2) },
      { x: Math.floor(config.cols / 2) - 1, y: Math.floor(config.rows / 2) },
      { x: Math.floor(config.cols / 2) - 2, y: Math.floor(config.rows / 2) },
    ];
    setSnake(startSnake);
    setDirection({ x: 1, y: 0 });
    nextDirRef.current = { x: 1, y: 0 };
    setScore(0);
    setFoodEatenCount(0);
    setBug(null);
    setGameOver(false);
    setIsPlaying(false);
    
    // Spawn food avoiding snake & walls
    setFood(spawnItem(startSnake, game, lvl, config.cols, config.rows));
    fetchLeaderboard(game);
  };

  const spawnItem = (currentSnake: { x: number, y: number }[], game: GameType, lvl: number, cols: number, rows: number): { x: number, y: number } => {
    let attempts = 0;
    while (attempts < 200) {
      const rx = Math.floor(Math.random() * cols);
      const ry = Math.floor(Math.random() * rows);
      const onSnake = currentSnake.some(s => s.x === rx && s.y === ry);
      const onWall = isWall(rx, ry, game, lvl, cols, rows);
      // EX Portal Nodes
      const isPortal = game === 'snake-ex' && lvl === 2 && ((rx === 2 && ry === 8) || (rx === 13 && ry === 8));
      
      if (!onSnake && !onWall && !isPortal) {
        return { x: rx, y: ry };
      }
      attempts++;
    }
    return { x: 3, y: 3 };
  };

  // Teleporters configuration for Snake EX
  const EX_PORTAL_A = { x: 2, y: 8 };
  const EX_PORTAL_B = { x: 13, y: 8 };

  // Main game ticks
  useEffect(() => {
    if (!isPlaying || gameOver || !currentGame) return;
    const tickSpeed = getGridConfig(currentGame).speed;

    const timer = setInterval(() => {
      setSnake((prevSnake) => {
        if (prevSnake.length === 0) return prevSnake;
        const currentDir = nextDirRef.current;
        setDirection(currentDir);

        const head = { ...prevSnake[0] };
        head.x += currentDir.x;
        head.y += currentDir.y;

        // Wall collision / Wrapping checks
        let nextHead = { ...head };
        let isCrash = false;

        // Border rules
        if (nextHead.x < 0 || nextHead.x >= COLS || nextHead.y < 0 || nextHead.y >= ROWS) {
          // Wrap-around enabled ONLY in Snake II Level 1, Snake Xenzia Level 1 & 3, EX Level 1
          const wrapEnabled = 
            (currentGame === 'snake-2' && level === 1) ||
            (currentGame === 'snake-ex' && level === 1) ||
            (currentGame === 'snake-xenzia' && (level === 1 || level === 3));

          if (wrapEnabled) {
            if (nextHead.x < 0) nextHead.x = COLS - 1;
            else if (nextHead.x >= COLS) nextHead.x = 0;
            
            // Xenzia Tunnel Rails Level 3 limits top/bottom border wraps
            if (currentGame === 'snake-xenzia' && level === 3) {
              if (nextHead.y < 0 || nextHead.y >= ROWS) {
                isCrash = true;
              }
            } else {
              if (nextHead.y < 0) nextHead.y = ROWS - 1;
              else if (nextHead.y >= ROWS) nextHead.y = 0;
            }
          } else {
            isCrash = true;
          }
        }

        // Inner walls collision checks
        if (!isCrash && isWall(nextHead.x, nextHead.y, currentGame, level, COLS, ROWS)) {
          isCrash = true;
        }

        // Snake EX Teleporters warp check
        if (!isCrash && currentGame === 'snake-ex' && level === 2) {
          if (nextHead.x === EX_PORTAL_A.x && nextHead.y === EX_PORTAL_A.y) {
            nextHead = { ...EX_PORTAL_B };
            playWarpSound();
          } else if (nextHead.x === EX_PORTAL_B.x && nextHead.y === EX_PORTAL_B.y) {
            nextHead = { ...EX_PORTAL_A };
            playWarpSound();
          }
        }

        // Self collision check
        const selfCollision = prevSnake.some((s) => s.x === nextHead.x && s.y === nextHead.y);
        if (isCrash || selfCollision) {
          playGameOverSound();
          setGameOver(true);
          setIsPlaying(false);
          // Check/save highscore
          if (score > highScore) {
            setHighScore(score);
            localStorage.setItem('snake_highscore', score.toString());
          }
          return prevSnake;
        }

        // Move bug if active
        setBug((prevBug) => {
          if (!prevBug) return null;
          if (prevBug.timer <= 0) return null;

          let updatedBug = { ...prevBug, timer: prevBug.timer - tickSpeed };
          // Randomly move bug every 3 ticks
          if (Math.random() < 0.25) {
            const dirX = Math.random() < 0.5 ? -1 : 1;
            const dirY = Math.random() < 0.5 ? -1 : 1;
            const moveHorizontal = Math.random() < 0.5;

            const nextBug = {
              x: prevBug.x + (moveHorizontal ? dirX : 0),
              y: prevBug.y + (moveHorizontal ? 0 : dirY)
            };

            // Bug boundaries and wall collision check
            if (
              nextBug.x >= 0 && nextBug.x < COLS &&
              nextBug.y >= 0 && nextBug.y < ROWS &&
              !isWall(nextBug.x, nextBug.y, currentGame, level, COLS, ROWS) &&
              !prevSnake.some(s => s.x === nextBug.x && s.y === nextBug.y)
            ) {
              updatedBug.x = nextBug.x;
              updatedBug.y = nextBug.y;
            }
          }
          return updatedBug;
        });

        const newSnake = [nextHead, ...prevSnake];

        // Eat Bug Check
        let ateBug = false;
        setBug((currentBug) => {
          if (currentBug && nextHead.x === currentBug.x && nextHead.y === currentBug.y) {
            const bugPoints = Math.max(10, Math.floor(currentBug.timer / 100)) * 5;
            setScore(prev => prev + bugPoints);
            playBugSound();
            ateBug = true;
            return null;
          }
          return currentBug;
        });

        // Eat Food check
        if (nextHead.x === food.x && nextHead.y === food.y) {
          const newScore = score + 10;
          setScore(newScore);
          playEatSound();
          
          const nextCount = foodEatenCount + 1;
          setFoodEatenCount(nextCount);

          const spawnedFood = spawnItem(newSnake, currentGame, level, COLS, ROWS);
          setFood(spawnedFood);

          // Bug spawning (every 5 normal foods eaten)
          if (nextCount > 0 && nextCount % 5 === 0) {
            const spawnedBug = spawnItem([...newSnake, spawnedFood], currentGame, level, COLS, ROWS);
            setBug({
              x: spawnedBug.x,
              y: spawnedBug.y,
              timer: 8000 // 8 seconds countdown timer
            });
          }
        } else if (!ateBug) {
          newSnake.pop();
        }

        return newSnake;
      });
    }, tickSpeed);

    return () => clearInterval(timer);
  }, [isPlaying, gameOver, currentGame, level, food, COLS, ROWS, foodEatenCount, score, highScore]);

  // Handle steering logic
  const handleDirectionChange = (dx: number, dy: number) => {
    // Avoid running straight into the neck block
    if (direction.x + dx === 0 && direction.y + dy === 0) return;
    nextDirRef.current = { x: dx, y: dy };
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeys = (e: KeyboardEvent) => {
      if (!isPlaying) return;
      if (['ArrowUp', 'w', 'W'].includes(e.key)) handleDirectionChange(0, -1);
      else if (['ArrowDown', 's', 'S'].includes(e.key)) handleDirectionChange(0, 1);
      else if (['ArrowLeft', 'a', 'A'].includes(e.key)) handleDirectionChange(-1, 0);
      else if (['ArrowRight', 'd', 'D'].includes(e.key)) handleDirectionChange(1, 0);
    };

    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [isPlaying, direction]);

  const selectGame = (game: GameType) => {
    setCurrentGame(game);
    setLevel(1);
    initGameStates(game, 1);
  };

  const startGame = () => {
    initGameStates(currentGame, level);
    setIsPlaying(true);
    playStartSound();
  };

  // Leaderboard handling
  const fetchLeaderboard = async (gameId: string) => {
    try {
      const res = await fetch(`/api/games/leaderboard?game=${gameId}`);
      if (res.ok) {
        const data = await res.json();
        setLeaderboard(data);
      }
    } catch (e) {}
  };

  const submitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim() || score === 0) return;

    try {
      const res = await fetch('/api/games/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: currentGame, username: playerName, score }),
      });
      if (res.ok) {
        setPlayerName('');
        fetchLeaderboard(currentGame);
        alert('Score submitted!');
      }
    } catch (e) {}
  };

  // Backlight dynamic color settings for radial ambient glow in fullscreen mode
  const getAmbientGlowColor = () => {
    if (currentGame === 'snake-1') return 'rgba(155, 169, 112, 0.18)';
    if (currentGame === 'snake-2') return 'rgba(143, 172, 15, 0.22)';
    if (currentGame === 'snake-ex') return 'rgba(16, 185, 129, 0.18)';
    if (currentGame === 'snake-3') return 'rgba(133, 178, 68, 0.25)';
    if (currentGame === 'snake-xenzia') {
      return backlight === 'cyan' ? 'rgba(93, 178, 219, 0.22)' : 'rgba(229, 169, 59, 0.22)';
    }
    return 'rgba(255, 255, 255, 0.05)';
  };

  const [railCollapsed, setRailCollapsed] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light');
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-[90] w-full h-[100dvh] overflow-hidden flex flex-col bg-[#F3F5F8] dark:bg-[#0B0F17] text-[#0F172A] dark:text-slate-100 transition-colors">
      {/* TOP BAR */}
      <header className="h-[52px] shrink-0 bg-white dark:bg-[#111827] border-b border-[#E5E7EB] dark:border-slate-800 px-3 sm:px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/games"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 hover:bg-[#EFF6FF] dark:hover:bg-slate-700 text-[12px] font-semibold shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Arcade</span>
            <span className="sm:hidden">Arcade</span>
          </Link>
          <div className="min-w-0">
            <div className="text-[14px] font-bold truncate flex items-center gap-1.5">
              <Gamepad2 className="w-4 h-4 text-emerald-500 shrink-0" />
              Nokia Snake Collection
            </div>
            <div className="text-[11px] text-[#94A3B8] truncate">
              {currentGame.toUpperCase()} • Level {level} • Arrow Keys / D-Pad • 100% Offline
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F8FAFC] dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700 text-xs font-mono font-bold">
            <span className="text-emerald-600 dark:text-emerald-400">Score: {score}</span>
            <span className="text-slate-400">•</span>
            <span className="text-amber-500">Best: {highScore}</span>
          </div>

          {!isPlaying && !gameOver ? (
            <button
              type="button"
              onClick={startGame}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Start</span>
            </button>
          ) : isPlaying ? (
            <button
              type="button"
              onClick={() => setIsPlaying(false)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => initGameStates(currentGame, level)}
            className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            title="Reset Game"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg bg-[#F8FAFC] dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>
        </div>
      </header>

      {/* BODY */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT RAIL */}
        <aside
          className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-[#111827] border-r border-[#E5E7EB] dark:border-slate-800 transition-all duration-200 ${
            railCollapsed ? 'w-[52px]' : 'w-[264px]'
          }`}
        >
          <div className="p-2.5 border-b border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between">
            {!railCollapsed && (
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1.5 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-500" /> Console &amp; Mazes
              </span>
            )}
            <button
              type="button"
              onClick={() => setRailCollapsed((v) => !v)}
              className="p-1.5 rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-slate-800 text-slate-500 ml-auto cursor-pointer"
            >
              {railCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {!railCollapsed && (
            <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Nokia Edition</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'snake-1', name: 'Snake I' },
                    { id: 'snake-2', name: 'Snake II' },
                    { id: 'snake-ex', name: 'Snake EX' },
                    { id: 'snake-xenzia', name: 'Xenzia' },
                    { id: 'snake-3', name: 'Snake III (3D)' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => selectGame(g.id as GameType)}
                      className={`px-2.5 py-2 rounded-lg font-bold border cursor-pointer transition-all ${
                        g.id === 'snake-3' ? 'col-span-2' : ''
                      } ${
                        currentGame === g.id
                          ? 'bg-emerald-600 border-transparent text-white'
                          : 'bg-[#F8FAFC] dark:bg-slate-800/60 border-[#E5E7EB] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
                <p className="p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5E7EB] dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {currentGame === 'snake-1' && 'Snake (1997): Nokia 5110 monochrome look. Solid border walls.'}
                  {currentGame === 'snake-2' && 'Snake II (2000): Nokia 3310 with 5 classic mazes & bonus bugs.'}
                  {currentGame === 'snake-ex' && 'Snake EX (2002): Nokia 6600 color edition with teleport portals.'}
                  {currentGame === 'snake-xenzia' && 'Snake Xenzia (2005): Nokia 1110 with Blue/Amber backlight.'}
                  {currentGame === 'snake-3' && 'Snake III (2005): Nokia 5300 ExpressMusic 3D perspective field.'}
                </p>
              </div>

              {currentGame !== 'snake-1' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Maze Level</div>
                  <div className="flex gap-1.5">
                    {Array.from({
                      length: currentGame === 'snake-2' ? 5 : currentGame === 'snake-ex' || currentGame === 'snake-3' ? 2 : 3,
                    }).map((_, idx) => {
                      const lvlNum = idx + 1;
                      return (
                        <button
                          key={lvlNum}
                          type="button"
                          onClick={() => {
                            setLevel(lvlNum);
                            initGameStates(currentGame, lvlNum);
                          }}
                          className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer ${
                            level === lvlNum
                              ? 'bg-[#EFF6FF] dark:bg-blue-600/20 border-[#2563EB]/40 text-[#2563EB] dark:text-blue-400'
                              : 'bg-[#F8FAFC] dark:bg-slate-800/60 border-[#E5E7EB] dark:border-slate-700'
                          }`}
                        >
                          L{lvlNum}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {gameOver && (
                <form onSubmit={submitScore} className="space-y-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40">
                  <div className="font-bold text-rose-600 dark:text-rose-400">Submit Score ({score} pts)</div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Player Tag"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold outline-none"
                      maxLength={15}
                    />
                    <button type="submit" className="bg-emerald-600 text-white px-2.5 py-1.5 rounded-lg font-bold cursor-pointer">
                      Save
                    </button>
                  </div>
                </form>
              )}

              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-800/60 border border-[#E5E7EB] dark:border-slate-700 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-500" /> Top Leaderboard
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {leaderboard.length === 0 ? (
                    <div className="text-[11px] text-slate-400">No scores yet.</div>
                  ) : (
                    leaderboard.map((item, idx) => (
                      <div key={item._id || item.id} className="flex justify-between items-center text-[11px] font-mono">
                        <span className="text-slate-600 dark:text-slate-300 truncate">#{idx + 1} {item.username}</span>
                        <strong className="text-emerald-600 dark:text-emerald-400">{item.score}</strong>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* MAIN ARCADE STAGE */}
        <main
          className="flex-1 overflow-y-auto p-3 sm:p-5 flex flex-col items-center justify-center relative"
          style={{
            background: isDark ? `radial-gradient(circle at center, ${getAmbientGlowColor()} 0%, rgba(11,15,23,1) 80%)` : undefined,
          }}
        >
          {/* Mobile Edition Switcher */}
          <div className="flex md:hidden gap-1.5 overflow-x-auto pb-3 w-full justify-center shrink-0">
            {[
              { id: 'snake-1', name: 'Snake I' },
              { id: 'snake-2', name: 'Snake II' },
              { id: 'snake-ex', name: 'Snake EX' },
              { id: 'snake-xenzia', name: 'Xenzia' },
              { id: 'snake-3', name: 'Snake III' },
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => selectGame(g.id as GameType)}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  currentGame === g.id ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-800 border border-[#E5E7EB] dark:border-slate-700'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>

          <div className="w-full flex flex-col items-center select-none">
              
              {/* Nokia 5110 Case (Snake 1) */}
              {currentGame === 'snake-1' && (
                <div className={`w-full bg-slate-300 border-8 border-slate-400 rounded-[2.5rem] p-5 shadow-2xl flex flex-col items-center gap-4 text-black transition-all duration-300 ${isFullscreen ? 'max-w-[430px]' : 'max-w-[340px]'}`}>
                  <div className="text-center font-serif tracking-wider font-extrabold text-slate-800 text-xs">NOKIA 5110</div>
                  <div className="w-full bg-[#9ba970] border-8 border-slate-800 rounded-lg p-2 flex flex-col items-center relative">
                    <div className="w-full flex justify-between text-[9px] font-mono font-bold mb-1 border-b border-black/35 pb-0.5">
                      <span>SCORE: {score}</span>
                      <span>BEST: {highScore}</span>
                    </div>
                    {renderGameCanvas('bg-[#9ba970]')}
                  </div>
                  {/* Retro controls */}
                  <div className="grid grid-cols-3 gap-2 w-32 mt-2 text-[10px] text-slate-700 font-bold">
                    <div/>
                    <button onClick={() => handleDirectionChange(0, -1)} className="bg-slate-200 border border-slate-400 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer hover:bg-slate-100">▲</button>
                    <div/>
                    <button onClick={() => handleDirectionChange(-1, 0)} className="bg-slate-200 border border-slate-400 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer hover:bg-slate-100">◀</button>
                    <button onClick={() => handleDirectionChange(0, 1)} className="bg-slate-200 border border-slate-400 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer hover:bg-slate-100">▼</button>
                    <button onClick={() => handleDirectionChange(1, 0)} className="bg-slate-200 border border-slate-400 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer hover:bg-slate-100">▶</button>
                  </div>
                </div>
              )}

              {/* Nokia 3310 Case (Snake II) */}
              {currentGame === 'snake-2' && (
                <div className={`w-full bg-[#1d3f66] border-[10px] border-[#294c77] rounded-[3rem] p-6 shadow-2xl flex flex-col items-center gap-4 text-white transition-all duration-300 ${isFullscreen ? 'max-w-[440px]' : 'max-w-[340px]'}`}>
                  <div className="text-center font-sans tracking-widest font-black text-slate-350 text-xs">NOKIA 3310</div>
                  <div className="w-full bg-[#8fac0f] border-[12px] border-[#2b3310] rounded-xl p-2 flex flex-col items-center relative text-black">
                    <div className="w-full flex justify-between text-[9px] font-mono font-bold mb-1 border-b border-[#3b4715]/40 pb-0.5">
                      <span>SCORE: {score}</span>
                      <span>BEST: {highScore}</span>
                    </div>
                    {renderGameCanvas('bg-[#8fac0f]')}
                    {bug && (
                      <div className="absolute bottom-3 left-4 right-4 bg-[#0f380f] text-[#8fac0f] text-[9px] px-2 py-0.5 rounded font-mono font-bold flex justify-between items-center z-10 animate-pulse">
                        <span>BONUS BUG ACTIVE!</span>
                        <span>{Math.ceil(bug.timer / 1000)}s</span>
                      </div>
                    )}
                  </div>
                  {/* Keypad */}
                  <div className="grid grid-cols-3 gap-3 w-40 mt-3 text-xs text-slate-300 font-bold">
                    <div/>
                    <button onClick={() => handleDirectionChange(0, -1)} className="bg-slate-800 border border-slate-700 p-3 rounded-full active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[9px]">2</span>▲</button>
                    <div/>
                    <button onClick={() => handleDirectionChange(-1, 0)} className="bg-slate-800 border border-slate-700 p-3 rounded-full active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[9px]">4</span>◀</button>
                    <button onClick={() => handleDirectionChange(0, 1)} className="bg-slate-800 border border-slate-700 p-3 rounded-full active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[9px]">8</span>▼</button>
                    <button onClick={() => handleDirectionChange(1, 0)} className="bg-slate-800 border border-slate-700 p-3 rounded-full active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[9px]">6</span>▶</button>
                  </div>
                </div>
              )}

              {/* Nokia 6600 Case (Snake EX) */}
              {currentGame === 'snake-ex' && (
                <div className={`w-full bg-slate-100 border-[10px] border-slate-300 rounded-[3rem] p-6 shadow-2xl flex flex-col items-center gap-4 text-black transition-all duration-300 ${isFullscreen ? 'max-w-[440px]' : 'max-w-[340px]'}`}>
                  <div className="text-center font-sans tracking-widest font-black text-slate-500 text-xs">NOKIA 6600</div>
                  <div className="w-full bg-[#f4ebd0] border-[12px] border-amber-950 rounded-xl p-2.5 flex flex-col items-center relative">
                    <div className="w-full flex justify-between text-[9px] font-mono font-bold mb-1 border-b border-amber-950/20 pb-0.5 text-amber-950">
                      <span>SCORE: {score}</span>
                      <span>BEST: {highScore}</span>
                    </div>
                    {renderGameCanvas('bg-[#e2ebd0]')}
                  </div>
                  {/* Controls */}
                  <div className="grid grid-cols-3 gap-3 w-40 mt-3 text-xs font-bold text-slate-700">
                    <div/>
                    <button onClick={() => handleDirectionChange(0, -1)} className="bg-slate-200 border border-slate-350 p-2.5 rounded-xl active:scale-95 text-center cursor-pointer">▲</button>
                    <div/>
                    <button onClick={() => handleDirectionChange(-1, 0)} className="bg-slate-200 border border-slate-350 p-2.5 rounded-xl active:scale-95 text-center cursor-pointer">◀</button>
                    <button onClick={() => handleDirectionChange(0, 1)} className="bg-slate-200 border border-slate-350 p-2.5 rounded-xl active:scale-95 text-center cursor-pointer">▼</button>
                    <button onClick={() => handleDirectionChange(1, 0)} className="bg-slate-200 border border-slate-350 p-2.5 rounded-xl active:scale-95 text-center cursor-pointer">▶</button>
                  </div>
                </div>
              )}

              {/* Nokia 1110 Case (Snake Xenzia) */}
              {currentGame === 'snake-xenzia' && (
                <div className={`w-full bg-slate-900 border-[10px] border-neutral-800 rounded-[2.5rem] p-6 shadow-2xl flex flex-col items-center gap-4 text-white transition-all duration-300 ${isFullscreen ? 'max-w-[460px]' : 'max-w-[350px]'}`}>
                  <div className="text-center font-sans tracking-widest font-black text-neutral-500 text-xs">NOKIA 1110</div>
                  <div className={`w-full ${backlight === 'cyan' ? 'bg-[#5db2db] text-[#052b3e]' : 'bg-[#e5a93b] text-[#3e2405]'} border-[12px] border-black rounded-xl p-2.5 flex flex-col items-center relative transition-colors duration-300`}>
                    <div className={`w-full flex justify-between text-[9px] font-mono font-bold mb-1 border-b ${backlight === 'cyan' ? 'border-[#052b3e]/30' : 'border-[#3e2405]/30'} pb-0.5`}>
                      <span>SCORE: {score}</span>
                      <span>BEST: {highScore}</span>
                    </div>
                    {renderGameCanvas(backlight === 'cyan' ? 'bg-[#5db2db]' : 'bg-[#e5a93b]')}
                  </div>
                  {/* Backlight select buttons */}
                  <div className="flex gap-2 text-[10px]">
                    <button onClick={() => setBacklight('cyan')} className={`px-2.5 py-1 rounded-full font-bold cursor-pointer transition-all ${backlight === 'cyan' ? 'bg-cyan-500 text-slate-950 font-black' : 'bg-neutral-800 text-slate-400'}`}>Blue Screen</button>
                    <button onClick={() => setBacklight('amber')} className={`px-2.5 py-1 rounded-full font-bold cursor-pointer transition-all ${backlight === 'amber' ? 'bg-amber-500 text-slate-950 font-black' : 'bg-neutral-800 text-slate-400'}`}>Amber Screen</button>
                  </div>
                  {/* Keypad */}
                  <div className="grid grid-cols-3 gap-2 w-44 mt-2 text-xs font-bold text-slate-400">
                    <div/>
                    <button onClick={() => handleDirectionChange(0, -1)} className="bg-neutral-800 border border-neutral-700 p-2 rounded-xl active:scale-95 cursor-pointer">▲</button>
                    <div/>
                    <button onClick={() => handleDirectionChange(-1, 0)} className="bg-neutral-800 border border-neutral-700 p-2 rounded-xl active:scale-95 cursor-pointer">◀</button>
                    <button onClick={() => handleDirectionChange(0, 1)} className="bg-neutral-800 border border-neutral-700 p-2 rounded-xl active:scale-95 cursor-pointer">▼</button>
                    <button onClick={() => handleDirectionChange(1, 0)} className="bg-neutral-800 border border-neutral-700 p-2 rounded-xl active:scale-95 cursor-pointer">▶</button>
                  </div>
                </div>
              )}

              {/* Nokia 5300 ExpressMusic Case (Snake III) */}
              {currentGame === 'snake-3' && (
                <div className={`w-full bg-[#fcfcfc] border-[8px] border-slate-200 rounded-[2.5rem] shadow-2xl flex flex-col items-center gap-3 text-black transition-all duration-300 relative overflow-hidden ${isFullscreen ? 'max-w-[430px]' : 'max-w-[340px]'}`}>
                  
                  {/* Music controls (Left Red Bar) */}
                  <div className="absolute left-0 top-12 bottom-20 w-8 bg-red-600 rounded-r-lg flex flex-col justify-around items-center py-8 text-white font-black text-xs shadow-md">
                    <span>⏮</span>
                    <span>▶⏸</span>
                    <span>⏭</span>
                  </div>

                  {/* Volume controls (Right Grey Bar) */}
                  <div className="absolute right-0 top-12 bottom-20 w-8 bg-slate-400 rounded-l-lg flex flex-col justify-around items-center py-12 text-slate-800 font-black text-xs shadow-md">
                    <span>▲</span>
                    <span>▼</span>
                  </div>

                  <div className="text-center font-sans tracking-widest font-black text-red-600 text-[10px] mt-4 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-650 animate-ping"></span> NOKIA 5300
                  </div>

                  {/* Screen viewport cutout with 3D Perspective Grid */}
                  <div className="w-4/5 ml-3 mr-3 bg-[#85b244] border-8 border-neutral-900 rounded-xl p-3 flex flex-col items-center relative overflow-hidden" style={{ minHeight: '220px' }}>
                    <div className="w-full flex justify-between text-[9px] font-mono font-bold mb-1 border-b border-black/15 pb-0.5 text-slate-800 z-10">
                      <span>SCORE: {score}</span>
                      <span>BEST: {highScore}</span>
                    </div>

                    {/* Perspective container */}
                    <div 
                      className="w-full flex items-center justify-center py-2 overflow-visible"
                      style={{
                        perspective: '600px',
                        transformStyle: 'preserve-3d',
                      }}
                    >
                      <div 
                        className="w-full overflow-visible transition-transform duration-500"
                        style={{
                          transform: 'rotateX(36deg) rotateZ(-4deg)',
                          transformStyle: 'preserve-3d',
                        }}
                      >
                        {renderGameCanvas('bg-[#85b244]')}
                      </div>
                    </div>

                  </div>

                  {/* Keyboard Keypad Slider */}
                  <div className="w-full bg-neutral-900 py-4 px-8 rounded-b-[2rem] flex flex-col items-center gap-3 border-t-4 border-slate-200">
                    <div className="grid grid-cols-3 gap-2 w-36 text-xs text-slate-400 font-bold">
                      <div/>
                      <button onClick={() => handleDirectionChange(0, -1)} className="bg-neutral-800 border border-neutral-750 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[8px] text-slate-500">2</span>▲</button>
                      <div/>
                      <button onClick={() => handleDirectionChange(-1, 0)} className="bg-neutral-800 border border-neutral-750 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[8px] text-slate-500">4</span>◀</button>
                      <button onClick={() => handleDirectionChange(0, 1)} className="bg-neutral-800 border border-neutral-750 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[8px] text-slate-500">8</span>▼</button>
                      <button onClick={() => handleDirectionChange(1, 0)} className="bg-neutral-800 border border-neutral-750 p-2.5 rounded-lg active:scale-95 text-center cursor-pointer flex flex-col items-center justify-center"><span className="text-[8px] text-slate-500">6</span>▶</button>
                    </div>
                  </div>

                </div>
              )}

            </div>

            <div className="flex gap-3 mt-5">
              {!isPlaying && !gameOver && (
                <button
                  onClick={startGame}
                  className="px-7 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" /> Start Game
                </button>
              )}
              {isPlaying && (
                <button
                  onClick={() => setIsPlaying(false)}
                  className="px-7 py-2.5 rounded-full bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Pause className="w-4 h-4 fill-current" /> Pause
                </button>
              )}
            </div>
          </main>
        </div>
      </div>
    );

  // Render Grid pixels dynamically matching skins
  function renderGameCanvas(bgClass: string) {
    if (!currentGame) return null;

    const isSnake3 = currentGame === 'snake-3';

    return (
      <div 
        className={`grid gap-[1px] relative border border-black/10 w-full ${bgClass} ${isSnake3 ? 'overflow-visible' : ''}`}
        style={{
          gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
          aspectRatio: `${COLS} / ${ROWS}`,
          transformStyle: isSnake3 ? 'preserve-3d' : undefined
        }}
      >
        {Array.from({ length: COLS * ROWS }).map((_, idx) => {
          const x = idx % COLS;
          const y = Math.floor(idx / COLS);
          
          const isSnakeSeg = snake.some((s) => s.x === x && s.y === y);
          const isSnakeHead = snake[0] && snake[0].x === x && snake[0].y === y;
          const isFoodSeg = food.x === x && food.y === y;
          const isBugSeg = bug && bug.x === x && bug.y === y;
          const isWallSeg = isWall(x, y, currentGame, level, COLS, ROWS);

          // Portals check for Snake EX
          const isPortalA = currentGame === 'snake-ex' && level === 2 && x === EX_PORTAL_A.x && y === EX_PORTAL_A.y;
          const isPortalB = currentGame === 'snake-ex' && level === 2 && x === EX_PORTAL_B.x && y === EX_PORTAL_B.y;

          let cellStyle = '';
          let cellInlineStyle: React.CSSProperties | undefined = undefined;
          let content = null;

          if (currentGame === 'snake-1') {
            // Original Monochrome styling
            if (isSnakeSeg) cellStyle = 'bg-black';
            else if (isFoodSeg) cellStyle = 'bg-black flex items-center justify-center after:content-[""] after:w-[2px] after:h-[2px] after:bg-[#9ba970] after:block';
          } 
          else if (currentGame === 'snake-2') {
            // Nokia 3310 Monochrome styling
            if (isWallSeg) cellStyle = 'bg-[#0f380f]';
            else if (isSnakeHead) cellStyle = 'bg-[#0f380f] flex items-center justify-center after:content-[""] after:w-[2px] after:h-[2px] after:bg-[#8fac0f] after:block';
            else if (isSnakeSeg) cellStyle = 'bg-[#0f380f] border border-[#8fac0f]/20';
            else if (isFoodSeg) cellStyle = 'bg-[#0f380f] rounded-full';
            else if (isBugSeg) {
              cellStyle = 'bg-[#0f380f] animate-pulse flex items-center justify-center border border-[#8fac0f]/20 rounded-md';
              content = <span className="text-[7px] text-[#8fac0f] font-mono leading-none select-none">🐜</span>;
            }
          } 
          else if (currentGame === 'snake-ex') {
            // Nokia Color layout
            if (isWallSeg) cellStyle = 'bg-amber-900 border border-amber-950 rounded-xs shadow-xs';
            else if (isPortalA) cellStyle = 'bg-blue-600 rounded-full border-2 border-blue-400 animate-pulse';
            else if (isPortalB) cellStyle = 'bg-purple-600 rounded-full border-2 border-purple-400 animate-pulse';
            else if (isSnakeHead) {
              cellStyle = 'bg-emerald-800 rounded-sm border border-emerald-950 flex items-center justify-center';
              content = (
                <div className="flex gap-[1px] justify-center items-center h-full">
                  <div className="w-[3px] h-[3px] bg-yellow-300 rounded-full flex items-center justify-center">
                    <div className="w-[1px] h-[1px] bg-black rounded-full" />
                  </div>
                  <div className="w-[3px] h-[3px] bg-yellow-300 rounded-full flex items-center justify-center">
                    <div className="w-[1px] h-[1px] bg-black rounded-full" />
                  </div>
                </div>
              );
            } else if (isSnakeSeg) {
              const segIdx = snake.findIndex((s) => s.x === x && s.y === y);
              cellStyle = segIdx % 2 === 0 ? 'bg-emerald-500 border border-emerald-600/30 rounded-xs' : 'bg-lime-500 border border-lime-600/30 rounded-xs';
            } else if (isFoodSeg) {
              cellStyle = 'flex items-center justify-center bg-red-100 rounded-full';
              content = <span className="text-[10px] leading-none select-none font-bold">🍎</span>;
            } else if (isBugSeg) {
              cellStyle = 'flex items-center justify-center bg-amber-100 rounded-full border border-amber-400 animate-bounce';
              content = <span className="text-[10px] leading-none select-none">🐞</span>;
            }
          } 
          else if (currentGame === 'snake-xenzia') {
            // Nokia Xenzia layout
            const activeColor = backlight === 'cyan' ? 'border-[#5db2db]/30 text-[#052b3e]' : 'border-[#e5a93b]/30 text-[#3e2405]';
            const textBg = backlight === 'cyan' ? 'bg-[#052b3e]' : 'bg-[#3e2405]';

            if (isWallSeg) cellStyle = textBg;
            else if (isSnakeHead) cellStyle = `${textBg} rounded-xs flex items-center justify-center text-[7px] leading-none text-white font-black`;
            else if (isSnakeSeg) cellStyle = `${textBg} border ${activeColor} rounded-xs`;
            else if (isFoodSeg) cellStyle = `${textBg} rounded-full`;
            else if (isBugSeg) {
              cellStyle = `${textBg} rounded-md animate-pulse flex items-center justify-center`;
              content = <span className={`text-[8px] leading-none select-none font-bold text-white`}>🪲</span>;
            }
          }
          else if (currentGame === 'snake-3') {
            // Nokia 3D Grass pattern Checkers
            const isCheckGrass = (x + y) % 2 === 0;
            cellStyle = isCheckGrass ? 'bg-[#85b244]' : 'bg-[#77a13c]';

            if (isWallSeg) {
              cellStyle = '';
              cellInlineStyle = {
                background: 'linear-gradient(135deg, #78909c 0%, #37474f 100%)',
                border: '1px solid #263238',
                borderRadius: '4px',
                boxShadow: '0 4px 6px rgba(0,0,0,0.4)',
                transform: 'translateZ(18px)'
              };
            }
            else if (isSnakeHead) {
              cellStyle = '';
              cellInlineStyle = {
                background: 'radial-gradient(circle at 30% 30%, #15803d 0%, #1b5e20 80%, #052e16 100%)',
                borderRadius: '9999px',
                boxShadow: '0 3px 6px rgba(0,0,0,0.4)',
                transform: 'translateZ(12px)'
              };
              content = (
                <div className="flex gap-[2px] justify-center items-center h-full z-10">
                  <div className="w-[4px] h-[4px] bg-yellow-350 rounded-full flex items-center justify-center">
                    <div className="w-[1.5px] h-[1.5px] bg-black rounded-full" />
                  </div>
                  <div className="w-[4px] h-[4px] bg-yellow-350 rounded-full flex items-center justify-center">
                    <div className="w-[1.5px] h-[1.5px] bg-black rounded-full" />
                  </div>
                </div>
              );
            }
            else if (isSnakeSeg) {
              cellStyle = '';
              cellInlineStyle = {
                background: 'radial-gradient(circle at 30% 30%, #4caf50 0%, #2e7d32 80%, #1b5e20 100%)',
                borderRadius: '9999px',
                boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                transform: 'translateZ(10px)'
              };
            }
            else if (isFoodSeg) {
              cellStyle = '';
              cellInlineStyle = {
                background: 'radial-gradient(circle at 30% 30%, #ff1744 0%, #d50000 80%, #b71c1c 100%)',
                borderRadius: '9999px',
                boxShadow: '0 3px 5px rgba(0,0,0,0.3)',
                transform: 'translateZ(10px)'
              };
              content = <span className="text-[10px] leading-none select-none drop-shadow-md z-10">🍎</span>;
            }
            else if (isBugSeg) {
              cellStyle = '';
              cellInlineStyle = {
                background: 'radial-gradient(circle at 30% 30%, #ffd700 0%, #ff8c00 80%, #8b0000 100%)',
                borderRadius: '9999px',
                boxShadow: '0 3px 5px rgba(0,0,0,0.3)',
                transform: 'translateZ(10px) scale(1.1)'
              };
              content = <span className="text-[10px] leading-none select-none z-10">🐞</span>;
            }
          }

          return (
            <div
              key={idx}
              className={`aspect-square transition-all flex items-center justify-center overflow-visible text-center duration-150 relative ${cellStyle}`}
              style={{
                ...cellInlineStyle,
                transformStyle: isSnake3 ? 'preserve-3d' : undefined
              }}
            >
              {content}
            </div>
          );
        })}

        {/* Game Over Screen Overlay */}
        {gameOver && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-md rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-4 z-20 text-white" style={{ transform: isSnake3 ? 'translateZ(30px)' : undefined }}>
            <div className="text-3xl">💥</div>
            <h3 className="text-xl font-black text-red-500">Game Over!</h3>
            <p className="text-xs text-neutral-300 font-mono">Final Score: {score}</p>
            <button
              onClick={startGame}
              className="px-6 py-2.5 rounded-full bg-emerald-600 text-white font-extrabold text-xs shadow-md hover:scale-105 transition-all flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Play Again
            </button>
          </div>
        )}
      </div>
    );
  }
}

// Copyright (c) 2026 Isuru Sameera (https://adins.lk)
