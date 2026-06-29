export type WeaponType = 'normal' | 'double' | 'triple' | 'plasma';

export interface Player {
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  weaponType: WeaponType;
  weaponTimer: number; // in milliseconds or frames
  shootCooldown: number;
  score: number;
  level: number;
  exp: number;
  maxExp: number;
}

export interface Laser {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  damage: number;
  isPlayer: boolean;
}

export type EnemyType = 'asteroid_small' | 'asteroid_medium' | 'asteroid_large' | 'alien_scout' | 'alien_fighter' | 'boss';

export interface Enemy {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  scoreValue: number;
  type: EnemyType;
  angle: number;
  rotationSpeed: number;
  color: string;
  shootCooldown?: number;
}

export type PowerUpType = 'heal' | 'shield' | 'weapon_double' | 'weapon_triple' | 'weapon_plasma' | 'score_multiplier' | 'bomb' | 'magnet' | 'invincible';

export interface PowerUp {
  id: string;
  x: number;
  y: number;
  radius: number;
  vy: number;
  type: PowerUpType;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

export interface Star {
  x: number;
  y: number;
  radius: number;
  vy: number;
  alpha: number;
}

export type GamePhase = 'start' | 'playing' | 'paused' | 'gameover';
