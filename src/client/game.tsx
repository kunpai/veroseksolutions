import './index.css';

import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

type Poop = {
  x: number;
  y: number;
};

type ItemPowerup = {
  x: number;
  y: number;
};

type Bouncer = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spriteIndex: number;
};

type LaserWarning = {
  x: number;
  y: number;
  angle: number;
  startTime: number;
  fired: boolean;
};

type LaserHitPoint = {
  x: number;
  y: number;
};

type Laser = {
  x: number;
  y: number;
  angle: number;
  lifetime: number;
  hasHit?: boolean;
  hitPoint?: LaserHitPoint;
};

type NoteInfo = {
  note: number;
  duration: number;
};

type GameEngineState = {
  player: { x: number; y: number; vx: number; vy: number; spriteIndex: number };
  poops: Poop[];
  powerup: ItemPowerup | null;
  heartPowerup: ItemPowerup | null;
  bouncers: Bouncer[];
  lasers: Laser[];
  laserWarnings: LaserWarning[];
  lastLaserTime: number;
  keys: Record<string, boolean>;
  score: number;
  highScore: number;
  lives: number;
  paused: boolean;
  gameOver: boolean;
  shakeIntensity: number;
  shakeDuration: number;
};

const TOTAL_SPRITES = 12;
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const PLAYER_SIZE = 64;
const POOP_SIZE = 40;
const POWERUP_SIZE = 50;
const BOUNCER_SIZE = 48;
const LASER_INTERVAL = 3000;
const WARNING_DURATION = 1500;

// Smooth physics movement constants
const ACCEL = 1.35;
const FRICTION = 0.82;
const MAX_SPEED = 5.6;

const MELODY: NoteInfo[] = [
  { note: 392, duration: 0.2 }, // G4
  { note: 440, duration: 0.2 }, // A4
  { note: 494, duration: 0.4 }, // B4
  { note: 523, duration: 0.2 }, // C5
  { note: 494, duration: 0.2 }, // B4
  { note: 440, duration: 0.4 }, // A4
  { note: 392, duration: 0.2 }, // G4
  { note: 330, duration: 0.2 }, // E4
  { note: 392, duration: 0.6 }, // G4
  { note: 0, duration: 0.4 },   // rest
  { note: 523, duration: 0.2 }, // C5
  { note: 587, duration: 0.2 }, // D5
  { note: 523, duration: 0.2 }, // C5
  { note: 494, duration: 0.2 }, // B4
  { note: 440, duration: 0.4 }, // A4
  { note: 392, duration: 0.4 }, // G4
  { note: 0, duration: 0.4 },   // rest
];

const getHighScoreFromStorage = (): number => {
  try {
    const saved = localStorage.getItem('verosekGame_highScore');
    if (saved) return parseInt(saved, 10) || 0;
  } catch {
    // ignore
  }
  try {
    const nameEQ = 'verosekGame_highScore=';
    const ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      const cookieStr = ca[i];
      if (!cookieStr) continue;
      const c = cookieStr.trim();
      if (c.indexOf(nameEQ) === 0) return parseInt(c.substring(nameEQ.length), 10) || 0;
    }
  } catch {
    // ignore
  }
  return 0;
};

const saveHighScoreToStorage = (score: number) => {
  try {
    localStorage.setItem('verosekGame_highScore', score.toString());
  } catch {
    // ignore
  }
  try {
    const expires = new Date();
    expires.setTime(expires.getTime() + 365 * 24 * 60 * 60 * 1000);
    document.cookie = `verosekGame_highScore=${score};expires=${expires.toUTCString()};path=/`;
  } catch {
    // ignore
  }
};

export const SpritePoopGame = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [gameStarted, setGameStarted] = useState(false);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => getHighScoreFromStorage());
  const [lives, setLives] = useState(3);
  const [isPaused, setIsPaused] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);

  // Audio Context & HTML Audio Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const musicPlayingRef = useRef(false);
  const audioUnlockedRef = useRef(false);
  const collectSoundRef = useRef<HTMLAudioElement | null>(null);
  const powerupSoundRef = useRef<HTMLAudioElement | null>(null);
  const melodyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Asset Refs
  const spritesRef = useRef<HTMLImageElement[]>([]);
  const powerupImgRef = useRef<HTMLImageElement | null>(null);

  // Game Engine Mutable State Ref
  const gameStateRef = useRef<GameEngineState | null>(null);
  if (gameStateRef.current == null) {
    gameStateRef.current = {
      player: { x: 400, y: 300, vx: 0, vy: 0, spriteIndex: 0 },
      poops: [],
      powerup: null,
      heartPowerup: null,
      bouncers: [],
      lasers: [],
      laserWarnings: [],
      lastLaserTime: 0,
      keys: {},
      score: 0,
      highScore,
      lives: 3,
      paused: false,
      gameOver: false,
      shakeIntensity: 0,
      shakeDuration: 0,
    };
  }

  // Sound Synthesizers
  const playUkuleleNote = useCallback((frequency: number, startTime: number, duration: number) => {
    if (isMutedRef.current) return;
    const audioCtx = audioContextRef.current;
    if (!audioCtx || frequency === 0) return;

    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, startTime);

    gainNode.gain.setValueAtTime(0.15, startTime);
    gainNode.gain.exponentialRampToValueAtTime(0.08, startTime + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
  }, []);

  const playMelodyRef = useRef<() => void>(() => {});

  const playMelody = useCallback(() => {
    if (isMutedRef.current) return;
    const audioCtx = audioContextRef.current;
    if (!audioCtx || !musicPlayingRef.current) return;

    let time = audioCtx.currentTime + 0.1;

    MELODY.forEach((item) => {
      if (!item) return;
      const { note, duration } = item;
      if (note > 0) {
        playUkuleleNote(note, time, duration);
      }
      time += duration + 0.05;
    });

    const totalDuration = MELODY.reduce((sum, n) => sum + (n ? n.duration + 0.05 : 0), 0);
    melodyTimeoutRef.current = setTimeout(() => {
      if (musicPlayingRef.current && !isMutedRef.current) playMelodyRef.current();
    }, totalDuration * 1000);
  }, [playUkuleleNote]);

  useEffect(() => {
    playMelodyRef.current = playMelody;
  });

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        if (melodyTimeoutRef.current) {
          clearTimeout(melodyTimeoutRef.current);
          melodyTimeoutRef.current = null;
        }
        if (audioContextRef.current) {
          audioContextRef.current.close().catch(() => {});
          audioContextRef.current = null;
        }
        if (collectSoundRef.current) {
          collectSoundRef.current.pause();
          collectSoundRef.current.currentTime = 0;
        }
        if (powerupSoundRef.current) {
          powerupSoundRef.current.pause();
          powerupSoundRef.current.currentTime = 0;
        }
      } else {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioContextRef.current = new AudioCtx();
        }
        if (musicPlayingRef.current) {
          playMelody();
        }
      }
      return next;
    });
  }, [playMelody]);

  const playWarningBeep = useCallback(() => {
    if (isMutedRef.current) return;
    const audioCtx = audioContextRef.current;
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'square';
    osc.frequency.setValueAtTime(800, audioCtx.currentTime);
    osc.frequency.setValueAtTime(600, audioCtx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.2);
  }, []);

  const playLaserZap = useCallback(() => {
    if (isMutedRef.current) return;
    const audioCtx = audioContextRef.current;
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.3);
  }, []);

  const playDamageSound = useCallback(() => {
    if (isMutedRef.current) return;
    const audioCtx = audioContextRef.current;
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, audioCtx.currentTime);
    osc.frequency.setValueAtTime(100, audioCtx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.3);
  }, []);

  const playHeartSound = useCallback(() => {
    if (isMutedRef.current) return;
    const audioCtx = audioContextRef.current;
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523, audioCtx.currentTime);
    osc.frequency.setValueAtTime(659, audioCtx.currentTime + 0.1);
    osc.frequency.setValueAtTime(784, audioCtx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.3);
  }, []);

  // Helper Generators
  const spawnPoop = useCallback((): Poop => ({
    x: Math.random() * (CANVAS_WIDTH - POOP_SIZE),
    y: Math.random() * (CANVAS_HEIGHT - POOP_SIZE),
  }), []);

  const spawnPowerup = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;
    if (!state.powerup && Math.random() < 0.05) {
      state.powerup = {
        x: Math.random() * (CANVAS_WIDTH - POWERUP_SIZE),
        y: Math.random() * (CANVAS_HEIGHT - POWERUP_SIZE),
      };
    }
  }, []);

  const spawnHeartPowerup = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;
    if (!state.heartPowerup && state.lives < 3 && Math.random() < 0.3) {
      state.heartPowerup = {
        x: Math.random() * (CANVAS_WIDTH - 40),
        y: Math.random() * (CANVAS_HEIGHT - 40),
      };
    }
  }, []);

  const spawnBouncers = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;
    const directions = [
      { vx: 4, vy: 4 },
      { vx: -4, vy: 4 },
      { vx: 4, vy: -4 },
      { vx: -4, vy: -4 },
    ];
    for (let i = 0; i < 4; i++) {
      const dir = directions[i];
      if (dir) {
        state.bouncers.push({
          x: CANVAS_WIDTH / 2,
          y: CANVAS_HEIGHT / 2,
          vx: dir.vx + (Math.random() - 0.5) * 2,
          vy: dir.vy + (Math.random() - 0.5) * 2,
          spriteIndex: Math.floor(Math.random() * TOTAL_SPRITES),
        });
      }
    }
  }, []);

  const spawnLaserWarning = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;
    const edge = Math.floor(Math.random() * 4);
    let x: number;
    let y: number;
    let angle: number;

    if (edge === 0) {
      x = Math.random() * CANVAS_WIDTH;
      y = 0;
      const targetX = x < CANVAS_WIDTH / 2 ? CANVAS_WIDTH : 0;
      angle = Math.atan2(CANVAS_HEIGHT, targetX - x) + (Math.random() - 0.5) * 0.3;
    } else if (edge === 1) {
      x = CANVAS_WIDTH;
      y = Math.random() * CANVAS_HEIGHT;
      const targetY = y < CANVAS_HEIGHT / 2 ? CANVAS_HEIGHT : 0;
      angle = Math.atan2(targetY - y, -CANVAS_WIDTH) + (Math.random() - 0.5) * 0.3;
    } else if (edge === 2) {
      x = Math.random() * CANVAS_WIDTH;
      y = CANVAS_HEIGHT;
      const targetX = x < CANVAS_WIDTH / 2 ? CANVAS_WIDTH : 0;
      angle = Math.atan2(-CANVAS_HEIGHT, targetX - x) + (Math.random() - 0.5) * 0.3;
    } else {
      x = 0;
      y = Math.random() * CANVAS_HEIGHT;
      const targetY = y < CANVAS_HEIGHT / 2 ? CANVAS_HEIGHT : 0;
      angle = Math.atan2(targetY - y, CANVAS_WIDTH) + (Math.random() - 0.5) * 0.3;
    }

    state.laserWarnings.push({
      x,
      y,
      angle,
      startTime: Date.now(),
      fired: false,
    });
    playWarningBeep();
  }, [playWarningBeep]);

  const fireLaser = useCallback((warning: LaserWarning) => {
    const state = gameStateRef.current;
    if (!state) return;
    state.lasers.push({
      x: warning.x,
      y: warning.y,
      angle: warning.angle,
      lifetime: 60,
    });
    playLaserZap();
  }, [playLaserZap]);

  const loseLife = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;
    state.lives -= 1;
    setLives(state.lives);
    playDamageSound();
    state.shakeIntensity = 8;
    state.shakeDuration = 15;
    if (state.lives <= 0) {
      state.gameOver = true;
      setIsGameOver(true);
      musicPlayingRef.current = false;
      if (melodyTimeoutRef.current) {
        clearTimeout(melodyTimeoutRef.current);
        melodyTimeoutRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      if (state.score > state.highScore) {
        state.highScore = state.score;
        setHighScore(state.score);
        saveHighScoreToStorage(state.score);
      }
    } else {
      spawnHeartPowerup();
    }
  }, [playDamageSound, spawnHeartPowerup]);

  const restartGame = useCallback(() => {
    const state = gameStateRef.current;
    if (!state) return;
    state.player = { x: 400, y: 300, vx: 0, vy: 0, spriteIndex: 0 };
    state.poops = Array.from({ length: 5 }, () => spawnPoop());
    state.powerup = null;
    state.heartPowerup = null;
    state.bouncers = [];
    state.lasers = [];
    state.laserWarnings = [];
    state.score = 0;
    state.lives = 3;
    state.paused = false;
    state.gameOver = false;
    state.lastLaserTime = Date.now() + 5000;

    setScore(0);
    setLives(3);
    setIsPaused(false);
    setIsGameOver(false);

    musicPlayingRef.current = true;
    if (!isMutedRef.current) {
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioContextRef.current = new AudioCtx();
      }
      playMelody();
    }
  }, [playMelody, spawnPoop]);

  const togglePause = useCallback(() => {
    const state = gameStateRef.current;
    if (!state || state.gameOver) return;
    state.paused = !state.paused;
    setIsPaused(state.paused);
    musicPlayingRef.current = !state.paused;
    if (musicPlayingRef.current) {
      if (!isMutedRef.current) {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioContextRef.current = new AudioCtx();
        }
        playMelody();
      }
    } else {
      if (melodyTimeoutRef.current) {
        clearTimeout(melodyTimeoutRef.current);
        melodyTimeoutRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    }
  }, [playMelody]);

  // Setup Audio and Preload Images
  useEffect(() => {
    collectSoundRef.current = new Audio('pics/hiimvats.mp3');
    powerupSoundRef.current = new Audio('pics/verosek.mp3');

    // Preload player sprites
    const loadedSprites: HTMLImageElement[] = [];
    for (let i = 0; i < TOTAL_SPRITES; i++) {
      const img = new Image();
      img.src = `pics/sprites/sprite_${i.toString().padStart(2, '0')}.png`;
      loadedSprites.push(img);
    }
    spritesRef.current = loadedSprites;

    // Preload powerup image
    const pImg = new Image();
    pImg.src = 'pics/verosek.svg';
    powerupImgRef.current = pImg;

    // Initialize poops
    if (gameStateRef.current) {
      gameStateRef.current.poops = Array.from({ length: 5 }, () => spawnPoop());
      gameStateRef.current.lastLaserTime = Date.now() + 5000;
    }

    return () => {
      if (melodyTimeoutRef.current) clearTimeout(melodyTimeoutRef.current);
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, [spawnPoop]);

  // Key Event Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const state = gameStateRef.current;
      if (!state) return;
      state.keys[e.key.toLowerCase()] = true;
      state.keys[e.key] = true;

      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
      }

      if (e.key === 'p' || e.key === 'P') {
        togglePause();
      }

      if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      }

      if ((e.key === 'r' || e.key === 'R') && state.gameOver) {
        restartGame();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const state = gameStateRef.current;
      if (!state) return;
      state.keys[e.key.toLowerCase()] = false;
      state.keys[e.key] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [restartGame, toggleMute, togglePause]);

  // Main Game Loop
  useEffect(() => {
    if (!gameStarted) return;

    let animFrameId: number;
    let lastTime = performance.now();

    const gameLoop = (time: number) => {
      const state = gameStateRef.current;
      const canvas = canvasRef.current;

      const deltaMs = time - lastTime;
      lastTime = time;

      // Delta time normalized to ~60 FPS
      const dt = Math.min(deltaMs / 16.666, 2.0);

      if (state && canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (!state.paused && !state.gameOver) {
            // --- SMOOTH FLUID MOVEMENT PHYSICS ---
            const keys = state.keys;
            let dirX = 0;
            let dirY = 0;

            if (keys.arrowleft || keys.a) dirX -= 1;
            if (keys.arrowright || keys.d) dirX += 1;
            if (keys.arrowup || keys.w) dirY -= 1;
            if (keys.arrowdown || keys.s) dirY += 1;

            // Normalize diagonal movement
            if (dirX !== 0 && dirY !== 0) {
              dirX *= 0.7071;
              dirY *= 0.7071;
            }

            // Apply acceleration
            state.player.vx += dirX * ACCEL * dt;
            state.player.vy += dirY * ACCEL * dt;

            // Apply smooth friction damping
            state.player.vx *= Math.pow(FRICTION, dt);
            state.player.vy *= Math.pow(FRICTION, dt);

            // Clamp to max speed
            const currentSpeed = Math.sqrt(state.player.vx * state.player.vx + state.player.vy * state.player.vy);
            if (currentSpeed > MAX_SPEED) {
              state.player.vx = (state.player.vx / currentSpeed) * MAX_SPEED;
              state.player.vy = (state.player.vy / currentSpeed) * MAX_SPEED;
            }

            // Update player position smoothly
            state.player.x += state.player.vx * dt;
            state.player.y += state.player.vy * dt;

            // Clamp bounds & zero out velocity on border collision
            if (state.player.x <= 0) {
              state.player.x = 0;
              state.player.vx = 0;
            } else if (state.player.x >= CANVAS_WIDTH - PLAYER_SIZE) {
              state.player.x = CANVAS_WIDTH - PLAYER_SIZE;
              state.player.vx = 0;
            }

            if (state.player.y <= 0) {
              state.player.y = 0;
              state.player.vy = 0;
            } else if (state.player.y >= CANVAS_HEIGHT - PLAYER_SIZE) {
              state.player.y = CANVAS_HEIGHT - PLAYER_SIZE;
              state.player.vy = 0;
            }

            const playerCenterX = state.player.x + PLAYER_SIZE / 2;
            const playerCenterY = state.player.y + PLAYER_SIZE / 2;

            // Poop collisions
            for (let i = state.poops.length - 1; i >= 0; i--) {
              const poop = state.poops[i];
              if (!poop) continue;
              const poopCenterX = poop.x + POOP_SIZE / 2;
              const poopCenterY = poop.y + POOP_SIZE / 2;

              const dx = playerCenterX - poopCenterX;
              const dy = playerCenterY - poopCenterY;
              const distance = Math.sqrt(dx * dx + dy * dy);
              const collisionDistance = (PLAYER_SIZE + POOP_SIZE) / 2 - 10;

              if (distance < collisionDistance) {
                state.poops.splice(i, 1);
                if (audioUnlockedRef.current && collectSoundRef.current && !isMutedRef.current) {
                  const sound = collectSoundRef.current.cloneNode() as HTMLAudioElement;
                  sound.play().catch(() => {});
                }
                state.player.spriteIndex = (state.player.spriteIndex + 1) % TOTAL_SPRITES;
                state.score += 1;
                setScore(state.score);
                if (state.score > state.highScore) {
                  state.highScore = state.score;
                  setHighScore(state.score);
                  saveHighScoreToStorage(state.score);
                }
                state.poops.push(spawnPoop());
                spawnPowerup();
              }
            }

            // Powerup collisions
            if (state.powerup) {
              const powerupCenterX = state.powerup.x + POWERUP_SIZE / 2;
              const powerupCenterY = state.powerup.y + POWERUP_SIZE / 2;
              const dx = playerCenterX - powerupCenterX;
              const dy = playerCenterY - powerupCenterY;
              const distance = Math.sqrt(dx * dx + dy * dy);

              if (distance < (PLAYER_SIZE + POWERUP_SIZE) / 2) {
                state.powerup = null;
                if (audioUnlockedRef.current && powerupSoundRef.current && !isMutedRef.current) {
                  const sound = powerupSoundRef.current.cloneNode() as HTMLAudioElement;
                  sound.play().catch(() => {});
                }
                spawnBouncers();
              }
            }

            // Heart Powerup collisions
            if (state.heartPowerup) {
              const heartCenterX = state.heartPowerup.x + 20;
              const heartCenterY = state.heartPowerup.y + 20;
              const dx = playerCenterX - heartCenterX;
              const dy = playerCenterY - heartCenterY;
              const distance = Math.sqrt(dx * dx + dy * dy);

              if (distance < (PLAYER_SIZE + 40) / 2) {
                state.heartPowerup = null;
                if (state.lives < 3) {
                  state.lives += 1;
                  setLives(state.lives);
                  playHeartSound();
                }
              }
            }

            // Update bouncers
            for (let i = state.bouncers.length - 1; i >= 0; i--) {
              const b = state.bouncers[i];
              if (!b) continue;
              b.x += b.vx * dt;
              b.y += b.vy * dt;

              if (b.x <= 0 || b.x >= CANVAS_WIDTH - BOUNCER_SIZE) {
                b.vx *= -1;
                b.x = Math.max(0, Math.min(CANVAS_WIDTH - BOUNCER_SIZE, b.x));
              }
              if (b.y <= 0 || b.y >= CANVAS_HEIGHT - BOUNCER_SIZE) {
                b.vy *= -1;
                b.y = Math.max(0, Math.min(CANVAS_HEIGHT - BOUNCER_SIZE, b.y));
              }

              const bouncerCenterX = b.x + BOUNCER_SIZE / 2;
              const bouncerCenterY = b.y + BOUNCER_SIZE / 2;

              for (let j = state.poops.length - 1; j >= 0; j--) {
                const poop = state.poops[j];
                if (!poop) continue;
                const poopCenterX = poop.x + POOP_SIZE / 2;
                const poopCenterY = poop.y + POOP_SIZE / 2;

                const dx = bouncerCenterX - poopCenterX;
                const dy = bouncerCenterY - poopCenterY;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < (BOUNCER_SIZE + POOP_SIZE) / 2 - 5) {
                  state.poops.splice(j, 1);
                  if (audioUnlockedRef.current && collectSoundRef.current && !isMutedRef.current) {
                    const sound = collectSoundRef.current.cloneNode() as HTMLAudioElement;
                    sound.play().catch(() => {});
                  }
                  b.spriteIndex = (b.spriteIndex + 1) % TOTAL_SPRITES;
                  state.score += 1;
                  setScore(state.score);
                  if (state.score > state.highScore) {
                    state.highScore = state.score;
                    setHighScore(state.score);
                    saveHighScoreToStorage(state.score);
                  }
                  state.poops.push(spawnPoop());
                }
              }

              const dxPlayer = playerCenterX - bouncerCenterX;
              const dyPlayer = playerCenterY - bouncerCenterY;
              const distPlayer = Math.sqrt(dxPlayer * dxPlayer + dyPlayer * dyPlayer);

              if (distPlayer < (PLAYER_SIZE + BOUNCER_SIZE) / 2 - 10) {
                state.bouncers.splice(i, 1);
              }
            }

            // Spawn lasers
            const now = Date.now();
            const dynamicInterval = Math.max(1000, LASER_INTERVAL - state.score * 25);
            const maxSimultaneousLasers = 1 + Math.floor(state.score / 50);

            if (
              now - state.lastLaserTime > dynamicInterval &&
              state.laserWarnings.length + state.lasers.length < maxSimultaneousLasers
            ) {
              spawnLaserWarning();
              state.lastLaserTime = now;
            }

            // Laser warnings to firing
            for (let i = state.laserWarnings.length - 1; i >= 0; i--) {
              const w = state.laserWarnings[i];
              if (!w) continue;
              if (!w.fired && now - w.startTime > WARNING_DURATION) {
                fireLaser(w);
                w.fired = true;
              }
              if (w.fired) {
                state.laserWarnings.splice(i, 1);
              }
            }

            // Lasers collision
            for (let i = state.lasers.length - 1; i >= 0; i--) {
              const laser = state.lasers[i];
              if (!laser) continue;
              laser.lifetime -= 1 * dt;

              if (laser.lifetime <= 0) {
                state.lasers.splice(i, 1);
                continue;
              }

              const laserEndX = laser.x + Math.cos(laser.angle) * 1500;
              const laserEndY = laser.y + Math.sin(laser.angle) * 1500;

              const A = playerCenterX - laser.x;
              const B = playerCenterY - laser.y;
              const C = laserEndX - laser.x;
              const D = laserEndY - laser.y;

              const dot = A * C + B * D;
              const lenSq = C * C + D * D;
              let param = -1;
              if (lenSq !== 0) param = dot / lenSq;

              let xx: number;
              let yy: number;
              if (param < 0) {
                xx = laser.x;
                yy = laser.y;
              } else if (param > 1) {
                xx = laserEndX;
                yy = laserEndY;
              } else {
                xx = laser.x + param * C;
                yy = laser.y + param * D;
              }

              const dist = Math.sqrt((playerCenterX - xx) ** 2 + (playerCenterY - yy) ** 2);
              if (dist < PLAYER_SIZE / 2 - 5 && !laser.hasHit) {
                laser.hasHit = true;
                laser.hitPoint = { x: xx, y: yy };
                loseLife();
              }

              for (let j = state.bouncers.length - 1; j >= 0; j--) {
                const b = state.bouncers[j];
                if (!b) continue;
                const bouncerCenterX = b.x + BOUNCER_SIZE / 2;
                const bouncerCenterY = b.y + BOUNCER_SIZE / 2;

                const bA = bouncerCenterX - laser.x;
                const bB = bouncerCenterY - laser.y;
                const bDot = bA * C + bB * D;
                let bParam = -1;
                if (lenSq !== 0) bParam = bDot / lenSq;

                let bxx: number;
                let byy: number;
                if (bParam < 0) {
                  bxx = laser.x;
                  byy = laser.y;
                } else if (bParam > 1) {
                  bxx = laserEndX;
                  byy = laserEndY;
                } else {
                  bxx = laser.x + bParam * C;
                  byy = laser.y + bParam * D;
                }

                const bDist = Math.sqrt((bouncerCenterX - bxx) ** 2 + (bouncerCenterY - byy) ** 2);
                if (bDist < BOUNCER_SIZE / 2) {
                  state.bouncers.splice(j, 1);
                }
              }
            }
          }

          // --- DRAWING ---
          ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

          if (state.shakeDuration > 0) {
            const shakeX = (Math.random() - 0.5) * state.shakeIntensity;
            const shakeY = (Math.random() - 0.5) * state.shakeIntensity;
            ctx.save();
            ctx.translate(shakeX, shakeY);
            state.shakeDuration -= 1;
            state.shakeIntensity *= 0.9;
          }

          // Draw Player
          const playerSprite = spritesRef.current[state.player.spriteIndex];
          if (playerSprite && playerSprite.complete && playerSprite.naturalWidth > 0) {
            ctx.drawImage(playerSprite, state.player.x, state.player.y, PLAYER_SIZE, PLAYER_SIZE);
          } else {
            ctx.fillStyle = '#ff6b6b';
            ctx.fillRect(state.player.x, state.player.y, PLAYER_SIZE, PLAYER_SIZE);
          }

          // Draw Poops
          ctx.font = `${POOP_SIZE}px serif`;
          state.poops.forEach((poop) => {
            ctx.fillText('💩', poop.x, poop.y + POOP_SIZE);
          });

          // Draw Powerup
          if (state.powerup && powerupImgRef.current && powerupImgRef.current.complete) {
            ctx.drawImage(
              powerupImgRef.current,
              state.powerup.x,
              state.powerup.y,
              POWERUP_SIZE,
              POWERUP_SIZE
            );
          }

          // Draw Heart Powerup
          if (state.heartPowerup) {
            ctx.font = '40px serif';
            ctx.fillText('❤️', state.heartPowerup.x, state.heartPowerup.y + 35);
          }

          // Draw Bouncers
          state.bouncers.forEach((b) => {
            const bouncerSprite = spritesRef.current[b.spriteIndex];
            if (bouncerSprite && bouncerSprite.complete && bouncerSprite.naturalWidth > 0) {
              ctx.drawImage(bouncerSprite, b.x, b.y, BOUNCER_SIZE, BOUNCER_SIZE);
            } else {
              ctx.fillStyle = '#00ff00';
              ctx.fillRect(b.x, b.y, BOUNCER_SIZE, BOUNCER_SIZE);
            }
          });

          // Draw Laser Warnings
          const nowTime = Date.now();
          ctx.font = '24px serif';
          state.laserWarnings.forEach((w) => {
            const elapsed = nowTime - w.startTime;
            const blink = Math.floor(elapsed / 100) % 2 === 0;
            if (blink) {
              ctx.fillStyle = 'rgba(255, 0, 0, 0.8)';
              ctx.beginPath();
              ctx.arc(w.x, w.y, 15, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillText('⚠️', w.x - 12, w.y + 8);

              ctx.strokeStyle = 'rgba(255, 100, 100, 0.5)';
              ctx.lineWidth = 2;
              ctx.setLineDash([5, 5]);
              ctx.beginPath();
              ctx.moveTo(w.x, w.y);
              ctx.lineTo(w.x + Math.cos(w.angle) * 100, w.y + Math.sin(w.angle) * 100);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          });

          // Draw Lasers
          ctx.font = '20px serif';
          state.lasers.forEach((laser) => {
            let endX = laser.x + Math.cos(laser.angle) * 1500;
            let endY = laser.y + Math.sin(laser.angle) * 1500;

            if (laser.hitPoint) {
              endX = laser.hitPoint.x;
              endY = laser.hitPoint.y;
            }

            const perpX = Math.cos(laser.angle + Math.PI / 2) * 12;
            const perpY = Math.sin(laser.angle + Math.PI / 2) * 12;

            const laserDist = Math.sqrt((endX - laser.x) ** 2 + (endY - laser.y) ** 2);
            const steps = Math.max(5, Math.floor(laserDist / 50));

            for (let s = 0; s < steps; s++) {
              const t = s / steps;
              const lx = laser.x + (endX - laser.x) * t;
              const ly = laser.y + (endY - laser.y) * t;
              if (lx >= -20 && lx <= CANVAS_WIDTH + 20 && ly >= -20 && ly <= CANVAS_HEIGHT + 20) {
                ctx.fillText('💸', lx - 10 + perpX, ly + 10 + perpY);
                ctx.fillText('💸', lx - 10 - perpX, ly + 10 - perpY);
              }
            }
          });

          // Draw Pause Overlay
          if (state.paused) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 48px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
            ctx.font = '24px sans-serif';
            ctx.fillText('Press P or tap Pause to continue', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 45);
            ctx.textAlign = 'left';
          }

          // Draw Game Over Overlay
          if (state.gameOver) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
            ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            ctx.fillStyle = '#ff4444';
            ctx.font = 'bold 48px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('GAME OVER', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);
            ctx.fillStyle = '#fff';
            ctx.font = '24px sans-serif';
            ctx.fillText(`Final Score: ${state.score}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 10);

            if (state.score >= state.highScore && state.score > 0) {
              ctx.fillStyle = '#FFD700';
              ctx.font = 'bold 28px sans-serif';
              ctx.fillText('🏆 NEW HIGH SCORE! 🏆', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 50);
              ctx.fillStyle = '#fff';
            } else {
              ctx.fillStyle = '#FFD700';
              ctx.font = '20px sans-serif';
              ctx.fillText(`High Score: ${state.highScore}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 45);
              ctx.fillStyle = '#fff';
            }

            ctx.font = '24px sans-serif';
            ctx.fillText('Press R or tap Restart to play again', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 90);
            ctx.textAlign = 'left';
          }

          if (state.shakeDuration >= 0) {
            ctx.restore();
          }
        }
      }

      animFrameId = requestAnimationFrame(gameLoop);
    };

    animFrameId = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animFrameId);
    };
  }, [fireLaser, gameStarted, loseLife, playHeartSound, spawnBouncers, spawnLaserWarning, spawnPoop, spawnPowerup]);

  // Handle Audio Unlock on Click
  const handleStartGame = () => {
    if (!isMutedRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContextRef.current = new AudioCtx();
      musicPlayingRef.current = true;
      playMelody();
    } else {
      musicPlayingRef.current = true;
    }

    if (collectSoundRef.current) {
      collectSoundRef.current
        .play()
        .then(() => {
          if (collectSoundRef.current) {
            collectSoundRef.current.pause();
            collectSoundRef.current.currentTime = 0;
          }
          audioUnlockedRef.current = true;
        })
        .catch(() => {});
    }

    setGameStarted(true);
  };

  // Touch Virtual Key Triggers
  const handleTouchDir = (key: string, pressed: boolean) => {
    const state = gameStateRef.current;
    if (!state) return;
    state.keys[key.toLowerCase()] = pressed;
    state.keys[key] = pressed;
  };

  return (
    <div className="flex relative flex-col items-center justify-start min-h-screen bg-neutral-900 text-white p-2 font-sans overflow-x-hidden">
      {/* Header Bar */}
      <header className="w-full max-w-xl flex items-center justify-between py-1.5 px-3 mb-2 bg-neutral-800/80 rounded-lg border border-neutral-700 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-lg">💩</span>
          <h1 className="text-base font-bold text-orange-400">Verosek Sprite Collector</h1>
        </div>
        <button
          onClick={toggleMute}
          className={`px-3 py-1 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer border ${
            isMuted
              ? 'bg-red-950/80 hover:bg-red-900 text-red-300 border-red-700/80'
              : 'bg-neutral-700 hover:bg-neutral-600 text-neutral-200 border-neutral-600'
          }`}
          title="Toggle Audio (M)"
        >
          <span>{isMuted ? '🔇' : '🔊'}</span>
          <span>{isMuted ? 'Muted' : 'Audio ON'}</span>
        </button>
      </header>

      {/* Start Overlay Screen */}
      {!gameStarted && (
        <div className="flex flex-col items-center justify-center my-auto p-6 bg-neutral-800/90 rounded-2xl border border-orange-500/30 shadow-2xl max-w-sm text-center backdrop-blur">
          <div className="text-5xl mb-3 animate-bounce">💩</div>
          <h2 className="text-xl font-bold mb-2 text-white">Sprite Poop Collector</h2>
          <p className="text-xs text-neutral-300 mb-5 leading-relaxed">
            Collect items while avoiding lasers in this retro arcade game from Verosek!
          </p>
          <button
            onClick={handleStartGame}
            className="w-full py-3 px-6 bg-emerald-600 hover:bg-emerald-500 text-white text-lg font-bold rounded-xl shadow-lg transition-transform active:scale-95 cursor-pointer"
          >
            Click to Start
          </button>
          <button
            onClick={toggleMute}
            className="mt-3 px-3 py-1.5 bg-neutral-700 hover:bg-neutral-600 text-white text-xs rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>{isMuted ? '🔇 Audio Muted' : '🔊 Audio Enabled'}</span>
            <span className="text-neutral-400 text-[10px]">(Tap to {isMuted ? 'Unmute' : 'Mute'})</span>
          </button>
        </div>
      )}

      {/* Main Game Interface */}
      {gameStarted && (
        <div className="flex flex-col items-center w-full max-w-[580px]">
          {/* HUD Bar */}
          <div className="w-full flex items-center justify-between bg-neutral-800 border border-neutral-700 px-4 py-2 rounded-t-xl text-base font-mono">
            <div className="flex items-center gap-1 text-xl">
              {'❤️'.repeat(lives)}
              {'🖤'.repeat(Math.max(0, 3 - lives))}
            </div>
            <div className="font-bold text-emerald-400 text-lg">Score: {score}</div>
            <div className="text-yellow-400 font-semibold text-sm">
              🏆 High: {highScore}
            </div>
          </div>

          {/* Canvas Wrapper - Scaled compact size */}
          <div className="relative w-full aspect-[4/3] max-w-[560px] bg-neutral-950 border-x-2 border-b-2 border-neutral-700 rounded-b-xl overflow-hidden shadow-2xl">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className="w-full h-full object-contain block"
            />
          </div>

          {/* Game Controls & Instructions */}
          <div className="mt-2 w-full flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-400 bg-neutral-800/50 p-2.5 rounded-lg border border-neutral-700/50">
            <div className="text-center sm:text-left">
              <span className="font-semibold text-neutral-200">Controls:</span> Arrow Keys / WASD | <kbd className="px-1 bg-neutral-700 rounded text-neutral-100">P</kbd> Pause | <kbd className="px-1 bg-neutral-700 rounded text-neutral-100">M</kbd> Mute | <kbd className="px-1 bg-neutral-700 rounded text-neutral-100">R</kbd> Restart
            </div>
            <div className="flex gap-2">
              <button
                onClick={toggleMute}
                className={`px-2.5 py-1 text-white rounded font-medium transition cursor-pointer flex items-center gap-1 ${
                  isMuted ? 'bg-red-800 hover:bg-red-700' : 'bg-neutral-700 hover:bg-neutral-600'
                }`}
              >
                <span>{isMuted ? '🔇 Unmute' : '🔊 Mute'}</span>
              </button>
              <button
                onClick={togglePause}
                className="px-2.5 py-1 bg-neutral-700 hover:bg-neutral-600 text-white rounded font-medium transition cursor-pointer"
              >
                {isPaused ? '▶ Resume' : '⏸ Pause'}
              </button>
              {isGameOver && (
                <button
                  onClick={restartGame}
                  className="px-2.5 py-1 bg-orange-600 hover:bg-orange-500 text-white rounded font-medium transition cursor-pointer"
                >
                  🔄 Restart
                </button>
              )}
            </div>
          </div>

          {/* On-Screen Mobile D-Pad */}
          <div className="mt-3 flex flex-col items-center gap-1 sm:hidden">
            <button
              onTouchStart={() => handleTouchDir('ArrowUp', true)}
              onTouchEnd={() => handleTouchDir('ArrowUp', false)}
              onMouseDown={() => handleTouchDir('ArrowUp', true)}
              onMouseUp={() => handleTouchDir('ArrowUp', false)}
              className="w-10 h-10 bg-neutral-700 active:bg-orange-600 text-white rounded-lg flex items-center justify-center text-lg font-bold select-none"
            >
              ▲
            </button>
            <div className="flex gap-3">
              <button
                onTouchStart={() => handleTouchDir('ArrowLeft', true)}
                onTouchEnd={() => handleTouchDir('ArrowLeft', false)}
                onMouseDown={() => handleTouchDir('ArrowLeft', true)}
                onMouseUp={() => handleTouchDir('ArrowLeft', false)}
                className="w-10 h-10 bg-neutral-700 active:bg-orange-600 text-white rounded-lg flex items-center justify-center text-lg font-bold select-none"
              >
                ◀
              </button>
              <button
                onTouchStart={() => handleTouchDir('ArrowDown', true)}
                onTouchEnd={() => handleTouchDir('ArrowDown', false)}
                onMouseDown={() => handleTouchDir('ArrowDown', true)}
                onMouseUp={() => handleTouchDir('ArrowDown', false)}
                className="w-10 h-10 bg-neutral-700 active:bg-orange-600 text-white rounded-lg flex items-center justify-center text-lg font-bold select-none"
              >
                ▼
              </button>
              <button
                onTouchStart={() => handleTouchDir('ArrowRight', true)}
                onTouchEnd={() => handleTouchDir('ArrowRight', false)}
                onMouseDown={() => handleTouchDir('ArrowRight', true)}
                onMouseUp={() => handleTouchDir('ArrowRight', false)}
                className="w-10 h-10 bg-neutral-700 active:bg-orange-600 text-white rounded-lg flex items-center justify-center text-lg font-bold select-none"
              >
                ▶
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="mt-auto pt-3 pb-1 flex gap-3 text-xs text-neutral-500">
        <span>Retro Arcade Mode</span>
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SpritePoopGame />
  </StrictMode>
);
