// Every number the game is tuned by, in one place: the world's scale, the airstrip at the top of
// the pass, the aircraft's flight model, the camera rigs, the palette and the five sorties.
// Units are metres, seconds and radians; the HUD converts to feet, knots and feet per minute.

export const WORLD = {
  size: 11000, // the terrain square, metres, centred on the airstrip
  segments: 216, // heightfield resolution: 216 × 216 quads
  valleyFloor: 520, // the lowest ground in the gorge
  snowLine: 1150, // above this, snow lies on anything not too steep
  treeLine: 940, // pines stop here
  lakeLevel: 632, // the glacier lake's surface
  hazeNear: 900, // fog starts
  hazeFar: 7600, // and swallows the far range
};

export const RUNWAY = {
  center: { x: 0, z: 0 },
  elevation: 1210, // the plateau the strip is cut into, metres
  length: 1020,
  width: 30,
  heading: 180, // runway 18: the landing direction points south (+Z)
  shoulder: 46,
  flatRadius: 780, // terrain is levelled inside this radius of the centre
  blendRadius: 520, // and eases back to the mountain over this band
};

export const AIRCRAFT = {
  cruiseSpeed: 68, // m/s, ~132 kt
  maxSpeed: 108, // m/s, ~210 kt
  stallSpeed: 31, // m/s, ~60 kt
  approachSpeed: 45, // m/s, ~88 kt
  thrust: 9.4, // m/s² at full throttle
  drag: 0.00082, // quadratic drag: a = thrust − drag·v²
  brakeDrag: 0.055, // rolling friction while the skis are on the strip
  pitchRateSlow: 0.92, // rad/s with the nose slow
  pitchRateFast: 0.58, // rad/s at cruise and above
  rollRate: 2.05, // rad/s
  yawRate: 0.42, // rad/s, rudder authority
  maxBank: 1.15, // rad, ~66°: beyond this the wing starts to give up
  gLimit: 6.2, // indicated G that starts to cost hull
  fuelCapacity: 100,
  fuelBurnFull: 0.62, // units/s at full throttle
  fuelBurnIdle: 0.1, // units/s with the throttle closed
  hullCapacity: 100,
  touchdownSink: 3.4, // m/s: a kinder arrival than this is safe
  crashSink: 8.4, // m/s: a harder one is a crash
  takeoffSpeed: 44, // m/s
  groundSteer: 0.34, // rad/s nose-wheel steering while rolling
};

export const CAMERA = {
  fovChase: 58,
  fovCockpit: 72,
  chaseBack: 21,
  chaseUp: 5.4,
  chaseSide: 1.6,
  chaseLag: 3.4, // how quickly the chase rig follows, per second
  cockpitEye: { x: 0, y: 0.62, z: 0.42 },
  titleOrbitRadius: 46,
  titleOrbitHeight: 12,
};

export const HUD = {
  font: '"Helvetica Neue", "Inter", "Segoe UI", Arial, sans-serif',
  cyan: '#a8ecff',
  ice: '#e8fbff',
  amber: '#ffc46b',
  gold: '#ffe2a4',
  alarm: '#ff6a54',
  green: '#8affc0',
  dim: 'rgba(168, 236, 255, 0.45)',
  panel: 'rgba(6, 16, 26, 0.58)',
  edge: 'rgba(168, 236, 255, 0.34)',
};

export const COLORS = {
  skyZenith: '#16305f',
  skyMid: '#4b6a9e',
  skyHorizon: '#ff9d68',
  skyLow: '#ffd2a2',
  sun: '#fff0c9',
  sunHalo: '#ffb066',
  cloudLit: '#ffe0c4',
  cloudShade: '#8e8ba6',
  snow: '#f4ecdf',
  snowShade: '#b7cbe2',
  rock: '#7b7365',
  rockDark: '#5a5a62',
  pine: '#22402f',
  pineSnow: '#8aa39b',
  meadow: '#5d6f42',
  water: '#3d6c84',
  asphalt: '#4a4d53',
  marking: '#f3efe4',
  runwayLight: '#fff3c9',
  papiRed: '#ff4d3a',
  papiWhite: '#fffaf0',
  ringAmber: '#ff9f3d',
  ringCore: '#ffe9b8',
  rival: '#c8452f',
  courierTop: '#f6f1e6',
  courierBelly: '#22374f',
  courierAccent: '#e8542c',
  glass: '#8fb6c9',
};

// The five sorties. Rings are laid by missions.js from these route tables; the numbers here are
// the brief, the clock, the wind, and the few things the HUD and the judge need to recognise.
export const SORTIES = [
  {
    id: 'pass-run',
    code: '01',
    name: 'PASS RUN',
    brief: 'Thread the high-pass gates, then put it down on the strip.',
    detail: 'Six gates over the col, the approach gate, then a landing at Kessel Pass.',
    rings: 6,
    seconds: 420,
    wind: { speed: 4, from: 210 },
    night: false,
    rival: false,
    drop: false,
  },
  {
    id: 'glacier-drop',
    code: '02',
    name: 'GLACIER DROP',
    brief: 'Fly the gorge, drop the mail sack on the camp, get home.',
    detail: 'Four gates to the glacier, then press G over the camp — the closer the drop, the more it pays.',
    rings: 4,
    seconds: 480,
    wind: { speed: 6, from: 250 },
    night: false,
    rival: false,
    drop: true,
  },
  {
    id: 'crosswind-strip',
    code: '03',
    name: 'CROSSWIND STRIP',
    brief: 'A hard crosswind, three approach gates, one chance at the numbers.',
    detail: 'Winds 17 m/s across 18; keep the crab, kick straight at the fence.',
    rings: 3,
    seconds: 360,
    wind: { speed: 17, from: 265 },
    night: false,
    rival: false,
    drop: false,
  },
  {
    id: 'ridge-sprint',
    code: '04',
    name: 'RIDGE SPRINT',
    brief: 'Race the red courier along the sawtooth. Eight gates, no mistake.',
    detail: 'Beat the rival to the last gate before the clock empties.',
    rings: 8,
    seconds: 300,
    wind: { speed: 7, from: 185 },
    night: false,
    rival: true,
    drop: false,
  },
  {
    id: 'night-beacon',
    code: '05',
    name: 'NIGHT BEACON',
    brief: 'The last run of the day: five lit gates and a black-hole landing.',
    detail: 'Runway and beacon lit; watch the PAPI on short final.',
    rings: 5,
    seconds: 420,
    wind: { speed: 5, from: 195 },
    night: true,
    rival: false,
    drop: false,
  },
];


// The seed under the mountain: the terrain, clouds, trees and birds all derive from it.
export const SEED = 20261220;
