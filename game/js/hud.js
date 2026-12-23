// hud.js — DOM HUD updates: position, lap, timer, speed, item slot, minimap,
// centre messages and the countdown. Kept separate from the race simulation.
import { ITEMS } from './items.js';

const $ = (id) => document.getElementById(id);
const els = {
  hud: $('hud'), posNum: $('pos-num'), posSuffix: $('pos-suffix'),
  lapNum: $('lap-num'), time: $('hud-time'), best: $('hud-best'),
  speed: $('speed-num'), boostBar: $('boost-bar'),
  itemIcon: $('item-icon'), itemName: $('item-name'),
  message: $('hud-message'), countdown: $('hud-countdown'),
  minimap: $('minimap'),
};
const SUFFIX = { 1: 'st', 2: 'nd', 3: 'rd' };

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function showHud(show) { els.hud.classList.toggle('hidden', !show); }

let messageTimer = null;
export function showMessage(text, holdMs = 1600) {
  els.message.textContent = text;
  els.message.style.opacity = '1';
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { els.message.style.opacity = '0'; }, holdMs);
}
export function setCountdown(text) { els.countdown.textContent = text; }

export function updateHud({ position, lap, totalLaps, raceTime, bestLap, speedKmh, boostCharge, item }) {
  els.posNum.textContent = position;
  els.posSuffix.textContent = SUFFIX[position] || 'th';
  els.lapNum.textContent = Math.min(lap, totalLaps);
  els.time.textContent = formatTime(raceTime);
  els.best.textContent = `BEST ${formatTime(bestLap)}`;
  els.speed.textContent = Math.round(speedKmh);
  els.boostBar.style.width = `${Math.round(boostCharge * 100)}%`;
  if (item) {
    els.itemIcon.textContent = ITEMS[item].icon;
    els.itemName.textContent = ITEMS[item].name;
  } else {
    els.itemIcon.textContent = '?';
    els.itemName.textContent = 'NO ITEM';
  }
}

// Minimap: track outline + one dot per racer (player = big white-ringed dot).
export function drawMinimap(trackPoints, racers) {
  const ctx = els.minimap.getContext('2d');
  const W = els.minimap.width, H = els.minimap.height;
  ctx.clearRect(0, 0, W, H);
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const [x, z] of trackPoints) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const scale = Math.min((W - 24) / (maxX - minX), (H - 24) / (maxZ - minZ));
  const px = (x) => W / 2 + (x - (minX + maxX) / 2) * scale;
  const pz = (z) => H / 2 + (z - (minZ + maxZ) / 2) * scale;
  ctx.beginPath();
  trackPoints.forEach(([x, z], i) => { i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z)); });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,247,234,0.9)'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,122,69,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  for (const r of racers) {
    if (r.isPlayer) continue;
    ctx.beginPath();
    ctx.arc(px(r.worldPos.x), pz(r.worldPos.z), 4.5, 0, Math.PI * 2);
    ctx.fillStyle = r.cssColor; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  const me = racers.find((r) => r.isPlayer);
  if (me) {
    ctx.beginPath();
    ctx.arc(px(me.worldPos.x), pz(me.worldPos.z), 7, 0, Math.PI * 2);
    ctx.fillStyle = me.cssColor; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  }
}
