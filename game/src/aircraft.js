// The courier: a high-wing, tail-dragger bush plane on skis, built from primitives so it reads as
// an aircraft someone put together — white top, navy belly, rescue-orange cheat line, a glass
// cabin, struts, winglets, a spinning two-blade prop with its tip arc, red and green navigation
// lights, a white tail strobe, and control surfaces that actually move with the stick.

import * as THREE from 'three';
import { COLORS } from './config.js';
import { glowTexture } from './airstrip.js';

/**
 * Build one aircraft. `paint` overrides the livery (used for the crimson rival), and `decals`
 * turns the fuselage text on or off.
 */
export function createAircraft(options = {}) {
  const { paint = null, decals = true, shadow = false } = options;
  const group = new THREE.Group();
  group.name = 'Courier';

  const topColor = paint?.top ?? COLORS.courierTop;
  const bellyColor = paint?.belly ?? COLORS.courierBelly;
  const accentColor = paint?.accent ?? COLORS.courierAccent;

  const topMaterial = new THREE.MeshPhongMaterial({ color: topColor, shininess: 46, specular: '#5f6d78' });
  const bellyMaterial = new THREE.MeshPhongMaterial({ color: bellyColor, shininess: 30, specular: '#39434d' });
  const accentMaterial = new THREE.MeshPhongMaterial({ color: accentColor, shininess: 36, specular: '#6b4a3a' });
  const darkMetal = new THREE.MeshPhongMaterial({ color: '#2b3138', shininess: 70, specular: '#9aa8b4' });
  const glassMaterial = new THREE.MeshPhongMaterial({
    color: COLORS.glass,
    shininess: 150,
    specular: '#e8f7ff',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const rubber = new THREE.MeshLambertMaterial({ color: '#1d1f22' });

  // ---- fuselage: a tapered barrel with a nose cone and a raised cabin ----
  const fuselage = new THREE.Group();
  fuselage.name = 'Fuselage';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.62, 5.4, 12), topMaterial);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0, 0.35);
  fuselage.add(body);

  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.58, 3.2, 12), bellyMaterial);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, -0.3, 0.6);
  belly.scale.set(1.02, 1, 0.6);
  fuselage.add(belly);

  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.84, 1.5, 12), topMaterial);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.02, -3.05);
  fuselage.add(nose);

  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.66, 0.32, 12), accentMaterial);
  cowling.rotation.x = Math.PI / 2;
  cowling.position.set(0, 0.02, -3.83);
  fuselage.add(cowling);

  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 10), darkMetal);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0.02, -4.2);
  fuselage.add(spinner);

  // Cheat line along each flank: a thin orange stripe that ties the livery together.
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 4.6), accentMaterial);
    stripe.position.set(side * 0.83, -0.02, 0.5);
    fuselage.add(stripe);
  }

  // ---- cabin: glazing on the sides and the windscreen, with the pilot's silhouette ----
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 2.1), topMaterial);
  cabinRoof.position.set(0, 0.86, -0.55);
  fuselage.add(cabinRoof);

  const windscreen = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.92), glassMaterial);
  windscreen.position.set(0, 0.48, -1.66);
  windscreen.rotation.x = -0.32;
  fuselage.add(windscreen);

  for (const side of [-1, 1]) {
    const window = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.66), glassMaterial);
    window.position.set(side * 0.84, 0.44, -0.35);
    window.rotation.y = side * (Math.PI / 2 - 0.06);
    fuselage.add(window);
  }

  const cabinLight = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.5),
    new THREE.MeshBasicMaterial({ color: '#ffcf94', transparent: true, opacity: 0.5 }),
  );
  cabinLight.position.set(0, 0.36, -1.66);
  cabinLight.rotation.x = -0.32;
  fuselage.add(cabinLight);

  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshLambertMaterial({ color: '#3c2f28' }));
  pilot.position.set(0.28, 0.34, -0.95);
  fuselage.add(pilot);
  group.add(fuselage);

  // ---- the high wing, in two panels with dihedral, plus flaps and ailerons ----
  const wing = new THREE.Group();
  wing.name = 'Wing';
  wing.position.set(0, 0.95, -0.35);
  const panels = [];
  const wingMaterial = new THREE.MeshPhongMaterial({ color: accentColor, shininess: 42, specular: '#7a5240' });
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.24, 1.95), wingMaterial);
    panel.position.set(side * 2.9, 0, 0);
    panel.rotation.z = side * 0.055;
    wing.add(panel);
    panels.push(panel);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 1.6), bellyMaterial);
    tip.position.set(side * 5.72, -0.2, 0);
    wing.add(tip);
    // A navy leading-edge strip, so the wing still reads against snow.
    const leading = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 0.3), bellyMaterial);
    leading.position.set(side * 2.9, 0.05, -0.86);
    leading.rotation.z = side * 0.055;
    wing.add(leading);

    // Wing strut: from the lower fuselage out to mid-panel, the bush-plane signature.
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.05, 6), darkMetal);
    strut.position.set(side * 1.75, -0.52, 0.1);
    strut.rotation.z = side * -0.62;
    wing.add(strut);
    const strutBack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), darkMetal);
    strutBack.position.set(side * 1.6, -0.5, -0.45);
    strutBack.rotation.z = side * -0.66;
    strutBack.rotation.x = 0.26;
    wing.add(strutBack);

    // Aileron: hinges down at the outer trailing edge.
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.46), accentMaterial);
    const hinge = new THREE.Group();
    hinge.position.set(side * 3.9, -0.02, 0.98);
    aileron.position.set(0, 0, 0.23);
    hinge.add(aileron);
    wing.add(hinge);

    // Flap: inboard, and it drops with F.
    const flap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.5), topMaterial);
    const flapHinge = new THREE.Group();
    flapHinge.position.set(side * 1.55, -0.03, 0.98);
    flap.position.set(0, 0, 0.25);
    flapHinge.add(flap);
    wing.add(flapHinge);

    panel.userData.aileronHinge = hinge;
    panel.userData.flapHinge = flapHinge;
  }
  group.add(wing);

  // ---- tail: fin, rudder, stabiliser, elevator ----
  const tail = new THREE.Group();
  tail.name = 'Tail';
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 1.15), topMaterial);
  fin.position.set(0, 0.72, 2.72);
  fin.rotation.x = -0.12;
  tail.add(fin);
  const finAccent = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 1.16), accentMaterial);
  finAccent.position.set(0, 1.4, 2.68);
  tail.add(finAccent);

  const rudderHinge = new THREE.Group();
  rudderHinge.position.set(0, 0.76, 3.3);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.32, 0.52), accentMaterial);
  rudder.position.set(0, 0, 0.26);
  rudderHinge.add(rudder);
  tail.add(rudderHinge);

  const stabiliser = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 0.92), wingMaterial);
  stabiliser.position.set(0, 0.16, 2.95);
  tail.add(stabiliser);

  const elevatorHinge = new THREE.Group();
  elevatorHinge.position.set(0, 0.16, 3.4);
  const elevator = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.11, 0.5), accentMaterial);
  elevator.position.set(0, 0, 0.24);
  elevatorHinge.add(elevator);
  tail.add(elevatorHinge);
  group.add(tail);

  // ---- skis and the tail wheel ----
  for (const side of [-1, 1]) {
    const ski = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 2.7), darkMetal);
    ski.position.set(side * 1.25, -1.34, -0.5);
    group.add(ski);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.5), darkMetal);
    tip.position.set(side * 1.25, -1.27, -1.9);
    tip.rotation.x = -0.38;
    group.add(tip);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.15, 6), darkMetal);
    leg.position.set(side * 1.1, -0.83, -0.35);
    leg.rotation.z = side * 0.2;
    group.add(leg);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), rubber);
    tyre.rotation.z = Math.PI / 2;
    tyre.position.set(side * 1.12, -1.05, -0.2);
    group.add(tyre);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 10), rubber);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.95, 2.55);
  group.add(tailWheel);
  const tailLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5), darkMetal);
  tailLeg.position.set(0, -0.65, 2.5);
  group.add(tailLeg);

  // ---- propeller: two blades, a blur disc and a bright tip arc ----
  const propeller = new THREE.Group();
  propeller.position.set(0, 0.02, -4.32);
  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.19, 1.5, 0.05), darkMetal);
    blade.position.y = side * 1.28;
    blade.rotation.z = side * 0.12;
    propeller.add(blade);
    const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.055), accentMaterial);
    bladeTip.position.y = side * 2.0;
    propeller.add(bladeTip);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.35, 40),
    new THREE.MeshBasicMaterial({
      map: propDiscTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  disc.position.z = -0.01;
  propeller.add(disc);
  group.add(propeller);

  // ---- lights: red left, green right, a tail strobe, and a landing lamp in the nose ----
  const navLeft = glowSprite('#ff4d4a', 5.2);
  navLeft.position.set(-5.86, 0.7, -0.2);
  const navRight = glowSprite('#4dff92', 5.2);
  navRight.position.set(5.86, 0.7, -0.2);
  const strobe = glowSprite('#fff6e2', 5.6);
  strobe.position.set(0, 1.6, 3.4);
  const landing = glowSprite('#fff0c4', 8.5, 0.75);
  landing.position.set(0, -0.35, -4.15);
  group.add(navLeft, navRight, strobe, landing);

  // A translucent cone of light thrown forward: cheap, and it reads on a dusk strip.
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: '#ffe3ae',
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(7.5, 70, 12, 1, true), beamMaterial);
  beam.rotation.x = Math.PI / 2;
  beam.position.set(0, -0.4, -38);
  group.add(beam);

  // ---- fuselage lettering, one plane each side ----
  if (decals) {
    const texture = decalTexture('ALPINE COURIER', 'HIGH PASS RUN  ·  KESSEL PASS', accentColor);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.65),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
      );
      panel.position.set(side * 0.865, 0.18, 0.9);
      panel.rotation.y = side * (Math.PI / 2);
      fuselage.add(panel);
    }
  }

  let navPulse = 0;
  let bladeAngle = 0;
  const parts = {
    aileronLeft: panels[0].userData.aileronHinge,
    aileronRight: panels[1].userData.aileronHinge,
    flapLeft: panels[0].userData.flapHinge,
    flapRight: panels[1].userData.flapHinge,
    elevator: elevatorHinge,
    rudder: rudderHinge,
  };

  return {
    group,
    propeller,
    disc,
    beam,
    cabinLight,
    fuselage,
    parts,
    lights: { navLeft, navRight, strobe, landing },
    /** Move the surfaces for the current stick and flap setting. */
    setControls({ roll = 0, pitch = 0, yaw = 0, flaps = 0 } = {}) {
      const aileron = roll * 0.34;
      parts.aileronLeft.rotation.x = aileron;
      parts.aileronRight.rotation.x = -aileron;
      parts.elevator.rotation.x = -pitch * 0.3;
      parts.rudder.rotation.y = -yaw * 0.42;
      const flapAngle = flaps * 0.62;
      parts.flapLeft.rotation.x = flapAngle;
      parts.flapRight.rotation.x = flapAngle;
    },
    update(dt, { throttle = 0.6, speed = 60, lightsOn = true, time = 0 } = {}) {
      // The prop settles into a blur as the revs come up.
      const rpm = throttle * (0.4 + speed / 90);
      bladeAngle += dt * rpm * 26;
      propeller.rotation.z = bladeAngle;
      disc.material.opacity = Math.min(0.95, 0.18 + rpm * 0.82);
      disc.rotation.z = -bladeAngle * 0.2;
      const g = throttle * 0.95;
      navLeft.material.opacity = lightsOn ? 0.55 + g * 0.35 : 0;
      navRight.material.opacity = lightsOn ? 0.55 + g * 0.35 : 0;
      navPulse += dt;
      const strobePhase = navPulse % 1.35;
      const flash = strobePhase < 0.09 ? 1 : strobePhase < 0.2 ? 0.35 : 0;
      strobe.material.opacity = lightsOn ? flash : 0;
      landing.material.opacity = lightsOn ? 0.55 + Math.min(0.25, speed / 300) : 0;
      beam.material.opacity = lightsOn ? 0.045 + Math.min(0.03, speed / 2600) : 0;
      cabinLight.material.opacity = 0.35 + Math.sin(time * 1.4) * 0.05 + g * 0.06;
    },
    setName(name) {
      group.name = name;
    },
  };
}

/** The dark ellipse under the aircraft: a grounded cue that scales away with height. */
export function createContactShadow() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(10, 14, 20, 0.55)');
  gradient.addColorStop(0.5, 'rgba(10, 14, 20, 0.3)');
  gradient.addColorStop(1, 'rgba(10, 14, 20, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = 'ContactShadow';
  return mesh;
}


// ---- Livery decals, the propeller disc and the glow sprites ----
function decalTexture(text, sub, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 176, canvas.width, 14);
  ctx.fillStyle = '#1b2c3d';
  ctx.font = 'bold 104px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, 34, 140);
  ctx.fillStyle = '#5b4a3a';
  ctx.font = '500 44px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(sub, 40, 232);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function propDiscTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const gradient = ctx.createRadialGradient(c, c, size * 0.08, c, c, size * 0.5);
  gradient.addColorStop(0, 'rgba(255, 244, 222, 0.02)');
  gradient.addColorStop(0.55, 'rgba(255, 240, 214, 0.07)');
  gradient.addColorStop(0.86, 'rgba(255, 228, 186, 0.2)');
  gradient.addColorStop(0.945, 'rgba(255, 214, 140, 0.6)');
  gradient.addColorStop(0.985, 'rgba(255, 246, 220, 0.28)');
  gradient.addColorStop(1, 'rgba(255, 240, 214, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(c, c, size / 2, 0, Math.PI * 2);
  ctx.fill();
  // The two blade shadows, so the disc still reads as a prop at speed.
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#2a2a2e';
  ctx.fillRect(c - 9, c - size * 0.47, 18, size * 0.94);
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function glowSprite(color, size, opacity = 0.9) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(128),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sprite.scale.set(size, size, 1);
  return sprite;
}
