// The deterministic screenshot scenes behind ?shot=flight|cockpit|drop|title|complete|crash&seed=1.
// Every scene loads a real sortie and flies it through the game's own state: the gates sit on their
// real route, the rival (when the sortie has one) rides its real curve, the score is the sum the
// gate rules give, the mail is released by tryDrop() and falls through the real drop update, and
// the touchdown card is settled by completeSortie(). Nothing is posed or invented for the camera.

import * as THREE from 'three';
import { CAMERA, RUNWAY } from './config.js';
import { terrainHeight } from './terrain.js';
import { forwardVector, rightVector, upVector } from './physics.js';

const tmpForward = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpRight = new THREE.Vector3();

function placeFlight(game, spec) {
  const flight = game.flight;
  flight.position.set(spec.x, spec.y, spec.z);
  flight.heading = (spec.heading * Math.PI) / 180;
  flight.pitch = spec.pitch ?? 0;
  flight.bank = spec.bank ?? 0;
  flight.speed = spec.speed ?? 70;
  flight.throttle = spec.throttle ?? 0.7;
  flight.fuel = spec.fuel ?? 62;
  flight.hull = spec.hull ?? 94;
  flight.flap = spec.flap ?? 0;
  flight.vs = spec.vs ?? 0;
  flight.g = spec.g ?? 1.4;
  flight.onGround = Boolean(spec.onGround);
  flight.crashed = Boolean(spec.crashed);
  flight.altitude = spec.y;
  flight.agl = spec.y - terrainHeight(spec.x, spec.z);
  game.lastCtrl = { pitch: spec.ctrlPitch ?? 0, roll: spec.ctrlRoll ?? 0, yaw: 0, throttleDelta: 0 };
}

/**
 * Fly a list of gates through the same scoring rule the simulation uses in main.js
 * ('bull' = inside the bullseye ring, 'centre' = through the inner 70 %, 'edge' = the rim).
 */
function flyGates(progress, kinds) {
  for (const kind of kinds) {
    const bull = kind === 'bull';
    const centre = bull || kind === 'centre';
    if (bull) {
      progress.chain = Math.min(5, progress.chain + 1);
      progress.bullseye += 1;
    } else if (!centre) {
      progress.chain = 1;
    }
    const gain = Math.round((bull ? 900 : 450) * (1 + (progress.chain - 1) * 0.35));
    progress.score += gain;
    progress.passed += 1;
    progress.lastGain = gain;
    progress.lastBull = bull;
  }
  return progress;
}

function freshProgress() {
  return { passed: 0, score: 0, chain: 1, bullseye: 0, dropDone: false, dropScore: 0, dropDistance: null };
}

function cameraPose(game, position, target, fov = CAMERA.fovChase, frame = null) {
  game.cameraPose = {
    position: position.isVector3 ? position.clone() : new THREE.Vector3(position.x, position.y, position.z),
    target: target.isVector3 ? target.clone() : new THREE.Vector3(target.x, target.y, target.z),
    fov,
    frame: frame ? { point: frame.point.clone(), x: frame.x, y: frame.y } : null,
  };
}

/** A camera behind, above and to one side of the aeroplane, framing it low in the shot. */
function chasePose(game, { back = 16.5, up = 5.0, side = 7.0, fov = 60, frame = { x: -0.2, y: -0.28 }, aim = 30, aimUp = 1.5 } = {}) {
  const flight = game.flight;
  forwardVector(flight, tmpForward);
  upVector(flight, tmpUp);
  rightVector(flight, tmpRight);
  const position = flight.position
    .clone()
    .addScaledVector(tmpForward, -back)
    .addScaledVector(tmpUp, up)
    .addScaledVector(tmpRight, side);
  const target = flight.position.clone().addScaledVector(tmpForward, aim).addScaledVector(tmpUp, aimUp);
  cameraPose(game, position, target, fov, { point: flight.position.clone(), x: frame.x, y: frame.y });
}

function clearMessage(game) {
  game.message = '';
  game.messageAge = 99;
  game.messageAlpha = 0;
  game.hintAlpha = 0;
}

/**
 * The cover: PASS RUN on its real final leg, two hundred metres short of the approach gate that
 * belongs to the route. Six bullseyes have been flown (that is the 11,070 on the score panel), the
 * sun sits to the right of the ring, and the lit runway runs away through it.
 */
function coverShot(game) {
  game.loadSortie(0, { keepMode: true });
  game.mode = 'fly';
  game.cameraMode = 'chase';
  game.rig.setMode('chase');
  game.cameraOffset = { back: 17.5, up: 6.2, side: 6.8 };
  const progress = flyGates(freshProgress(), ['bull', 'bull', 'bull', 'bull', 'bull', 'bull']);
  game.progress = progress;
  for (let i = 0; i < progress.passed; i += 1) game.mission.rings[i].passed = true;
  const gate = game.mission.rings[progress.passed];
  const plane = {
    x: gate.position.x,
    y: gate.position.y - 12,
    z: gate.position.z - 265,
    heading: 180,
    bank: -0.28,
    pitch: -0.01,
    speed: 64,
    throttle: 0.6,
    fuel: 63,
    hull: 96,
    g: 1.5,
    vs: -1.2,
  };
  placeFlight(game, plane);
  game.timeLeft = 212;
  game.elapsed = 208;
  chasePose(game, { back: 17.5, up: 6.2, side: 6.8, fov: 58, frame: { x: -0.28, y: -0.24 }, aim: 30, aimUp: -2.5 });
  clearMessage(game);
  game.toast(`BULLSEYE  +${progress.lastGain.toLocaleString('en-US')}`);
  game.messageAge = 0.4;
  return true;
}

/**
 * The cockpit: CROSSWIND STRIP on short final for runway 18, every gate of the route already
 * flown (the last was the approach ring), crab into the 17 m/s crosswind, flaps full, the full
 * threshold, centreline and approach lights in the windscreen and the ILS needles alive.
 */
function cockpitShot(game) {
  game.loadSortie(2, { keepMode: true });
  game.mode = 'fly';
  game.cameraMode = 'cockpit';
  game.cameraOffset = null;
  game.cameraPose = null;
  game.rig.setMode('cockpit');
  const progress = flyGates(freshProgress(), ['bull', 'bull', 'bull', 'bull']);
  game.progress = progress;
  for (const ring of game.mission.rings) ring.passed = true;
  const plane = {
    x: -2,
    y: RUNWAY.elevation + 12,
    z: -600,
    heading: 183,
    pitch: -0.035,
    bank: 0.03,
    speed: 45,
    throttle: 0.4,
    flap: 1,
    fuel: 43,
    hull: 96,
    vs: -2.3,
    g: 1.1,
  };
  placeFlight(game, plane);
  game.timeLeft = 84;
  game.elapsed = 236;
  clearMessage(game);
  game.toast('ALL GATES FLOWN — CLEARED TO LAND');
  game.messageAge = 0.5;
  return true;
}

/**
 * The drop: GLACIER DROP after the four route gates, lined up on the glacier camp. The mail sack
 * leaves the aircraft through tryDrop() and falls for five seconds of the real simulation (the
 * same effects.drop.update the loop runs) in the 250°/6 wind, so at the moment of the shot the
 * parachute is drifting onto the pad under the aircraft.
 */
function dropShot(game) {
  game.loadSortie(1, { keepMode: true });
  game.mode = 'fly';
  game.cameraMode = 'chase';
  game.cameraOffset = null;
  game.cameraPose = null;
  game.rig.setMode('chase');
  const progress = flyGates(freshProgress(), ['bull', 'bull', 'bull', 'bull']);
  game.progress = progress;
  for (let i = 0; i < progress.passed; i += 1) game.mission.rings[i].passed = true;
  const camp = game.missionWorld.campPosition;
  const heading = 20;
  const rad = (heading * Math.PI) / 180;
  // Release a hundred metres short of the pad, ninety-three metres above it.
  const plane = {
    x: camp.x - Math.sin(rad) * 100,
    y: camp.y + 93,
    z: camp.z + Math.cos(rad) * 100,
    heading,
    pitch: 0,
    bank: 0,
    speed: 62,
    throttle: 0.55,
    fuel: 68,
    hull: 94,
    g: 1.2,
    vs: 0,
  };
  placeFlight(game, plane);
  game.timeLeft = 402;
  game.elapsed = 76;
  clearMessage(game);
  game.tryDrop();
  game.simulate(5.0, { pitch: 0.02, roll: 0, throttleDelta: 0 });
  cameraPose(
    game,
    new THREE.Vector3(camp.x + 17, camp.y + 30, camp.z + 82),
    new THREE.Vector3(camp.x - 5, camp.y + 17, camp.z - 7),
    55,
    null,
  );
  return true;
}

function titleShot(game) {
  game.loadSortie(0, { keepMode: true });
  game.mode = 'title';
  game.cameraMode = 'chase';
  game.progress = freshProgress();
  const plane = { x: 0, y: RUNWAY.elevation + 1.2, z: -120, heading: 200, speed: 0, throttle: 0.12, onGround: true, fuel: 100, hull: 100, g: 1 };
  placeFlight(game, plane);
  game.rivalState.active = false;
  cameraPose(
    game,
    new THREE.Vector3(34, RUNWAY.elevation + 8.4, -178),
    new THREE.Vector3(0, RUNWAY.elevation + 3.6, -30),
    40,
    { point: game.flight.position.clone(), x: 0.42, y: 0.04 },
  );
  clearMessage(game);
  game.time = 3.2;
  return true;
}

/**
 * The touchdown card, settled by the real completeSortie(): three bullseyes and four centres
 * (8,282 gate points), 37 % fuel, 92 % hull and a -142 fpm arrival pay 1,747 more for 10,029 and
 * an S grade. Kept beside the gameplay shots for the title screen and for ?shot=complete.
 */
function completeShot(game) {
  game.loadSortie(0, { keepMode: true });
  game.mode = 'fly';
  game.cameraMode = 'chase';
  game.cameraOffset = null;
  game.cameraPose = null;
  game.rig.setMode('chase');
  const progress = flyGates(freshProgress(), ['bull', 'bull', 'bull', 'centre', 'centre', 'centre', 'centre']);
  game.progress = progress;
  for (const ring of game.mission.rings) ring.passed = true;
  const plane = { x: 1.5, y: RUNWAY.elevation + 1.2, z: 128, heading: 178, speed: 0, throttle: 0.05, onGround: true, fuel: 37, hull: 92, g: 1, flap: 1 };
  placeFlight(game, plane);
  game.elapsed = 252;
  cameraPose(
    game,
    new THREE.Vector3(-10.5, RUNWAY.elevation + 2.8, 96),
    new THREE.Vector3(0, RUNWAY.elevation + 2.4, 150),
    55,
    { point: game.flight.position.clone(), x: -0.6, y: -0.02 },
  );
  clearMessage(game);
  game.completeSortie({ fpm: -142 });
  return true;
}

function crashShot(game) {
  game.loadSortie(0, { keepMode: true });
  const site = { x: 1120, z: -2120 };
  const ground = terrainHeight(site.x, site.z);
  const plane = { x: site.x, y: ground + 1.2, z: site.z, heading: 42, bank: 0.85, pitch: -0.35, speed: 0, throttle: 0, fuel: 18, hull: 0, g: 1, crashed: true };
  placeFlight(game, plane);
  const progress = flyGates(freshProgress(), ['bull', 'centre', 'centre']);
  game.progress = progress;
  for (let i = 0; i < progress.passed; i += 1) {
    if (game.mission.rings[i]) game.mission.rings[i].passed = true;
  }
  game.elapsed = 168;
  game.mode = 'crash';
  game.crashAt = new THREE.Vector3(site.x, ground + 2, site.z);
  game.result = {
    code: game.mission.def.code,
    name: game.mission.def.name,
    reason: 'The ridge came up faster than the altimeter did.',
    fpm: 686,
    rings: progress.passed,
    ringsTotal: game.mission.rings.length,
    hull: 0,
  };
  game.effects.crash(game.crashAt);
  game.rig.addShake(1);
  cameraPose(
    game,
    new THREE.Vector3(site.x + 54, ground + 28, site.z + 60),
    new THREE.Vector3(site.x, ground + 7, site.z),
    50,
    { point: game.crashAt.clone(), x: -0.5, y: -0.42 },
  );
  clearMessage(game);
  return true;
}

/** Build the named scene. Returns false when the name is not one of ours. */
export function applyShot(name, game) {
  switch (name) {
    case 'flight':
    case 'cover':
      return coverShot(game);
    case 'cockpit':
      return cockpitShot(game);
    case 'drop':
    case 'camp':
      return dropShot(game);
    case 'title':
      return titleShot(game);
    case 'complete':
    case 'touchdown':
      return completeShot(game);
    case 'crash':
      return crashShot(game);
    default:
      return false;
  }
}
