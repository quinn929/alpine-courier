// The cameras: a chase rig that leans with the wing and lags just enough to sell the speed, a
// cockpit eye that sits behind the panel with the airframe's buffet, an orbit for the title screen,
// and a crash rig that pulls up and back to show what happened. None of them ever fights the pilot:
// the chase corrects its own lag and never dips under the ground.

import * as THREE from 'three';
import { CAMERA } from './config.js';
import { clamp, damp } from './rng.js';
import { groundAt } from './terrain.js';
import { forwardVector, rightVector, upVector } from './physics.js';

export function createCameraRig(camera) {
  const target = new THREE.Vector3();
  const look = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const smoothUp = new THREE.Vector3(0, 1, 0);
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();

  let shake = 0;
  let fov = CAMERA.fovChase;
  let initialized = false;
  const state = { mode: 'chase', crashTime: 0, orbit: 0 };

  function chasePoint(flight, out, options = {}) {
    forwardVector(flight, forward);
    upVector(flight, up);
    rightVector(flight, right);
    return out
      .copy(flight.position)
      .addScaledVector(forward, -(options.back ?? CAMERA.chaseBack))
      .addScaledVector(up, options.up ?? CAMERA.chaseUp)
      .addScaledVector(right, options.side ?? CAMERA.chaseSide);
  }

  return {
    camera,
    state,
    addShake(amount) {
      shake = Math.min(1.4, shake + amount);
    },
    setMode(mode) {
      state.mode = mode;
      if (mode === 'cockpit') {
        camera.fov = CAMERA.fovCockpit;
        camera.updateProjectionMatrix();
      }
    },
    /** Put the rig exactly where it belongs, with no lag: used by the screenshot scenes. */
    snap(flight, mode = state.mode) {
      state.mode = mode;
      chasePoint(flight, target);
      camera.position.copy(target);
      forwardVector(flight, forward);
      camera.up.set(0, 1, 0);
      camera.lookAt(flight.position.clone().addScaledVector(forward, 24));
      smoothUp.set(0, 1, 0);
      initialized = true;
    },
    update(dt, flight, options = {}) {
      const mode = options.mode ?? state.mode;
      const time = options.time ?? 0;
      const speedRatio = clamp(flight.speed / 100, 0, 1.3);

      if (mode === 'orbit' || mode === 'title') {
        state.orbit = options.orbitAngle !== undefined ? options.orbitAngle : state.orbit + dt * 0.16;
        const radius = options.orbitRadius ?? CAMERA.titleOrbitRadius;
        const height = options.orbitHeight ?? CAMERA.titleOrbitHeight;
        const px = flight.position.x + Math.cos(state.orbit) * radius;
        const pz = flight.position.z + Math.sin(state.orbit) * radius;
        const py = flight.position.y + height;
        camera.position.lerp(new THREE.Vector3(px, py, pz), initialized ? 1 - Math.exp(-6 * dt) : 1);
        look.copy(flight.position).add(new THREE.Vector3(0, 2.4, 0));
        camera.up.set(0, 1, 0);
        camera.lookAt(look);
        camera.fov = damp(camera.fov, 46, 6, dt);
        camera.updateProjectionMatrix();
        smoothUp.set(0, 1, 0);
        initialized = true;
        return;
      }

      if (mode === 'cockpit') {
        forwardVector(flight, forward);
        upVector(flight, up);
        rightVector(flight, right);
        const buffet = flight.stalled ? 0.03 : 0.004 + speedRatio * 0.006;
        eye
          .copy(flight.position)
          .addScaledVector(up, CAMERA.cockpitEye.y)
          .addScaledVector(forward, CAMERA.cockpitEye.z)
          .addScaledVector(right, CAMERA.cockpitEye.x);
        camera.position.copy(eye);
        // The eye is fixed to the airframe, but the horizon gets a small buffet at the edges.
        aim.copy(eye).addScaledVector(forward, 80).addScaledVector(up, 1.2);
        aim.x += Math.sin(time * 37) * buffet * 6;
        aim.y += Math.sin(time * 41 + 1.3) * buffet * 4;
        camera.up.copy(up);
        camera.lookAt(aim);
        camera.fov = damp(camera.fov, CAMERA.fovCockpit + speedRatio * 2.5, 8, dt);
        camera.updateProjectionMatrix();
        smoothUp.copy(up);
        initialized = true;
        return;
      }

      // ---- chase ----
      chasePoint(flight, target, options);
      forwardVector(flight, forward);
      upVector(flight, up);
      rightVector(flight, right);

      const ground = groundAt(target.x, target.z) + 4.5;
      if (target.y < ground) target.y = ground;

      if (!initialized) {
        camera.position.copy(target);
        smoothUp.set(0, 1, 0);
        initialized = true;
      } else {
        const lag = CAMERA.chaseLag + (1 - speedRatio) * 1.4;
        camera.position.x = damp(camera.position.x, target.x, lag, dt);
        camera.position.y = damp(camera.position.y, target.y, lag * 1.15, dt);
        camera.position.z = damp(camera.position.z, target.z, lag, dt);
      }

      // Look a little ahead of the nose, so the horizon sits up in the frame at speed.
      look.copy(flight.position).addScaledVector(forward, 30).addScaledVector(up, 2.2);
      // Keep the camera's up between the world and the wing: banked, but never sideways.
      smoothUp.lerp(up, 1 - Math.exp(-3.6 * dt)).normalize();
      smoothUp.lerp(new THREE.Vector3(0, 1, 0), 1 - Math.exp(-0.9 * dt)).normalize();
      camera.up.copy(smoothUp);
      camera.lookAt(look);

      const wantedFov = CAMERA.fovChase + speedRatio * 7 + (flight.stalled ? -2 : 0);
      fov = damp(fov, wantedFov, 2.4, dt);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    /** Frame a crash: pull up and back from the wreck, looking down at it. */
    updateCrash(dt, position) {
      state.crashTime += dt;
      const back = Math.min(90, 28 + state.crashTime * 6);
      const high = Math.min(70, 18 + state.crashTime * 5);
      eye.set(position.x - back * 0.5, position.y + high, position.z + back * 0.9);
      camera.position.lerp(eye, 1 - Math.exp(-2.2 * dt));
      look.copy(position).add(new THREE.Vector3(0, 4, 0));
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
      camera.fov = damp(camera.fov, 52, 2, dt);
      camera.updateProjectionMatrix();
    },
    applyShake(dt, time) {
      if (shake <= 0.001) return;
      shake = Math.max(0, shake - dt * 1.5);
      const sx = Math.sin(time * 61) * shake * 0.55;
      const sy = Math.sin(time * 47 + 2.1) * shake * 0.45;
      const sz = Math.sin(time * 53 + 4.2) * shake * 0.3;
      camera.position.x += sx;
      camera.position.y += sy;
      camera.position.z += sz;
    },
    get shake() {
      return shake;
    },
  };
}
