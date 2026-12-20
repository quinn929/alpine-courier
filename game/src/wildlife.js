// Wild life for the pass: a flock of alpine choughs that wheel over the approach, wings working,
// banking into their turns. They are the first thing that tells a pilot the mountain is inhabited
// before the strip comes into view.

import * as THREE from 'three';
import { RUNWAY } from './config.js';

export function createWildlife(scene) {
  const group = new THREE.Group();
  group.name = 'WildLife';
  const backMaterial = new THREE.MeshLambertMaterial({ color: '#2b3038' });
  const wingMaterial = new THREE.MeshLambertMaterial({ color: '#3b414b', side: THREE.DoubleSide });
  const breastMaterial = new THREE.MeshLambertMaterial({ color: '#eceae2' });
  const birds = [];

  for (let i = 0; i < 6; i += 1) {
    const bird = new THREE.Group();
    bird.name = `Chough${i + 1}`;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 1.5), backMaterial);
    bird.add(body);
    const breast = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.52), breastMaterial);
    breast.position.set(0, -0.09, -0.5);
    bird.add(breast);
    const wings = [];
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(side * 0.16, 0.06, 0);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.64), wingMaterial);
      wing.position.set(side * 0.68, 0, 0.04);
      hinge.add(wing);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.4), backMaterial);
      tip.position.set(side * 1.44, 0, 0.14);
      hinge.add(tip);
      bird.add(hinge);
      wings.push({ hinge, side });
    }
    group.add(bird);
    birds.push({
      bird,
      wings,
      radius: 58 + (i % 3) * 20 + i * 4,
      height: 42 + (i % 4) * 13,
      phase: (i / 6) * Math.PI * 2 + i * 0.35,
      speed: 0.17 + (i % 3) * 0.022,
      flapRate: 2.4 + (i % 3) * 0.5,
    });
  }
  scene.add(group);

  // They wheel over the 36 threshold, where a pilot on final sees them against the ridge.
  const centreX = 78;
  const centreZ = -700;

  return {
    group,
    update(time) {
      for (const bird of birds) {
        const angle = bird.phase + time * bird.speed;
        const x = centreX + Math.cos(angle) * bird.radius;
        const z = centreZ + Math.sin(angle) * bird.radius;
        const y = RUNWAY.elevation + bird.height + Math.sin(time * 0.37 + bird.phase) * 4.5;
        // Face along the circle, and bank into the turn.
        const heading = Math.atan2(-Math.sin(angle), -Math.cos(angle));
        bird.bird.position.set(x, y, z);
        bird.bird.rotation.set(0, -heading, -0.26, 'YXZ');
        const flap = Math.sin(time * bird.flapRate + bird.phase * 3.1) * 0.6;
        for (const wing of bird.wings) wing.hinge.rotation.z = wing.side * flap;
      }
    },
  };
}
