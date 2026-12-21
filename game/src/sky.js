// The sky: one gradient dome that carries the low sun, its halo and the haze band, a drift of soft
// cloud banks, the stars that come out for the night run, and the lights and fog that keep the
// mountain, the aircraft and the sky in one palette.

import * as THREE from 'three';
import { COLORS, WORLD } from './config.js';
import { mulberry32 } from './rng.js';

/** A unit vector pointing at the sun, in the game's axes (heading 0 = −Z, 180 = +Z). */
export function sunDirection() {
  const az = (SUN.azimuth * Math.PI) / 180;
  const el = (SUN.elevation * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

function cloudTexture(lit) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const rand = mulberry32(lit ? 9137 : 4111);
  const puffs = 18;
  for (let i = 0; i < puffs; i += 1) {
    const px = size * (0.18 + rand() * 0.64);
    const py = size * (0.42 + (rand() - 0.5) * 0.26);
    const r = size * (0.1 + rand() * 0.19);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    const alpha = lit ? 0.22 + rand() * 0.16 : 0.12 + rand() * 0.1;
    g.addColorStop(0, lit ? `rgba(255, 236, 214, ${alpha})` : `rgba(150, 150, 176, ${alpha})`);
    g.addColorStop(0.6, lit ? `rgba(255, 210, 178, ${alpha * 0.5})` : `rgba(120, 124, 150, ${alpha * 0.4})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Cloud banks laid in two decks: warm sunlit tops and cool shaded undersides. */
function buildClouds() {
  const group = new THREE.Group();
  group.name = 'CloudDeck';
  const lit = cloudTexture(true);
  const shade = cloudTexture(false);
  const rand = mulberry32(5077);
  for (let i = 0; i < 34; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = 2200 + rand() * 6200;
    const y = 1750 + rand() * 900;
    const scale = 900 + rand() * 1700;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: i % 3 === 0 ? shade : lit,
        transparent: true,
        opacity: i % 3 === 0 ? 0.4 : 0.6,
        depthWrite: false,
        blending: i % 3 === 0 ? THREE.NormalBlending : THREE.AdditiveBlending,
        fog: false,
      }),
    );
    sprite.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    sprite.scale.set(scale, scale * (0.35 + rand() * 0.2), 1);
    group.add(sprite);
  }
  // A low veil in the gorge: the valley fills with light before the sun clears the ridge.
  for (let i = 0; i < 12; i += 1) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: shade,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        fog: false,
      }),
    );
    const angle = (i / 12) * Math.PI * 2;
    sprite.position.set(Math.cos(angle) * 1500, 760 + rand() * 160, Math.sin(angle) * 1900);
    sprite.scale.set(1400, 240, 1);
    group.add(sprite);
  }
  // A lit bank around the low sun, so the dusk sky carries structure above the peaks.
  const rand3 = mulberry32(6301);
  for (let i = 0; i < 7; i += 1) {
    const az = ((196 + (i - 3) * 12) * Math.PI) / 180;
    const radius = 3300 + rand3() * 1800;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lit,
        transparent: true,
        opacity: 0.3 + rand3() * 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    sprite.position.set(Math.sin(az) * radius, 1280 + rand3() * 780, -Math.cos(az) * radius);
    sprite.scale.set(1500 + rand3() * 1400, 240 + rand3() * 240, 1);
    group.add(sprite);
  }

  // Valley mist: low warm banks lying in the gorge below the strip, so the pass has depth.
  const rand2 = mulberry32(8811);
  for (let i = 0; i < 10; i += 1) {
    const mist = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: lit,
        transparent: true,
        opacity: 0.15 + rand2() * 0.09,
        depthWrite: false,
      }),
    );
    mist.position.set(-900 + rand2() * 1500, 985 + rand2() * 120, -2400 + i * 420 + rand2() * 200);
    mist.scale.set(1500 + rand2() * 600, 170 + rand2() * 60, 1);
    group.add(mist);
  }
  return group;
}

function buildStars() {
  const rand = mulberry32(2251);
  const count = 420;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.05 + rand() * 0.95);
    const r = 9000;
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: '#dfeaff',
    size: 26,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(geometry, material);
  stars.name = 'Stars';
  return stars;
}

/** Build the sky, its light and the scene's fog. `setNight` fades the whole rig into blue hour. */
export function buildSky(scene, renderer) {
  const uniforms = {
    uZenith: { value: new THREE.Color(COLORS.skyZenith) },
    uMid: { value: new THREE.Color(COLORS.skyMid) },
    uHorizon: { value: new THREE.Color(COLORS.skyHorizon) },
    uLow: { value: new THREE.Color(COLORS.skyLow) },
    uSunColor: { value: new THREE.Color(COLORS.sun) },
    uGlowColor: { value: new THREE.Color('#ff9a4a') },
    uSunDir: { value: sunDirection() },
    uNight: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(15000, 40, 26),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  dome.name = 'SkyDome';
  dome.frustumCulled = false;
  scene.add(dome);

  const clouds = buildClouds();
  scene.add(clouds);
  const stars = buildStars();
  scene.add(stars);

  const sun = new THREE.DirectionalLight('#ffd2a2', 2.6);
  sun.position.copy(sunDirection()).multiplyScalar(4000);
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);
  const fill = new THREE.HemisphereLight('#bcd6ff', '#4a3a2c', 1.7);
  scene.add(fill);
  scene.add(new THREE.AmbientLight('#c8d8f0', 0.35));
  // A cool sky-bounce from behind the lens lifts the shaded side of the aeroplane and the north faces of the snow.
  const rim = new THREE.DirectionalLight('#9cc2f4', 1.05);
  rim.position.set(-1600, 1900, -2800);
  scene.add(rim);

  scene.fog = new THREE.Fog(new THREE.Color('#d8a98d'), WORLD.hazeNear, WORLD.hazeFar);
  scene.fog.color.set('#d9ab8c');

  let night = 0;
  return {
    dome,
    clouds,
    stars,
    sun,
    fill,
    uniforms,
    sunDirection: sunDirection(),
    setNight(amount) {
      night = amount;
      uniforms.uNight.value = amount;
      stars.material.opacity = amount * 0.95;
      sun.intensity = 2.6 * (1 - amount * 0.9) + 0.12;
      fill.intensity = 1.7 * (1 - amount * 0.55);
      scene.fog.color.lerpColors(new THREE.Color('#d9ab8c'), new THREE.Color('#16233c'), amount);
      scene.fog.near = WORLD.hazeNear * (1 - amount * 0.4);
      scene.fog.far = WORLD.hazeFar * (1 - amount * 0.45);
      renderer.setClearColor(scene.fog.color);
    },
    get night() {
      return night;
    },
    update(time) {
      // A slow drift keeps the cloud deck alive without ever moving the landmarks.
      clouds.rotation.y = time * 0.0018;
      dome.position.set(0, 0, 0);
    },
  };
}


// ---- The sun's bearing and the sky-dome shader sources ----
export const SUN = { azimuth: 196, elevation: 13.5 }; // degrees: south-south-west, clear of the southern range

const SKY_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const SKY_FRAGMENT = `
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uLow;
uniform vec3 uSunColor;
uniform vec3 uGlowColor;
uniform vec3 uSunDir;
uniform float uNight;
varying vec3 vDir;

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  vec3 sky = mix(uHorizon, uMid, smoothstep(-0.02, 0.26, h));
  sky = mix(sky, uZenith, smoothstep(0.2, 0.9, h));
  sky = mix(sky, uLow, smoothstep(0.1, -0.2, h));

  // The sun: a hot core, an amber corona and a wide warm veil across the haze.
  float d = max(dot(dir, normalize(uSunDir)), 0.0);
  sky += uSunColor * pow(d, 900.0) * 1.6;
  sky += uGlowColor * pow(d, 34.0) * 0.5;
  sky += uGlowColor * pow(d, 5.0) * 0.14;
  sky += uGlowColor * pow(d, 1.6) * 0.03;

  // A band of warm light lying along the horizon under the sun.
  float band = exp(-pow((h - 0.015) * 26.0, 2.0)) * pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0);
  sky += vec3(1.0, 0.5, 0.24) * band * 0.26 * (1.0 - uNight * 0.86);

  // Night: keep a little moon-blue in the gradient rather than going black.
  sky = mix(sky, vec3(0.015, 0.028, 0.06), uNight * 0.86);
  // The uniforms are linear-sRGB; a raw ShaderMaterial writes straight to the framebuffer, so
  // encode to sRGB here rather than letting the dome come out almost black.
  gl_FragColor = vec4(pow(max(sky, vec3(0.0)), vec3(0.4545)), 1.0);
}`;
