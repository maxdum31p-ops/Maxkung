import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, 
  RotateCcw, 
  Volume2, 
  VolumeX, 
  Pause, 
  Gamepad2, 
  Award, 
  Zap, 
  Shield as ShieldIcon, 
  Heart, 
  Sparkles,
  Info
} from 'lucide-react';
import { 
  Player, 
  Laser, 
  Enemy, 
  PowerUp, 
  Particle, 
  Star, 
  GamePhase, 
  WeaponType, 
  PowerUpType, 
  EnemyType 
} from '../types';
import { soundManager } from '../utils/audio';

export default function RocketGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // Game state controls
  const [phase, setPhase] = useState<GamePhase>('start');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [hp, setHp] = useState(100);
  const [shield, setShield] = useState(50);
  const [weaponType, setWeaponType] = useState<WeaponType>('normal');
  const [weaponTimeLeft, setWeaponTimeLeft] = useState(0);
  const [invincibleTimeLeft, setInvincibleTimeLeft] = useState(0);
  const [magnetTimeLeft, setMagnetTimeLeft] = useState(0);
  const invincibleTimer = useRef(0); // in ms
  const magnetTimer = useRef(0); // in ms
  const [isMuted, setIsMuted] = useState(false);
  const [isAutoFire, setIsAutoFire] = useState(true);
  const [combo, setCombo] = useState(0);
  const [comboTimer, setComboTimer] = useState(0);
  const [screenShake, setScreenShake] = useState(0);
  
  // Highscore saved name
  const [playerName, setPlayerName] = useState('PILOT');
  const [leaderboard, setLeaderboard] = useState<{name: string, score: number, date: string}[]>([]);

  // Keyboard controls refs for game loop
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  
  // Mouse/Touch controls
  const mousePos = useRef({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const touchStartPos = useRef({ x: 0, y: 0 });
  
  // Core game objects stored in refs for maximum performance (60 FPS game loop)
  const playerRef = useRef<Player>({
    x: 200,
    y: 500,
    width: 48,
    height: 54,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 100,
    weaponType: 'normal',
    weaponTimer: 0,
    shootCooldown: 0,
    score: 0,
    level: 1,
    exp: 0,
    maxExp: 100,
  });

  const lasersRef = useRef<Laser[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const powerUpsRef = useRef<PowerUp[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const starsRef = useRef<Star[]>([]);
  
  // Game configurations
  const gameLoopId = useRef<number | null>(null);
  const canvasWidth = useRef(480);
  const canvasHeight = useRef(640);
  const spawnTimer = useRef(0);
  const alienSpawnTimer = useRef(0);
  const activeBossId = useRef<string | null>(null);
  const comboResetTimer = useRef<number | null>(null);
  
  // Load highscore and leaderboard
  useEffect(() => {
    const savedHighScore = localStorage.getItem('rocket_shooter_highscore');
    if (savedHighScore) {
      setHighScore(parseInt(savedHighScore, 10));
    }
    
    const savedLeaderboard = localStorage.getItem('rocket_shooter_leaderboard');
    if (savedLeaderboard) {
      try {
        setLeaderboard(JSON.parse(savedLeaderboard));
      } catch (e) {
        // Fallback default leaderboard
        const defaults = [
          { name: 'ACE_PILOT', score: 5000, date: '2026-06-28' },
          { name: 'SKY_WALKER', score: 3000, date: '2026-06-27' },
          { name: 'CADET_O1', score: 1000, date: '2026-06-25' },
        ];
        setLeaderboard(defaults);
        localStorage.setItem('rocket_shooter_leaderboard', JSON.stringify(defaults));
      }
    } else {
      const defaults = [
        { name: 'ACE_PILOT', score: 5000, date: '2026-06-28' },
        { name: 'SKY_WALKER', score: 3000, date: '2026-06-27' },
        { name: 'CADET_O1', score: 1000, date: '2026-06-25' },
      ];
      setLeaderboard(defaults);
      localStorage.setItem('rocket_shooter_leaderboard', JSON.stringify(defaults));
    }
  }, []);

  // Sync mute state with soundManager
  const toggleMute = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
  };

  // Keyboard listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = true;
      if (e.code === 'KeyP') {
        togglePause();
      }
      // Prevent scrolling with arrows/space while playing
      if (phase === 'playing' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [phase]);

  // Handle resizing of the canvas based on parent container
  useEffect(() => {
    const handleResize = () => {
      if (!canvasRef.current) return;
      const canvas = canvasRef.current;
      const rect = canvas.parentElement?.getBoundingClientRect();
      
      // Calculate responsive width and height
      // Maintain aspect ratio close to 3:4 or 9:16, but clamp
      let width = rect?.width || 480;
      if (width > 500) width = 500; // Cap width for perfect vertical shooter ratio
      
      const height = rect?.height ? Math.min(rect.height - 30, 720) : 640;
      
      canvasWidth.current = width;
      canvasHeight.current = height;
      
      canvas.width = width;
      canvas.height = height;
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Initialize stars background once
  useEffect(() => {
    const stars: Star[] = [];
    for (let i = 0; i < 80; i++) {
      stars.push({
        x: Math.random() * 500,
        y: Math.random() * 720,
        radius: Math.random() * 1.5 + 0.5,
        vy: Math.random() * 1.5 + 0.5, // Parallax scrolling speeds
        alpha: Math.random() * 0.8 + 0.2
      });
    }
    starsRef.current = stars;
  }, []);

  // --- GAME INITIALIZATION & RESET ---
  const startGame = () => {
    soundManager.playPowerUp();
    
    // Reset player states
    playerRef.current = {
      x: canvasWidth.current / 2,
      y: canvasHeight.current - 80,
      width: 44,
      height: 50,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 100,
      weaponType: 'normal',
      weaponTimer: 0,
      shootCooldown: 0,
      score: 0,
      level: 1,
      exp: 0,
      maxExp: 100,
    };
    
    // Clear collections
    lasersRef.current = [];
    enemiesRef.current = [];
    powerUpsRef.current = [];
    particlesRef.current = [];
    activeBossId.current = null;
    
    // Reset power-up timers
    invincibleTimer.current = 0;
    magnetTimer.current = 0;
    
    // Spawn initial asteroids
    spawnTimer.current = 0;
    alienSpawnTimer.current = 0;
    
    // React state updates
    setScore(0);
    setLevel(1);
    setHp(100);
    setShield(50);
    setWeaponType('normal');
    setWeaponTimeLeft(0);
    setInvincibleTimeLeft(0);
    setMagnetTimeLeft(0);
    setCombo(0);
    setComboTimer(0);
    
    setPhase('playing');
  };

  const togglePause = () => {
    setPhase(prev => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  };

  // --- GAME OVER SCREEN SAVE SCORE ---
  const saveScore = () => {
    if (score === 0) return;
    
    const newEntry = {
      name: playerName.trim() || 'UNKNOWN',
      score: score,
      date: new Date().toISOString().split('T')[0]
    };
    
    const updatedLeaderboard = [...leaderboard, newEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5); // top 5
      
    setLeaderboard(updatedLeaderboard);
    localStorage.setItem('rocket_shooter_leaderboard', JSON.stringify(updatedLeaderboard));
    
    // Reset player name back to cadet if wanted, or keep
    alert(`บันทึกคะแนน ${score} สำเร็จ!`);
  };

  // --- SPAWNING FUNCTIONS ---
  const spawnAsteroid = () => {
    const isBig = Math.random() < 0.2;
    const isMedium = Math.random() < 0.5 && !isBig;
    
    let type: EnemyType = 'asteroid_small';
    let radius = 12 + Math.random() * 6;
    let hpValue = 1;
    let scoreVal = 50;
    // Starts much slower and progressively scales up difficulty
    let speedMult = 0.35 + (level * 0.15);
    
    if (isBig) {
      type = 'asteroid_large';
      radius = 32 + Math.random() * 10;
      hpValue = 6 + Math.floor(level * 1.5);
      scoreVal = 250;
    } else if (isMedium) {
      type = 'asteroid_medium';
      radius = 20 + Math.random() * 6;
      hpValue = 3 + Math.floor(level * 0.8);
      scoreVal = 120;
    }
    
    enemiesRef.current.push({
      id: Math.random().toString(),
      x: Math.random() * (canvasWidth.current - radius * 2) + radius,
      y: -radius * 2,
      vx: (Math.random() * 1.5 - 0.75) * speedMult,
      vy: (Math.random() * 2 + 1) * (isBig ? 0.6 : isMedium ? 0.9 : 1.3) * speedMult,
      radius: radius,
      width: radius * 2,
      height: radius * 2,
      hp: hpValue,
      maxHp: hpValue,
      scoreValue: scoreVal,
      type: type,
      angle: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() * 0.04 - 0.02) * speedMult,
      color: `hsl(${25 + Math.random() * 15}, ${10 + Math.random() * 15}%, ${40 + Math.random() * 20}%)`
    });
  };

  const spawnAlienShip = () => {
    const isFighter = Math.random() < 0.35 + (level * 0.05);
    const type: EnemyType = isFighter ? 'alien_fighter' : 'alien_scout';
    const radius = isFighter ? 18 : 14;
    const hpValue = isFighter ? 4 + Math.floor(level * 1.2) : 2 + Math.floor(level * 0.6);
    const scoreVal = isFighter ? 300 : 180;
    // Starts much slower and progressively scales up difficulty
    const speedMult = 0.4 + (level * 0.15);
    
    enemiesRef.current.push({
      id: Math.random().toString(),
      x: Math.random() * (canvasWidth.current - radius * 4) + radius * 2,
      y: -radius * 2,
      vx: (Math.random() * 3 - 1.5) * speedMult,
      vy: (Math.random() * 1.2 + 1) * speedMult,
      radius: radius,
      width: radius * 2,
      height: radius * 2,
      hp: hpValue,
      maxHp: hpValue,
      scoreValue: scoreVal,
      type: type,
      angle: Math.PI, // Facing down
      rotationSpeed: 0,
      color: isFighter ? '#ef4444' : '#a855f7',
      shootCooldown: 60 + Math.random() * 100 - (level * 3)
    });
  };

  const spawnBoss = () => {
    if (activeBossId.current) return; // Only 1 boss at a time
    
    const bossHp = 40 + (level * 25);
    const bossId = Math.random().toString();
    activeBossId.current = bossId;
    
    // Visual alerts or sounds
    soundManager.playExplosion('large');
    
    enemiesRef.current.push({
      id: bossId,
      x: canvasWidth.current / 2,
      y: -80, // Enter from top
      vx: 1.0, // Swings left and right
      vy: 0.5, // Moves down slowly to a stop position
      radius: 45,
      width: 100,
      height: 70,
      hp: bossHp,
      maxHp: bossHp,
      scoreValue: 2000 + (level * 500),
      type: 'boss',
      angle: Math.PI,
      rotationSpeed: 0,
      color: '#f43f5e', // deep crimson
      shootCooldown: 40 // Shoots fast
    });
  };

  const triggerPowerUp = (x: number, y: number) => {
    // 40% chance to drop powerup when enemy dies (increased for more fun!)
    if (Math.random() > 0.40) return;
    
    const rolls = [
      { type: 'heal', weight: 30, color: '#22c55e' }, // Green
      { type: 'shield', weight: 22, color: '#3b82f6' }, // Blue
      { type: 'weapon_double', weight: 15, color: '#f97316' }, // Orange
      { type: 'weapon_triple', weight: 10, color: '#eab308' }, // Yellow
      { type: 'weapon_plasma', weight: 7, color: '#d946ef' }, // Magenta
      { type: 'score_multiplier', weight: 4, color: '#06b6d4' }, // Cyan
      { type: 'bomb', weight: 7, color: '#f43f5e' }, // Crimson (Bomb)
      { type: 'magnet', weight: 10, color: '#a855f7' }, // Purple (Magnet)
      { type: 'invincible', weight: 5, color: '#fbbf24' } // Gold (Rainbow Star Invincibility)
    ];
    
    const totalWeight = rolls.reduce((acc, r) => acc + r.weight, 0);
    let rand = Math.random() * totalWeight;
    let selected = rolls[0];
    
    for (const roll of rolls) {
      rand -= roll.weight;
      if (rand <= 0) {
        selected = roll;
        break;
      }
    }
    
    powerUpsRef.current.push({
      id: Math.random().toString(),
      x: x,
      y: y,
      radius: 12,
      vy: 1.8,
      type: selected.type as PowerUpType,
      color: selected.color
    });
  };

  const triggerExplosionParticles = (x: number, y: number, color: string, count: number = 12) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 1;
      particlesRef.current.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: Math.random() * 3 + 1,
        color: color,
        alpha: 1.0,
        decay: Math.random() * 0.03 + 0.015
      });
    }
  };

  // --- CONTROLS HOOKS (DRAG/TOUCH) ---
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Check if clicked near player to start drag
    const player = playerRef.current;
    const dist = Math.hypot(player.x - x, player.y - y);
    
    isDragging.current = true;
    mousePos.current = { x, y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    mousePos.current = { x, y };
  };

  const handlePointerUp = () => {
    isDragging.current = false;
  };

  // --- CORE GAME LOOP ENGINE ---
  useEffect(() => {
    if (phase !== 'playing') {
      if (gameLoopId.current) {
        cancelAnimationFrame(gameLoopId.current);
        gameLoopId.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gameLoop = () => {
      updateGame();
      drawGame(ctx);
      gameLoopId.current = requestAnimationFrame(gameLoop);
    };

    gameLoopId.current = requestAnimationFrame(gameLoop);

    return () => {
      if (gameLoopId.current) {
        cancelAnimationFrame(gameLoopId.current);
      }
    };
  }, [phase, isAutoFire, level]);

  // Update game state logic
  const updateGame = () => {
    const player = playerRef.current;
    const widthLimit = canvasWidth.current;
    const heightLimit = canvasHeight.current;

    // 1. Screen Shake Decay
    if (screenShake > 0) {
      setScreenShake(prev => Math.max(0, prev - 0.5));
    }

    // 2. Weapon Timer Decay
    if (player.weaponTimer > 0) {
      player.weaponTimer -= 16.67; // Milliseconds per frame at 60fps
      setWeaponTimeLeft(Math.max(0, Math.ceil(player.weaponTimer / 1000)));
      if (player.weaponTimer <= 0) {
        player.weaponType = 'normal';
        setWeaponType('normal');
      }
    }

    // 2b. Invincible Timer Decay
    if (invincibleTimer.current > 0) {
      invincibleTimer.current -= 16.67;
      setInvincibleTimeLeft(Math.max(0, Math.ceil(invincibleTimer.current / 1000)));
    }

    // 2c. Magnet Timer Decay
    if (magnetTimer.current > 0) {
      magnetTimer.current -= 16.67;
      setMagnetTimeLeft(Math.max(0, Math.ceil(magnetTimer.current / 1000)));
    }

    // 3. Score combo decay
    setComboTimer(prev => {
      if (prev > 0) {
        const next = prev - 0.25;
        if (next <= 0) {
          setCombo(0);
        }
        return next;
      }
      return 0;
    });

    // 4. Update Starfield background
    starsRef.current.forEach(star => {
      star.y += star.vy;
      if (star.y > heightLimit) {
        star.y = 0;
        star.x = Math.random() * widthLimit;
      }
    });

    // 5. Update Player Rocket Position
    // Drag mode vs Keyboard mode
    if (isDragging.current) {
      // Smooth movement tracking finger/mouse
      const targetX = mousePos.current.x;
      const targetY = mousePos.current.y;
      
      // Interpolate for ultra smooth lag-free movement
      player.x += (targetX - player.x) * 0.25;
      player.y += (targetY - player.y) * 0.25;
    } else {
      // Keyboard input
      const speed = 5.5;
      if (keysPressed.current['ArrowLeft'] || keysPressed.current['KeyA']) {
        player.x -= speed;
      }
      if (keysPressed.current['ArrowRight'] || keysPressed.current['KeyD']) {
        player.x += speed;
      }
      if (keysPressed.current['ArrowUp'] || keysPressed.current['KeyW']) {
        player.y -= speed;
      }
      if (keysPressed.current['ArrowDown'] || keysPressed.current['KeyS']) {
        player.y += speed;
      }
    }

    // Clamp player within screen bounds
    player.x = Math.max(player.width / 2, Math.min(widthLimit - player.width / 2, player.x));
    player.y = Math.max(player.height / 2 + 60, Math.min(heightLimit - player.height / 2 - 20, player.y));

    // 6. Handle Firing Lasers
    if (player.shootCooldown > 0) {
      player.shootCooldown--;
    }

    const fireKeys = keysPressed.current['Space'] || keysPressed.current['Enter'];
    if ((isAutoFire || fireKeys) && player.shootCooldown <= 0) {
      fireLasers(player);
    }

    // 7. Spawning waves of enemies
    spawnTimer.current++;
    alienSpawnTimer.current++;
    
    // Spawns speed up with higher level
    const asteroidSpawnRate = Math.max(25, 110 - (level * 15));
    const alienSpawnRate = Math.max(50, 220 - (level * 25));

    if (spawnTimer.current >= asteroidSpawnRate) {
      spawnAsteroid();
      spawnTimer.current = 0;
    }

    if (alienSpawnTimer.current >= alienSpawnRate && level >= 2) {
      spawnAlienShip();
      alienSpawnTimer.current = 0;
    }

    // Boss Fight Condition: Trigger boss at level thresholds
    if (level >= 3 && score > 0 && score % 1500 < 100 && !activeBossId.current) {
      spawnBoss();
    }

    // 8. Update Laser Bullets
    lasersRef.current = lasersRef.current.filter(laser => {
      laser.x += laser.vx;
      laser.y += laser.vy;
      
      // Keep on screen
      return (
        laser.y > -20 && 
        laser.y < heightLimit + 20 && 
        laser.x > -20 && 
        laser.x < widthLimit + 20
      );
    });

    // 9. Update Enemy ships/asteroids
    enemiesRef.current.forEach(enemy => {
      enemy.x += enemy.vx;
      enemy.y += enemy.vy;
      
      // Update rotation
      enemy.angle += enemy.rotationSpeed;

      // Wall reflection for alien ships and bosses
      if (enemy.type === 'alien_scout' || enemy.type === 'alien_fighter') {
        if (enemy.x - enemy.radius < 5 || enemy.x + enemy.radius > widthLimit - 5) {
          enemy.vx *= -1;
        }
      } else if (enemy.type === 'boss') {
        // Boss weaves left/right
        if (enemy.x - enemy.radius < 20 || enemy.x + enemy.radius > widthLimit - 20) {
          enemy.vx *= -1;
        }
        // Boss slows down when halfway down the screen
        if (enemy.y < 120) {
          enemy.y += enemy.vy;
        } else {
          enemy.y = 120; // Stop moving vertically
        }
      }

      // Alien firing weapons
      if (enemy.shootCooldown !== undefined) {
        enemy.shootCooldown--;
        if (enemy.shootCooldown <= 0) {
          // Fire back at player
          if (enemy.type === 'alien_scout') {
            lasersRef.current.push({
              id: Math.random().toString(),
              x: enemy.x,
              y: enemy.y + enemy.radius,
              vx: 0,
              vy: 2.0 + (level * 0.45), // Speed scales with level
              width: 4,
              height: 12,
              color: '#a855f7',
              damage: 10,
              isPlayer: false
            });
            enemy.shootCooldown = 90 + Math.random() * 50;
          } else if (enemy.type === 'alien_fighter') {
            // Shoots 2 parallel purple lasers
            lasersRef.current.push({
              id: Math.random().toString(),
              x: enemy.x - 8,
              y: enemy.y + enemy.radius,
              vx: 0,
              vy: 2.5 + (level * 0.55), // Speed scales with level
              width: 4,
              height: 14,
              color: '#ef4444',
              damage: 15,
              isPlayer: false
            });
            lasersRef.current.push({
              id: Math.random().toString(),
              x: enemy.x + 8,
              y: enemy.y + enemy.radius,
              vx: 0,
              vy: 2.5 + (level * 0.55), // Speed scales with level
              width: 4,
              height: 14,
              color: '#ef4444',
              damage: 15,
              isPlayer: false
            });
            enemy.shootCooldown = 75 + Math.random() * 40;
          } else if (enemy.type === 'boss') {
            // Boss firing pattern
            const pattern = Math.floor(Math.random() * 3);
            if (pattern === 0) {
              // Radial burst
              const count = 6 + level;
              for (let i = 0; i < count; i++) {
                const angle = (Math.PI / (count - 1)) * i; // fan shape downwards
                lasersRef.current.push({
                  id: Math.random().toString(),
                  x: enemy.x,
                  y: enemy.y + 20,
                  vx: Math.cos(angle) * (2 + level * 0.25), // Speed scales with level
                  vy: Math.sin(angle) * (2 + level * 0.25) + 1,
                  width: 6,
                  height: 12,
                  color: '#fb7185',
                  damage: 20,
                  isPlayer: false
                });
              }
            } else if (pattern === 1) {
              // Targeted high-speed heavy blast
              const angleToPlayer = Math.atan2(player.y - enemy.y, player.x - enemy.x);
              lasersRef.current.push({
                id: Math.random().toString(),
                x: enemy.x,
                y: enemy.y + 20,
                vx: Math.cos(angleToPlayer) * (3.5 + level * 0.4), // Speed scales with level
                vy: Math.sin(angleToPlayer) * (3.5 + level * 0.4),
                width: 10,
                height: 20,
                color: '#f43f5e',
                damage: 30,
                isPlayer: false
              });
            } else {
              // Standard dual heavy cannons
              lasersRef.current.push({
                id: Math.random().toString(),
                x: enemy.x - 30,
                y: enemy.y + 10,
                vx: 0,
                vy: 3.0 + (level * 0.5), // Speed scales with level
                width: 5,
                height: 16,
                color: '#fda4af',
                damage: 15,
                isPlayer: false
              });
              lasersRef.current.push({
                id: Math.random().toString(),
                x: enemy.x + 30,
                y: enemy.y + 10,
                vx: 0,
                vy: 3.0 + (level * 0.5), // Speed scales with level
                width: 5,
                height: 16,
                color: '#fda4af',
                damage: 15,
                isPlayer: false
              });
            }
            enemy.shootCooldown = 45 - (level * 2);
          }
        }
      }
    });

    // Remove enemies who fell off screen
    enemiesRef.current = enemiesRef.current.filter(enemy => {
      const isOffScreen = enemy.y > heightLimit + 80;
      if (isOffScreen && enemy.type === 'boss') {
        // Don't let boss disappear, snap back
        enemy.y = 120;
        return true;
      }
      if (isOffScreen) {
        // Clear combo if enemy passes through untouched (punish player)
        setCombo(0);
      }
      return !isOffScreen;
    });

    // 10. Update Powerups
    powerUpsRef.current.forEach(p => {
      // If magnet is active, pull powerups toward the player!
      if (magnetTimer.current > 0) {
        const dx = player.x - p.x;
        const dy = player.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 250) { // pull radius
          const force = ((250 - dist) / 250) * 5.5; // pull force stronger when closer
          p.x += (dx / dist) * force;
          p.y += (dy / dist) * force;
          
          // emit purple light trail particles towards the player
          if (Math.random() < 0.15) {
            particlesRef.current.push({
              x: p.x,
              y: p.y,
              vx: (dx / dist) * 1.5,
              vy: (dy / dist) * 1.5,
              radius: 1.5,
              color: '#a855f7',
              alpha: 0.7,
              decay: 0.04
            });
          }
        }
      }
    });

    powerUpsRef.current = powerUpsRef.current.filter(p => {
      p.y += p.vy;
      p.x = Math.max(10, Math.min(widthLimit - 10, p.x));
      return p.y < heightLimit + 30;
    });

    // 11. Update Fading Particles
    particlesRef.current = particlesRef.current.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;
      return p.alpha > 0;
    });

    // 12. --- COLLISION DETECTION LOGIC ---
    
    // Laser vs Enemy Collisions
    lasersRef.current.forEach(laser => {
      if (!laser.isPlayer) return; // Only process player bullets hitting enemies
      
      enemiesRef.current.forEach(enemy => {
        const dist = Math.hypot(laser.x - enemy.x, laser.y - enemy.y);
        if (dist < enemy.radius + Math.max(laser.width, laser.height) / 2) {
          // Hit! Damage enemy
          enemy.hp -= laser.damage;
          laser.y = -100; // Queue laser removal
          
          // Generate small impact sparks
          triggerExplosionParticles(laser.x, laser.y, enemy.color, 4);
          soundManager.playLaser('normal'); // soft hit sound

          if (enemy.hp <= 0) {
            // Destroyed!
            enemy.y = 1000; // Queue enemy removal
            
            // Score multiplier / Combo system
            const currCombo = Math.min(10, combo + 1);
            setCombo(currCombo);
            setComboTimer(15); // resets after 15 units

            const addedScore = enemy.scoreValue * currCombo;
            player.score += addedScore;
            setScore(player.score);

            // Experience points for level up
            player.exp += Math.ceil(enemy.scoreValue / 10);
            if (player.exp >= player.maxExp) {
              player.level++;
              player.exp -= player.maxExp;
              player.maxExp = Math.floor(player.maxExp * 1.4);
              setLevel(player.level);
              soundManager.playLevelUp();
              
              // Restore health/shield slightly on level up
              player.hp = Math.min(player.maxHp, player.hp + 20);
              player.shield = Math.min(player.maxShield, player.shield + 20);
              setHp(player.hp);
              setShield(player.shield);
            }

            // Highscore sync
            if (player.score > highScore) {
              setHighScore(player.score);
              localStorage.setItem('rocket_shooter_highscore', player.score.toString());
            }

            // Sound and effects
            let explosionSize: 'small' | 'medium' | 'large' = 'medium';
            if (enemy.type === 'asteroid_large' || enemy.type === 'boss') {
              explosionSize = 'large';
              setScreenShake(8);
            } else if (enemy.type === 'asteroid_small') {
              explosionSize = 'small';
            } else {
              setScreenShake(3);
            }
            
            soundManager.playExplosion(explosionSize);
            triggerExplosionParticles(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 40 : enemy.type === 'asteroid_large' ? 20 : 10);
            
            // Powerup Spawn Chance
            triggerPowerUp(enemy.x, enemy.y);

            // If boss died, clear boss tracker
            if (enemy.id === activeBossId.current) {
              activeBossId.current = null;
            }

            // Asteroid splits
            if (enemy.type === 'asteroid_large') {
              // Split into two medium asteroids
              for (let i = 0; i < 2; i++) {
                enemiesRef.current.push({
                  id: Math.random().toString(),
                  x: enemy.x + (Math.random() * 20 - 10),
                  y: enemy.y,
                  vx: (Math.random() * 2.4 - 1.2),
                  vy: enemy.vy * 1.3,
                  radius: 18,
                  width: 36,
                  height: 36,
                  hp: 2,
                  maxHp: 2,
                  scoreValue: 120,
                  type: 'asteroid_medium',
                  angle: Math.random() * Math.PI,
                  rotationSpeed: Math.random() * 0.05 - 0.025,
                  color: enemy.color
                });
              }
            } else if (enemy.type === 'asteroid_medium') {
              // Split into two small asteroids
              for (let i = 0; i < 2; i++) {
                enemiesRef.current.push({
                  id: Math.random().toString(),
                  x: enemy.x + (Math.random() * 12 - 6),
                  y: enemy.y,
                  vx: (Math.random() * 3 - 1.5),
                  vy: enemy.vy * 1.5,
                  radius: 10,
                  width: 20,
                  height: 20,
                  hp: 1,
                  maxHp: 1,
                  scoreValue: 50,
                  type: 'asteroid_small',
                  angle: Math.random() * Math.PI,
                  rotationSpeed: Math.random() * 0.08 - 0.04,
                  color: enemy.color
                });
              }
            }
          }
        }
      });
    });

    // Remove flagged lasers & dead enemies
    lasersRef.current = lasersRef.current.filter(l => l.y !== -100);
    enemiesRef.current = enemiesRef.current.filter(e => e.y !== 1000);

    // Enemy Lasers vs Player Collision
    lasersRef.current.forEach(laser => {
      if (laser.isPlayer) return; // Ignore player's own bullets
      
      const dist = Math.hypot(laser.x - player.x, laser.y - player.y);
      if (dist < player.width / 1.8 + Math.max(laser.width, laser.height) / 2) {
        // Direct hit to player!
        laser.y = -100; // Flag bullet for deletion
        damagePlayer(laser.damage);
      }
    });
    lasersRef.current = lasersRef.current.filter(l => l.y !== -100);

    // Enemy body vs Player body Collision
    enemiesRef.current.forEach(enemy => {
      const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (dist < enemy.radius + player.width / 2.2) {
        if (invincibleTimer.current > 0) {
          // Instantly destroy the enemy
          enemy.y = 1000; // Remove enemy
          triggerExplosionParticles(enemy.x, enemy.y, enemy.color, 25);
          soundManager.playExplosion('medium');
          
          // Award 2.5x score for stars crashes!
          const earned = Math.ceil(enemy.scoreValue * 2.5);
          player.score += earned;
          setScore(player.score);
          
          if (enemy.id === activeBossId.current) {
            // Damage the boss instead of instant kill, but do not take damage
            enemy.hp -= 25;
            if (enemy.hp <= 0) {
              activeBossId.current = null;
            } else {
              enemy.y = enemy.y - 40; // push boss back slightly
            }
          }
        } else {
          // Crash crash! Double penalty
          enemy.y = 1000; // Remove enemy
          triggerExplosionParticles(enemy.x, enemy.y, enemy.color, 15);
          soundManager.playExplosion('medium');
          
          const collisionDamage = enemy.type === 'asteroid_large' ? 40 : enemy.type === 'boss' ? 50 : 20;
          damagePlayer(collisionDamage);
          
          if (enemy.id === activeBossId.current) {
            activeBossId.current = null;
          }
        }
      }
    });
    enemiesRef.current = enemiesRef.current.filter(e => e.y !== 1000);

    // Player vs PowerUp Collisions
    powerUpsRef.current.forEach(p => {
      const dist = Math.hypot(p.x - player.x, p.y - player.y);
      if (dist < p.radius + player.width / 2) {
        // Collect!
        p.y = 1000; // Queue powerup removal
        
        triggerExplosionParticles(p.x, p.y, p.color, 12);
        
        switch (p.type) {
          case 'heal':
            player.hp = Math.min(player.maxHp, player.hp + 30);
            setHp(player.hp);
            soundManager.playHeal();
            break;
          case 'shield':
            player.shield = Math.min(player.maxShield, player.shield + 40);
            setShield(player.shield);
            soundManager.playShieldUp();
            break;
          case 'weapon_double':
            player.weaponType = 'double';
            player.weaponTimer = 10000; // 10 seconds duration
            setWeaponType('double');
            soundManager.playPowerUp();
            break;
          case 'weapon_triple':
            player.weaponType = 'triple';
            player.weaponTimer = 8000; // 8 seconds duration
            setWeaponType('triple');
            soundManager.playPowerUp();
            break;
          case 'weapon_plasma':
            player.weaponType = 'plasma';
            player.weaponTimer = 6000; // 6 seconds duration
            setWeaponType('plasma');
            soundManager.playPowerUp();
            break;
          case 'score_multiplier':
            setCombo(prev => Math.min(10, prev + 3));
            setComboTimer(15);
            player.score += 500;
            setScore(player.score);
            soundManager.playPowerUp();
            break;
          case 'bomb':
            setScreenShake(18);
            soundManager.playExplosion('large');
            // Flash fiery shockwave particles all over the screen
            for (let i = 0; i < 40; i++) {
              const angle = Math.random() * Math.PI * 2;
              const speed = Math.random() * 8 + 2;
              particlesRef.current.push({
                x: player.x,
                y: player.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                radius: Math.random() * 5 + 2.5,
                color: Math.random() < 0.5 ? '#f43f5e' : '#f97316',
                alpha: 1.0,
                decay: 0.015
              });
            }
            // Destroy all regular enemies, deal heavy damage to boss
            enemiesRef.current.forEach(enemy => {
              if (enemy.type === 'boss') {
                enemy.hp -= 40; // Deals huge boss damage
                triggerExplosionParticles(enemy.x, enemy.y, '#f43f5e', 25);
              } else {
                enemy.hp = 0; // Instantly dies on next checks or we can mark for cleanup
                enemy.y = 1000; // Flag for instant cleanup
                player.score += enemy.scoreValue;
                triggerExplosionParticles(enemy.x, enemy.y, enemy.color, 14);
                soundManager.playExplosion('medium');
              }
            });
            setScore(player.score);
            break;
          case 'magnet':
            magnetTimer.current = 10000; // 10 seconds of magnet power
            setMagnetTimeLeft(10);
            soundManager.playShieldUp();
            break;
          case 'invincible':
            invincibleTimer.current = 8000; // 8 seconds of absolute invulnerability!
            setInvincibleTimeLeft(8);
            soundManager.playPowerUp();
            break;
        }
      }
    });
    powerUpsRef.current = powerUpsRef.current.filter(p => p.y !== 1000);
  };

  // Process player taking damage
  const damagePlayer = (amt: number) => {
    if (invincibleTimer.current > 0) return; // Immune to all damage!
    
    const player = playerRef.current;
    soundManager.playHurt();
    setScreenShake(prev => Math.min(15, prev + amt * 0.4));

    // Shield absorbs damage first
    if (player.shield > 0) {
      if (player.shield >= amt) {
        player.shield -= amt;
        amt = 0;
      } else {
        amt -= player.shield;
        player.shield = 0;
      }
      setShield(player.shield);
    }

    if (amt > 0) {
      player.hp -= amt;
      setHp(player.hp);
      
      if (player.hp <= 0) {
        // Game Over!
        setPhase('gameover');
        soundManager.playGameOver();
        if (player.score > highScore) {
          setHighScore(player.score);
          localStorage.setItem('rocket_shooter_highscore', player.score.toString());
        }
      }
    }
  };

  // Laser spawning behavior based on weapon type
  const fireLasers = (player: Player) => {
    const now = Date.now();
    soundManager.playLaser(player.weaponType);
    
    if (player.weaponType === 'double') {
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x - 12,
        y: player.y - 12,
        vx: 0,
        vy: -7.5,
        width: 4,
        height: 15,
        color: '#f97316',
        damage: 1.5,
        isPlayer: true
      });
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x + 12,
        y: player.y - 12,
        vx: 0,
        vy: -7.5,
        width: 4,
        height: 15,
        color: '#f97316',
        damage: 1.5,
        isPlayer: true
      });
      player.shootCooldown = 9; // fast
    } else if (player.weaponType === 'triple') {
      // 3 lasers fan out
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x,
        y: player.y - 15,
        vx: 0,
        vy: -8.0,
        width: 4,
        height: 16,
        color: '#eab308',
        damage: 2.0,
        isPlayer: true
      });
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x - 8,
        y: player.y - 8,
        vx: -1.8,
        vy: -7.5,
        width: 4,
        height: 14,
        color: '#eab308',
        damage: 1.5,
        isPlayer: true
      });
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x + 8,
        y: player.y - 8,
        vx: 1.8,
        vy: -7.5,
        width: 4,
        height: 14,
        color: '#eab308',
        damage: 1.5,
        isPlayer: true
      });
      player.shootCooldown = 12;
    } else if (player.weaponType === 'plasma') {
      // Large powerful energy pulse
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x,
        y: player.y - 18,
        vx: 0,
        vy: -6.0,
        width: 14,
        height: 14,
        color: '#d946ef',
        damage: 4.5,
        isPlayer: true
      });
      player.shootCooldown = 18; // slower, but high damage
    } else {
      // Standard laser
      lasersRef.current.push({
        id: Math.random().toString(),
        x: player.x,
        y: player.y - 15,
        vx: 0,
        vy: -8.0,
        width: 4,
        height: 15,
        color: '#06b6d4',
        damage: 1.8,
        isPlayer: true
      });
      player.shootCooldown = 11;
    }
  };

  // --- DRAWING GRAPHICS ON CANVAS ---
  const drawGame = (ctx: CanvasRenderingContext2D) => {
    const w = canvasWidth.current;
    const h = canvasHeight.current;
    const player = playerRef.current;

    ctx.save();
    
    // Apply screenshake translate
    if (screenShake > 0) {
      const dx = (Math.random() - 0.5) * screenShake;
      const dy = (Math.random() - 0.5) * screenShake;
      ctx.translate(dx, dy);
    }

    // Clear background
    ctx.fillStyle = '#0f172a'; // Deep slate dark blue
    ctx.fillRect(0, 0, w, h);

    // Draw Parallax Stars background
    starsRef.current.forEach(star => {
      ctx.fillStyle = `rgba(255, 255, 255, ${star.alpha})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Power-ups on screen
    powerUpsRef.current.forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      
      // Outer glowing ring
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + Math.sin(Date.now() / 100) * 2, 0, Math.PI * 2);
      ctx.stroke();

      // Inner fill
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();

      // Symbol inside
      ctx.fillStyle = p.color;
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      let symbol = '?';
      if (p.type === 'heal') symbol = '💚';
      if (p.type === 'shield') symbol = '🛡️';
      if (p.type === 'weapon_double') symbol = '⚡';
      if (p.type === 'weapon_triple') symbol = '🔥';
      if (p.type === 'weapon_plasma') symbol = '🔮';
      if (p.type === 'score_multiplier') symbol = '✨';
      if (p.type === 'bomb') symbol = '💣';
      if (p.type === 'magnet') symbol = '🧲';
      if (p.type === 'invincible') symbol = '⭐';
      
      ctx.fillText(symbol, 0, 0);
      ctx.restore();
    });

    // Draw Lasers (bullets)
    lasersRef.current.forEach(laser => {
      ctx.save();
      ctx.translate(laser.x, laser.y);
      
      // Add neon glow
      ctx.shadowBlur = 8;
      ctx.shadowColor = laser.color;
      ctx.fillStyle = laser.color;
      
      if (laser.width === laser.height) {
        // Round plasma ball
        ctx.beginPath();
        ctx.arc(0, 0, laser.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Rectangle laser beam
        ctx.fillRect(-laser.width / 2, -laser.height / 2, laser.width, laser.height);
      }
      ctx.restore();
    });

    // Draw Enemies (Asteroids, Alien Fighters, and Boss)
    enemiesRef.current.forEach(enemy => {
      ctx.save();
      ctx.translate(enemy.x, enemy.y);

      if (enemy.type.startsWith('asteroid')) {
        // Rotate the asteroid
        ctx.rotate(enemy.angle);
        
        // Draw irregular polygonal rock
        ctx.strokeStyle = '#334155'; // Dark slate borders
        ctx.lineWidth = 1.5;
        ctx.fillStyle = enemy.color;
        
        ctx.beginPath();
        const numSides = enemy.type === 'asteroid_large' ? 10 : 8;
        for (let i = 0; i < numSides; i++) {
          const angle = (i / numSides) * Math.PI * 2;
          // Offset distance from center to make it rugged and bumpy
          const bumpyRadius = enemy.radius * (0.8 + Math.sin(i * 1.5 + enemy.angle * 2) * 0.15);
          const x = Math.cos(angle) * bumpyRadius;
          const y = Math.sin(angle) * bumpyRadius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Draw craters on asteroid
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        if (enemy.type === 'asteroid_large') {
          ctx.beginPath(); ctx.arc(-10, -5, 6, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(12, 10, 4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(5, -15, 5, 0, Math.PI * 2); ctx.fill();
        } else if (enemy.type === 'asteroid_medium') {
          ctx.beginPath(); ctx.arc(-6, -4, 4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(6, 6, 3, 0, Math.PI * 2); ctx.fill();
        }
      } else if (enemy.type === 'alien_scout' || enemy.type === 'alien_fighter') {
        // Draw alien spaceship designs
        ctx.shadowBlur = 6;
        ctx.shadowColor = enemy.color;
        ctx.fillStyle = enemy.color;

        // Crab/V-wing futuristic design
        ctx.beginPath();
        ctx.moveTo(0, enemy.radius); // Tip (pointing down)
        ctx.lineTo(-enemy.radius, -enemy.radius * 0.5); // Top left
        ctx.lineTo(-enemy.radius * 0.4, -enemy.radius * 0.2); // Mid left
        ctx.lineTo(0, -enemy.radius * 0.9); // Center back
        ctx.lineTo(enemy.radius * 0.4, -enemy.radius * 0.2); // Mid right
        ctx.lineTo(enemy.radius, -enemy.radius * 0.5); // Top right
        ctx.closePath();
        ctx.fill();

        // Glowing thruster or eye
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, enemy.radius * 0.2, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (enemy.type === 'boss') {
        // Draw Massive Alien Overlord Boss
        ctx.shadowBlur = 15;
        ctx.shadowColor = enemy.color;
        ctx.fillStyle = enemy.color;

        // Big mother ship wings
        ctx.beginPath();
        ctx.moveTo(0, 30); // Center front (pointing down)
        ctx.lineTo(-50, -10); // Wing tip left
        ctx.lineTo(-30, -30); // Wing joint left
        ctx.lineTo(0, -20); // Center rear
        ctx.lineTo(30, -30); // Wing joint right
        ctx.lineTo(50, -10); // Wing tip right
        ctx.closePath();
        ctx.fill();

        // Core shield or energy reactor
        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#d946ef';
        ctx.beginPath();
        ctx.arc(0, -5, 12, 0, Math.PI * 2);
        ctx.fill();

        // Left and Right cannons
        ctx.fillStyle = '#374151';
        ctx.fillRect(-35, 0, 8, 15);
        ctx.fillRect(27, 0, 8, 15);
      }

      // Draw HP bar for medium, large asteroids and aliens
      if (enemy.hp < enemy.maxHp && enemy.hp > 0) {
        const barWidth = enemy.radius * 2;
        const barHeight = 4;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-barWidth / 2, -enemy.radius - 8, barWidth, barHeight);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(-barWidth / 2, -enemy.radius - 8, barWidth * (enemy.hp / enemy.maxHp), barHeight);
      }

      ctx.restore();
    });

    // Draw Exploding Particles
    particlesRef.current.forEach(p => {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Draw Player Rocket Ship
    ctx.save();
    ctx.translate(player.x, player.y);

    // Draw Rocket booster flame
    const flameHeight = 15 + Math.random() * 12;
    const grad = ctx.createLinearGradient(0, player.height / 2, 0, player.height / 2 + flameHeight);
    grad.addColorStop(0, '#f97316'); // bright orange
    grad.addColorStop(0.5, '#ef4444'); // red
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)'); // fade
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-10, player.height / 2 - 2);
    ctx.lineTo(0, player.height / 2 + flameHeight);
    ctx.lineTo(10, player.height / 2 - 2);
    ctx.closePath();
    ctx.fill();

    // Rainbow cycle for invincibility
    let shipColor = '#cbd5e1';
    const isInv = invincibleTimer.current > 0;
    if (isInv) {
      const hue = (Date.now() / 5) % 360;
      shipColor = `hsl(${hue}, 95%, 65%)`;
    }

    // Draw Sleek futuristic fighter ship (Aesthetic Slate/Silver design)
    ctx.fillStyle = shipColor; // main frame (light silver or rainbow!)
    ctx.strokeStyle = isInv ? '#ffffff' : '#475569'; // borders
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -player.height / 2); // Nose tip (pointing up)
    ctx.lineTo(-player.width / 2, player.height / 2 - 5); // Bottom Left wing
    ctx.lineTo(-player.width / 3, player.height / 2 - 10); // Left body joint
    ctx.lineTo(0, player.height / 3); // Exhaust joint
    ctx.lineTo(player.width / 3, player.height / 2 - 10); // Right body joint
    ctx.lineTo(player.width / 2, player.height / 2 - 5); // Bottom Right wing
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Blue canopy cockpit shield
    ctx.fillStyle = isInv ? '#ffffff' : '#0284c7'; // Deep sky blue
    ctx.beginPath();
    ctx.ellipse(0, -player.height / 6, 6, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wing cannons (dual stripes)
    ctx.fillStyle = isInv ? '#facc15' : '#ef4444'; // Red or gold stripes
    ctx.fillRect(-player.width / 2.5, player.height / 5, 4, 10);
    ctx.fillRect(player.width / 2.5 - 4, player.height / 5, 4, 10);

    // Magnet contracting pulse effect
    if (magnetTimer.current > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.6)';
      ctx.lineWidth = 2.5;
      const cycle = (Date.now() / 6) % 35;
      const radius = player.height * 1.5 - cycle;
      if (radius > player.height / 2) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Invincible Star rainbow shield bubble when active
    if (isInv) {
      ctx.save();
      ctx.shadowBlur = 20;
      const hue = (Date.now() / 3) % 360;
      const starGlow = `hsl(${hue}, 100%, 60%)`;
      ctx.shadowColor = starGlow;
      ctx.strokeStyle = starGlow;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, player.height / 1.05 + Math.sin(Date.now() / 50) * 3, 0, Math.PI * 2);
      ctx.stroke();

      // Soft shield interior fill
      ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.14)`;
      ctx.fill();
      ctx.restore();
    } else if (player.shield > 0) {
      // Regular Neon Shield bubble when active
      ctx.save();
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#06b6d4'; // glowing cyan
      ctx.strokeStyle = `rgba(6, 182, 212, ${0.4 + Math.sin(Date.now() / 150) * 0.15})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, player.height / 1.1, 0, Math.PI * 2);
      ctx.stroke();

      // Soft shield interior fill
      ctx.fillStyle = 'rgba(6, 182, 212, 0.05)';
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // Restore Player translation

    ctx.restore(); // Restore screenshake translation
  };

  return (
    <div id="game-app-container" className="relative flex flex-col justify-center items-center w-full max-w-lg bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl h-full min-h-[500px]">
      
      {/* 1. TOP STATS BAR (HUD STATUS OVERLAY) */}
      {phase === 'playing' && (
        <div id="hud-stats-overlay" className="absolute top-0 left-0 right-0 z-10 flex flex-col p-4 bg-gradient-to-b from-slate-950/90 to-transparent pointer-events-none select-none">
          {/* Top Info Row */}
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center space-x-2">
              <span className="text-xs text-slate-400 font-mono">PILOT:</span>
              <span className="text-sm text-cyan-400 font-mono font-bold tracking-wider">{playerName}</span>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <div className="text-xs text-slate-400 font-mono">SCORE</div>
                <div className="text-lg text-yellow-400 font-mono font-bold leading-none">{score}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400 font-mono">LEVEL</div>
                <div className="text-lg text-emerald-400 font-mono font-bold leading-none">{level}</div>
              </div>
            </div>
          </div>

          {/* Health Bar (Red) */}
          <div className="flex items-center space-x-2 mb-1">
            <Heart size={14} className="text-red-500 fill-red-500 shrink-0" />
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
              <div 
                className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-150"
                style={{ width: `${Math.max(0, hp)}%` }}
              />
            </div>
            <span className="text-xs font-mono font-bold text-red-400 min-w-[28px] text-right">{hp}</span>
          </div>

          {/* Shield Bar (Cyan) */}
          <div className="flex items-center space-x-2 mb-2">
            <ShieldIcon size={14} className="text-cyan-400 fill-cyan-400 shrink-0" />
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
              <div 
                className="h-full bg-gradient-to-r from-cyan-600 to-sky-400 transition-all duration-150"
                style={{ width: `${Math.max(0, shield)}%` }}
              />
            </div>
            <span className="text-xs font-mono font-bold text-cyan-300 min-w-[28px] text-right">{shield}</span>
          </div>

          {/* Active Weapon/Combo Status indicators */}
          <div className="flex justify-between items-center mt-1">
            {/* Active status effects list */}
            <div className="flex flex-col space-y-1 items-start">
              {weaponType !== 'normal' && (
                <div className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700 text-[10px] text-orange-400 font-mono animate-pulse">
                  <Zap size={10} className="fill-orange-400" />
                  <span className="uppercase">{weaponType} WEAPON: {weaponTimeLeft}s</span>
                </div>
              )}
              {invincibleTimeLeft > 0 && (
                <div className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-yellow-950/90 border border-yellow-600 text-[10px] text-yellow-400 font-mono animate-pulse">
                  <Sparkles size={10} className="fill-yellow-400 text-yellow-400" />
                  <span className="uppercase">⭐ อมตะ: {invincibleTimeLeft}s</span>
                </div>
              )}
              {magnetTimeLeft > 0 && (
                <div className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-purple-950/90 border border-purple-600 text-[10px] text-purple-400 font-mono animate-pulse">
                  <span className="text-[10px]">🧲</span>
                  <span className="uppercase">แม่เหล็ก: {magnetTimeLeft}s</span>
                </div>
              )}
            </div>

            {/* Combo tag */}
            {combo > 1 && (
              <div className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded bg-yellow-500 text-slate-950 font-mono font-black text-xs uppercase tracking-wider scale-110 animate-bounce">
                <Sparkles size={11} className="fill-slate-950" />
                <span>COMBO x{combo}!</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. AUDIO / MUTE & PAUSE FLOATING HUD CONTROLS */}
      {phase === 'playing' && (
        <div id="game-controls-bar" className="absolute bottom-4 left-4 right-4 z-10 flex justify-between items-center">
          <div className="flex space-x-2">
            <button 
              id="mute-button"
              onClick={toggleMute}
              className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition active:scale-95 cursor-pointer backdrop-blur"
              title={isMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
            >
              {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            
            <button
              id="autofire-toggle-button"
              onClick={() => setIsAutoFire(!isAutoFire)}
              className={`px-3 py-1.5 rounded-xl border font-mono text-xs flex items-center space-x-1.5 cursor-pointer backdrop-blur transition active:scale-95 ${
                isAutoFire 
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600' 
                  : 'bg-slate-900/80 text-slate-400 border-slate-700'
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${isAutoFire ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`} />
              <span>ยิงอัตโนมัติ: {isAutoFire ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <button 
            id="pause-button"
            onClick={togglePause}
            className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition active:scale-95 cursor-pointer backdrop-blur"
            title="พักเกม (P)"
          >
            <Pause size={16} />
          </button>
        </div>
      )}

      {/* 3. GAME CANVAS VIEWPORT */}
      <canvas 
        id="rocket-game-canvas"
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`w-full max-w-lg aspect-[3/4] cursor-none block overflow-hidden transition-all duration-200 ${
          phase === 'playing' ? 'bg-slate-950' : 'bg-slate-900 brightness-50'
        }`}
      />

      {/* 4. SCREENS & MENU OVERLAYS (AnimatePresence) */}
      <AnimatePresence>
        
        {/* START MENU SCREEN */}
        {phase === 'start' && (
          <motion.div 
            id="start-menu-screen"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute inset-0 z-20 flex flex-col justify-between p-6 bg-slate-950/95 overflow-y-auto"
          >
            {/* Title / Logo Area */}
            <div className="text-center mt-6">
              <div className="inline-flex items-center space-x-2 bg-indigo-950/80 border border-indigo-500/30 px-3 py-1 rounded-full text-[11px] text-indigo-400 font-mono uppercase tracking-widest mb-3">
                <Sparkles size={11} className="animate-spin text-indigo-400" />
                <span>Sci-fi Space Arcade</span>
              </div>
              
              <h1 className="text-4xl font-extrabold font-sans tracking-tight text-white leading-none bg-gradient-to-r from-cyan-400 via-indigo-400 to-rose-400 bg-clip-text text-transparent">
                ROCKET SHOOTER
              </h1>
              <p className="text-slate-400 text-xs mt-2 font-mono">
                ฝ่าอุปสรรคและอุกกาบาต ยึดครองคะแนนสูงสุดในจักรวาล!
              </p>
            </div>

            {/* Main Action Start Area */}
            <div className="flex flex-col space-y-4 my-auto max-w-xs mx-auto w-full">
              {/* Pilot Name input */}
              <div className="flex flex-col space-y-1 text-left">
                <label className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">ชื่อนักบิน (Pilot Name):</label>
                <input 
                  id="pilot-name-input"
                  type="text" 
                  maxLength={10}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="ENTER NAME..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-center text-white font-mono font-bold text-sm focus:outline-none focus:border-cyan-500 tracking-widest uppercase transition-all"
                />
              </div>

              {/* Start Button */}
              <button 
                id="play-button"
                onClick={startGame}
                className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white font-sans font-extrabold text-base tracking-wider shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition duration-150 transform active:scale-95 flex items-center justify-center space-x-2 cursor-pointer"
              >
                <Play size={18} className="fill-white text-white" />
                <span>เริ่มบินทะยาน</span>
              </button>
            </div>

            {/* Instruction Panel */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-3 text-left text-slate-400 text-xs font-mono mb-4">
              <div className="flex items-center space-x-1.5 text-cyan-400 font-bold mb-1.5">
                <Gamepad2 size={13} />
                <span>วิธีควบคุม (CONTROLS):</span>
              </div>
              <ul className="space-y-1 list-disc list-inside text-[11px]">
                <li><b className="text-white">เมาส์/ทัชสกรีน</b>: กดลากจรวดเพื่อหลบหลีก</li>
                <li><b className="text-white">ปุ่มลูกศร / WASD</b>: เคลื่อนย้ายจรวด</li>
                <li><b className="text-white">SPACEBAR / ENTER</b>: กดยิงปืนหลัก</li>
              </ul>
            </div>

            {/* Highscore & Leaderboard view */}
            <div className="border-t border-slate-800 pt-3">
              <div className="flex justify-between items-center text-slate-400 text-xs font-mono mb-2">
                <div className="flex items-center space-x-1 text-yellow-500 font-bold">
                  <Award size={13} />
                  <span>อันดับคะแนนสูงสุด (LEADERBOARD):</span>
                </div>
                <div className="text-slate-300">คะแนนสูงสุดของคุณ: <span className="text-yellow-400 font-bold">{highScore}</span></div>
              </div>
              
              <div className="space-y-1">
                {leaderboard.length > 0 ? (
                  leaderboard.slice(0, 3).map((entry, idx) => (
                    <div key={idx} className="flex justify-between items-center bg-slate-900/30 hover:bg-slate-900/50 px-3 py-1.5 rounded border border-slate-800/40 text-[11px] font-mono">
                      <div className="flex items-center space-x-2">
                        <span className={`w-4 text-center font-bold ${idx === 0 ? 'text-yellow-400' : idx === 1 ? 'text-slate-300' : 'text-amber-600'}`}>
                          {idx + 1}
                        </span>
                        <span className="text-slate-300 font-bold tracking-wider">{entry.name}</span>
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className="text-yellow-400 font-bold">{entry.score}</span>
                        <span className="text-slate-500 text-[10px]">{entry.date}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center text-slate-500 text-xs py-2">ยังไม่มีประวัติคะแนน</div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* PAUSED MENU SCREEN */}
        {phase === 'paused' && (
          <motion.div 
            id="pause-menu-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 flex flex-col justify-center items-center p-6 bg-slate-950/90"
          >
            <div className="text-center max-w-xs w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
              <h2 className="text-2xl font-black text-white font-sans tracking-wide mb-2 uppercase">
                พักการบินชั่วคราว
              </h2>
              <p className="text-slate-400 text-xs font-mono mb-6">
                ระบบรักษาความปลอดภัยอวกาศเปิดใช้งานอยู่
              </p>

              <div className="flex flex-col space-y-3">
                <button 
                  id="resume-button"
                  onClick={togglePause}
                  className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-sans font-bold text-sm tracking-wider shadow-lg transition duration-150 transform active:scale-95 cursor-pointer"
                >
                  กลับสู่สู้รบ
                </button>
                
                <button 
                  id="abort-button"
                  onClick={() => setPhase('start')}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-sans font-medium text-sm tracking-wider transition duration-150 transform active:scale-95 cursor-pointer"
                >
                  กลับสู่เมนูหลัก
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* GAME OVER SCREEN */}
        {phase === 'gameover' && (
          <motion.div 
            id="gameover-screen"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute inset-0 z-20 flex flex-col justify-between p-6 bg-slate-950/95 overflow-y-auto"
          >
            {/* Top Header */}
            <div className="text-center mt-6">
              <div className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-red-950/80 border border-red-500/30 text-xs text-red-400 font-mono font-bold uppercase tracking-widest mb-3">
                <span>MISSION FAILED</span>
              </div>
              
              <h1 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-rose-400 to-orange-500 font-sans tracking-tight leading-none uppercase">
                ยานระเบิดแล้ว!
              </h1>
              <p className="text-slate-400 text-xs mt-2 font-mono">
                พลังงานหลักของตัวยานล้มเหลวและเกิดการชนรุนแรง
              </p>
            </div>

            {/* Score & Achievements Center */}
            <div className="my-auto max-w-sm w-full mx-auto space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center shadow-lg">
                <div className="text-slate-400 text-xs font-mono uppercase">คะแนนการบินครั้งนี้</div>
                <div className="text-4xl font-black text-yellow-400 font-mono tracking-tight mt-1 leading-none">{score}</div>
                
                <div className="flex justify-around items-center border-t border-slate-800 mt-4 pt-4 text-xs font-mono">
                  <div>
                    <span className="text-slate-500 block">สู้ถึงระดับ</span>
                    <span className="text-emerald-400 font-bold text-sm">LEVEL {level}</span>
                  </div>
                  <div className="w-px h-6 bg-slate-800" />
                  <div>
                    <span className="text-slate-500 block">สถิติสูงสุด</span>
                    <span className="text-yellow-400 font-bold text-sm">{highScore}</span>
                  </div>
                </div>

                {score > 0 && (
                  <div className="border-t border-slate-800 mt-4 pt-4 flex flex-col space-y-2 text-left">
                    <label className="text-[10px] text-slate-400 font-mono uppercase">บันทึกชื่อนักบินลงลีดเดอร์บอร์ด:</label>
                    <div className="flex space-x-2">
                      <input 
                        id="pilot-name-save-input"
                        type="text" 
                        maxLength={10}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-center text-white font-mono text-xs font-bold uppercase tracking-widest"
                      />
                      <button 
                        id="save-score-button"
                        onClick={saveScore}
                        className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-sans font-bold text-xs tracking-wider cursor-pointer"
                      >
                        บันทึกสถิติ
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col space-y-2.5">
                <button 
                  id="restart-button"
                  onClick={startGame}
                  className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-sans font-extrabold text-sm tracking-wider shadow-lg shadow-emerald-500/20 transition duration-150 transform active:scale-95 flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <RotateCcw size={15} />
                  <span>เริ่มบินไฟลท์ใหม่</span>
                </button>
                
                <button 
                  id="main-menu-button"
                  onClick={() => setPhase('start')}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-sans font-medium text-xs tracking-wider transition duration-150 transform active:scale-95 flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <span>กลับไปยังหน้าหลัก</span>
                </button>
              </div>
            </div>

            {/* Hint Box */}
            <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3 text-center text-slate-500 text-[10px] font-mono mb-4 flex justify-center items-center space-x-1.5">
              <Info size={11} className="text-cyan-500" />
              <span>เคล็ดลับ: การเก็บอาวุธชนิดเดิมซ้ำจะช่วยรีเซ็ตเวลาปืนและรักษาระดับยิงแรงต่อเนื่อง!</span>
            </div>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}
