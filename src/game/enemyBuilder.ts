import * as THREE from 'three';
import { ELEMENT_COLORS } from '../data/characters';
import type { EnemySnapshot } from '../types/game';

export interface EnemyVisual {
  root: THREE.Group;
  body: THREE.Group;
  ring: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  hitFlashTimer: number;
  lastHp: number;
}

export function buildEnemyVisual(enemy: EnemySnapshot): EnemyVisual {
  const elem = ELEMENT_COLORS[enemy.element];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const scale = enemy.scale;
  const armorMat = new THREE.MeshStandardMaterial({
    color: enemy.isBoss ? 0x1e293b : 0x334155,
    metalness: 0.65,
    roughness: 0.35,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(elem.hex),
    emissive: new THREE.Color(elem.glow),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95 * scale, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Lower core / legs
  const basePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45 * scale, 0.58 * scale, 0.9 * scale, 8),
    armorMat
  );
  basePedestal.position.y = 0.45 * scale;
  basePedestal.castShadow = true;
  body.add(basePedestal);

  // Chest / Core
  const torso = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.55 * scale, 0),
    armorMat
  );
  torso.position.y = 1.25 * scale;
  torso.castShadow = true;
  body.add(torso);

  const heartCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28 * scale, 0),
    coreMat
  );
  heartCore.position.set(0, 1.28 * scale, 0.42 * scale);
  body.add(heartCore);

  // Head + Horns/Crown
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.44 * scale, 0.4 * scale, 0.44 * scale), armorMat);
  head.position.y = 1.92 * scale;
  head.castShadow = true;
  body.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.09 * scale, 0.06 * scale), coreMat);
  visor.position.set(0, 1.95 * scale, 0.22 * scale);
  body.add(visor);

  if (enemy.isBoss) {
    // Majestic Boss Crown & Floating Pauldrons
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12 * scale, 0.6 * scale, 5), coreMat);
      horn.position.set(side * 0.26 * scale, 2.25 * scale, 0);
      horn.rotation.z = side * -0.4;
      body.add(horn);

      const pauldron = new THREE.Mesh(new THREE.OctahedronGeometry(0.36 * scale), armorMat);
      pauldron.position.set(side * 0.82 * scale, 1.48 * scale, 0);
      body.add(pauldron);
    }
  }

  // Orbiting Elemental Ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.85 * scale, 0.04 * scale, 8, 28),
    coreMat
  );
  ring.position.y = 1.35 * scale;
  ring.rotation.x = Math.PI / 2.6;
  body.add(ring);

  // Floating Overhead HP Bar (hidden for Boss since Boss has top-screen bar)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = 2.45 * scale;
  hpBarGroup.visible = !enemy.isBoss;

  const bgBar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  const fillGeo = new THREE.PlaneGeometry(1.24, 0.09);
  fillGeo.translate(0.62, 0, 0);
  const hpBarFill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(elem.hex), side: THREE.DoubleSide })
  );
  hpBarFill.position.set(-0.62, 0, 0.01);
  hpBarGroup.add(bgBar, hpBarFill);
  root.add(hpBarGroup);

  return {
    root,
    body,
    ring,
    hpBarFill,
    hpBarGroup,
    hitFlashTimer: 0,
    lastHp: enemy.hp,
  };
}

export function updateEnemyVisual(
  vis: EnemyVisual,
  snap: EnemySnapshot,
  cameraPos: THREE.Vector3,
  elapsed: number,
  dt: number
) {
  vis.root.visible = snap.state !== 'dead';
  if (snap.state === 'dead') return;

  vis.root.position.lerp(new THREE.Vector3(snap.x, snap.y, snap.z), Math.min(1, dt * 12));
  vis.root.rotation.y = snap.rotY;

  // Detect hit for crisp flash
  if (snap.hp < vis.lastHp) {
    vis.hitFlashTimer = 0.14;
  }
  vis.lastHp = snap.hp;
  if (vis.hitFlashTimer > 0) {
    vis.hitFlashTimer -= dt;
  }

  // Hover & windup animation
  const hover = Math.sin(elapsed * 3.2 + snap.x) * 0.08;
  vis.body.position.y = hover + (snap.state === 'windup' ? 0.25 : 0);
  vis.ring.rotation.z = elapsed * (snap.state === 'windup' ? 6.0 : 1.8);
  vis.ring.rotation.y = elapsed * 0.9;

  // Billboard HP bar
  if (vis.hpBarGroup.visible) {
    vis.hpBarGroup.lookAt(cameraPos);
    const ratio = Math.max(0.001, snap.hp / snap.maxHp);
    vis.hpBarFill.scale.x = ratio;
  }
}
