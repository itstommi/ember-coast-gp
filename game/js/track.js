// track.js — Ember Coast circuit: spline road, kerbs, volcano island, sunset sky,
// palms, torches, start gantry and boost pads. Pure Three.js, no external assets.
import * as THREE from 'three';

export const TRACK_HALF_WIDTH = 7.5;

// Hand-shaped closed circuit around the volcano: fast sweepers, one hairpin,
// an S-bend on the coast. Points are [x, z] in metres.
const CONTROL_POINTS = [
  [0, -150], [70, -142], [128, -104], [152, -44], [128, 8], [150, 58],
  [118, 112], [58, 138], [-6, 122], [-52, 146], [-112, 118], [-142, 62],
  [-118, 6], [-146, -52], [-116, -112], [-56, -138],
];

function canvasTexture(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function asphaltTexture() {
  return canvasTexture((g, w, h) => {
    g.fillStyle = '#403d4f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${140 + Math.random() * 60},${135 + Math.random() * 55},${150 + Math.random() * 60},${Math.random() * 0.16})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = '#fff7ea'; g.fillRect(6, 0, 7, h); g.fillRect(w - 13, 0, 7, h);
    g.fillStyle = '#ffd23f'; g.fillRect(w / 2 - 4, 18, 8, 92); // centre dash
  });
}

function checkerTexture() {
  return canvasTexture((g, w, h) => {
    const s = w / 8;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 ? '#14101f' : '#fff7ea';
      g.fillRect(x * s, y * (h / 2), s, h / 2);
    }
  }, 256, 64);
}

function bannerTexture() {
  return canvasTexture((g, w, h) => {
    g.fillStyle = '#1a0f2e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
    g.font = 'italic 900 74px "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff7a45'; g.fillText('EMBER COAST GP', w / 2 + 4, h / 2 + 5);
    g.fillStyle = '#fff7ea'; g.fillText('EMBER COAST GP', w / 2, h / 2);
  }, 1024, 160);
}

function glowTexture() {
  return canvasTexture((g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,240,200,1)');
    grad.addColorStop(0.35, 'rgba(255,170,80,0.75)');
    grad.addColorStop(1, 'rgba(255,120,50,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}

export function buildWorld(scene) {
  const curve = new THREE.CatmullRomCurve3(
    CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.55);
  const length = curve.getLength();

  const wrapS = (s) => ((s % length) + length) % length;
  function frameAt(s) {
    const u = wrapS(s) / length;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u); tan.y = 0; tan.normalize();
    const right = new THREE.Vector3(-tan.z, 0, tan.x);
    return { pos, tan, right };
  }
  function pointAt(s, lat = 0, y = 0) {
    const f = frameAt(s);
    return f.pos.clone().addScaledVector(f.right, lat).setY(y);
  }
  const yawAt = (s) => { const t = frameAt(s).tan; return Math.atan2(t.x, t.z); };

  /* ---------- sky, sun, lights, fog ---------- */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(950, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 top = vec3(0.13,0.05,0.32);
          vec3 mid = vec3(0.85,0.32,0.42);
          vec3 low = vec3(1.00,0.62,0.28);
          vec3 col = h > 0.22 ? mix(mid, top, smoothstep(0.22, 0.75, h))
                              : mix(low, mid, smoothstep(-0.06, 0.22, h));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
  scene.add(sky);
  scene.fog = new THREE.Fog(0xe8764f, 260, 880);

  const sunDir = new THREE.Vector3(-0.55, 0.30, -0.78).normalize();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), transparent: true, depthWrite: false, fog: false }));
  sun.position.copy(sunDir).multiplyScalar(860); sun.scale.setScalar(430);
  scene.add(sun);

  const hemi = new THREE.HemisphereLight(0xffc9a3, 0x3a2a5e, 0.95);
  scene.add(hemi);
  const dirLight = new THREE.DirectionalLight(0xffb37a, 2.1);
  dirLight.position.copy(sunDir).multiplyScalar(320);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1536, 1536);
  dirLight.shadow.camera.left = -90; dirLight.shadow.camera.right = 90;
  dirLight.shadow.camera.top = 90; dirLight.shadow.camera.bottom = -90;
  dirLight.shadow.camera.far = 700; dirLight.shadow.bias = -0.0006;
  scene.add(dirLight); scene.add(dirLight.target);

  /* ---------- sea + island ---------- */
  const sea = new THREE.Mesh(new THREE.CircleGeometry(920, 48),
    new THREE.MeshStandardMaterial({ color: 0x146b7d, roughness: 0.35, metalness: 0.1 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -1.6; scene.add(sea);

  const sand = new THREE.Mesh(new THREE.CircleGeometry(315, 56),
    new THREE.MeshStandardMaterial({ color: 0xe9b26b, roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.position.y = -0.35; sand.receiveShadow = true; scene.add(sand);

  const grass = new THREE.Mesh(new THREE.CircleGeometry(252, 56),
    new THREE.MeshStandardMaterial({ color: 0x37995a, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.12; grass.receiveShadow = true; scene.add(grass);

  /* ---------- volcano (centrepiece) ---------- */
  const volcano = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(58, 78, 9),
    new THREE.MeshStandardMaterial({ color: 0x5b3a63, roughness: 1, flatShading: true }));
  cone.position.y = 38; cone.castShadow = true; volcano.add(cone);
  const lava = new THREE.Mesh(new THREE.CircleGeometry(13, 20),
    new THREE.MeshStandardMaterial({ color: 0xff5a1e, emissive: 0xff4400, emissiveIntensity: 1.6 }));
  lava.rotation.x = -Math.PI / 2; lava.position.y = 76.4; volcano.add(lava);
  for (let i = 0; i < 5; i++) { // lava runnels
    const a = (i / 5) * Math.PI * 2 + 0.5;
    const runnel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 46, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xff6a2a, emissive: 0xcc3300, emissiveIntensity: 0.9 }));
    runnel.position.set(Math.sin(a) * 27, 48, Math.cos(a) * 27);
    runnel.rotation.set(Math.cos(a) * 0.62, a, -Math.sin(a) * 0.62);
    volcano.add(runnel);
  }
  const lavaGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), transparent: true, opacity: 0.85, depthWrite: false }));
  lavaGlow.position.y = 84; lavaGlow.scale.setScalar(95); volcano.add(lavaGlow);
  volcano.position.set(-8, 0, -6);
  scene.add(volcano);

  // distant purple hills on the horizon
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x4a2c5e, roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.35;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(120 + (i % 3) * 45, 55 + (i % 4) * 16, 7), hillMat);
    hill.position.set(Math.sin(a) * 640, 12, Math.cos(a) * 640);
    scene.add(hill);
  }

  /* ---------- road ribbon + kerbs ---------- */
  const SAMPLES = 920;
  function ribbon(latInner, latOuter, y, material, uvScale = 0) {
    const pos = [], uv = [], idx = [], col = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const s = (i / SAMPLES) * length;
      const a = pointAt(s, latInner, y), b = pointAt(s, latOuter, y);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      uv.push(0, s / 14, 1, s / 14);
      const stripe = Math.floor(s / 5.6) % 2 === 0;
      const c = stripe ? [0.92, 0.25, 0.18] : [1, 0.97, 0.92];
      col.push(...c, ...c);
      if (i < SAMPLES) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  ribbon(-TRACK_HALF_WIDTH, TRACK_HALF_WIDTH, 0.06,
    new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.92 }));
  const kerbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  ribbon(-TRACK_HALF_WIDTH - 1.7, -TRACK_HALF_WIDTH, 0.09, kerbMat);
  ribbon(TRACK_HALF_WIDTH, TRACK_HALF_WIDTH + 1.7, 0.09, kerbMat);
  // sandy run-off apron under the whole circuit
  ribbon(-TRACK_HALF_WIDTH - 6, TRACK_HALF_WIDTH + 6, 0.0,
    new THREE.MeshStandardMaterial({ color: 0xd99a55, roughness: 1 }));

  /* ---------- start line + gantry ---------- */
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 3.4),
    new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.8 }));
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.copy(pointAt(0, 0, 0.1));
  startLine.rotation.z = -yawAt(0);
  scene.add(startLine);

  const gantry = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2a1a4a, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11, 1.6), pillarMat);
    pillar.position.set(side * (TRACK_HALF_WIDTH + 2.2), 5.5, 0);
    pillar.castShadow = true; gantry.add(pillar);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xff9a1e, emissiveIntensity: 0.9 }));
    orb.position.set(side * (TRACK_HALF_WIDTH + 2.2), 11.8, 0); gantry.add(orb);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry((TRACK_HALF_WIDTH + 2.2) * 2, 3.1, 0.5),
    new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.7 }));
  banner.position.y = 9.6; banner.castShadow = true; gantry.add(banner);
  gantry.position.copy(pointAt(2, 0, 0));
  gantry.rotation.y = yawAt(2);
  scene.add(gantry);

  /* ---------- boost pads ---------- */
  const boostPads = [];
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x19d3da, emissive: 0x0aa5b5, emissiveIntensity: 1.1, roughness: 0.4 });
  for (const frac of [0.16, 0.42, 0.66, 0.88]) {
    const s = frac * length;
    const pad = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const chev = new THREE.Mesh(new THREE.BoxGeometry(4.6 - i * 0.9, 0.12, 1.1), padMat);
      chev.position.z = i * 1.7; pad.add(chev);
    }
    pad.position.copy(pointAt(s, 0, 0.14));
    pad.rotation.y = yawAt(s);
    scene.add(pad);
    boostPads.push({ s, lat: 0 });
  }

  /* ---------- palms, torches, rocks, flags, clouds ---------- */
  const flames = [];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 1 });
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 7.5, 7);
  const frondGeo = new THREE.ConeGeometry(0.85, 5.2, 5);
  const nutGeo = new THREE.SphereGeometry(0.42, 8, 8);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2a9d5c, roughness: 1, flatShading: true });
  function palm(scale = 1) {
    const g = new THREE.Group();
    const lean = (Math.random() - 0.5) * 0.35;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 3.75; trunk.rotation.z = lean; trunk.castShadow = true; g.add(trunk);
    const topX = -Math.sin(lean) * 7.5;
    for (let i = 0; i < 7; i++) {
      const frond = new THREE.Mesh(frondGeo, frondMat);
      const a = (i / 7) * Math.PI * 2;
      frond.position.set(topX + Math.sin(a) * 1.9, 8.1, Math.cos(a) * 1.9);
      frond.rotation.set(Math.cos(a) * 1.35, 0, -Math.sin(a) * 1.35);
      frond.scale.set(0.55, 1, 0.55);
      frond.castShadow = true; g.add(frond);
    }
    for (let i = 0; i < 3; i++) {
      const nut = new THREE.Mesh(nutGeo, trunkMat);
      nut.position.set(topX + (Math.random() - 0.5), 7.5, (Math.random() - 0.5)); g.add(nut);
    }
    g.scale.setScalar(scale);
    return g;
  }
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 42; i++) {
    const s = rand() * length;
    const side = rand() > 0.5 ? 1 : -1;
    const lat = side * (15 + rand() * 26);
    const p = pointAt(s, lat, 0);
    if (Math.hypot(p.x + 8, p.z + 6) < 66) continue; // keep off the volcano
    const tree = palm(0.85 + rand() * 0.7);
    tree.position.copy(p); tree.rotation.y = rand() * Math.PI * 2;
    scene.add(tree);
  }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b5570, roughness: 1, flatShading: true });
  for (let i = 0; i < 28; i++) {
    const s = rand() * length;
    const side = rand() > 0.5 ? 1 : -1;
    const p = pointAt(s, side * (12.5 + rand() * 20), 0);
    if (Math.hypot(p.x + 8, p.z + 6) < 64) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + rand() * 1.9), rockMat);
    rock.position.set(p.x, 0.4, p.z);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.castShadow = true; scene.add(rock);
  }
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 1 });
  for (let i = 0; i < 20; i++) {
    const s = (i / 20) * length + 14;
    const side = i % 2 ? 1 : -1;
    const p = pointAt(s, side * (TRACK_HALF_WIDTH + 3.4), 0);
    const torch = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 3.6, 6), poleMat);
    pole.position.y = 1.8; torch.add(pole);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.5, 8), poleMat);
    bowl.position.y = 3.8; torch.add(bowl);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xff8a1e, emissive: 0xff5500, emissiveIntensity: 2.6 }));
    flame.position.y = 4.75; torch.add(flame); flames.push(flame);
    torch.position.copy(p); scene.add(torch);
  }
  // festival flags along the start straight
  const flagColors = [0xff5a4e, 0xffd23f, 0x19d3da, 0xff7ac2, 0x7ee06a];
  for (let i = 0; i < 10; i++) {
    for (const side of [-1, 1]) {
      const s = -34 + i * 8;
      const p = pointAt(s, side * (TRACK_HALF_WIDTH + 4.6), 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 6), poleMat);
      pole.position.set(p.x, 3.2, p.z); scene.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7),
        new THREE.MeshStandardMaterial({ color: flagColors[(i + (side > 0 ? 2 : 0)) % 5], side: THREE.DoubleSide, roughness: 0.9 }));
      flag.position.set(p.x, 5.85, p.z); flag.rotation.y = yawAt(s) + 0.5; scene.add(flag);
    }
  }
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffb59e, transparent: true, opacity: 0.88, fog: false });
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(7 + rand() * 9, 8, 6), cloudMat);
      puff.position.set(j * 10 - puffs * 5, rand() * 3, (rand() - 0.5) * 8);
      puff.scale.y = 0.42; cloud.add(puff);
    }
    const a = rand() * Math.PI * 2, r = 300 + rand() * 320;
    cloud.position.set(Math.sin(a) * r, 125 + rand() * 65, Math.cos(a) * r);
    scene.add(cloud); clouds.push(cloud);
  }

  // bushes + flower dots so the infield never reads as flat empty green
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x1f7a45, roughness: 1, flatShading: true });
  const flowerColors = [0xff7ac2, 0xffd23f, 0xfff7ea, 0xff5a4e];
  for (let i = 0; i < 84; i++) {
    const s = rand() * length;
    const side = rand() > 0.5 ? 1 : -1;
    const p = pointAt(s, side * (13 + rand() * 34), 0);
    if (Math.hypot(p.x + 8, p.z + 6) < 64) continue;
    if (rand() > 0.45) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + rand() * 1.3, 0), bushMat);
      bush.position.set(p.x, 0.55, p.z); bush.scale.y = 0.72;
      bush.castShadow = true; scene.add(bush);
    } else {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.16 + rand() * 0.13, 7, 6),
        new THREE.MeshStandardMaterial({ color: flowerColors[i % 4], roughness: 0.8 }));
      flower.position.set(p.x, 0.2, p.z); scene.add(flower);
    }
  }

  const minimapPoints = [];
  for (let i = 0; i < 140; i++) {
    const p = curve.getPointAt(i / 140);
    minimapPoints.push([p.x, p.z]);
  }

  function updateAmbient(t, focusPos) {
    flames.forEach((f, i) => {
      const k = 1 + Math.sin(t * 11 + i * 1.7) * 0.16;
      f.scale.set(k, 1 + Math.sin(t * 13 + i) * 0.22, k);
    });
    lavaGlow.material.opacity = 0.72 + Math.sin(t * 2.1) * 0.16;
    clouds.forEach((c, i) => { c.position.x += Math.sin(t * 0.02 + i) * 0.012; });
    // keep the shadow camera glued to the action
    if (focusPos) {
      dirLight.position.copy(focusPos).addScaledVector(sunDir, 320);
      dirLight.target.position.copy(focusPos);
    }
  }

  return { curve, length, frameAt, pointAt, yawAt, wrapS, boostPads, minimapPoints, updateAmbient };
}
