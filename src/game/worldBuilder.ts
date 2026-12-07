import * as THREE from 'three';
import {
  groundHeightAt,
  getRegionAt,
  NPCS,
  REGIONS,
  TREASURE_CHESTS,
  WATER_LEVEL,
} from '../data/worldData';
import type { RegionId, WeatherMode } from '../types/game';

export interface WorldHandles {
  terrain: THREE.Mesh;
  water: THREE.Mesh;
  waterUniforms: { uTime: { value: number } };
  skyMat: THREE.ShaderMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  spireRings: THREE.Mesh[];
  spireCrystal: THREE.Mesh;
  npcMarkers: Map<string, THREE.Group>;
  chestMeshes: Map<string, { group: THREE.Group; lid: THREE.Mesh; glow: THREE.Mesh }>;
  weatherPoints: THREE.Points;
  cloudsGroup: THREE.Group;
  starsPoints: THREE.Points;
  vfxGroup: THREE.Group;
  updateEnvironment: (
    timeOfDay: number,
    playerPos: THREE.Vector3,
    weatherMode: WeatherMode,
    elapsed: number,
    dt: number
  ) => void;
}

function createTerrainMesh(): THREE.Mesh {
  const size = 560;
  const segs = 160;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    const reg = getRegionAt(x, z);
    const info = REGIONS[reg];
    const blend = Math.max(0, Math.min(1, (y + 1.5) / 8.0));
    c.set(info.groundPrimary).lerp(new THREE.Color(info.groundSecondary), blend * 0.45);

    // Sandy shorelines near water level
    if (y < WATER_LEVEL + 0.55 && reg !== 'Nocthyr') {
      c.lerp(new THREE.Color('#E6D4A8'), 0.6);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildSanctuaryLandmark(scene: THREE.Scene): {
  spireRings: THREE.Mesh[];
  spireCrystal: THREE.Mesh;
} {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.85 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });

  const baseY = groundHeightAt(0, 0);
  g.position.set(0, baseY, 0);

  // Stepped circular plaza
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(24, 26, 0.6, 32), marbleMat);
  step1.position.y = 0.2;
  step1.receiveShadow = true;
  const trimRing = new THREE.Mesh(new THREE.TorusGeometry(19, 0.18, 8, 48), goldMat);
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = 0.52;
  g.add(step1, trimRing);

  // 6 Kingdom Gateway Pillars around plaza
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const px = Math.cos(angle) * 20;
    const pz = Math.sin(angle) * 20;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 7.5, 10), marbleMat);
    pillar.position.set(px, 3.8, pz);
    pillar.castShadow = true;
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), goldMat);
    cap.position.set(px, 8.1, pz);
    g.add(pillar, cap);
  }

  // Central Celestial Resonance Spire
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 2.2, 8), marbleMat);
  ped.position.y = 1.1;
  ped.castShadow = true;
  g.add(ped);

  const spireCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.85, 0), crystalMat);
  spireCrystal.position.y = 5.4;
  spireCrystal.scale.set(0.8, 1.7, 0.8);
  g.add(spireCrystal);

  const spireRings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2 + i * 0.9, 0.11, 10, 40), goldMat);
    ring.position.y = 5.4;
    ring.rotation.x = i === 0 ? 0.6 : -0.6;
    g.add(ring);
    spireRings.push(ring);
  }

  scene.add(g);
  return { spireRings, spireCrystal };
}

function buildInstancedFloraAndLandmarks(scene: THREE.Scene) {
  // 1. Elarion Spirit Trees & Sakura Blossoms (InstancedMesh for crisp FPS)
  const treeCount = 110;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 4.2, 7);
  trunkGeo.translate(0, 2.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });

  const crownGeo = new THREE.DodecahedronGeometry(2.3, 1);
  crownGeo.translate(0, 4.8, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.72 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < 800) {
    attempts++;
    const angle = (Math.random() - 0.5) * (Math.PI / 2.8); // Elarion sector
    const rad = 38 + Math.random() * 175;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (Math.hypot(x - 135, z) < 24) continue; // keep boss arena clear
    const y = groundHeightAt(x, z);
    if (y < WATER_LEVEL + 0.3) continue;

    const s = 0.75 + Math.random() * 0.7;
    dummy.position.set(x, y - 0.1, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    crowns.setMatrixAt(placed, dummy.matrix);

    // Mix emerald greens with occasional sakura pink spirit trees!
    if (placed % 5 === 0) {
      tint.set('#F9A8D4');
    } else {
      tint.set('#10B981').lerp(new THREE.Color('#6EE7B7'), Math.random() * 0.5);
    }
    crowns.setColorAt(placed, tint);
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  scene.add(trunks, crowns);

  // 2. Frostveil Ice Crystals (InstancedMesh)
  const crystalCount = 64;
  const iceGeo = new THREE.ConeGeometry(1.1, 6.5, 5);
  iceGeo.translate(0, 3.0, 0);
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.25,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const iceMesh = new THREE.InstancedMesh(iceGeo, iceMat, crystalCount);
  iceMesh.castShadow = true;
  for (let i = 0; i < crystalCount; i++) {
    const a = Math.PI / 3 + (Math.random() - 0.5) * 0.85;
    const r = 42 + Math.random() * 170;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    const s = 0.6 + Math.random() * 1.1;
    dummy.position.set(x, y - 0.2, z);
    dummy.rotation.set((Math.random() - 0.5) * 0.3, Math.random() * Math.PI, (Math.random() - 0.5) * 0.3);
    dummy.scale.set(s, s * (0.9 + Math.random() * 0.6), s);
    dummy.updateMatrix();
    iceMesh.setMatrixAt(i, dummy.matrix);
  }
  iceMesh.computeBoundingSphere();
  scene.add(iceMesh);

  // 3. Solmara Sandstone Obelisks
  const obeliskGeo = new THREE.CylinderGeometry(0.45, 1.35, 9.5, 4);
  obeliskGeo.translate(0, 4.75, 0);
  const obeliskMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 });
  const obelisks = new THREE.InstancedMesh(obeliskGeo, obeliskMat, 28);
  obelisks.castShadow = true;
  for (let i = 0; i < 28; i++) {
    const a = (2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.8;
    const r = 45 + Math.random() * 165;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    const s = 0.75 + Math.random() * 0.9;
    dummy.position.set(x, y - 0.2, z);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    obelisks.setMatrixAt(i, dummy.matrix);
  }
  obelisks.computeBoundingSphere();
  scene.add(obelisks);

  // 4. Aetheris Floating Marble Pillars & Sky Rings
  const skyColMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.85 });
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (Math.random() - 0.5) * 0.8;
    const r = 48 + Math.random() * 150;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 8.5, 12), skyColMat);
    col.position.set(x, y + 4.0, z);
    col.castShadow = true;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.12, 8, 24), goldTrimMat);
    halo.position.set(x, y + 9.2, z);
    scene.add(col, halo);
  }

  // 5. Thalassia Coral & Pearl Spires
  const coralMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.35, roughness: 0.35 });
  for (let i = 0; i < 20; i++) {
    const a = -(2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.8;
    const r = 45 + Math.random() * 155;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    const coral = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 4.5, 7), coralMat);
    coral.position.set(x, y + 2.0, z);
    scene.add(coral);
  }

  // 6. Nocthyr Obsidian Monoliths & Amethyst Crystals
  const obsMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.5 });
  const amyMat = new THREE.MeshStandardMaterial({
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 1.2,
    roughness: 0.18,
  });
  for (let i = 0; i < 24; i++) {
    const a = -Math.PI / 3 + (Math.random() - 0.5) * 0.85;
    const r = 45 + Math.random() * 165;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    const mono = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7.5, 1.4), obsMat);
    mono.position.set(x, y + 3.4, z);
    mono.rotation.y = Math.random() * Math.PI;
    mono.castShadow = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65), amyMat);
    gem.position.set(x, y + 7.8, z);
    scene.add(mono, gem);
  }
}

export function createOpenWorld(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  shadowsEnabled: boolean
): WorldHandles {
  // Lighting rig (Warm Key Sun + Cool Sky Hemisphere + Rim)
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.75);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.55);
  sunLight.position.set(60, 95, 50);
  sunLight.castShadow = !isSoftwareGl && shadowsEnabled;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 220;
  const d = 52;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
  rimLight.position.set(-50, 40, -60);
  scene.add(rimLight);

  // Horizon Fog
  scene.fog = new THREE.FogExp2(0xa5c8f0, 0.0042);

  // Sky Dome Shader
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#1E3A8A') },
    uHorizonColor: { value: new THREE.Color('#93C5FD') },
    uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.9 + 0.12, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.65));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 42.0) * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), skyMat);
  scene.add(skyDome);

  // Stars (visible at twilight / night)
  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.46;
    const r = 370;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) + 15;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsPoints = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xfef9c3, size: 1.6, transparent: true, opacity: 0.0 })
  );
  scene.add(starsPoints);

  // Drifting Stylized Clouds
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    transparent: true,
    opacity: 0.88,
  });
  for (let i = 0; i < 18; i++) {
    const puff = new THREE.Group();
    const ang = (i / 18) * Math.PI * 2;
    const rad = 110 + (i % 3) * 65;
    puff.position.set(Math.cos(ang) * rad, 58 + (i % 4) * 9, Math.sin(ang) * rad);
    for (let j = 0; j < 3; j++) {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(6 + j * 2, 1), cloudMat);
      s.position.set((j - 1) * 7, (j % 2) * 1.8, 0);
      s.scale.set(1.5, 0.72, 1.1);
      puff.add(s);
    }
    cloudsGroup.add(puff);
  }
  scene.add(cloudsGroup);

  // Terrain
  const terrain = createTerrainMesh();
  scene.add(terrain);

  // Animated Stylized Ocean & Rivers (onBeforeCompile PBR Water)
  const waterUniforms = { uTime: { value: 0 } };
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.14,
    metalness: 0.32,
    transparent: true,
    opacity: 0.82,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed.z += sin(transformed.x * 0.18 + uTime * 2.1) * 0.16 + cos(transformed.y * 0.22 + uTime * 1.6) * 0.14;
        `
      );
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(540, 540, 64, 64), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_LEVEL;
  scene.add(water);

  // Landmarks & Instanced Flora
  const { spireRings, spireCrystal } = buildSanctuaryLandmark(scene);
  buildInstancedFloraAndLandmarks(scene);

  // NPCs in 3D world
  const npcMarkers = new Map<string, THREE.Group>();
  for (const npc of NPCS) {
    const g = new THREE.Group();
    const y = groundHeightAt(npc.x, npc.z);
    g.position.set(npc.x, y, npc.z);

    const robe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.42, 1.35, 10),
      new THREE.MeshToonMaterial({ color: new THREE.Color(npc.color) })
    );
    robe.position.y = 0.68;
    robe.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshToonMaterial({ color: 0xffe4d6 })
    );
    head.position.y = 1.56;

    const halo = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      new THREE.MeshBasicMaterial({ color: 0xfde68a })
    );
    halo.position.y = 2.25;

    g.add(robe, head, halo);
    scene.add(g);
    npcMarkers.set(npc.id, g);
  }

  // Treasure Chests in 3D world
  const chestMeshes = new Map<string, { group: THREE.Group; lid: THREE.Mesh; glow: THREE.Mesh }>();
  for (const ch of TREASURE_CHESTS) {
    const g = new THREE.Group();
    const y = groundHeightAt(ch.x, ch.z);
    g.position.set(ch.x, y, ch.z);

    const tint = ch.tier === 'Celestial' ? 0xf59e0b : ch.tier === 'Precious' ? 0x38bdf8 : 0x94a3b8;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65 })
    );
    base.position.y = 0.32;
    base.castShadow = true;

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.14, 0.25, 0.84),
      new THREE.MeshStandardMaterial({ color: tint, metalness: 0.8, roughness: 0.25 })
    );
    lid.position.y = 0.72;

    const glow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24),
      new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.85 })
    );
    glow.position.y = 1.35;

    g.add(base, lid, glow);
    scene.add(g);
    chestMeshes.set(ch.id, { group: g, lid, glow });
  }

  // Atmospheric Weather Particles (Petals / Snow / Rain / Fireflies)
  const pCount = 320;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 90;
    pPos[i * 3 + 1] = Math.random() * 28;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.35,
    transparent: true,
    opacity: 0.85,
  });
  const weatherPoints = new THREE.Points(pGeo, pMat);
  scene.add(weatherPoints);

  const vfxGroup = new THREE.Group();
  scene.add(vfxGroup);

  const targetTop = new THREE.Color();
  const targetHor = new THREE.Color();
  const targetFog = new THREE.Color();

  const updateEnvironment = (
    timeOfDay: number,
    playerPos: THREE.Vector3,
    weatherMode: WeatherMode,
    elapsed: number,
    dt: number
  ) => {
    waterUniforms.uTime.value = elapsed;

    // Spire rotation
    spireRings[0].rotation.y = elapsed * 0.6;
    spireRings[1].rotation.z = -elapsed * 0.45;
    spireCrystal.rotation.y = elapsed * 0.9;
    spireCrystal.position.y = 5.4 + Math.sin(elapsed * 2.2) * 0.25;

    // Clouds drift
    cloudsGroup.rotation.y = elapsed * 0.008;

    // Region-adaptive + Day/Night sky blending
    const reg: RegionId = getRegionAt(playerPos.x, playerPos.z);
    const info = REGIONS[reg];

    // timeOfDay in 0..1 (0.25 = sunrise, 0.5 = noon, 0.75 = sunset, 0.0/1.0 = midnight)
    const sunAngle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const dayFactor = Math.max(0, Math.min(1, sunY * 1.6 + 0.35));
    const sunsetFactor = Math.exp(-Math.pow((sunY - 0.05) * 4.5, 2));

    targetTop.set(info.skyTop).lerp(new THREE.Color('#070914'), 1 - dayFactor);
    targetHor.set(info.skyHorizon).lerp(new THREE.Color('#1E1B4B'), 1 - dayFactor);
    targetFog.set(info.fogColor).lerp(new THREE.Color('#13172B'), 1 - dayFactor);

    if (sunsetFactor > 0.05) {
      targetHor.lerp(new THREE.Color('#FB923C'), sunsetFactor * 0.65);
      targetFog.lerp(new THREE.Color('#FDBA74'), sunsetFactor * 0.45);
    }

    skyMat.uniforms.uTopColor.value.lerp(targetTop, Math.min(1, dt * 2.5));
    skyMat.uniforms.uHorizonColor.value.lerp(targetHor, Math.min(1, dt * 2.5));
    skyMat.uniforms.uSunDir.value.set(sunX, Math.max(-0.2, sunY), 0.35).normalize();

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerp(targetFog, Math.min(1, dt * 2.5));
    }

    // Move shadow-casting directional light centered around player
    sunLight.position.set(
      playerPos.x + sunX * 55,
      playerPos.y + Math.max(18, Math.abs(sunY) * 75),
      playerPos.z + 35
    );
    sunLight.target.position.copy(playerPos);
    sunLight.intensity = 0.55 + dayFactor * 1.15;
    sunLight.color.set('#FFF4D6').lerp(new THREE.Color('#FB923C'), sunsetFactor * 0.6);
    hemiLight.intensity = 0.45 + dayFactor * 0.42;

    const starMat = starsPoints.material as THREE.PointsMaterial;
    starMat.opacity = THREE.MathUtils.lerp(starMat.opacity, Math.max(0, 0.85 - dayFactor * 1.1), dt * 2);

    // Update weather particles centered around player
    weatherPoints.position.set(playerPos.x, 0, playerPos.z);
    const activeWeather: WeatherMode =
      weatherMode === 'auto'
        ? reg === 'Frostveil'
          ? 'snow'
          : reg === 'Thalassia'
            ? 'rain'
            : 'petals'
        : weatherMode;

    weatherPoints.visible = activeWeather !== 'clear';
    if (weatherPoints.visible) {
      const wpMat = weatherPoints.material as THREE.PointsMaterial;
      if (activeWeather === 'snow') {
        wpMat.color.set('#E0F2FE');
        wpMat.size = 0.38;
      } else if (activeWeather === 'rain') {
        wpMat.color.set('#93C5FD');
        wpMat.size = 0.24;
      } else {
        wpMat.color.set(reg === 'Elarion' ? '#F9A8D4' : '#FDE68A');
        wpMat.size = 0.34;
      }

      const arr = pGeo.attributes.position.array as Float32Array;
      const fallSpeed = activeWeather === 'rain' ? 18 : activeWeather === 'snow' ? 3.2 : 1.8;
      for (let i = 0; i < pCount; i++) {
        arr[i * 3 + 1] -= fallSpeed * dt;
        arr[i * 3] += Math.sin(elapsed + i) * dt * (activeWeather === 'rain' ? 0.5 : 1.4);
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 26;
          arr[i * 3] = (Math.random() - 0.5) * 90;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 90;
        }
      }
      pGeo.attributes.position.needsUpdate = true;
    }
  };

  return {
    terrain,
    water,
    waterUniforms,
    skyMat,
    sunLight,
    hemiLight,
    rimLight,
    spireRings,
    spireCrystal,
    npcMarkers,
    chestMeshes,
    weatherPoints,
    cloudsGroup,
    starsPoints,
    vfxGroup,
    updateEnvironment,
  };
}
