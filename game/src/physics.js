// The flight model: a coordinated-turn aeroplane with real airspeed, a wing that gives up below the
// stall, fuel that runs down with the throttle, hull that pays for G and for arrivals that are too
// firm, ridge lift that a patient pilot can ride, crosswind that pushes the whole aeroplane, and a
// ground model that tells a landing from an accident.

import * as THREE from 'three';
import { AIRCRAFT, RUNWAY } from './config.js';
import { clamp, damp, lerp, wrapPi } from './rng.js';
import { groundAt, isOnRunway, terrainHeight } from './terrain.js';

/** A fresh flight state on the strip (or in the air, for the sorties that start on approach). */
export function createFlight(start) {
  const flight = {
    position: new THREE.Vector3(start.x, start.y, start.z),
    heading: (start.heading * Math.PI) / 180,
    pitch: 0,
    bank: 0,
    speed: start.airborne ? 62 : 0,
    throttle: start.airborne ? 0.62 : 0,
    fuel: AIRCRAFT.fuelCapacity,
    hull: AIRCRAFT.hullCapacity,
    vs: 0,
    g: 1,
    flap: 0,
    brake: false,
    onGround: !start.airborne,
    crashed: false,
    stalled: false,
    updraft: 0,
    updraftName: null,
    altitude: start.y,
    agl: start.y - groundAt(start.x, start.z),
    touchdownFpm: 0,
    landing: null,
    touchdownAt: 0,
    events: [],
  };
  return flight;
}

export function resetFlight(flight, start) {
  const fresh = createFlight(start);
  Object.assign(flight, fresh);
  flight.position = fresh.position;
  return flight;
}

/** Direction the nose points, as a unit vector. */
export function forwardVector(flight, out = new THREE.Vector3()) {
  const cosPitch = Math.cos(flight.pitch);
  return out.set(
    Math.sin(flight.heading) * cosPitch,
    Math.sin(flight.pitch),
    -Math.cos(flight.heading) * cosPitch,
  );
}

/** The aircraft's own up vector, rolled by the bank angle. */
export function upVector(flight, out = new THREE.Vector3()) {
  const sinH = Math.sin(flight.heading);
  const cosH = Math.cos(flight.heading);
  const right = new THREE.Vector3(cosH, 0, sinH);
  const up = new THREE.Vector3(0, 1, 0);
  return out.copy(up).multiplyScalar(Math.cos(flight.bank)).addScaledVector(right, Math.sin(flight.bank));
}

export function rightVector(flight, out = new THREE.Vector3()) {
  const cosPitch = Math.cos(flight.pitch);
  return out.set(Math.cos(flight.heading), 0, Math.sin(flight.heading)).multiplyScalar(cosPitch);
}

/**
 * Advance the aeroplane by `dt` seconds. `controls` is the pilot's stick and throttle; `world` holds
 * the wind, the ridge lift, the sortie's clock and the runway. Returns the events that happened.
 */
export function stepFlight(flight, controls, world, dt) {
  const events = [];
  if (flight.crashed) return events;

  const altitude = flight.position.y;
  const ground = groundAt(flight.position.x, flight.position.z);
  const agl = altitude - ground;

  // ---- throttle, flaps and brakes ----
  flight.throttle = clamp(flight.throttle + controls.throttleDelta, 0, 1);
  if (controls.flapDelta) flight.flap = clamp(flight.flap + controls.flapDelta, 0, 1);
  const throttle = flight.throttle;
  const flaps = flight.flap;

  const stallSpeed = AIRCRAFT.stallSpeed * (1 - flaps * 0.06);
  const thrust = AIRCRAFT.thrust * throttle * (1 - clamp(altitude / 6000, 0, 0.4));
  const drag = AIRCRAFT.drag * (1 + flaps * 0.55) * flight.speed * flight.speed;

  if (flight.fuel > 0) {
    flight.speed += (thrust - drag) * dt;
  } else {
    // A dead stick still glides: gravity does the work, the prop does nothing.
    flight.speed -= drag * 0.45 * dt;
  }
  if (flight.onGround) {
    flight.speed -= (AIRCRAFT.brakeDrag + (flight.brake ? 0.16 : 0)) * flight.speed * dt;
  }
  // Climbing costs speed and diving pays it back: the energy the throttle has to buy.
  if (!flight.onGround) flight.speed -= Math.sin(flight.pitch) * 9.81 * 0.34 * dt;
  flight.speed = clamp(flight.speed, 0, AIRCRAFT.maxSpeed * 1.16);

  // ---- fuel ----
  if (!flight.onGround || flight.speed > 2) {
    const burn = AIRCRAFT.fuelBurnIdle + throttle * (AIRCRAFT.fuelBurnFull - AIRCRAFT.fuelBurnIdle);
    flight.fuel = Math.max(0, flight.fuel - burn * dt);
  }

  // ---- attitude: stick, roll rate, bank-to-turn ----
  const speedFactor = clamp(flight.speed / 85, 0.35, 1.15);
  const pitchAuth = lerp(AIRCRAFT.pitchRateSlow, AIRCRAFT.pitchRateFast, clamp(flight.speed / 100, 0, 1));
  const stallFactor = flight.speed < stallSpeed * 1.15 ? 0.35 : 1;
  if (!flight.onGround) {
    flight.pitch += controls.pitch * pitchAuth * stallFactor * dt;
    // Hands-off the nose settles where the throttle puts it: closed for the approach, open to climb.
    if (Math.abs(controls.pitch) < 0.05) {
      const trim = (flight.throttle - 0.45) * 0.05;
      flight.pitch = damp(flight.pitch, clamp(flight.pitch, -0.35, 0.4) * 0.78 + trim, 0.8, dt);
    }
    flight.bank += controls.roll * AIRCRAFT.rollRate * speedFactor * dt;
    if (Math.abs(controls.roll) < 0.05) flight.bank = damp(flight.bank, 0, 0.75, dt);
    // Rudder: yaw authority, and it also rolls the wing a little, as a real one does.
    flight.heading += controls.yaw * AIRCRAFT.yawRate * dt;
    flight.bank += controls.yaw * 0.22 * dt;
  } else {
    // On the skis: the rudder steers, the stick only unsticks the tail.
    flight.heading += controls.yaw * AIRCRAFT.groundSteer * clamp(flight.speed / 25, 0.1, 1) * dt;
    flight.bank = damp(flight.bank, 0, 4, dt);
    if (controls.pitch > 0.2 && flight.speed > AIRCRAFT.takeoffSpeed) {
      flight.pitch = damp(flight.pitch, 0.16 + controls.pitch * 0.1, 2.2, dt);
    } else {
      flight.pitch = damp(flight.pitch, 0, 3, dt);
    }
  }
  flight.pitch = clamp(flight.pitch, -0.9, 0.9);
  flight.bank = clamp(flight.bank, -AIRCRAFT.maxBank, AIRCRAFT.maxBank);

  // A banked wing turns the aeroplane: the coordinated turn, the heart of the feel.
  if (!flight.onGround && flight.speed > 8) {
    const turnRate = (9.81 * Math.tan(flight.bank)) / Math.max(flight.speed, 18);
    flight.heading += turnRate * dt * (flight.speed < stallSpeed ? 0.45 : 1);
  }
  flight.heading = wrapPi(flight.heading);

  // ---- vertical: flight path, ridge lift, stall sink ----
  const liftEfficiency = clamp((flight.speed - stallSpeed * 0.75) / (AIRCRAFT.approachSpeed - stallSpeed * 0.75), 0.2, 1.05);
  const climb = Math.sin(flight.pitch) * flight.speed * liftEfficiency;
  const stallSink = flight.speed < stallSpeed ? -(stallSpeed - flight.speed) * 0.42 : 0;
  const ridge = world.updraft?.lift ?? 0;
  flight.updraft = ridge;
  flight.updraftName = world.updraft?.name ?? null;
  const targetVs = climb + ridge * 1.15 + stallSink;
  flight.vs = damp(flight.vs, targetVs, flight.onGround ? 8 : 2.6, dt);
  flight.stalled = !flight.onGround && flight.speed < stallSpeed * 1.02;

  // ---- wind: the aeroplane drifts, the airspeed stays the wing's own ----
  const wind = world.wind ?? { x: 0, z: 0 };
  const driftScale = flight.onGround ? 0.25 * clamp(flight.speed / 30, 0, 1) : 1;
  const vx = Math.sin(flight.heading) * Math.cos(flight.pitch) * flight.speed + wind.x * driftScale;
  const vz = -Math.cos(flight.heading) * Math.cos(flight.pitch) * flight.speed + wind.z * driftScale;

  const next = new THREE.Vector3(
    flight.position.x + vx * dt,
    flight.position.y + flight.vs * dt,
    flight.position.z + vz * dt,
  );

  // ---- G load: the wing's price for pulling ----
  const gTurn = Math.abs(Math.cos(flight.bank)) < 1e-3 ? 1 : 1 / Math.abs(Math.cos(flight.bank));
  flight.g = damp(flight.g, clamp(gTurn + Math.abs(controls.pitch) * flight.speed / 260, 0.2, 9), 5, dt);
  if (flight.g > AIRCRAFT.gLimit && !flight.onGround) {
    flight.hull = Math.max(0, flight.hull - (flight.g - AIRCRAFT.gLimit) * 6.5 * dt);
    events.push({ type: 'over-g', g: flight.g });
  }

  // ---- the ground: a landing, a scrape or an accident ----
  const nextGround = groundAt(next.x, next.z);
  const nextAgl = next.y - nextGround;
  const onRunway = isOnRunway(next.x, next.z, 3);
  const impact = -flight.vs;

  if (flight.onGround) {
    // Rolling out (or taking off again): hold the skis on the surface.
    flight.position.set(next.x, nextGround + 1.15, next.z);
    flight.vs = 0;
    if (flight.pitch > 0.14 && flight.speed > AIRCRAFT.takeoffSpeed) {
      flight.onGround = false;
      flight.touchdownAt = 0;
      flight.vs = 3.8;
      flight.position.y = nextGround + 1.9;
      events.push({ type: 'takeoff', speed: flight.speed });
    }
    flight.altitude = flight.position.y;
    flight.agl = flight.position.y - nextGround;
    return events;
  }

  // A climbing aeroplane is not touching down, even if the skis are still close to the surface.
  if (nextAgl <= 1.4 && flight.vs <= 0.6) {
    const descent = impact;
    const bankOk = Math.abs(flight.bank) < 0.3;
    const pitchOk = flight.pitch > -0.28 && flight.pitch < 0.4;
    if (onRunway && descent < AIRCRAFT.touchdownSink && bankOk && pitchOk) {
      flight.position.set(next.x, nextGround + 1.15, next.z);
      flight.vs = 0;
      flight.onGround = true;
      flight.pitch = clamp(flight.pitch, -0.05, 0.12);
      flight.touchdownFpm = descent * 196.85;
      flight.touchdownAt = world.time ?? 0;
      flight.landing = {
        fpm: flight.touchdownFpm,
        speed: flight.speed,
        at: { x: next.x, z: next.z },
      };
      events.push({ type: 'touchdown', fpm: flight.touchdownFpm, onRunway: true });
    } else if (onRunway && descent < AIRCRAFT.crashSink) {
      // A firm arrival: on the numbers, but the gear paid for it.
      flight.position.set(next.x, nextGround + 1.15, next.z);
      flight.vs = 0;
      flight.onGround = true;
      flight.hull = Math.max(1, flight.hull - (descent - AIRCRAFT.touchdownSink) * 13);
      flight.touchdownFpm = descent * 196.85;
      flight.touchdownAt = world.time ?? 0;
      events.push({ type: 'touchdown', fpm: flight.touchdownFpm, onRunway: true, firm: true });
      if (flight.hull <= 1) {
        flight.crashed = true;
        events.push({ type: 'crash', reason: 'The gear folded on a hard arrival.', impact: descent });
      }
    } else if (!onRunway && descent < 4 && flight.speed < 46 && Math.abs(flight.bank) < 0.25) {
      // A survivable off-strip touch: snow is forgiving, but the sortie is not complete.
      flight.position.set(next.x, nextGround + 1.15, next.z);
      flight.vs = 0;
      flight.onGround = true;
      flight.hull = Math.max(1, flight.hull - 18);
      flight.touchdownFpm = descent * 196.85;
      events.push({ type: 'touchdown', fpm: flight.touchdownFpm, onRunway: false });
    } else {
      flight.crashed = true;
      flight.vs = 0;
      flight.position.set(next.x, nextGround + 0.9, next.z);
      events.push({
        type: 'crash',
        reason: onRunway ? 'Too hard onto the numbers.' : 'Flew it into the mountain.',
        impact: Math.max(descent, flight.speed * 0.25),
        at: { x: next.x, y: nextGround, z: next.z },
      });
    }
    flight.altitude = flight.position.y;
    flight.agl = flight.position.y - nextGround;
    return events;
  }

  // Clear of the ground: fly on.
  flight.position.copy(next);
  flight.altitude = flight.position.y;
  flight.agl = nextAgl;

  // The terrain has an edge; beyond it the aeroplane is out of the game and comes back on the strip.
  if (Math.abs(next.x) > 5200 || Math.abs(next.z) > 5200) {
    events.push({ type: 'leaving-area' });
  }
  if (flight.hull <= 0) {
    flight.crashed = true;
    events.push({ type: 'crash', reason: 'The airframe gave up.', impact: 0 });
  }
  return events;
}

/** Where the aircraft should sit for a screenshot or a restart, in world space. */
export function runwayStart(offset = 0.42, heading = 0) {
  return {
    x: RUNWAY.center.x,
    y: RUNWAY.elevation + 1,
    z: RUNWAY.center.z + RUNWAY.length * (offset - 0.5),
    heading,
    airborne: false,
  };
}

/** A ready-to-fly state in the air, used by shots and the fast sorties. */
export function airStart(x, z, altitude, heading, speed = 66) {
  return {
    x,
    z,
    y: Math.max(altitude, terrainHeight(x, z) + 120),
    heading,
    airborne: true,
    speed,
  };
}
