import { getCharacterById } from '../data/characters';
import { groundHeightAt } from '../data/worldData';
import { COMBO_TIMEOUT_SEC, getComboMultiplier } from './combo';
import type { CombatEvent, DamageEvent, ElementType, EnemySnapshot, RegionId } from '../types/game';

interface LocalEnemy extends EnemySnapshot {
  homeX: number;
  homeZ: number;
  atk: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  windupTimer: number;
  cooldownTimer: number;
  respawnTimer: number;
  expReward: number;
  shardReward: number;
}

export class SoloWorldSimulation {
  private enemies: LocalEnemy[] = [];
  private comboCount = 0;
  private comboTimer = 0;
  private comboHitNonce = 0;

  constructor() {
    this.reset();
  }

  reset() {
    this.resetCombo();
    const specs: Array<{
      id: string;
      name: string;
      region: RegionId;
      isBoss: boolean;
      element: ElementType;
      x: number;
      z: number;
      hp: number;
      atk: number;
      level: number;
      scale: number;
      expReward: number;
      shardReward: number;
    }> = [
      { id: 'e_el_1', name: 'Corrupted Dryad', region: 'Elarion', isBoss: false, element: 'Wind', x: 78, z: -12, hp: 420, atk: 28, level: 4, scale: 1.0, expReward: 65, shardReward: 15 },
      { id: 'e_el_2', name: 'Bramble Sentinel', region: 'Elarion', isBoss: false, element: 'Earth', x: 96, z: 18, hp: 520, atk: 34, level: 5, scale: 1.15, expReward: 75, shardReward: 18 },
      { id: 'e_el_3', name: 'Moss Stalker', region: 'Elarion', isBoss: false, element: 'Wind', x: 112, z: -26, hp: 460, atk: 30, level: 5, scale: 1.0, expReward: 70, shardReward: 16 },
      { id: 'boss_elarion', name: 'Sylvan Colossus', region: 'Elarion', isBoss: true, element: 'Earth', x: 135, z: 0, hp: 2600, atk: 62, level: 10, scale: 2.3, expReward: 380, shardReward: 120 },

      { id: 'e_fr_1', name: 'Glacial Wraith', region: 'Frostveil', isBoss: false, element: 'Ice', x: 52, z: 82, hp: 620, atk: 42, level: 8, scale: 1.05, expReward: 95, shardReward: 22 },
      { id: 'e_fr_2', name: 'Frostfang Stalker', region: 'Frostveil', isBoss: false, element: 'Ice', x: 76, z: 98, hp: 680, atk: 46, level: 9, scale: 1.1, expReward: 105, shardReward: 24 },
      { id: 'e_fr_3', name: 'Crystal Golem', region: 'Frostveil', isBoss: false, element: 'Ice', x: 44, z: 112, hp: 780, atk: 50, level: 10, scale: 1.25, expReward: 115, shardReward: 28 },
      { id: 'boss_frostveil', name: 'Glacial Leviathan', region: 'Frostveil', isBoss: true, element: 'Ice', x: 68, z: 118, hp: 3400, atk: 78, level: 14, scale: 2.4, expReward: 480, shardReward: 150 },

      { id: 'e_so_1', name: 'Dune Scarab', region: 'Solmara', isBoss: false, element: 'Fire', x: -54, z: 80, hp: 720, atk: 48, level: 10, scale: 1.05, expReward: 110, shardReward: 26 },
      { id: 'e_so_2', name: 'Ember Jackal', region: 'Solmara', isBoss: false, element: 'Fire', x: -78, z: 96, hp: 760, atk: 52, level: 11, scale: 1.1, expReward: 120, shardReward: 28 },
      { id: 'e_so_3', name: 'Sunforged Automaton', region: 'Solmara', isBoss: false, element: 'Earth', x: -46, z: 116, hp: 890, atk: 56, level: 12, scale: 1.25, expReward: 135, shardReward: 32 },
      { id: 'boss_solmara', name: 'Solaris Sphinx', region: 'Solmara', isBoss: true, element: 'Fire', x: -68, z: 118, hp: 3900, atk: 88, level: 16, scale: 2.45, expReward: 560, shardReward: 180 },

      { id: 'e_ae_1', name: 'Gale Construct', region: 'Aetheris', isBoss: false, element: 'Wind', x: -88, z: -18, hp: 820, atk: 54, level: 12, scale: 1.1, expReward: 130, shardReward: 30 },
      { id: 'e_ae_2', name: 'Skyward Seraph', region: 'Aetheris', isBoss: false, element: 'Light', x: -108, z: 22, hp: 880, atk: 58, level: 13, scale: 1.15, expReward: 145, shardReward: 34 },
      { id: 'boss_aetheris', name: 'Celestial Arch-Automaton', region: 'Aetheris', isBoss: true, element: 'Light', x: -135, z: 0, hp: 4400, atk: 94, level: 18, scale: 2.5, expReward: 650, shardReward: 210 },

      { id: 'e_th_1', name: 'Coral Marauder', region: 'Thalassia', isBoss: false, element: 'Water', x: -56, z: -84, hp: 740, atk: 49, level: 11, scale: 1.1, expReward: 115, shardReward: 27 },
      { id: 'e_th_2', name: 'Tide Serpent', region: 'Thalassia', isBoss: false, element: 'Water', x: -82, z: -96, hp: 810, atk: 54, level: 12, scale: 1.2, expReward: 130, shardReward: 30 },
      { id: 'boss_thalassia', name: 'Abyssal Kraken', region: 'Thalassia', isBoss: true, element: 'Water', x: -68, z: -118, hp: 4000, atk: 86, level: 16, scale: 2.45, expReward: 580, shardReward: 185 },

      { id: 'e_no_1', name: 'Obsidian Reaver', region: 'Nocthyr', isBoss: false, element: 'Lightning', x: 54, z: -86, hp: 960, atk: 66, level: 15, scale: 1.15, expReward: 170, shardReward: 40 },
      { id: 'e_no_2', name: 'Void Conduit', region: 'Nocthyr', isBoss: false, element: 'Lightning', x: 82, z: -96, hp: 1050, atk: 70, level: 16, scale: 1.2, expReward: 185, shardReward: 44 },
      { id: 'boss_nocthyr', name: 'Eclipse Sovereign', region: 'Nocthyr', isBoss: true, element: 'Lightning', x: 68, z: -118, hp: 5200, atk: 108, level: 20, scale: 2.6, expReward: 820, shardReward: 260 },
    ];

    this.enemies = specs.map((s) => ({
      ...s,
      homeX: s.x,
      homeZ: s.z,
      y: groundHeightAt(s.x, s.z),
      rotY: Math.atan2(-s.x, -s.z),
      maxHp: s.hp,
      state: 'idle',
      targetPlayerId: null,
      speed: s.isBoss ? 4.4 : 5.2,
      aggroRange: s.isBoss ? 26 : 19,
      attackRange: s.isBoss ? 5.2 : 3.0,
      windupTimer: 0,
      cooldownTimer: 0,
      respawnTimer: 0,
    }));
  }

  getEnemies(): EnemySnapshot[] {
    return this.enemies;
  }

  getComboState(): { count: number; timeLeft: number; hitNonce: number } {
    return {
      count: this.comboCount,
      timeLeft: this.comboTimer,
      hitNonce: this.comboHitNonce,
    };
  }

  resetCombo() {
    this.comboCount = 0;
    this.comboTimer = 0;
  }

  step(
    dt: number,
    playerX: number,
    playerZ: number,
    playerHp: number,
    isDodging: boolean,
    onPlayerDamaged: (dmg: DamageEvent) => void
  ) {
    if (playerHp <= 0) {
      this.resetCombo();
    } else if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
      }
    }

    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') {
        enemy.respawnTimer -= dt;
        if (enemy.respawnTimer <= 0) {
          enemy.hp = enemy.maxHp;
          enemy.x = enemy.homeX;
          enemy.z = enemy.homeZ;
          enemy.y = groundHeightAt(enemy.x, enemy.z);
          enemy.state = 'idle';
        }
        continue;
      }

      if (enemy.cooldownTimer > 0) enemy.cooldownTimer -= dt;
      const dist = Math.hypot(playerX - enemy.x, playerZ - enemy.z);
      const homeDist = Math.hypot(enemy.x - enemy.homeX, enemy.z - enemy.homeZ);

      if (enemy.state === 'windup') {
        enemy.windupTimer -= dt;
        if (enemy.windupTimer <= 0) {
          enemy.state = 'attack';
          enemy.cooldownTimer = enemy.isBoss ? 1.8 : 2.1;
          const hitRadius = enemy.attackRange + (enemy.isBoss ? 1.8 : 0.7);
          if (dist <= hitRadius && playerHp > 0 && !isDodging) {
            onPlayerDamaged({
              id: 'dmg_' + Math.random().toString(36).slice(2, 9),
              targetId: 'local',
              isEnemy: false,
              amount: Math.round(enemy.atk * (0.9 + Math.random() * 0.2)),
              element: enemy.element,
              isCrit: false,
              x: playerX,
              y: groundHeightAt(playerX, playerZ) + 1.9,
              z: playerZ,
            });
          }
        }
      } else if (playerHp > 0 && dist <= enemy.aggroRange && homeDist < 34) {
        const dx = playerX - enemy.x;
        const dz = playerZ - enemy.z;
        enemy.rotY = Math.atan2(dx, dz);

        if (dist <= enemy.attackRange && enemy.cooldownTimer <= 0) {
          enemy.state = 'windup';
          enemy.windupTimer = enemy.isBoss ? 0.65 : 0.5;
        } else if (dist > enemy.attackRange * 0.82) {
          enemy.state = 'chase';
          const step = (enemy.speed * dt) / (dist || 1);
          enemy.x += dx * step;
          enemy.z += dz * step;
          enemy.y = groundHeightAt(enemy.x, enemy.z);
        } else {
          enemy.state = 'idle';
        }
      } else {
        if (homeDist > 1.5) {
          enemy.state = 'chase';
          const dx = enemy.homeX - enemy.x;
          const dz = enemy.homeZ - enemy.z;
          enemy.rotY = Math.atan2(dx, dz);
          const step = (enemy.speed * 0.75 * dt) / (homeDist || 1);
          enemy.x += dx * step;
          enemy.z += dz * step;
          enemy.y = groundHeightAt(enemy.x, enemy.z);
        } else {
          enemy.state = 'idle';
        }
      }
    }
  }

  applyPlayerAttack(opts: {
    characterId: string;
    attackType: CombatEvent['attackType'];
    element: ElementType;
    x: number;
    z: number;
    rotY: number;
    atkPower: number;
    onDamage: (dmg: DamageEvent) => void;
    onKilled: (enemy: {
      enemyId: string;
      enemyName: string;
      region: RegionId;
      isBoss: boolean;
      expReward: number;
      shardReward: number;
    }) => void;
  }) {
    const charDef = getCharacterById(opts.characterId);
    const multMap: Record<CombatEvent['attackType'], number> = {
      attack1: 0.9,
      attack2: 1.05,
      attack3: 1.35,
      heavy: 1.65,
      skill: 2.3,
      ultimate: 4.1,
    };
    const rangeMap: Record<CombatEvent['attackType'], number> = {
      attack1: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 14 : 4.8,
      attack2: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 14 : 5.0,
      attack3: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 15 : 5.6,
      heavy: charDef.weaponType === 'Bow' || charDef.weaponType === 'Grimoire' ? 16 : 6.2,
      skill: 8.5,
      ultimate: 13.5,
    };

    const range = rangeMap[opts.attackType] ?? 5;
    const dmgMult = multMap[opts.attackType] ?? 1;
    const fx = Math.sin(opts.rotY);
    const fz = Math.cos(opts.rotY);

    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const dx = enemy.x - opts.x;
      const dz = enemy.z - opts.z;
      const dist = Math.hypot(dx, dz);
      const hitRadius = range + (enemy.isBoss ? 2.4 : 1.0);
      if (dist > hitRadius) continue;

      if (opts.attackType !== 'skill' && opts.attackType !== 'ultimate' && dist > 1.8) {
        const dot = (dx * fx + dz * fz) / (dist || 1);
        if (dot < -0.15) continue;
      }

      this.comboCount += 1;
      this.comboHitNonce += 1;
      this.comboTimer = COMBO_TIMEOUT_SEC;
      const comboMult = getComboMultiplier(this.comboCount);

      const isCrit = Math.random() < (opts.attackType === 'ultimate' ? 0.55 : 0.25);
      const amount = Math.round(
        opts.atkPower * dmgMult * comboMult * (0.92 + Math.random() * 0.16) * (isCrit ? 1.65 : 1)
      );
      enemy.hp = Math.max(0, enemy.hp - amount);

      opts.onDamage({
        id: 'dmg_' + Math.random().toString(36).slice(2, 9),
        targetId: enemy.id,
        isEnemy: true,
        amount,
        element: opts.element,
        isCrit,
        x: enemy.x,
        y: enemy.y + (enemy.isBoss ? 4.2 : 2.1),
        z: enemy.z,
      });

      if (enemy.hp <= 0) {
        enemy.state = 'dead';
        enemy.respawnTimer = enemy.isBoss ? 45 : 20;
        opts.onKilled({
          enemyId: enemy.id,
          enemyName: enemy.name,
          region: enemy.region,
          isBoss: enemy.isBoss,
          expReward: enemy.expReward,
          shardReward: enemy.shardReward,
        });
      }
    }
  }
}
