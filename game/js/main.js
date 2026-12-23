// main.js — Ember Coast GP race simulation.
// 8 racers (you + 7 AI), 3 laps, item boxes, drift boost, boost pads,
// position/lap/timer HUD, minimap, results screen. Arcade physics runs on
// track coordinates (distance-along-circuit + lateral offset) so laps,
// positions and the finish are always exact.
import * as THREE from 'three';
import { buildWorld, TRACK_HALF_WIDTH } from './track.js';
import { createKart } from './kartFactory.js';
import { ITEMS, randomItem, createItemBox, createCoconutHazard, createChiliProjectile } from './items.js';
import { SoundEngine } from './audio.js';
import { createInput } from './input.js';
import { showHud, showMessage, setCountdown, updateHud, drawMinimap, formatTime } from './hud.js';

const TOTAL_LAPS = 3;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');            // cover | grid | action | finish (screenshot staging)
const AUTOPILOT = params.get('auto') === '1';
const TIME_SCALE = Math.min(20, Math.max(1, parseFloat(params.get('ts') || '1')));

/* ---------- renderer / scene ---------- */
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const track = buildWorld(scene);
const L = track.length;
const sound = new SoundEngine();

/* ---------- racers ---------- */
const ROSTER = [
  { name: 'YOU',   body: 0xff5a3c, accent: 0x12b5a5, helmet: 0xfff7ea },
  { name: 'KAI',   body: 0x2e7fe8, accent: 0xffd23f, helmet: 0x2e7fe8 },
  { name: 'MIRA',  body: 0xff7ac2, accent: 0x7a2ea0, helmet: 0xfff7ea },
  { name: 'JUNO',  body: 0x37c978, accent: 0x14532d, helmet: 0xffd23f },
  { name: 'SABLE', body: 0x3a2a5e, accent: 0xff5a4e, helmet: 0x1c1428 },
  { name: 'ROKO',  body: 0xffb52e, accent: 0xb33a1e, helmet: 0xff5a3c },
  { name: 'TESS',  body: 0x19d3da, accent: 0x1a4a7a, helmet: 0xfff7ea },
  { name: 'ORIN',  body: 0xf2ead8, accent: 0x8a5a34, helmet: 0x37c978 },
];

function makeRacer(def, index) {
  const visual = createKart(def.body, def.accent, def.helmet);
  scene.add(visual.group);
  return {
    ...def, index, isPlayer: index === 0, visual,
    cssColor: `#${def.body.toString(16).padStart(6, '0')}`,
    total: 0, lat: 0, speed: 0, steerVis: 0,
    item: null, itemDelay: 0, boostTime: 0, shieldTime: 0, spinTime: 0,
    driftCharge: 0, drifting: false, finished: false, finishTime: null,
    skill: 36.8 + Math.random() * 2.6, phase: Math.random() * Math.PI * 2,
    worldPos: new THREE.Vector3(), lap: 1,
  };
}
const racers = ROSTER.map(makeRacer);
const player = racers[0];

/* ---------- item boxes / hazards / projectiles ---------- */
const itemBoxes = [];
for (const frac of [0.07, 0.24, 0.38, 0.55, 0.71, 0.85]) {
  for (const lat of [-4.2, 0, 4.2]) {
    const mesh = createItemBox();
    scene.add(mesh);
    itemBoxes.push({ s: frac * L, lat, mesh, active: true, respawn: 0 });
  }
}
const hazards = [];      // dropped coconut husks { total, lat, mesh, owner, arm }
const projectiles = [];  // seeker chilis { total, lat, mesh, owner, life }

/* ---------- particles (one pooled Points cloud) ---------- */
const P_MAX = 900;
const pPos = new Float32Array(P_MAX * 3);
const pCol = new Float32Array(P_MAX * 3);
const pVel = new Float32Array(P_MAX * 3);
const pLife = new Float32Array(P_MAX);
let pCursor = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const softDot = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.85, map: softDot, vertexColors: true, transparent: true,
  opacity: 0.9, depthWrite: false, sizeAttenuation: true }));
points.frustumCulled = false;
scene.add(points);

function spawnParticles(origin, count, color, spread = 3, up = 3, life = 0.7) {
  const col = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    const k = pCursor; pCursor = (pCursor + 1) % P_MAX;
    pPos.set([origin.x, origin.y, origin.z], k * 3);
    pVel.set([(Math.random() - 0.5) * spread, Math.random() * up, (Math.random() - 0.5) * spread], k * 3);
    const jitter = 0.75 + Math.random() * 0.45;
    pCol.set([col.r * jitter, col.g * jitter, col.b * jitter], k * 3);
    pLife[k] = life * (0.6 + Math.random() * 0.7);
  }
}
function updateParticles(dt) {
  for (let k = 0; k < P_MAX; k++) {
    if (pLife[k] <= 0) { pPos[k * 3 + 1] = -50; continue; }
    pLife[k] -= dt;
    pVel[k * 3 + 1] -= 5.5 * dt;
    pPos[k * 3] += pVel[k * 3] * dt;
    pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt;
    pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
    if (pPos[k * 3 + 1] < 0.15) pPos[k * 3 + 1] = 0.15;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

/* ---------- race state ---------- */
let state = 'title'; // title | countdown | racing | paused | finished
let countdownT = 0, raceTime = 0, lapStartTime = 0, bestLap = null;
let playerLap = 1, finishTimer = -1, frozen = false, elapsed = 0;
const wrapDist = (a, b) => { // signed shortest distance a-b along the loop
  let d = (a - b) % L;
  if (d > L / 2) d -= L; if (d < -L / 2) d += L;
  return d;
};

function placeOnGrid() {
  const order = [1, 2, 3, 4, 5, 6, 0, 7]; // player starts 7th — work to do
  order.forEach((racerIdx, gridPos) => {
    const r = racers[racerIdx];
    const row = Math.floor(gridPos / 2);
    r.total = -9 - row * 7.5;
    r.lat = gridPos % 2 === 0 ? -3.3 : 3.3;
    r.speed = 0; r.item = null; r.boostTime = 0; r.shieldTime = 0;
    r.spinTime = 0; r.driftCharge = 0; r.finished = false; r.finishTime = null; r.lap = 1;
  });
  for (const h of hazards) scene.remove(h.mesh);
  for (const p of projectiles) scene.remove(p.mesh);
  hazards.length = 0; projectiles.length = 0;
  itemBoxes.forEach((b) => { b.active = true; b.mesh.visible = true; });
  raceTime = 0; lapStartTime = 0; bestLap = null; playerLap = 1; finishTimer = -1;
}

function startCountdown() {
  placeOnGrid();
  state = 'countdown'; countdownT = 3.6;
  document.getElementById('overlay-title').classList.add('hidden');
  document.getElementById('overlay-results').classList.add('hidden');
  document.getElementById('overlay-pause').classList.add('hidden');
  showHud(true);
  syncVisuals(0);
  snapCameraToGrid();
}

function standings() {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
}
const playerPosition = () => standings().indexOf(player) + 1;

function useItem(r) {
  if (!r.item || r.spinTime > 0) return;
  const item = r.item; r.item = null;
  if (item === 'pepper') {
    r.boostTime = Math.max(r.boostTime, 2.2);
    if (r.isPlayer) { sound.boost(); showMessage('🌶️ TURBO PEPPER!'); }
  } else if (item === 'shield') {
    r.shieldTime = 9;
    if (r.isPlayer) { sound.shieldUp(); showMessage('🫧 BUBBLE SHIELD!'); }
  } else if (item === 'coconut') {
    const mesh = createCoconutHazard();
    scene.add(mesh);
    hazards.push({ total: r.total - 4, lat: r.lat, mesh, owner: r, arm: 1.2 });
    if (r.isPlayer) showMessage('🥥 COCONUT DROPPED!');
  } else if (item === 'chili') {
    const mesh = createChiliProjectile();
    scene.add(mesh);
    projectiles.push({ total: r.total + 4, lat: r.lat, mesh, owner: r, life: 5 });
    if (r.isPlayer) { sound.launch(); showMessage('🔥 SEEKER CHILI AWAY!'); }
  }
}

function spinOut(r, cause) {
  if (r.shieldTime > 0) {
    r.shieldTime = 0;
    spawnParticles(r.worldPos.clone().setY(1.4), 26, 0x7ee6ff, 6, 4, 0.6);
    if (r.isPlayer) showMessage('🫧 SHIELD SAVED YOU!');
    return;
  }
  r.spinTime = 1.5;
  spawnParticles(r.worldPos.clone().setY(1.6), 22, 0xffd23f, 5, 5, 0.8);
  if (r.isPlayer) { sound.spinOut(); showMessage(cause === 'coconut' ? '🥥 COCONUT! SPIN OUT!' : '🔥 CHILI HIT! SPIN OUT!'); }
}

/* ---------- input ---------- */
const input = createInput((action) => {
  sound.ensureStarted();
  if (action === 'confirm' && state === 'title') startCountdown();
  if (action === 'confirm' && state === 'finished') startCountdown();
  if (action === 'restart' && state !== 'title') startCountdown();
  if (action === 'item' && state === 'racing') useItem(player);
  if (action === 'mute') showMessage(sound.toggleMute() ? '🔇 MUTED' : '🔊 SOUND ON', 900);
  if (action === 'pause') {
    if (state === 'racing') {
      state = 'paused'; sound.silenceEngine();
      document.getElementById('overlay-pause').classList.remove('hidden');
    } else if (state === 'paused') {
      state = 'racing';
      document.getElementById('overlay-pause').classList.add('hidden');
    }
  }
});
document.getElementById('btn-start').addEventListener('click', () => { sound.ensureStarted(); startCountdown(); });
document.getElementById('btn-again').addEventListener('click', () => { sound.ensureStarted(); startCountdown(); });
document.getElementById('btn-resume').addEventListener('click', () => {
  state = 'racing'; document.getElementById('overlay-pause').classList.add('hidden');
});

/* ---------- per-racer physics ---------- */
function curveSlowdown(s) {
  const a = track.frameAt(s).tan, b = track.frameAt(s + 30).tan;
  const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
  return 1 - Math.min(0.27, angle * 0.48);
}

function updatePlayer(dt) {
  const r = player;
  let gas = input.gas, brake = input.brake;
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (AUTOPILOT) { // test hook: follow the racing line, use items
    gas = true; brake = false;
    const targetLat = Math.sin(r.total * 0.011) * 3.4;
    steer = THREE.MathUtils.clamp((targetLat - r.lat) * 0.35, -1, 1);
    if (r.item && Math.random() < dt * 0.5) useItem(r);
  }
  const offRoad = Math.abs(r.lat) > TRACK_HALF_WIDTH + 0.4;
  let maxSpeed = offRoad ? 19 : 38;
  if (r.boostTime > 0) maxSpeed = 51;
  if (r.spinTime > 0) {
    r.speed = Math.max(0, r.speed - 26 * dt);
  } else if (gas) {
    if (r.speed < maxSpeed) r.speed = Math.min(maxSpeed, r.speed + (r.boostTime > 0 ? 30 : 15.5) * dt);
  } else if (brake) {
    r.speed -= 30 * dt;
  } else {
    r.speed -= 6 * dt;
  }
  if (r.speed > maxSpeed) r.speed = Math.max(maxSpeed, r.speed - 24 * dt);
  r.speed = THREE.MathUtils.clamp(r.speed, 0, 54);

  // steering + drift
  const wasDrifting = r.drifting;
  r.drifting = input.drift && steer !== 0 && r.speed > 17 && r.spinTime <= 0;
  if (r.drifting) {
    r.driftCharge = Math.min(1, r.driftCharge + dt / 1.15);
    if (Math.random() < 0.75) {
      spawnParticles(r.worldPos.clone().setY(0.4), 2, 0xf2ead8, 2.2, 1.6, 0.65);
    }
  } else {
    if (wasDrifting && r.driftCharge > 0.35) {
      r.boostTime = Math.max(r.boostTime, 0.5 + r.driftCharge * 1.5);
      sound.boost(); showMessage('💨 DRIFT BOOST!', 900);
    }
    r.driftCharge = Math.max(0, r.driftCharge - dt * 2.2);
  }
  const latSpeed = steer * (8.5 + r.speed * 0.14) * (r.drifting ? 1.65 : 1);
  if (r.spinTime <= 0) r.lat = THREE.MathUtils.clamp(r.lat + latSpeed * dt, -11.5, 11.5);
  r.steerVis = THREE.MathUtils.lerp(r.steerVis, steer, 1 - Math.exp(-dt * 9));
  if (offRoad && r.speed > 8 && Math.random() < 0.6) {
    spawnParticles(r.worldPos.clone().setY(0.3), 2, 0xd99a55, 3, 2.4, 0.6);
  }
  r.total += r.speed * dt;
}

function updateAI(r, dt) {
  if (r.finished) { r.speed = Math.max(14, r.speed - 8 * dt); r.total += r.speed * dt; return; }
  let target = r.skill * curveSlowdown(r.total);
  const gap = player.total - r.total; // gentle rubber-banding keeps the pack honest
  target += THREE.MathUtils.clamp(gap * 0.008, -3.0, 4.6);
  if (r.boostTime > 0) target = 49;
  if (r.spinTime > 0) target = 0;
  const accel = r.speed < target ? 12.5 : 24;
  r.speed += THREE.MathUtils.clamp(target - r.speed, -accel * dt, accel * dt);
  // racing line + hazard dodge
  let targetLat = Math.sin(r.total * 0.0105 + r.phase) * 3.7;
  for (const h of hazards) {
    const ahead = wrapDist(h.total, r.total);
    if (ahead > 4 && ahead < 20 && Math.abs(h.lat - r.lat) < 2.4) {
      targetLat = h.lat + (r.lat >= h.lat ? 4.2 : -4.2);
    }
  }
  r.lat += THREE.MathUtils.clamp(targetLat - r.lat, -6.2 * dt, 6.2 * dt);
  r.lat = THREE.MathUtils.clamp(r.lat, -6.6, 6.6);
  r.steerVis = THREE.MathUtils.lerp(r.steerVis,
    THREE.MathUtils.clamp((targetLat - r.lat) * 0.22, -1, 1), 1 - Math.exp(-dt * 5));
  r.total += r.speed * dt;
  // AI item use
  if (r.item) {
    r.itemDelay -= dt;
    if (r.itemDelay <= 0) useItem(r);
  }
}

function checkPickupsAndHazards() {
  for (const r of racers) {
    if (r.finished) continue;
    if (!r.item) {
      for (const box of itemBoxes) {
        if (!box.active) continue;
        if (Math.abs(wrapDist(r.total, box.s)) < 2.7 && Math.abs(r.lat - box.lat) < 2.1) {
          box.active = false; box.respawn = 6; box.mesh.visible = false;
          r.item = randomItem();
          r.itemDelay = 1.2 + Math.random() * 3.2;
          spawnParticles(r.worldPos.clone().setY(1.5), 18, 0xffd23f, 5, 5, 0.55);
          if (r.isPlayer) { sound.pickup(); showMessage(`${ITEMS[r.item].icon} ${ITEMS[r.item].name}!`, 1100); }
          break;
        }
      }
    }
    for (const pad of track.boostPads) {
      if (Math.abs(wrapDist(r.total, pad.s)) < 2.6 && Math.abs(r.lat - pad.lat) < 2.6 && r.boostTime <= 0.15) {
        r.boostTime = 1.05;
        if (r.isPlayer) { sound.boost(); showMessage('⚡ BOOST PAD!', 800); }
      }
    }
  }
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.arm -= 1 / 60;
    if (h.arm > 0) continue;
    for (const r of racers) {
      if (r === h.owner && h.arm > -2.5) continue;
      if (Math.abs(wrapDist(r.total, h.total)) < 2.3 && Math.abs(r.lat - h.lat) < 1.8 && r.spinTime <= 0) {
        spinOut(r, 'coconut');
        scene.remove(h.mesh); hazards.splice(i, 1);
        break;
      }
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    // home toward the nearest racer ahead of the owner
    let target = null, bestGap = 110;
    for (const r of racers) {
      if (r === p.owner || r.finished) continue;
      const gap = r.total - p.total;
      if (gap > -2 && gap < bestGap) { bestGap = gap; target = r; }
    }
    if (target) p.lat += THREE.MathUtils.clamp(target.lat - p.lat, -9 * dt, 9 * dt);
    p.total += 63 * dt;
    if (Math.random() < 0.9) {
      spawnParticles(track.pointAt(p.total - 2, p.lat, 1.1), 2, 0xff7a2e, 1.4, 1.2, 0.4);
    }
    let dead = p.life <= 0;
    if (target && Math.abs(target.total - p.total) < 2.8 && Math.abs(target.lat - p.lat) < 1.9) {
      if (target.spinTime <= 0) spinOut(target, 'chili');
      dead = true;
    }
    if (dead) { scene.remove(p.mesh); projectiles.splice(i, 1); }
  }
}

function checkKartCollisions() {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const ds = a.total - b.total, dlat = a.lat - b.lat;
      if (Math.abs(ds) < 3.6 && Math.abs(dlat) < 1.95) {
        const push = (1.95 - Math.abs(dlat)) * 0.5 * Math.sign(dlat || 1);
        a.lat += push; b.lat -= push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = THREE.MathUtils.lerp(a.speed, avg, 0.25);
        b.speed = THREE.MathUtils.lerp(b.speed, avg, 0.25);
        if ((a.isPlayer || b.isPlayer) && Math.abs(ds) < 3) sound.bump();
      }
    }
  }
}

function checkLapsAndFinish() {
  for (const r of racers) {
    r.lap = r.total < 0 ? 1 : Math.floor(r.total / L) + 1;
    if (!r.finished && r.total >= TOTAL_LAPS * L) {
      r.finished = true; r.finishTime = raceTime;
      if (r.isPlayer) {
        finishTimer = 1.4;
        sound.fanfare();
        showMessage('🏁 FINISH!', 2200);
      } else if (r.total - player.total < L) {
        showMessage(`${r.name} FINISHED!`, 1300);
      }
    }
  }
  const lapNow = Math.min(TOTAL_LAPS, player.lap);
  if (lapNow > playerLap) {
    const lapTime = raceTime - lapStartTime;
    if (lapStartTime > 0 && (bestLap === null || lapTime < bestLap)) bestLap = lapTime;
    lapStartTime = raceTime;
    playerLap = lapNow;
    sound.lap();
    showMessage(lapNow === TOTAL_LAPS ? '🏁 FINAL LAP!' : `LAP ${lapNow} / ${TOTAL_LAPS}`, 1500);
  }
}

function showResults() {
  state = 'finished';
  sound.silenceEngine();
  const order = standings();
  const pos = order.indexOf(player) + 1;
  const headline = pos === 1 ? '🏆 YOU WIN!' : pos <= 3 ? `🥉 ${pos}${pos === 2 ? 'nd' : 'rd'} PLACE!` : `${pos}th PLACE`;
  document.getElementById('results-headline').textContent = headline;
  document.getElementById('results-time').textContent =
    `Your time ${formatTime(player.finishTime)} · Best lap ${formatTime(bestLap)}`;
  const list = document.getElementById('results-list');
  list.innerHTML = '';
  order.forEach((r, i) => {
    const li = document.createElement('li');
    if (r.isPlayer) li.className = 'me';
    const gap = r.finished
      ? (i === 0 ? formatTime(r.finishTime) : `+${(r.finishTime - order[0].finishTime).toFixed(2)}s`)
      : `${Math.max(0, Math.round(TOTAL_LAPS * L - r.total))}m to go`;
    li.innerHTML = `<span class="rank">${i + 1}${['st', 'nd', 'rd'][i] || 'th'}</span>` +
      `<span class="dot" style="background:${r.cssColor}"></span>` +
      `<span>${r.name}</span><span class="gap">${gap}</span>`;
    list.appendChild(li);
  });
  document.getElementById('overlay-results').classList.remove('hidden');
  // confetti over the player
  const colors = [0xff5a4e, 0xffd23f, 0x19d3da, 0xff7ac2, 0x7ee06a];
  colors.forEach((c) => spawnParticles(player.worldPos.clone().setY(6), 60, c, 11, 7, 1.9));
}

/* ---------- visuals sync + camera ---------- */
function syncVisuals(dt) {
  for (const r of racers) {
    const pos = track.pointAt(r.total, r.lat, 0);
    r.worldPos.copy(pos);
    r.visual.group.position.copy(pos);
    let yaw = track.yawAt(r.total) + r.steerVis * (r.drifting ? 0.62 : 0.34);
    if (r.spinTime > 0) yaw += (1.5 - r.spinTime) * Math.PI * 2.6;
    r.visual.group.rotation.y = yaw;
    r.visual.body.rotation.z = -r.steerVis * 0.09;
    r.visual.body.rotation.x = r.boostTime > 0 ? -0.045 : 0.012;
    r.visual.body.position.y = Math.sin(elapsed * 17 + r.index * 2.1) * 0.022 * Math.min(1, r.speed / 30);
    for (const w of r.visual.wheels) w.rotation.x += (r.speed * dt) / 0.46;
    for (const pivot of r.visual.frontPivots) pivot.rotation.y = r.steerVis * 0.42;
    const boosting = r.boostTime > 0;
    r.visual.flames.forEach((f, i) => {
      f.visible = boosting;
      if (boosting) f.scale.set(1, 0.85 + Math.sin(elapsed * 42 + i * 2.4) * 0.3, 1);
    });
    r.visual.shieldBubble.visible = r.shieldTime > 0;
    if (r.shieldTime > 0) {
      const pulse = 1 + Math.sin(elapsed * 6) * 0.045;
      r.visual.shieldBubble.scale.setScalar(pulse);
    }
  }
  itemBoxes.forEach((box, i) => {
    if (!box.active) return;
    box.mesh.position.copy(track.pointAt(box.s, box.lat, 1.45 + Math.sin(elapsed * 2.6 + i) * 0.22));
    box.mesh.rotation.y = elapsed * 1.9 + i;
    box.mesh.userData.core.rotation.x = elapsed * 3 + i;
  });
  for (const h of hazards) {
    h.mesh.position.copy(track.pointAt(h.total, h.lat, 0.08));
    h.mesh.rotation.y = track.yawAt(h.total);
  }
  for (const p of projectiles) {
    p.mesh.position.copy(track.pointAt(p.total, p.lat, 1.15));
    p.mesh.rotation.y = track.yawAt(p.total);
    p.mesh.userData.tail.scale.set(1, 0.85 + Math.sin(elapsed * 40) * 0.3, 1);
  }
}

const camPos = new THREE.Vector3(0, 14, 40);
const camLook = new THREE.Vector3();
function snapCameraToGrid() {
  camPos.copy(track.pointAt(-42, 13, 11));
  camLook.copy(track.pointAt(-4, 0, 1.5));
}
function updateCamera(dt) {
  if (frozen) { // screenshot staging owns the camera
    camera.position.copy(camPos); camera.lookAt(camLook); return;
  }
  let desired, look;
  if (state === 'title') {
    const a = elapsed * 0.07;
    desired = new THREE.Vector3(Math.sin(a) * 58, 17 + Math.sin(elapsed * 0.3) * 3, Math.cos(a) * 58 - 120);
    look = track.pointAt(-14, 0, 2);
  } else if (state === 'countdown') {
    desired = track.pointAt(-40 + (3.6 - countdownT) * 4.5, 12.5, 10.5);
    look = track.pointAt(-2, 0, 1.6);
  } else if (state === 'finished') {
    const a = elapsed * 0.45;
    desired = player.worldPos.clone().add(new THREE.Vector3(Math.sin(a) * 13, 5.5, Math.cos(a) * 13));
    look = player.worldPos.clone().setY(1.4);
  } else { // chase cam
    desired = track.pointAt(player.total - 13.5, player.lat * 0.7 - 2.6, 6.6);
    look = track.pointAt(player.total + 13, player.lat * 0.92, 1.2);
  }
  const k = frozen ? 1 : 1 - Math.exp(-dt * (state === 'racing' ? 5.2 : 2.4));
  camPos.lerp(desired, k);
  camLook.lerp(look, frozen ? 1 : 1 - Math.exp(-dt * 7));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  const targetFov = player.boostTime > 0 && state === 'racing' ? 71 : 62;
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 4));
  camera.updateProjectionMatrix();
}

/* ---------- screenshot staging (?shot=...) ---------- */
function stageShot(kind) {
  frozen = true;
  document.getElementById('overlay-title').classList.add('hidden');
  showHud(true);
  placeOnGrid();
  if (kind === 'grid') {
    state = 'countdown'; countdownT = 2.4;
    setCountdown('2');
    raceTime = 0;
    racers.forEach((r) => { r.speed = 0; });
    syncVisuals(0);
    camPos.copy(track.pointAt(-57, 19, 16));
    camLook.copy(track.pointAt(-9, 0, 1.4));
  } else if (kind === 'cover' || kind === 'action') {
    state = 'racing';
    const base = (kind === 'cover' ? 0.528 : 0.815) * L + L; // lap 2
    const layout = kind === 'cover'
      ? [[0, -1.6], [15, 2.6], [8, -4.4], [-12, 4.6], [-17, -3.4], [-24, 1.2], [-31, -5.2], [-38, 2.2]]
      : [[0, 1.8], [11, -2.8], [5, -4.9], [-13, 3.6], [19, 3.2], [-20, -1.4], [-27, 5.0], [-34, -0.6]];
    racers.forEach((r, i) => {
      r.total = base + layout[i][0];
      r.lat = layout[i][1];
      r.speed = 36 + (i % 3);
      r.steerVis = i === 0 ? 0.55 : 0.25;
    });
    player.item = kind === 'cover' ? 'chili' : 'pepper';
    player.boostTime = 2; // flames on
    player.drifting = kind === 'action';
    player.driftCharge = kind === 'action' ? 0.82 : 0.45;
    raceTime = kind === 'cover' ? 84.36 : 132.71;
    bestLap = 71.24; playerLap = 2;
    if (kind === 'action') {
      racers[2].spinTime = 0.9; // rival spinning beside the player
      const mesh = createChiliProjectile(); scene.add(mesh);
      projectiles.push({ total: base + 17, lat: -1.2, mesh, owner: player, life: 5 });
      const husk = createCoconutHazard(); scene.add(husk);
      hazards.push({ total: base + 26, lat: 4.6, mesh: husk, owner: racers[1], arm: -1 });
      for (let i = 0; i < 26; i++) {
        spawnParticles(track.pointAt(base - i * 0.55, player.lat + 1.4, 0.45), 2, 0xf2ead8, 2.4, 1.8, 0.9);
      }
      showMessage('💨 DRIFT BOOST!', 60000);
    } else {
      showMessage('', 1);
    }
    syncVisuals(0);
    camPos.copy(track.pointAt(player.total - 13.5, player.lat * 0.7 - 3.4, 6.4));
    camLook.copy(track.pointAt(player.total + 14, player.lat * 0.92, 1.2));
  } else if (kind === 'finish') {
    state = 'racing';
    const base = TOTAL_LAPS * L;
    racers.forEach((r, i) => {
      r.total = base + 26 - i * 13 - (i === 0 ? 0 : 6);
      r.lat = [-1.2, 2.8, -3.6, 1.4, -4.8, 4.4, -0.4, 3.4][i];
      r.speed = 30;
      r.finished = i < 3;
      r.finishTime = i < 3 ? 213.42 + i * 2.37 : null;
    });
    player.total = base + 26;
    raceTime = 213.42; bestLap = 69.85; playerLap = 3;
    syncVisuals(0);
    showResults();
    camPos.copy(track.pointAt(player.total - 21, -11, 8.5));
    camLook.copy(track.pointAt(player.total + 7, 1.5, 1.2));
  }
  updateHud({
    position: playerPosition(), lap: playerLap, totalLaps: TOTAL_LAPS,
    raceTime, bestLap, speedKmh: player.speed * 3.6,
    boostCharge: player.driftCharge, item: player.item,
  });
  drawMinimap(track.minimapPoints, racers);
}

function stepSimulation(dt) {
if (!frozen) {
  if (state === 'countdown') {
    countdownT -= dt;
    const label = countdownT > 2.6 ? '3' : countdownT > 1.6 ? '2' : countdownT > 0.6 ? '1' : countdownT > 0 ? 'GO!' : '';
    if (label !== countdownShown) {
      countdownShown = label; setCountdown(label);
      if (label) sound.countdownBeep(label === 'GO!');
    }
    if (countdownT <= 0) {
      state = 'racing'; raceTime = 0; lapStartTime = 0;
      setTimeout(() => { if (state === 'racing') setCountdown(''); }, 650);
    }
  } else if (state === 'racing' || state === 'finished') {
    if (state === 'racing') raceTime += dt;
    for (const r of racers) {
      r.boostTime = Math.max(0, r.boostTime - dt);
      r.shieldTime = Math.max(0, r.shieldTime - dt);
      r.spinTime = Math.max(0, r.spinTime - dt);
    }
    if (state === 'racing') {
      updatePlayer(dt);
      for (const r of racers) if (!r.isPlayer) updateAI(r, dt);
      checkKartCollisions();
      checkPickupsAndHazards();
      updateProjectiles(dt);
      checkLapsAndFinish();
      if (finishTimer > 0) {
        finishTimer -= dt;
        if (finishTimer <= 0) showResults();
      }
    } else {
      for (const r of racers) { // victory cruise
        r.speed = Math.max(0, r.speed - 9 * dt);
        r.total += r.speed * dt;
      }
      if (Math.random() < 0.25) {
        const colors = [0xff5a4e, 0xffd23f, 0x19d3da, 0xff7ac2];
        spawnParticles(player.worldPos.clone().setY(7), 8,
          colors[Math.floor(Math.random() * colors.length)], 9, 4, 1.6);
      }
    }
    itemBoxes.forEach((box) => {
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) { box.active = true; box.mesh.visible = true; }
      }
    });
    sound.setEngine(player.speed / 51, player.boostTime > 0);
  }
}

}

/* ---------- main loop ---------- */
placeOnGrid();
syncVisuals(0);
if (SHOT) stageShot(SHOT);
else if (AUTOPILOT) startCountdown();

let lastNow = performance.now();
let countdownShown = '';
function frame(now) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(0.05, (now - lastNow) / 1000) * TIME_SCALE;
  let dt = frameDt;
  lastNow = now;
  if (state === 'paused') { renderer.render(scene, camera); return; }
  elapsed += dt;

  const steps = Math.max(1, Math.ceil(dt / 0.033));
  for (let i = 0; i < steps; i++) stepSimulation(frameDt / steps);
  if (frozen && state === 'finished' && Math.random() < 0.5) {
    const colors = [0xff5a4e, 0xffd23f, 0x19d3da, 0xff7ac2, 0x7ee06a];
    spawnParticles(player.worldPos.clone().setY(7), 10,
      colors[Math.floor(Math.random() * colors.length)], 12, 4, 2.2);
  }
  syncVisuals(frozen ? 0 : dt);
  updateParticles(frozen ? 0.016 : dt);
  track.updateAmbient(elapsed, player.worldPos);
  updateCamera(dt);
  if (state !== 'title') {
    updateHud({
      position: playerPosition(), lap: playerLap, totalLaps: TOTAL_LAPS,
      raceTime, bestLap, speedKmh: player.speed * 3.6,
      boostCharge: player.driftCharge, item: player.item,
    });
    drawMinimap(track.minimapPoints, racers);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// Test/debug hook (also handy for screenshot staging verification).
window.__game = {
  get state() { return state; },
  get raceTime() { return raceTime; },
  get playerLap() { return playerLap; },
  get playerPosition() { return playerPosition(); },
  get trackLength() { return L; },
  racers, player, startCountdown, useItem,
  advance(seconds) { // fast-forward the sim without rendering (logic tests)
    for (let t = 0; t < seconds; t += 1 / 60) stepSimulation(1 / 60);
    syncVisuals(0);
  },
};
