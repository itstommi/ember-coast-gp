// kartFactory.js — builds a chunky stylised kart + driver from primitives.
// Forward is +Z. Returns { group, wheels, steerGroup, flameL, flameR, shieldBubble }.
import * as THREE from 'three';

function roundedBox(w, h, d, color, roughness = 0.45) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 }));
  mesh.castShadow = true;
  return mesh;
}

export function createKart(bodyColor, accentColor, helmetColor) {
  const kart = new THREE.Group();
  const body = new THREE.Group(); // pitches/rolls for juice, wheels stay planted
  kart.add(body);

  // chassis + nose + side pods
  const chassis = roundedBox(1.7, 0.42, 2.9, bodyColor);
  chassis.position.y = 0.52; body.add(chassis);
  const nose = roundedBox(1.25, 0.34, 1.05, accentColor);
  nose.position.set(0, 0.48, 1.72); nose.rotation.x = 0.1; body.add(nose);
  const stripe = roundedBox(0.5, 0.1, 2.2, 0xfff7ea);
  stripe.position.set(0, 0.76, 0.55); body.add(stripe);
  for (const side of [-1, 1]) {
    const pod = roundedBox(0.42, 0.5, 1.5, accentColor);
    pod.position.set(side * 0.98, 0.55, -0.25); body.add(pod);
  }
  // seat + headrest
  const seat = roundedBox(1.05, 0.95, 0.32, 0x2a1a4a, 0.8);
  seat.position.set(0, 1.0, -0.95); seat.rotation.x = -0.16; body.add(seat);
  // rear wing on struts
  for (const side of [-1, 1]) {
    const strut = roundedBox(0.12, 0.75, 0.12, 0x2a1a4a);
    strut.position.set(side * 0.62, 1.05, -1.5); body.add(strut);
  }
  const wing = roundedBox(1.95, 0.13, 0.58, bodyColor);
  wing.position.set(0, 1.48, -1.55); wing.rotation.x = 0.22; body.add(wing);
  // exhausts + boost flames (hidden until boosting)
  const flames = [];
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.35, metalness: 0.7 }));
    pipe.rotation.x = Math.PI / 2; pipe.position.set(side * 0.42, 0.55, -1.62);
    body.add(pipe);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.45, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff7a1e, emissive: 0xff4400, emissiveIntensity: 2.6,
        transparent: true, opacity: 0.92 }));
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.42, 0.55, -2.6);
    flame.visible = false; body.add(flame); flames.push(flame);
  }

  // driver: suit torso, arms to wheel, helmet with visor
  const torso = roundedBox(0.85, 0.85, 0.55, bodyColor, 0.85);
  torso.position.set(0, 1.12, -0.55); torso.rotation.x = -0.12; body.add(torso);
  for (const side of [-1, 1]) {
    const arm = roundedBox(0.24, 0.24, 0.85, accentColor, 0.85);
    arm.position.set(side * 0.48, 1.22, -0.05); arm.rotation.x = 0.35; body.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff7ea, roughness: 0.8 }));
    glove.position.set(side * 0.42, 1.3, 0.32); body.add(glove);
  }
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x1c1428, roughness: 0.6 }));
  wheelRim.position.set(0, 1.32, 0.34); wheelRim.rotation.x = -0.5; body.add(wheelRim);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14),
    new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.25, metalness: 0.15 }));
  helmet.position.set(0, 1.82, -0.52); helmet.castShadow = true; body.add(helmet);
  const visor = roundedBox(0.62, 0.24, 0.2, 0x141c2e, 0.15);
  visor.position.set(0, 1.86, -0.13); body.add(visor);
  const crest = roundedBox(0.14, 0.3, 0.8, accentColor);
  crest.position.set(0, 2.26, -0.55); body.add(crest);

  // wheels (front pair steers visually)
  const wheels = [], frontPivots = [];
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1c1428, roughness: 0.95 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4, metalness: 0.3 });
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.42, 16);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.46, 10);
  for (const [x, z, front] of [[-0.95, 1.05, 1], [0.95, 1.05, 1], [-1.0, -1.05, 0], [1.0, -1.05, 0]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.46, z);
    const tyre = new THREE.Mesh(wheelGeo, tyreMat);
    tyre.rotation.z = Math.PI / 2; tyre.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.z = Math.PI / 2;
    const spinner = new THREE.Group(); spinner.add(tyre, hub);
    pivot.add(spinner); kart.add(pivot);
    wheels.push(spinner);
    if (front) frontPivots.push(pivot);
  }

  // bubble shield (toggled)
  const shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(1.95, 20, 14),
    new THREE.MeshStandardMaterial({
      color: 0x7ee6ff, transparent: true, opacity: 0.3,
      roughness: 0.1, metalness: 0, emissive: 0x1e7ea6, emissiveIntensity: 0.5,
      depthWrite: false }));
  shieldBubble.position.y = 1.05; shieldBubble.visible = false;
  kart.add(shieldBubble);

  kart.scale.setScalar(1.18);
  return { group: kart, body, wheels, frontPivots, flames, shieldBubble };
}
