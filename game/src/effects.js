// Everything that makes the air visible: the wingtip vapour that draws the turn, snow blowing off
// the ridges, the gold burst of a gate, the fireball of a crash, the parachute on its way down to
// the camp, and the contact shadow that keeps the aeroplane glued to the ground.

import * as THREE from 'three';
import { COLORS } from './config.js';
import { clamp, mulberry32 } from './rng.js';
import { glowTexture } from './airstrip.js';
import { groundAt } from './terrain.js';
import { forwardVector, rightVector, upVector } from './physics.js';

const TRAIL_POINTS = 34;

function makeTrail(color) {
  const positions = new Float32Array(TRAIL_POINTS * 3);
  const colors = new Float32Array(TRAIL_POINTS * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      map: glowTexture(64),
      size: 3.4,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      opacity: 0.55,
    }),
  );
  points.frustumCulled = false;
  const base = new THREE.Color(color);
  return { points, positions, colors, base, filled: 0, last: new THREE.Vector3(1e9, 1e9, 1e9) };
}

function pushTrail(trail, point) {
  if (point.distanceTo(trail.last) < 1.1) return;
  trail.last.copy(point);
  for (let i = TRAIL_POINTS - 1; i > 0; i -= 1) {
    trail.positions[i * 3] = trail.positions[(i - 1) * 3];
    trail.positions[i * 3 + 1] = trail.positions[(i - 1) * 3 + 1];
    trail.positions[i * 3 + 2] = trail.positions[(i - 1) * 3 + 2];
  }
  trail.positions[0] = point.x;
  trail.positions[1] = point.y;
  trail.positions[2] = point.z;
  trail.filled = Math.min(TRAIL_POINTS, trail.filled + 1);
  for (let i = 0; i < TRAIL_POINTS; i += 1) {
    const fade = Math.max(0, 1 - i / TRAIL_POINTS) * (i < trail.filled ? 1 : 0);
    trail.colors[i * 3] = trail.base.r * fade;
    trail.colors[i * 3 + 1] = trail.base.g * fade;
    trail.colors[i * 3 + 2] = trail.base.b * fade;
  }
  trail.points.geometry.attributes.position.needsUpdate = true;
  trail.points.geometry.attributes.color.needsUpdate = true;
}

/** A pool of additive spark points, used for gate bursts and the crash fireball. */
function makeSparks(scene, count = 260) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const maxLife = new Float32Array(count);
  const base = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture(64),
    size: 5,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  let cursor = 0;
  const rand = mulberry32(9911);
  return {
    points,
    spawn(position, { count: n = 26, speed = 30, color = '#ffd08a', size = 5, ttl = 1.2 } = {}) {
      const c = new THREE.Color(color);
      for (let i = 0; i < n; i += 1) {
        const index = cursor % count;
        cursor += 1;
        positions[index * 3] = position.x;
        positions[index * 3 + 1] = position.y;
        positions[index * 3 + 2] = position.z;
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(rand() * 2 - 1);
        const v = speed * (0.3 + rand() * 0.9);
        velocities[index * 3] = Math.sin(phi) * Math.cos(theta) * v;
        velocities[index * 3 + 1] = Math.abs(Math.cos(phi)) * v * 0.9 + 3;
        velocities[index * 3 + 2] = Math.sin(phi) * Math.sin(theta) * v;
        base[index * 3] = c.r;
        base[index * 3 + 1] = c.g;
        base[index * 3 + 2] = c.b;
        life[index] = ttl * (0.6 + rand() * 0.6);
        maxLife[index] = life[index];
      }
      material.size = size;
    },
    update(dt) {
      let live = false;
      for (let i = 0; i < count; i += 1) {
        if (life[i] <= 0) {
          colors[i * 3] = 0;
          colors[i * 3 + 1] = 0;
          colors[i * 3 + 2] = 0;
          continue;
        }
        live = true;
        life[i] -= dt;
        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        velocities[i * 3 + 1] -= 16 * dt;
        velocities[i * 3] *= 1 - 1.2 * dt;
        velocities[i * 3 + 2] *= 1 - 1.2 * dt;
        const fade = clamp(life[i] / maxLife[i], 0, 1);
        colors[i * 3] = base[i * 3] * fade;
        colors[i * 3 + 1] = base[i * 3 + 1] * fade;
        colors[i * 3 + 2] = base[i * 3 + 2] * fade;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      points.visible = live;
    },
  };
}

/** The crash: a fireball, a rising column of smoke and a ring of sparks that hangs over the site. */
function makeExplosion(scene) {
  const glow = glowTexture(128);
  const core = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: '#ffcf7a',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shell = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: '#ff6a3a',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(core, shell);
  const puffs = [];
  for (let i = 0; i < 10; i += 1) {
    const puff = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glow, color: '#5a5a60', transparent: true, opacity: 0, depthWrite: false }),
    );
    scene.add(puff);
    puffs.push(puff);
  }
  let age = 0;
  let active = false;
  return {
    trigger(position) {
      active = true;
      age = 0;
      core.position.copy(position);
      shell.position.copy(position);
      for (let i = 0; i < puffs.length; i += 1) {
        const angle = (i / puffs.length) * Math.PI * 2;
        puffs[i].userData.origin = {
          x: position.x + Math.cos(angle) * (6 + i * 1.6),
          y: position.y + 4,
          z: position.z + Math.sin(angle) * (6 + i * 1.6),
        };
        puffs[i].position.set(puffs[i].userData.origin.x, puffs[i].userData.origin.y, puffs[i].userData.origin.z);
      }
    },
    update(dt) {
      if (!active) return;
      age += dt;
      const t = Math.min(1, age / 2.4);
      core.scale.setScalar(18 + t * 90);
      core.material.opacity = Math.max(0, 0.95 - t * 1.1);
      shell.scale.setScalar(26 + t * 140);
      shell.material.opacity = Math.max(0, 0.55 - t * 0.65);
      for (let i = 0; i < puffs.length; i += 1) {
        const puff = puffs[i];
        const rise = age * (6 + i * 0.6);
        puff.position.y = puff.userData.origin.y + rise;
        puff.scale.setScalar(24 + age * 9 + i * 2);
        puff.material.opacity = Math.max(0, 0.32 * (1 - age / 7));
        puff.position.x += Math.sin(age * 0.6 + i) * dt * 3;
      }
      if (age > 9) active = false;
    },
    get active() {
      return active;
    },
  };
}

/** The mail sack on its parachute: falls with the wind, lands, and leaves a marker. */
function makeDrop(scene) {
  const group = new THREE.Group();
  group.name = 'MailDrop';
  group.visible = false;
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: '#f2e3c4', side: THREE.DoubleSide }),
  );
  canopy.position.y = 12;
  group.add(canopy);
  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(5.4, 0.4, 6, 16),
    new THREE.MeshLambertMaterial({ color: '#e8542c' }),
  );
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 10.5;
  group.add(stripe);
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.8, 2),
    new THREE.MeshLambertMaterial({ color: '#8a5f3c' }),
  );
  crate.position.y = 2;
  group.add(crate);
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#d8cdb4', transparent: true, opacity: 0.7 });
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(Math.cos(angle) * 5.4, 10.5, Math.sin(angle) * 5.4),
      new THREE.Vector3(0, 3, 0),
    ]);
    group.add(new THREE.Line(geometry, lineMaterial));
  }
  const marker = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(128),
      color: '#ffcf7a',
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  marker.scale.set(22, 22, 1);
  marker.position.y = 1.5;
  marker.visible = false;
  group.add(marker);
  scene.add(group);

  let falling = false;
  let landed = false;
  let velocity = new THREE.Vector3();
  return {
    group,
    marker,
    get falling() {
      return falling;
    },
    get landed() {
      return landed;
    },
    release(position, forward, speed) {
      group.position.copy(position);
      group.visible = true;
      falling = true;
      landed = false;
      marker.visible = false;
      velocity.set(forward.x * speed * 0.75, -3, forward.z * speed * 0.75);
    },
    reset() {
      group.visible = false;
      falling = false;
      landed = false;
      marker.visible = false;
    },
    update(dt, wind) {
      if (!falling) return null;
      velocity.y -= 9.81 * dt * 0.42;
      velocity.x = velocity.x * (1 - 0.4 * dt) + wind.x * 0.35 * dt;
      velocity.z = velocity.z * (1 - 0.4 * dt) + wind.z * 0.35 * dt;
      group.position.addScaledVector(velocity, dt);
      group.rotation.z = Math.sin(group.position.y * 0.2) * 0.08;
      const ground = groundAt(group.position.x, group.position.z);
      if (group.position.y <= ground + 1.2) {
        group.position.y = ground + 1.2;
        falling = false;
        landed = true;
        marker.visible = true;
        marker.position.y = 3;
        return { at: { x: group.position.x, z: group.position.z } };
      }
      return null;
    },
  };
}

/** Blowing snow: a box of drifting flakes that only shows itself up on the high ground. */
function makeSnow(scene) {
  const count = 700;
  const rand = mulberry32(4409);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rand() - 0.5) * 3600;
    positions[i * 3 + 1] = 700 + rand() * 1400;
    positions[i * 3 + 2] = -1000 + (rand() - 0.5) * 3600;
    speeds[i] = 6 + rand() * 12;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture(64),
    color: '#eaf6ff',
    size: 2.6,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'BlowingSnow';
  points.frustumCulled = false;
  scene.add(points);
  return {
    points,
    update(dt, camera, wind) {
      for (let i = 0; i < count; i += 1) {
        positions[i * 3] += (wind.x * 0.4 + 4) * dt;
        positions[i * 3 + 1] -= speeds[i] * dt * 0.35;
        positions[i * 3 + 2] += (wind.z * 0.4 + 2) * dt;
        if (positions[i * 3 + 1] < 620) positions[i * 3 + 1] = 1900;
        if (positions[i * 3] > 2100) positions[i * 3] = -2000;
        if (positions[i * 3] < -2200) positions[i * 3] = 1900;
      }
      geometry.attributes.position.needsUpdate = true;
      points.visible = camera.position.y > 780;
    },
  };
}

/** Build the effects and return the handful of updaters the main loop calls. */
export function createEffects(scene) {
  const trailMaterialLeft = makeTrail('#cfe9ff');
  const trailMaterialRight = makeTrail('#cfe9ff');
  scene.add(trailMaterialLeft.points, trailMaterialRight.points);
  const sparks = makeSparks(scene);
  const explosion = makeExplosion(scene);
  const drop = makeDrop(scene);
  const snow = makeSnow(scene);

  // The contact shadow: a soft dark ellipse that tightens as the aircraft nears the ground.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      alphaMap: glowTexture(64),
      color: '#06090e',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  shadow.name = 'ContactShadow';
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpPoint = new THREE.Vector3();

  return {
    trails: { left: trailMaterialLeft, right: trailMaterialRight },
    explosion,
    drop,
    snow,
    shadow,
    /** Draw a vapour bead from each wingtip while the wing is working. */
    updateTrails(flight, visible) {
      const strength = clamp((flight.g - 1.3) / 3 + (flight.stalled ? 0.7 : 0), 0, 1);
      trailMaterialLeft.points.visible = visible && strength > 0.12;
      trailMaterialRight.points.visible = visible && strength > 0.12;
      if (!visible) return;
      forwardVector(flight, tmpForward);
      rightVector(flight, tmpRight);
      upVector(flight, tmpUp);
      for (const [trail, side] of [
        [trailMaterialLeft, -1],
        [trailMaterialRight, 1],
      ]) {
        tmpPoint
          .copy(flight.position)
          .addScaledVector(tmpRight, side * 5.9)
          .addScaledVector(tmpUp, 0.7)
          .addScaledVector(tmpForward, -0.6);
        pushTrail(trail, tmpPoint);
      }
    },
    updateShadow(flight) {
      const ground = groundAt(flight.position.x, flight.position.z);
      const agl = Math.max(0, flight.position.y - ground);
      const fade = clamp(1 - agl / 320, 0, 1);
      shadow.visible = fade > 0.02;
      shadow.position.set(flight.position.x, ground + 0.5, flight.position.z);
      const size = 20 * (1 - clamp(agl / 600, 0, 0.6));
      shadow.scale.set(size, size * 1.3, 1);
      shadow.material.opacity = 0.45 * fade;
    },
    burst(position, options) {
      sparks.spawn(position, options);
    },
    crash(position) {
      explosion.trigger(position);
      sparks.spawn(position, { count: 60, speed: 46, color: '#ffb15c', size: 7, ttl: 1.8 });
      sparks.spawn(position, { count: 30, speed: 22, color: '#ffe6b8', size: 5, ttl: 1.2 });
    },
    update(dt, time, camera, flight, wind) {
      sparks.update(dt);
      explosion.update(dt);
      snow.update(dt, camera, wind);
      this.updateShadow(flight);
    },
  };
}
