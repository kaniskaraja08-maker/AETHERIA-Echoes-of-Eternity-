import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ELEMENT_COLORS, getCharacterById } from '../data/characters';
import {
  groundHeightAt,
  getRegionAt,
  NPCS,
  TREASURE_CHESTS,
  WORLD_PLAYABLE_RADIUS,
} from '../data/worldData';
import { audioEngine } from '../game/audioEngine';
import { animateCharacterRig, buildAnimeCharacterRig, type CharacterRig } from '../game/characterBuilder';
import { buildEnemyVisual, updateEnemyVisual, type EnemyVisual } from '../game/enemyBuilder';
import { SoloWorldSimulation } from '../game/soloSimulation';
import { createOpenWorld } from '../game/worldBuilder';
import { multiplayerClient } from '../network/multiplayerClient';
import type {
  AnimState,
  CombatEvent,
  DamageEvent,
  EnemySnapshot,
  GameSettings,
  NpcDef,
  RegionId,
  RemotePlayerSnapshot,
  TreasureChestDef,
} from '../types/game';

interface FloatingDmg {
  id: string;
  amount: number;
  elementColor: string;
  isCrit: boolean;
  isEnemy: boolean;
  screenX: number;
  screenY: number;
}

interface ActiveVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  expandSpeed: number;
  riseSpeed: number;
}

interface GameViewportProps {
  mode: 'menu' | 'solo' | 'multiplayer';
  characterId: string;
  playerLevel: number;
  playerHp: number;
  playerMaxHp: number;
  playerAtk: number;
  settings: GameSettings;
  openedChests: string[];
  remotePlayers: RemotePlayerSnapshot[];
  remoteEnemies: EnemySnapshot[];
  pendingVfx: CombatEvent[];
  pendingDamage: DamageEvent[];
  teleportTarget: { x: number; z: number; nonce: number } | null;
  onRegionChange: (region: RegionId) => void;
  onVitalsUpdate: (stamina: number, ultEnergy: number, skillCd: number) => void;
  onPlayerDamaged: (amount: number) => void;
  onPlayerHealed: (amount: number) => void;
  onEnemyKilled: (info: {
    enemyId: string;
    enemyName: string;
    region: RegionId;
    isBoss: boolean;
    expReward: number;
    shardReward: number;
  }) => void;
  onInteractNpc: (npc: NpcDef) => void;
  onOpenChest: (chest: TreasureChestDef) => void;
  onActiveBossChange: (boss: EnemySnapshot | null) => void;
  onComboChange: (count: number, timeLeft: number, hitNonce: number) => void;
  onConsumePendingEvents: () => void;
}

const _vec3 = new THREE.Vector3();
const _proj = new THREE.Vector3();

export const GameViewport: React.FC<GameViewportProps> = ({
  mode,
  characterId,
  playerLevel,
  playerHp,
  playerMaxHp,
  playerAtk,
  settings,
  openedChests,
  remotePlayers,
  remoteEnemies,
  pendingVfx,
  pendingDamage,
  teleportTarget,
  onRegionChange,
  onVitalsUpdate,
  onPlayerDamaged,
  onPlayerHealed,
  onEnemyKilled,
  onInteractNpc,
  onOpenChest,
  onActiveBossChange,
  onComboChange,
  onConsumePendingEvents,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [floatingDamages, setFloatingDamages] = useState<FloatingDmg[]>([]);
  const [interactPrompt, setInteractPrompt] = useState<{ label: string; kind: 'npc' | 'chest'; id: string } | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Mobile touch joystick state
  const joystickRef = useRef<{ active: boolean; dx: number; dy: number; id: number | null }>({
    active: false,
    dx: 0,
    dy: 0,
    id: null,
  });
  const [joyVisual, setJoyVisual] = useState({ x: 0, y: 0, active: false });

  // Live refs so WebGL loop never restarts on React state changes
  const propsRef = useRef({
    mode,
    characterId,
    playerLevel,
    playerHp,
    playerMaxHp,
    playerAtk,
    settings,
    openedChests,
    remotePlayers,
    remoteEnemies,
    onRegionChange,
    onVitalsUpdate,
    onPlayerDamaged,
    onPlayerHealed,
    onEnemyKilled,
    onInteractNpc,
    onOpenChest,
    onActiveBossChange,
    onComboChange,
  });
  propsRef.current = {
    mode,
    characterId,
    playerLevel,
    playerHp,
    playerMaxHp,
    playerAtk,
    settings,
    openedChests,
    remotePlayers,
    remoteEnemies,
    onRegionChange,
    onVitalsUpdate,
    onPlayerDamaged,
    onPlayerHealed,
    onEnemyKilled,
    onInteractNpc,
    onOpenChest,
    onActiveBossChange,
    onComboChange,
  };

  const actionTriggerRef = useRef<{
    triggerAttack: (kind: 'light' | 'heavy' | 'skill' | 'ultimate' | 'dodge' | 'jump') => void;
    triggerInteract: () => void;
    spawnVfx: (evt: CombatEvent) => void;
    pushDamageNumber: (dmg: DamageEvent) => void;
    teleportTo: (x: number, z: number) => void;
  } | null>(null);

  // Handle teleport requests from World Map
  const lastTeleportNonce = useRef(0);
  useEffect(() => {
    if (teleportTarget && teleportTarget.nonce !== lastTeleportNonce.current) {
      lastTeleportNonce.current = teleportTarget.nonce;
      actionTriggerRef.current?.teleportTo(teleportTarget.x, teleportTarget.z);
    }
  }, [teleportTarget]);

  // Process incoming multiplayer VFX & floating damage numbers
  useEffect(() => {
    if (pendingVfx.length === 0 && pendingDamage.length === 0) return;
    for (const vfx of pendingVfx) {
      actionTriggerRef.current?.spawnVfx(vfx);
    }
    for (const dmg of pendingDamage) {
      actionTriggerRef.current?.pushDamageNumber(dmg);
    }
    onConsumePendingEvents();
  }, [pendingVfx, pendingDamage, onConsumePendingEvents]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard per Three.js skill
    const isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl && propsRef.current.settings.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      55,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      520
    );

    const world = createOpenWorld(scene, isSoftwareGl, propsRef.current.settings.shadowsEnabled);
    const soloSim = new SoloWorldSimulation();

    // Local Player Rig
    let currentCharId = propsRef.current.characterId;
    let playerRig: CharacterRig = buildAnimeCharacterRig(getCharacterById(currentCharId));
    scene.add(playerRig.root);

    const remoteRigs = new Map<string, CharacterRig>();
    const enemyVisuals = new Map<string, EnemyVisual>();
    const activeVfx: ActiveVfx[] = [];
    const damageQueue: Array<DamageEvent & { ttl: number }> = [];

    // Player physics & combat state
    const playerPos = new THREE.Vector3(0, groundHeightAt(0, 10), 10);
    let playerVelY = 0;
    let playerRotY = Math.PI;
    let isGrounded = true;
    let animState: AnimState = 'idle';
    let animTimer = 0;
    let comboStep = 0;
    let comboResetTimer = 0;
    let stamina = 100;
    let ultEnergy = 100;
    let skillCooldown = 0;
    let timeOfDay = 0.44; // bright golden late-morning start
    let lastRegion: RegionId = 'Sanctuary';
    let footstepTimer = 0;
    let syncTimer = 0;
    let lastSentComboCount = 0;
    let lastSentComboTenths = 0;
    let lastSentComboHitNonce = 0;

    const emitSoloComboIfChanged = () => {
      const cs = soloSim.getComboState();
      const tenths = Math.ceil(cs.timeLeft * 10);
      if (
        cs.count !== lastSentComboCount ||
        tenths !== lastSentComboTenths ||
        cs.hitNonce !== lastSentComboHitNonce
      ) {
        lastSentComboCount = cs.count;
        lastSentComboTenths = tenths;
        lastSentComboHitNonce = cs.hitNonce;
        propsRef.current.onComboChange(cs.count, cs.timeLeft, cs.hitNonce);
      }
    };

    // Camera orbit angles
    let camYaw = 0;
    let camPitch = 0.32;
    let camDist = 7.2;
    let currentFov = 55;

    // Input tracking
    const keys = new Set<string>();
    let isDraggingCam = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const spawnVfx = (evt: CombatEvent) => {
      const elem = ELEMENT_COLORS[evt.element];
      const col = new THREE.Color(elem.glow);
      const isUlt = evt.attackType === 'ultimate';
      const isSkill = evt.attackType === 'skill';

      // Expanding ground shockwave ring
      const ringGeo = new THREE.RingGeometry(0.4, isUlt ? 1.4 : 0.85, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(evt.x, evt.y + 0.15, evt.z);
      world.vfxGroup.add(ringMesh);
      activeVfx.push({
        mesh: ringMesh,
        life: isUlt ? 0.85 : 0.45,
        maxLife: isUlt ? 0.85 : 0.45,
        expandSpeed: isUlt ? 16 : isSkill ? 11 : 6.5,
        riseSpeed: 0,
      });

      // Slash arc or Celestial Pillar
      if (isUlt) {
        const pillarGeo = new THREE.CylinderGeometry(1.6, 2.4, 18, 16, 1, true);
        const pillarMat = new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        });
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(evt.x + Math.sin(evt.rotY) * 2.5, evt.y + 9, evt.z + Math.cos(evt.rotY) * 2.5);
        world.vfxGroup.add(pillar);
        activeVfx.push({
          mesh: pillar,
          life: 0.9,
          maxLife: 0.9,
          expandSpeed: 2.2,
          riseSpeed: 3.5,
        });
      } else {
        const arcGeo = new THREE.TorusGeometry(isSkill ? 2.6 : 1.65, 0.08, 6, 18, Math.PI * 0.85);
        const arcMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92 });
        const arc = new THREE.Mesh(arcGeo, arcMat);
        arc.position.set(
          evt.x + Math.sin(evt.rotY) * 1.4,
          evt.y + 1.15,
          evt.z + Math.cos(evt.rotY) * 1.4
        );
        arc.rotation.x = Math.PI / 2 + (evt.attackType === 'attack2' ? -0.35 : 0.35);
        arc.rotation.z = -evt.rotY + Math.PI * 0.1;
        world.vfxGroup.add(arc);
        activeVfx.push({
          mesh: arc,
          life: 0.28,
          maxLife: 0.28,
          expandSpeed: 5.0,
          riseSpeed: 0.4,
        });
      }
    };

    const pushDamageNumber = (dmg: DamageEvent) => {
      damageQueue.push({ ...dmg, ttl: 0.95 });
    };

    const performAttack = (kind: 'light' | 'heavy' | 'skill' | 'ultimate' | 'dodge' | 'jump') => {
      const p = propsRef.current;
      if (p.mode === 'menu' || p.playerHp <= 0) return;
      const charDef = getCharacterById(p.characterId);

      if (kind === 'jump') {
        if (isGrounded) {
          playerVelY = 10.5;
          isGrounded = false;
          animState = 'jump';
        }
        return;
      }

      if (kind === 'dodge') {
        if (stamina < 18) return;
        stamina -= 18;
        animState = 'dodge';
        animTimer = 0.34;
        const dashDist = 4.2;
        playerPos.x += Math.sin(playerRotY) * dashDist;
        playerPos.z += Math.cos(playerRotY) * dashDist;
        audioEngine.playSwordSwing(false);
        return;
      }

      let atkType: CombatEvent['attackType'] = 'attack1';
      if (kind === 'light') {
        comboStep = (comboStep % 3) + 1;
        comboResetTimer = 1.1;
        atkType = (`attack${comboStep}`) as CombatEvent['attackType'];
        animState = atkType;
        animTimer = 0.32;
        ultEnergy = Math.min(100, ultEnergy + 12);
        audioEngine.playSwordSwing(false);
      } else if (kind === 'heavy') {
        if (stamina < 20) return;
        stamina -= 20;
        atkType = 'heavy';
        animState = 'heavy';
        animTimer = 0.45;
        ultEnergy = Math.min(100, ultEnergy + 18);
        audioEngine.playSwordSwing(true);
      } else if (kind === 'skill') {
        if (skillCooldown > 0) return;
        skillCooldown = charDef.skillCooldown;
        atkType = 'skill';
        animState = 'skill';
        animTimer = 0.55;
        ultEnergy = Math.min(100, ultEnergy + 25);
        audioEngine.playElementCast(charDef.element, false);
        if (charDef.id === 'aeliana' || charDef.id === 'seraphine') {
          p.onPlayerHealed(Math.round(p.playerMaxHp * 0.12));
        }
      } else if (kind === 'ultimate') {
        if (ultEnergy < 100) return;
        ultEnergy = 0;
        atkType = 'ultimate';
        animState = 'ultimate';
        animTimer = 0.85;
        audioEngine.playElementCast(charDef.element, true);
      }

      // Small forward combat step
      playerPos.x += Math.sin(playerRotY) * 0.65;
      playerPos.z += Math.cos(playerRotY) * 0.65;

      const evt: CombatEvent = {
        id: 'local_' + Math.random().toString(36).slice(2, 8),
        sourcePlayerId: 'local',
        characterId: p.characterId,
        attackType: atkType,
        element: charDef.element,
        x: playerPos.x,
        y: playerPos.y,
        z: playerPos.z,
        rotY: playerRotY,
      };
      spawnVfx(evt);

      if (p.mode === 'multiplayer') {
        multiplayerClient.sendCombatAction({
          attackType: atkType,
          element: charDef.element,
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          rotY: playerRotY,
          atkPower: p.playerAtk,
        });
      } else {
        soloSim.applyPlayerAttack({
          characterId: p.characterId,
          attackType: atkType,
          element: charDef.element,
          x: playerPos.x,
          z: playerPos.z,
          rotY: playerRotY,
          atkPower: p.playerAtk,
          onDamage: (d) => pushDamageNumber(d),
          onKilled: (info) => p.onEnemyKilled(info),
        });
        emitSoloComboIfChanged();
      }
    };

    const performInteract = () => {
      const p = propsRef.current;
      if (p.mode === 'menu') return;
      for (const npc of NPCS) {
        if (Math.hypot(npc.x - playerPos.x, npc.z - playerPos.z) < 4.5) {
          audioEngine.playUiClick(740);
          p.onInteractNpc(npc);
          return;
        }
      }
      for (const ch of TREASURE_CHESTS) {
        if (p.openedChests.includes(ch.id)) continue;
        if (Math.hypot(ch.x - playerPos.x, ch.z - playerPos.z) < 4.0) {
          audioEngine.playTreasureChime();
          p.onOpenChest(ch);
          return;
        }
      }
    };

    actionTriggerRef.current = {
      triggerAttack: performAttack,
      triggerInteract: performInteract,
      spawnVfx,
      pushDamageNumber,
      teleportTo: (tx: number, tz: number) => {
        playerPos.set(tx, groundHeightAt(tx, tz) + 0.5, tz);
        playerVelY = 0;
        audioEngine.playElementCast('Light', false);
      },
    };

    // Event Listeners
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const code = e.code;
      keys.add(code);
      if (propsRef.current.mode === 'menu') return;

      if (code === 'Space') {
        e.preventDefault();
        performAttack('jump');
      } else if (code === 'KeyJ') performAttack('light');
      else if (code === 'KeyK') performAttack('heavy');
      else if (code === 'KeyE') performAttack('skill');
      else if (code === 'KeyQ') performAttack('ultimate');
      else if (code === 'ShiftLeft' || code === 'ShiftRight') performAttack('dodge');
      else if (code === 'KeyF') performInteract();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const canvasEl = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      audioEngine.unlock();
      if (propsRef.current.mode === 'menu') return;
      if (e.button === 0 && e.shiftKey === false) {
        isDraggingCam = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
      } else if (e.button === 2) {
        performAttack('heavy');
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingCam) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      const sens = 0.0055 * propsRef.current.settings.cameraSensitivity;
      camYaw -= dx * sens;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * sens, -0.15, 1.15);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (isDraggingCam && Math.hypot(e.clientX - lastPointerX, e.clientY - lastPointerY) < 2 && e.button === 0) {
        // Quick click attacks if not dragging camera
      }
      isDraggingCam = false;
    };
    const onWheel = (e: WheelEvent) => {
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.004, 4.2, 14.0);
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('wheel', onWheel, { passive: true });
    canvasEl.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation Loop with Software-WebGL Pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const p = propsRef.current;

      // Sync shadow toggle dynamically
      renderer.shadowMap.enabled = !isSoftwareGl && p.settings.shadowsEnabled;
      world.sunLight.castShadow = !isSoftwareGl && p.settings.shadowsEnabled;

      // Swap hero rig if player switched character
      if (currentCharId !== p.characterId) {
        currentCharId = p.characterId;
        scene.remove(playerRig.root);
        playerRig = buildAnimeCharacterRig(getCharacterById(currentCharId));
        scene.add(playerRig.root);
      }

      // Advance Day/Night cycle
      timeOfDay = (timeOfDay + dt * 0.005 * p.settings.timeSpeed) % 1;

      if (p.mode === 'menu') {
        soloSim.resetCombo();
        emitSoloComboIfChanged();
        // Animated 3D Main Menu Showcase overlooking Celestial Spire & Elarion
        playerPos.set(4, groundHeightAt(4, 16), 16);
        playerRig.root.position.copy(playerPos);
        playerRig.root.rotation.y = Math.PI * 0.82;
        animateCharacterRig(playerRig, 'idle', elapsed, dt);

        const orbitA = elapsed * 0.14;
        const camX = playerPos.x + Math.sin(orbitA) * 4.4;
        const camZ = playerPos.z + Math.cos(orbitA) * 4.4;
        camera.position.set(camX, playerPos.y + 1.85, camZ);
        camera.lookAt(playerPos.x - 0.6, playerPos.y + 1.25, playerPos.z);

        world.updateEnvironment(timeOfDay, playerPos, p.settings.weatherMode, elapsed, dt);
      } else {
        // Active Playable Open-World RPG Mode
        const charDef = getCharacterById(p.characterId);
        if (skillCooldown > 0) skillCooldown = Math.max(0, skillCooldown - dt);
        if (comboResetTimer > 0) {
          comboResetTimer -= dt;
          if (comboResetTimer <= 0) comboStep = 0;
        }
        if (animTimer > 0) animTimer -= dt;

        // Movement input (Keyboard + Virtual Mobile Joystick)
        let moveForward = 0;
        let moveRight = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;

        if (joystickRef.current.active) {
          moveRight += joystickRef.current.dx;
          moveForward -= joystickRef.current.dy;
        }

        const inputLen = Math.hypot(moveForward, moveRight);
        const isSprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && inputLen > 0.1 && stamina > 2;

        if (inputLen > 0.05 && p.playerHp > 0 && animTimer <= 0.12) {
          const nf = moveForward / Math.max(1, inputLen);
          const nr = moveRight / Math.max(1, inputLen);
          const camForwardX = -Math.sin(camYaw);
          const camForwardZ = -Math.cos(camYaw);
          const camRightX = Math.cos(camYaw);
          const camRightZ = -Math.sin(camYaw);

          const wx = camForwardX * nf + camRightX * nr;
          const wz = camForwardZ * nf + camRightZ * nr;
          const speed = charDef.speed * (isSprinting ? 1.48 : 1.0);

          playerPos.x += wx * speed * dt;
          playerPos.z += wz * speed * dt;

          // Keep within playable open world natural rim
          const distFromOrigin = Math.hypot(playerPos.x, playerPos.z);
          if (distFromOrigin > WORLD_PLAYABLE_RADIUS) {
            const scale = WORLD_PLAYABLE_RADIUS / distFromOrigin;
            playerPos.x *= scale;
            playerPos.z *= scale;
          }

          const targetRot = Math.atan2(wx, wz);
          // Shortest angle interpolation
          let diff = targetRot - playerRotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerRotY += diff * Math.min(1, dt * 12);

          if (isSprinting) {
            stamina = Math.max(0, stamina - 16 * dt);
          }

          if (isGrounded && animTimer <= 0) {
            animState = isSprinting ? 'run' : 'walk';
            footstepTimer -= dt;
            if (footstepTimer <= 0) {
              audioEngine.playFootstep();
              footstepTimer = isSprinting ? 0.26 : 0.42;
            }
          }
        } else {
          stamina = Math.min(100, stamina + 18 * dt);
          if (isGrounded && animTimer <= 0) {
            animState = 'idle';
          }
        }

        // Gravity & Grounding
        const groundY = groundHeightAt(playerPos.x, playerPos.z);
        if (!isGrounded || playerPos.y > groundY + 0.05) {
          playerVelY -= 26 * dt;
          playerPos.y += playerVelY * dt;
          if (playerPos.y <= groundY) {
            playerPos.y = groundY;
            playerVelY = 0;
            isGrounded = true;
          } else {
            isGrounded = false;
            if (animTimer <= 0) animState = 'jump';
          }
        } else {
          playerPos.y = groundY;
          playerVelY = 0;
          isGrounded = true;
        }

        playerRig.root.position.copy(playerPos);
        playerRig.root.rotation.y = playerRotY;
        animateCharacterRig(playerRig, animState, elapsed, dt);

        // Smooth Third-Person Chase Camera
        const targetFov = isSprinting ? 62 : animState === 'ultimate' ? 66 : 55;
        currentFov = THREE.MathUtils.damp(currentFov, targetFov, 7, dt);
        camera.fov = currentFov;
        camera.updateProjectionMatrix();

        const lookTargetX = playerPos.x;
        const lookTargetY = playerPos.y + 1.45;
        const lookTargetZ = playerPos.z;
        const desiredCamX = lookTargetX + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
        const desiredCamY = Math.max(
          groundHeightAt(desiredCamX, lookTargetZ) + 0.9,
          lookTargetY + Math.sin(camPitch) * camDist
        );
        const desiredCamZ = lookTargetZ + Math.cos(camYaw) * Math.cos(camPitch) * camDist;

        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamX, 11, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamY, 11, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamZ, 11, dt);
        camera.lookAt(lookTargetX, lookTargetY, lookTargetZ);

        // Region & Audio Context Update
        const currentReg = getRegionAt(playerPos.x, playerPos.z);
        if (currentReg !== lastRegion) {
          lastRegion = currentReg;
          p.onRegionChange(currentReg);
        }

        // Update Solo or Multiplayer Enemies
        let activeEnemies: EnemySnapshot[];
        if (p.mode === 'solo') {
          soloSim.step(
            dt,
            playerPos.x,
            playerPos.z,
            p.playerHp,
            animState === 'dodge',
            (dmg) => {
              pushDamageNumber(dmg);
              p.onPlayerDamaged(dmg.amount);
            }
          );
          emitSoloComboIfChanged();
          activeEnemies = soloSim.getEnemies();
        } else {
          activeEnemies = p.remoteEnemies;
          // 20Hz state sync to WebSocket server
          syncTimer += dt;
          if (syncTimer >= 0.05) {
            syncTimer = 0;
            multiplayerClient.sendPlayerState({
              x: playerPos.x,
              y: playerPos.y,
              z: playerPos.z,
              rotY: playerRotY,
              animState,
              hp: p.playerHp,
              maxHp: p.playerMaxHp,
              level: p.playerLevel,
              characterId: p.characterId,
            });
          }
        }

        // Render Enemies & Detect Nearby World Boss
        let nearestBoss: EnemySnapshot | null = null;
        let nearestBossDist = 34;
        const seenEnemyIds = new Set<string>();
        for (const e of activeEnemies) {
          seenEnemyIds.add(e.id);
          let vis = enemyVisuals.get(e.id);
          if (!vis) {
            vis = buildEnemyVisual(e);
            scene.add(vis.root);
            enemyVisuals.set(e.id, vis);
          }
          updateEnemyVisual(vis, e, camera.position, elapsed, dt);

          if (e.isBoss && e.state !== 'dead') {
            const bd = Math.hypot(e.x - playerPos.x, e.z - playerPos.z);
            if (bd < nearestBossDist) {
              nearestBossDist = bd;
              nearestBoss = e;
            }
          }
        }
        p.onActiveBossChange(nearestBoss);
        audioEngine.setContext(currentReg, Boolean(nearestBoss));

        // Render Remote Multiplayer Party Members
        const activeRemoteIds = new Set<string>();
        if (p.mode === 'multiplayer') {
          for (const rp of p.remotePlayers) {
            if (rp.id === multiplayerClient.playerId) continue;
            activeRemoteIds.add(rp.id);
            let rRig = remoteRigs.get(rp.id);
            if (!rRig || rRig.characterId !== rp.characterId) {
              if (rRig) scene.remove(rRig.root);
              rRig = buildAnimeCharacterRig(getCharacterById(rp.characterId));
              scene.add(rRig.root);
              remoteRigs.set(rp.id, rRig);
            }
            _vec3.set(rp.x, rp.y, rp.z);
            rRig.root.position.lerp(_vec3, Math.min(1, dt * 14));
            rRig.root.rotation.y = rp.rotY;
            animateCharacterRig(rRig, rp.animState, elapsed, dt);
          }
        }
        for (const [id, rig] of remoteRigs.entries()) {
          if (!activeRemoteIds.has(id)) {
            scene.remove(rig.root);
            remoteRigs.delete(id);
          }
        }

        // Update Treasure Chest Visuals & Interaction Prompt
        let foundPrompt: { label: string; kind: 'npc' | 'chest'; id: string } | null = null;
        for (const npc of NPCS) {
          if (Math.hypot(npc.x - playerPos.x, npc.z - playerPos.z) < 4.5) {
            foundPrompt = { label: `Talk to ${npc.name}`, kind: 'npc', id: npc.id };
            break;
          }
        }
        for (const ch of TREASURE_CHESTS) {
          const isOpen = p.openedChests.includes(ch.id);
          const meshRef = world.chestMeshes.get(ch.id);
          if (meshRef) {
            meshRef.glow.visible = !isOpen;
            meshRef.glow.rotation.y = elapsed * 2;
            meshRef.lid.rotation.x = isOpen ? -1.1 : 0;
          }
          if (!isOpen && !foundPrompt && Math.hypot(ch.x - playerPos.x, ch.z - playerPos.z) < 4.0) {
            foundPrompt = { label: `Open ${ch.tier} Chest`, kind: 'chest', id: ch.id };
          }
        }
        setInteractPrompt(foundPrompt);

        p.onVitalsUpdate(stamina, ultEnergy, skillCooldown);
        world.updateEnvironment(timeOfDay, playerPos, p.settings.weatherMode, elapsed, dt);
      }

      // Update VFX bursts
      for (let i = activeVfx.length - 1; i >= 0; i--) {
        const v = activeVfx[i];
        v.life -= dt;
        const progress = 1 - Math.max(0, v.life) / v.maxLife;
        const s = 1 + progress * v.expandSpeed;
        v.mesh.scale.set(s, 1 + progress * 0.4, s);
        v.mesh.position.y += v.riseSpeed * dt;
        (v.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - progress);
        if (v.life <= 0) {
          world.vfxGroup.remove(v.mesh);
          v.mesh.geometry.dispose();
          (v.mesh.material as THREE.Material).dispose();
          activeVfx.splice(i, 1);
        }
      }

      // Project floating 3D damage numbers onto 2D screen
      if (damageQueue.length > 0) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const projected: FloatingDmg[] = [];
        for (let i = damageQueue.length - 1; i >= 0; i--) {
          const d = damageQueue[i];
          d.ttl -= dt;
          if (d.ttl <= 0) {
            damageQueue.splice(i, 1);
            continue;
          }
          _proj.set(d.x, d.y + (0.95 - d.ttl) * 1.4, d.z).project(camera);
          if (_proj.z < 1) {
            projected.push({
              id: d.id,
              amount: d.amount,
              elementColor: d.isEnemy ? ELEMENT_COLORS[d.element].hex : '#EF4444',
              isCrit: d.isCrit,
              isEnemy: d.isEnemy,
              screenX: (_proj.x * 0.5 + 0.5) * w,
              screenY: (-_proj.y * 0.5 + 0.5) * h,
            });
          }
        }
        setFloatingDamages(projected);
      } else {
        setFloatingDamages((prev) => (prev.length > 0 ? [] : prev));
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const showMobileControls =
    mode !== 'menu' &&
    (settings.mobileControls === 'on' ||
      (settings.mobileControls === 'auto' &&
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || window.innerWidth < 900)));

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#090d16] text-slate-200 p-6">
          <div className="max-w-md text-center space-y-2 border border-amber-500/30 bg-[#111827] p-6 rounded-xl">
            <h2 className="font-display text-xl text-amber-300">3D Graphics Context Unavailable</h2>
            <p className="text-sm text-slate-300">
              WebGL hardware acceleration could not initialize in this browser frame.
            </p>
          </div>
        </div>
      )}

      {/* Floating 3D-Projected Damage Numbers */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {floatingDamages.map((d) => (
          <div
            key={d.id}
            style={{
              left: `${d.screenX}px`,
              top: `${d.screenY}px`,
              color: d.elementColor,
              textShadow: '0 2px 8px rgba(0,0,0,0.9)',
            }}
            className={`absolute -translate-x-1/2 font-mono-num font-bold tracking-tight ${
              d.isCrit ? 'text-2xl' : 'text-lg'
            }`}
          >
            {d.isEnemy ? (d.isCrit ? `${d.amount}!` : d.amount) : `-${d.amount}`}
          </div>
        ))}
      </div>

      {/* Interact Prompt */}
      {mode !== 'menu' && interactPrompt && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 z-20">
          <button
            onClick={() => actionTriggerRef.current?.triggerInteract()}
            className="flex items-center gap-2.5 px-4 py-2 rounded-lg bg-[#0c111d]/90 border border-amber-400/50 text-slate-100 text-sm font-medium shadow-lg hover:border-amber-300 transition-colors cursor-pointer"
          >
            <span className="px-1.5 py-0.5 text-xs font-mono-num bg-amber-400/20 text-amber-300 rounded border border-amber-400/40">
              F
            </span>
            <span>{interactPrompt.label}</span>
          </button>
        </div>
      )}

      {/* Desktop Compact Action Bar (bottom-right) */}
      {mode !== 'menu' && !showMobileControls && (
        <div className="absolute bottom-5 right-5 z-20 flex items-center gap-2">
          <button
            onClick={() => actionTriggerRef.current?.triggerAttack('light')}
            className="px-3.5 py-2 rounded-lg bg-[#0d121f]/90 border border-slate-700/80 hover:border-amber-400/60 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
            title="Light Attack (J)"
          >
            Attack <span className="text-amber-300 font-mono-num ml-1">[J]</span>
          </button>
          <button
            onClick={() => actionTriggerRef.current?.triggerAttack('heavy')}
            className="px-3.5 py-2 rounded-lg bg-[#0d121f]/90 border border-slate-700/80 hover:border-amber-400/60 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
            title="Heavy Attack (K / Right-Click)"
          >
            Heavy <span className="text-amber-300 font-mono-num ml-1">[K]</span>
          </button>
          <button
            onClick={() => actionTriggerRef.current?.triggerAttack('skill')}
            className="px-3.5 py-2 rounded-lg bg-[#0d121f]/90 border border-sky-500/50 hover:border-sky-300 text-xs font-medium text-sky-200 transition-colors cursor-pointer"
            title="Elemental Skill (E)"
          >
            Skill <span className="text-sky-300 font-mono-num ml-1">[E]</span>
          </button>
          <button
            onClick={() => actionTriggerRef.current?.triggerAttack('ultimate')}
            className="px-3.5 py-2 rounded-lg bg-[#0d121f]/90 border border-amber-500/60 hover:border-amber-300 text-xs font-medium text-amber-200 transition-colors cursor-pointer"
            title="Ultimate Burst (Q)"
          >
            Ultimate <span className="text-amber-300 font-mono-num ml-1">[Q]</span>
          </button>
          <button
            onClick={() => actionTriggerRef.current?.triggerAttack('dodge')}
            className="px-3 py-2 rounded-lg bg-[#0d121f]/90 border border-slate-700/80 hover:border-emerald-400/60 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            title="Dodge / Sprint (Shift)"
          >
            Dash <span className="text-slate-400 font-mono-num ml-1">[Shift]</span>
          </button>
        </div>
      )}

      {/* Mobile Touch Controls: Virtual Left Joystick + Action Pad */}
      {showMobileControls && (
        <>
          <div
            className="absolute bottom-7 left-7 z-30 w-32 h-32 rounded-full border-2 border-white/25 bg-[#0c111d]/60 flex items-center justify-center touch-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              joystickRef.current.active = true;
              joystickRef.current.id = e.pointerId;
            }}
            onPointerMove={(e) => {
              if (!joystickRef.current.active || joystickRef.current.id !== e.pointerId) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const cx = rect.left + rect.width / 2;
              const cy = rect.top + rect.height / 2;
              const maxR = rect.width * 0.4;
              let dx = e.clientX - cx;
              let dy = e.clientY - cy;
              const len = Math.hypot(dx, dy);
              if (len > maxR) {
                dx = (dx / len) * maxR;
                dy = (dy / len) * maxR;
              }
              joystickRef.current.dx = dx / maxR;
              joystickRef.current.dy = dy / maxR;
              setJoyVisual({ x: dx, y: dy, active: true });
            }}
            onPointerUp={() => {
              joystickRef.current = { active: false, dx: 0, dy: 0, id: null };
              setJoyVisual({ x: 0, y: 0, active: false });
            }}
            onPointerCancel={() => {
              joystickRef.current = { active: false, dx: 0, dy: 0, id: null };
              setJoyVisual({ x: 0, y: 0, active: false });
            }}
          >
            <div
              style={{ transform: `translate(${joyVisual.x}px, ${joyVisual.y}px)` }}
              className="w-12 h-12 rounded-full bg-amber-300/80 border border-white/60 shadow-lg"
            />
          </div>

          <div className="absolute bottom-6 right-6 z-30 grid grid-cols-3 gap-2.5">
            <button
              onClick={() => actionTriggerRef.current?.triggerAttack('dodge')}
              className="w-14 h-14 rounded-full bg-[#0d121f]/85 border border-slate-500/60 text-xs font-semibold text-slate-200 active:scale-95"
            >
              Dash
            </button>
            <button
              onClick={() => actionTriggerRef.current?.triggerAttack('skill')}
              className="w-14 h-14 rounded-full bg-[#0d121f]/85 border border-sky-400/70 text-xs font-semibold text-sky-200 active:scale-95"
            >
              Skill
            </button>
            <button
              onClick={() => actionTriggerRef.current?.triggerAttack('ultimate')}
              className="w-14 h-14 rounded-full bg-[#0d121f]/85 border border-amber-400/80 text-xs font-semibold text-amber-200 active:scale-95"
            >
              Ult
            </button>
            <button
              onClick={() => actionTriggerRef.current?.triggerAttack('jump')}
              className="w-14 h-14 rounded-full bg-[#0d121f]/85 border border-slate-500/60 text-xs font-semibold text-slate-200 active:scale-95"
            >
              Jump
            </button>
            <button
              onClick={() => actionTriggerRef.current?.triggerAttack('heavy')}
              className="w-14 h-14 rounded-full bg-[#0d121f]/85 border border-rose-400/70 text-xs font-semibold text-rose-200 active:scale-95"
            >
              Heavy
            </button>
            <button
              onClick={() => actionTriggerRef.current?.triggerAttack('light')}
              className="w-16 h-16 rounded-full bg-amber-500/90 border-2 border-amber-200 text-xs font-bold text-slate-950 active:scale-95"
            >
              Attack
            </button>
          </div>
        </>
      )}
    </div>
  );
};
