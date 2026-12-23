// items.js — item definitions and their 3D pickups / hazards / projectiles.
// Original names: Turbo Pepper, Bubble Shield, Coconut Husk, Seeker Chili.
import * as THREE from 'three';

export const ITEMS = {
  pepper: { name: 'TURBO PEPPER', icon: '🌶️' },
  shield: { name: 'BUBBLE SHIELD', icon: '🫧' },
  coconut: { name: 'COCONUT HUSK', icon: '🥥' },
  chili: { name: 'SEEKER CHILI', icon: '🔥' },
};
export const ITEM_KEYS = Object.keys(ITEMS);
export const randomItem = () => ITEM_KEYS[Math.floor(Math.random() * ITEM_KEYS.length)];

// Glowing rotating item crate with a "?" glow core.
export function createItemBox() {
  const group = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5),
    new THREE.MeshStandardMaterial({
      color: 0xff9a1e, emissive: 0xdd6600, emissiveIntensity: 0.85,
      transparent: true, opacity: 0.96, roughness: 0.3 }));
  crate.castShadow = true; group.add(crate);
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.56, 1.56, 1.56)),
    new THREE.LineBasicMaterial({ color: 0xfff7ea }));
  group.add(frame);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.5),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 1.8 }));
  group.add(core);
  group.userData = { crate, core };
  return group;
}

// Dropped coconut husk hazard — spin-out for whoever clips it.
export function createCoconutHazard() {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: 0x6e4520, roughness: 1, side: THREE.DoubleSide }));
  shell.rotation.x = Math.PI; shell.position.y = 0.55; shell.castShadow = true; group.add(shell);
  const flesh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff7ea, roughness: 0.9 }));
  flesh.rotation.x = -Math.PI / 2; flesh.position.y = 0.56; group.add(flesh);
  return group;
}

// Seeker chili projectile with a flame tail.
export function createChiliProjectile() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5, 10),
    new THREE.MeshStandardMaterial({ color: 0xe8261a, emissive: 0x8f0f04, emissiveIntensity: 0.7, roughness: 0.4 }));
  body.rotation.x = Math.PI / 2; group.add(body);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.45, 7),
    new THREE.MeshStandardMaterial({ color: 0x2f8f3a, roughness: 0.8 }));
  stem.rotation.x = Math.PI / 2; stem.position.z = -0.9; group.add(stem);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.9, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffa02e, emissive: 0xff5a00, emissiveIntensity: 2.2,
      transparent: true, opacity: 0.9 }));
  tail.rotation.x = -Math.PI / 2; tail.position.z = -1.7; group.add(tail);
  group.scale.setScalar(1.4);
  group.userData = { tail };
  return group;
}
