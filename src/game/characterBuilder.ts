import * as THREE from 'three';
import type { AnimState, CharacterDef, WeaponType } from '../types/game';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  cape: THREE.Mesh;
  hairFlow: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponPivot: THREE.Group;
  auraRing: THREE.Mesh;
  characterId: string;
}

let cachedToonGradient: THREE.DataTexture | null = null;
function getToonGradient(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  const colors = new Uint8Array([92, 175, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

function createAnimeFaceTexture(eyeColor: string, skinColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rosy anime cheek blush
  const drawBlush = (cx: number, cy: number) => {
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 22);
    grad.addColorStop(0, 'rgba(244, 114, 182, 0.36)');
    grad.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(70, 152);
  drawBlush(186, 152);

  // Expressive anime eyes
  const drawEye = (cx: number) => {
    // Sclera
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, 122, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris gradient
    const irisGrad = ctx.createLinearGradient(cx, 100, cx, 144);
    irisGrad.addColorStop(0, '#0F172A');
    irisGrad.addColorStop(0.55, eyeColor);
    irisGrad.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 124, 15, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(cx, 123, 7, 0, Math.PI * 2);
    ctx.fill();

    // Glossy anime catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 6, 113, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 6, 132, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash curve
    ctx.strokeStyle = '#1E1B2E';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, 124, 24, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Eyebrow
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 18, 90);
    ctx.quadraticCurveTo(cx, 84, cx + 18, 91);
    ctx.stroke();
  };

  drawEye(86);
  drawEye(170);

  // Delicate nose & confident smile
  ctx.fillStyle = 'rgba(180, 100, 90, 0.35)';
  ctx.beginPath();
  ctx.arc(128, 150, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#9F5852';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(128, 166, 10, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadow(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  return shadow;
}

function buildWeaponMesh(weaponType: WeaponType, accentHex: string, glowHex: string): THREE.Group {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.18,
  });
  const guardMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    metalness: 0.78,
    roughness: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(glowHex),
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  if (weaponType === 'Sword' || weaponType === 'Katana') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.26, 8), guardMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.08), guardMat);
    guard.position.y = 0.14;
    const len = weaponType === 'Katana' ? 1.08 : 0.92;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, len, 0.018), bladeMat);
    blade.position.y = 0.15 + len * 0.5;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.02, len * 0.72, 0.024), glowMat);
    rune.position.y = 0.15 + len * 0.45;
    g.add(hilt, guard, blade, rune);
  } else if (weaponType === 'Greatsword') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8), guardMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.12), guardMat);
    guard.position.y = 0.18;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.32, 0.035), bladeMat);
    blade.position.y = 0.88;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.045), glowMat);
    core.position.y = 0.85;
    g.add(hilt, guard, blade, core);
  } else if (weaponType === 'Lance') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 1.75, 10), guardMat);
    shaft.position.y = 0.55;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 6), bladeMat);
    tip.position.y = 1.62;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 16), glowMat);
    ring.position.y = 1.38;
    g.add(shaft, tip, ring);
  } else if (weaponType === 'Hammer') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), guardMat);
    shaft.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.28), bladeMat);
    head.position.y = 1.06;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.31), glowMat);
    band.position.y = 1.06;
    g.add(shaft, head, band);
  } else if (weaponType === 'Bow') {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.028, 8, 20, Math.PI * 1.15),
      guardMat
    );
    arc.rotation.z = -Math.PI * 0.57;
    const tipTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), glowMat);
    tipTop.position.set(0, 0.52, 0);
    const tipBot = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), glowMat);
    tipBot.position.set(0, -0.52, 0);
    g.add(arc, tipTop, tipBot);
  } else if (weaponType === 'Grimoire') {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.07), guardMat);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.05), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    pages.position.x = 0.02;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), glowMat);
    gem.position.z = 0.05;
    g.add(cover, pages, gem);
    g.position.set(0.18, 0.15, 0.28);
  } else {
    // TwinDaggers
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.55, 4), bladeMat);
    blade.position.y = 0.28;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), guardMat);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.35, 0.05), glowMat);
    edge.position.y = 0.22;
    g.add(hilt, blade, edge);
  }

  g.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
    }
  });
  return g;
}

export function buildAnimeCharacterRig(char: CharacterDef): CharacterRig {
  const toonGrad = getToonGradient();
  const root = new THREE.Group();
  root.add(createContactShadow());

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const primaryMat = new THREE.MeshToonMaterial({
    color: new THREE.Color(char.palette.primary),
    gradientMap: toonGrad,
  });
  const secondaryMat = new THREE.MeshToonMaterial({
    color: new THREE.Color(char.palette.secondary),
    gradientMap: toonGrad,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(char.palette.accent),
    metalness: 0.72,
    roughness: 0.24,
  });
  const hairMat = new THREE.MeshToonMaterial({
    color: new THREE.Color(char.palette.hair),
    gradientMap: toonGrad,
  });
  const skinMat = new THREE.MeshToonMaterial({
    color: new THREE.Color(char.palette.skin),
    gradientMap: toonGrad,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(char.palette.glow),
    emissive: new THREE.Color(char.palette.glow),
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });

  // Torso & Pelvis
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  bodyPivot.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.5, 10), primaryMat);
  chest.position.y = 0.25;
  chest.castShadow = true;
  torso.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.48;
  torso.add(collar);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.08, 10), secondaryMat);
  belt.position.y = 0.03;
  torso.add(belt);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), glowMat);
  crest.position.set(0, 0.34, 0.2);
  torso.add(crest);

  // Flowing anime coat/cape
  const capeGeo = new THREE.BoxGeometry(0.46, 0.78, 0.035);
  capeGeo.translate(0, -0.39, 0);
  const cape = new THREE.Mesh(capeGeo, primaryMat);
  cape.position.set(0, 0.45, -0.18);
  cape.rotation.x = 0.14;
  cape.castShadow = true;
  torso.add(cape);

  // Shoulder pauldrons
  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), accentMat);
    pauldron.position.set(side * 0.26, 0.46, 0);
    pauldron.rotation.z = side * -0.3;
    torso.add(pauldron);
  }

  // Head + Anime Face
  const head = new THREE.Group();
  head.position.y = 0.56;
  torso.add(head);

  const faceTex = createAnimeFaceTexture(char.palette.eyes, char.palette.skin);
  const headSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 18, 16),
    new THREE.MeshToonMaterial({ map: faceTex, gradientMap: toonGrad })
  );
  headSphere.rotation.y = -Math.PI / 2;
  headSphere.position.y = 0.19;
  headSphere.castShadow = true;
  head.add(headSphere);

  // Hair Crown & Bangs
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.238, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.position.y = 0.21;
  hairCap.rotation.x = -0.18;
  head.add(hairCap);

  // Side anime hair locks
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 6), hairMat);
    lock.position.set(side * 0.2, 0.12, 0.08);
    lock.rotation.x = Math.PI;
    lock.rotation.z = side * 0.12;
    head.add(lock);
  }

  // Flowing back hair group (animated separately)
  const hairFlow = new THREE.Group();
  hairFlow.position.set(0, 0.24, -0.18);
  head.add(hairFlow);

  if (char.hairStyle === 'long') {
    const backMane = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 8), hairMat);
    backMane.position.set(0, -0.32, -0.05);
    backMane.rotation.x = Math.PI + 0.15;
    hairFlow.add(backMane);
  } else if (char.hairStyle === 'twinTails') {
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.65, 8), hairMat);
      tail.position.set(side * 0.22, -0.24, -0.02);
      tail.rotation.x = Math.PI + 0.12;
      tail.rotation.z = side * -0.22;
      hairFlow.add(tail);
    }
  } else if (char.hairStyle === 'ponytail') {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), accentMat);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.64, 8), hairMat);
    tail.position.set(0, -0.28, -0.06);
    tail.rotation.x = Math.PI + 0.22;
    hairFlow.add(tie, tail);
  } else if (char.hairStyle === 'spiky') {
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 5), hairMat);
      const a = (i / 6) * Math.PI - Math.PI * 0.5;
      spike.position.set(Math.sin(a) * 0.16, 0.06 + (i % 2) * 0.05, -0.04);
      spike.rotation.x = -0.8;
      spike.rotation.z = -a * 0.6;
      hairFlow.add(spike);
    }
  } else {
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.28, 12), hairMat);
    bob.position.set(0, -0.1, 0.05);
    hairFlow.add(bob);
  }

  // Arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.27, 0.44, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.24, 8), primaryMat);
    sleeve.position.y = -0.12;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.24, 8), skinMat);
    forearm.position.y = -0.34;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.08, 8), accentMat);
    cuff.position.y = -0.25;
    arm.add(sleeve, forearm, cuff);
    torso.add(arm);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Weapon attached to right hand (plus offhand dagger for TwinDaggers)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.45, 0.06);
  weaponPivot.rotation.x = Math.PI * 0.48;
  weaponPivot.add(buildWeaponMesh(char.weaponType, char.palette.accent, char.palette.glow));
  rightArm.add(weaponPivot);

  if (char.weaponType === 'TwinDaggers') {
    const offhand = buildWeaponMesh('TwinDaggers', char.palette.accent, char.palette.glow);
    offhand.position.set(0, -0.45, 0.06);
    offhand.rotation.x = Math.PI * 0.48;
    leftArm.add(offhand);
  }

  // Legs
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.11, 0.9, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.42, 8), secondaryMat);
    thigh.position.y = -0.21;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.36, 8), secondaryMat);
    shin.position.y = -0.58;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.2), accentMat);
    boot.position.set(0, -0.82, 0.04);
    thigh.castShadow = true;
    shin.castShadow = true;
    boot.castShadow = true;
    leg.add(thigh, shin, boot);
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Subtle Elemental Aura Ring for Skill / Ultimate / Lobby Showcase
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.85, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(char.palette.glow),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.06;
  root.add(auraRing);

  return {
    root,
    bodyPivot,
    torso,
    head,
    cape,
    hairFlow,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponPivot,
    auraRing,
    characterId: char.id,
  };
}

export function animateCharacterRig(
  rig: CharacterRig,
  animState: AnimState,
  elapsed: number,
  dt: number
) {
  const lerpRate = Math.min(1, dt * 14);
  const lerp = THREE.MathUtils.lerp;

  let bodyY = 0;
  let torsoRotX = 0;
  let torsoRotY = 0;
  let lLegX = 0;
  let rLegX = 0;
  let lArmX = 0;
  let rArmX = 0;
  let rArmZ = -0.14;
  let lArmZ = 0.14;
  let capeX = 0.14;
  let auraOpacity = 0;

  if (animState === 'idle') {
    bodyY = Math.sin(elapsed * 2.4) * 0.02;
    lArmX = Math.sin(elapsed * 2.4) * 0.04;
    rArmX = -Math.sin(elapsed * 2.4) * 0.04;
    capeX = 0.12 + Math.sin(elapsed * 2.0) * 0.04;
  } else if (animState === 'walk' || animState === 'run') {
    const freq = animState === 'run' ? 11.5 : 7.0;
    const amp = animState === 'run' ? 0.78 : 0.45;
    const s = Math.sin(elapsed * freq);
    bodyY = Math.abs(Math.cos(elapsed * freq)) * (animState === 'run' ? 0.09 : 0.04);
    torsoRotX = animState === 'run' ? 0.22 : 0.08;
    lLegX = s * amp;
    rLegX = -s * amp;
    lArmX = -s * amp * 0.75;
    rArmX = s * amp * 0.65;
    capeX = (animState === 'run' ? 0.55 : 0.28) + Math.sin(elapsed * freq * 1.2) * 0.08;
  } else if (animState === 'jump') {
    lLegX = 0.35;
    rLegX = -0.25;
    lArmZ = 0.75;
    rArmZ = -0.75;
    capeX = 0.65;
  } else if (animState === 'dodge') {
    torsoRotX = 0.42;
    bodyY = 0.12;
    lArmX = -0.6;
    rArmX = -0.6;
    capeX = 0.85;
    auraOpacity = 0.55;
  } else if (animState === 'attack1') {
    torsoRotY = -0.55;
    torsoRotX = 0.2;
    rArmX = -1.45;
    rArmZ = -0.75;
    lArmX = 0.35;
    capeX = 0.45;
  } else if (animState === 'attack2') {
    torsoRotY = 0.6;
    torsoRotX = 0.22;
    rArmX = -1.2;
    rArmZ = 0.45;
    lArmX = -0.4;
    capeX = 0.5;
  } else if (animState === 'attack3' || animState === 'heavy') {
    torsoRotX = 0.38;
    rArmX = -1.85;
    rArmZ = -0.25;
    lArmX = -0.9;
    capeX = 0.75;
    auraOpacity = 0.45;
  } else if (animState === 'skill') {
    bodyY = 0.16;
    lArmZ = 1.15;
    rArmZ = -1.15;
    rArmX = -0.95;
    capeX = 0.8;
    auraOpacity = 0.75;
  } else if (animState === 'ultimate') {
    bodyY = 0.45 + Math.sin(elapsed * 12) * 0.06;
    lArmZ = 1.45;
    rArmZ = -1.45;
    rArmX = -1.55;
    capeX = 1.05;
    auraOpacity = 0.95;
  }

  rig.bodyPivot.position.y = lerp(rig.bodyPivot.position.y, bodyY, lerpRate);
  rig.torso.rotation.x = lerp(rig.torso.rotation.x, torsoRotX, lerpRate);
  rig.torso.rotation.y = lerp(rig.torso.rotation.y, torsoRotY, lerpRate);
  rig.leftLeg.rotation.x = lerp(rig.leftLeg.rotation.x, lLegX, lerpRate);
  rig.rightLeg.rotation.x = lerp(rig.rightLeg.rotation.x, rLegX, lerpRate);
  rig.leftArm.rotation.x = lerp(rig.leftArm.rotation.x, lArmX, lerpRate);
  rig.leftArm.rotation.z = lerp(rig.leftArm.rotation.z, lArmZ, lerpRate);
  rig.rightArm.rotation.x = lerp(rig.rightArm.rotation.x, rArmX, lerpRate);
  rig.rightArm.rotation.z = lerp(rig.rightArm.rotation.z, rArmZ, lerpRate);
  rig.cape.rotation.x = lerp(rig.cape.rotation.x, capeX, lerpRate);
  rig.hairFlow.rotation.x = lerp(rig.hairFlow.rotation.x, capeX * 0.65, lerpRate);

  const auraMat = rig.auraRing.material as THREE.MeshBasicMaterial;
  auraMat.opacity = lerp(auraMat.opacity, auraOpacity, lerpRate);
  rig.auraRing.rotation.z = elapsed * 2.5;
}
