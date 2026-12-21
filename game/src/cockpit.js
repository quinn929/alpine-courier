// The cockpit: a real frame around the pilot's eyes (glareshield, A-pillars, door posts, yoke,
// throttle quadrant) and a panel of live instruments drawn to a canvas and lit as a texture, so
// the gauges glow like backlit glass instead of looking painted on. The panel is redrawn ten times
// a second: airspeed, attitude, altimeter, HSI with the ILS needles, VSI, fuel and hull, the
// annunciators and the radio stack.

import * as THREE from 'three';
import { CAMERA } from './config.js';

function circle(ctx, x, y, r, fill, stroke, width = 2) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function text(ctx, value, x, y, size, color, align = 'center', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function tick(ctx, cx, cy, angle, rInner, rOuter, color, width = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(cx + Math.sin(angle) * rInner, cy - Math.cos(angle) * rInner);
  ctx.lineTo(cx + Math.sin(angle) * rOuter, cy - Math.cos(angle) * rOuter);
  ctx.stroke();
}

function needle(ctx, cx, cy, angle, length, width, color, tail = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-width / 2, tail);
  ctx.lineTo(-width / 2, -length);
  ctx.lineTo(0, -length - width * 1.7);
  ctx.lineTo(width / 2, -length);
  ctx.lineTo(width / 2, tail);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function bezel(ctx, cx, cy, r) {
  const gradient = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r * 1.05);
  gradient.addColorStop(0, '#20272f');
  gradient.addColorStop(1, '#0a0f14');
  circle(ctx, cx, cy, r, gradient, '#5f7280', 3);
  circle(ctx, cx, cy, r * 0.975, null, 'rgba(159, 232, 255, 0.45)', 1);
}

function airspeed(ctx, cx, cy, r, knots) {
  bezel(ctx, cx, cy, r);
  const arcs = [
    { from: 40, to: 62, color: 'rgba(255, 255, 255, 0.75)' },
    { from: 62, to: 132, color: 'rgba(120, 255, 170, 0.75)' },
    { from: 132, to: 180, color: 'rgba(255, 214, 120, 0.8)' },
  ];
  for (const arc of arcs) {
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, (arc.from / 200) * Math.PI * 2 - Math.PI, (arc.to / 200) * Math.PI * 2 - Math.PI);
    ctx.stroke();
  }
  for (let k = 0; k <= 200; k += 10) {
    const angle = (k / 200) * Math.PI * 2 - Math.PI;
    const major = k % 40 === 0;
    tick(ctx, cx, cy, angle, r * (major ? 0.66 : 0.76), r * 0.9, major ? ICE : 'rgba(234, 252, 255, 0.6)', major ? 3 : 1.5);
    if (major) {
      text(
        ctx,
        String(k),
        cx + Math.sin(angle) * r * 0.53,
        cy - Math.cos(angle) * r * 0.53,
        r * 0.2,
        ICE,
      );
    }
  }
  needle(ctx, cx, cy, (Math.min(knots, 220) / 200) * Math.PI * 2 - Math.PI, r * 0.76, 6, AMBER, r * 0.14);
  circle(ctx, cx, cy, r * 0.07, '#0a0f14', '#71808c', 2);
  text(ctx, 'AIRSPEED', cx, cy + r * 0.52, r * 0.15, 'rgba(159, 232, 255, 0.75)', 'center', '700');
  text(ctx, 'KIAS', cx, cy + r * 0.68, r * 0.13, 'rgba(159, 232, 255, 0.5)');
}

function attitude(ctx, cx, cy, r, pitch, bank) {
  bezel(ctx, cx, cy, r);
  ctx.save();
  circle(ctx, cx, cy, r * 0.93, '#1a2a36');
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bank);
  const pxPerRad = r * 1.5;
  const offset = pitch * pxPerRad;
  ctx.fillStyle = '#2f6f9c';
  ctx.fillRect(-r * 2, -r * 2 + offset, r * 4, r * 2);
  ctx.fillStyle = '#6d4a2f';
  ctx.fillRect(-r * 2, offset, r * 4, r * 2);
  ctx.strokeStyle = ICE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 1.4, offset);
  ctx.lineTo(r * 1.4, offset);
  ctx.stroke();
  // Pitch ladder: five degrees a rung, on both sides of the horizon.
  ctx.lineWidth = 2;
  for (let deg = -30; deg <= 30; deg += 5) {
    if (deg === 0) continue;
    const y = offset - ((deg * Math.PI) / 180) * pxPerRad;
    const half = r * (deg % 10 === 0 ? 0.5 : 0.28);
    ctx.strokeStyle = `rgba(234, 252, 255, ${deg % 10 === 0 ? 0.85 : 0.5})`;
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(half, y);
    ctx.stroke();
    if (deg % 10 === 0) text(ctx, String(Math.abs(deg)), half + r * 0.1, y, r * 0.11, 'rgba(234, 252, 255, 0.8)');
  }
  ctx.restore();
  // The bank scale, and the fixed aircraft symbol over it.
  for (let a = -60; a <= 60; a += 15) {
    const angle = (a * Math.PI) / 180;
    tick(ctx, cx, cy, angle, r * 0.86, r * 0.96, a === 0 ? ICE : 'rgba(234, 252, 255, 0.55)', a === 0 ? 3 : 1.5);
  }
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.lineTo(cx - r * 0.22, cy);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.1);
  ctx.moveTo(cx + r * 0.55, cy);
  ctx.lineTo(cx + r * 0.22, cy);
  ctx.lineTo(cx + r * 0.1, cy + r * 0.1);
  ctx.stroke();
  circle(ctx, cx, cy, r * 0.045, AMBER);
  // Slip ball.
  const slip = Math.sin(bank) * r * 0.3;
  const tubeY = cy + r * 0.72;
  ctx.strokeStyle = 'rgba(159, 232, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - r * 0.34, tubeY - r * 0.07, r * 0.68, r * 0.14);
  circle(ctx, cx + slip, tubeY, r * 0.05, ICE);
  text(ctx, 'ATTITUDE', cx, cy + r * 0.92, r * 0.13, 'rgba(159, 232, 255, 0.6)', 'center', '700');
}

function altimeter(ctx, cx, cy, r, feet) {
  bezel(ctx, cx, cy, r);
  for (let i = 0; i < 50; i += 1) {
    const angle = (i / 50) * Math.PI * 2 - Math.PI;
    const major = i % 5 === 0;
    tick(ctx, cx, cy, angle, r * (major ? 0.66 : 0.78), r * 0.9, major ? ICE : 'rgba(234, 252, 255, 0.5)', major ? 3 : 1.4);
    if (major) {
      text(ctx, String(i / 5), cx + Math.sin(angle) * r * 0.52, cy - Math.cos(angle) * r * 0.52, r * 0.22, ICE);
    }
  }
  const hundreds = (feet / 1000) % 1;
  const thousands = (feet / 10000) % 1;
  needle(ctx, cx, cy, hundreds * Math.PI * 2 - Math.PI, r * 0.78, 5, ICE, r * 0.12);
  needle(ctx, cx, cy, thousands * Math.PI * 2 - Math.PI, r * 0.55, 7, 'rgba(234, 252, 255, 0.9)', r * 0.1);
  circle(ctx, cx, cy, r * 0.06, '#0a0f14', '#71808c', 2);
  ctx.fillStyle = '#0b1218';
  ctx.strokeStyle = 'rgba(159, 232, 255, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(cx - r * 0.3, cy + r * 0.52, r * 0.6, r * 0.22);
  ctx.strokeRect(cx - r * 0.3, cy + r * 0.52, r * 0.6, r * 0.22);
  text(ctx, '29.92', cx, cy + r * 0.63, r * 0.19, AMBER);
  text(ctx, 'ALT  FT', cx, cy - r * 0.63, r * 0.16, 'rgba(159, 232, 255, 0.7)', 'center', '700');
}

function hsi(ctx, cx, cy, r, heading, course, loc, gs, ilsActive) {
  bezel(ctx, cx, cy, r);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-heading);
  circle(ctx, 0, 0, r * 0.86, '#0d161d', 'rgba(159, 232, 255, 0.4)', 2);
  for (let deg = 0; deg < 360; deg += 5) {
    const angle = (deg * Math.PI) / 180;
    const major = deg % 30 === 0;
    const mid = deg % 10 === 0;
    tick(ctx, 0, 0, angle, r * (major ? 0.66 : mid ? 0.74 : 0.79), r * 0.84, major ? ICE : 'rgba(234, 252, 255, 0.45)', major ? 2.5 : 1.2);
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      text(ctx, label, Math.sin(angle) * r * 0.54, -Math.cos(angle) * r * 0.54, r * 0.18, deg % 90 === 0 ? AMBER : ICE, 'center', '700');
    }
  }
  ctx.restore();
  // Course arrow to the next gate, and the deviation bar when an approach is live.
  needle(ctx, cx, cy, course - heading, r * 0.8, 4, 'rgba(255, 196, 107, 0.9)', 0);
  ctx.strokeStyle = 'rgba(234, 252, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.72);
  ctx.lineTo(cx, cy + r * 0.72);
  ctx.stroke();
  if (ilsActive) {
    ctx.fillStyle = CYAN;
    const locX = cx + Math.max(-1, Math.min(1, loc)) * r * 0.55;
    ctx.beginPath();
    ctx.moveTo(locX, cy - r * 0.62);
    ctx.lineTo(locX - r * 0.06, cy - r * 0.72);
    ctx.lineTo(locX + r * 0.06, cy - r * 0.72);
    ctx.closePath();
    ctx.fill();
    const gsY = cy + Math.max(-1, Math.min(1, gs)) * r * 0.55;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, gsY);
    ctx.lineTo(cx - r * 0.72, gsY - r * 0.06);
    ctx.lineTo(cx - r * 0.72, gsY + r * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(159, 232, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, 'ILS', cx + r * 0.52, cy + r * 0.62, r * 0.1, GREEN, 'center', '700');
  }
  circle(ctx, cx, cy, r * 0.08, '#0d161d', '#71808c', 2);
  text(ctx, 'HSI  NAV1', cx, cy + r * 0.98, r * 0.13, 'rgba(159, 232, 255, 0.65)', 'center', '700');
}

function vsi(ctx, cx, cy, r, fpm) {
  bezel(ctx, cx, cy, r);
  for (let i = -20; i <= 20; i += 1) {
    const angle = (i / 24) * Math.PI * 1.35;
    const major = i % 5 === 0;
    tick(ctx, cx, cy, angle, r * (major ? 0.6 : 0.74), r * 0.88, major ? ICE : 'rgba(234, 252, 255, 0.45)', major ? 2.4 : 1.2);
    if (major && i !== 0) {
      text(ctx, String(Math.abs(i / 2)), cx + Math.sin(angle) * r * 0.46, cy - Math.cos(angle) * r * 0.46, r * 0.15, ICE);
    }
  }
  needle(ctx, cx, cy, Math.max(-1.35, Math.min(1.35, (fpm / 2000) * Math.PI * 0.675)), r * 0.74, 5, AMBER, r * 0.12);
  circle(ctx, cx, cy, r * 0.06, '#0a0f14', '#71808c', 2);
  text(ctx, 'VERT  FPM', cx, cy + r * 0.56, r * 0.15, 'rgba(159, 232, 255, 0.7)', 'center', '700');
}

function barGauge(ctx, cx, cy, w, h, value, color, label, readout) {
  ctx.fillStyle = '#0a1117';
  ctx.strokeStyle = 'rgba(159, 232, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  const clamped = Math.max(0, Math.min(1, value));
  const gradient = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, '#eafcff');
  ctx.fillStyle = gradient;
  ctx.fillRect(cx - w / 2 + 4, cy - h / 2 + 4, (w - 8) * clamped, h - 8);
  for (let i = 1; i < 5; i += 1) {
    ctx.strokeStyle = 'rgba(6, 16, 26, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 + (w * i) / 5, cy - h / 2 + 2);
    ctx.lineTo(cx - w / 2 + (w * i) / 5, cy + h / 2 - 2);
    ctx.stroke();
  }
  text(ctx, label, cx, cy - h / 2 - 18, 24, 'rgba(159, 232, 255, 0.75)', 'center', '700');
  text(ctx, readout, cx, cy + h / 2 + 22, 28, ICE);
}

function lamp(ctx, x, y, w, h, on, color, label) {
  ctx.fillStyle = on ? 'rgba(20, 30, 26, 0.9)' : 'rgba(12, 18, 22, 0.9)';
  ctx.strokeStyle = on ? color : 'rgba(159, 232, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  if (on) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }
  text(ctx, label, x + w / 2, y + h / 2 + 1, 21, on ? color : 'rgba(159, 232, 255, 0.32)', 'center', '700');
}

function drawPanel(canvas, view) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(PANEL_SCALE, 0, 0, PANEL_SCALE, 0, 0);
  const { flight, nav } = view;
  const knots = flight.speed * KT;
  const feet = flight.altitude * FT;
  const fpm = flight.vs * FPM;

  // The panel face: a dark, slightly worn metal with a lit top edge.
  const base = ctx.createLinearGradient(0, 0, 0, PANEL_H);
  base.addColorStop(0, '#31404d');
  base.addColorStop(0.5, '#24303b');
  base.addColorStop(1, '#161f28');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, PANEL_W, PANEL_H);
  // A warm glow behind the gauge row, as if the instrument lighting bleeds into the panel.
  const backlight = ctx.createRadialGradient(PANEL_W * 0.52, 210, 40, PANEL_W * 0.52, 210, PANEL_W * 0.42);
  backlight.addColorStop(0, 'rgba(255, 196, 107, 0.10)');
  backlight.addColorStop(1, 'rgba(255, 196, 107, 0)');
  ctx.fillStyle = backlight;
  ctx.fillRect(0, 0, PANEL_W, PANEL_H);
  for (let i = 0; i < 280; i += 1) {
    const x = (i * 97) % PANEL_W;
    const y = (i * 61) % PANEL_H;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.008 + ((i * 7) % 10) * 0.002})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(159, 232, 255, 0.06)';
  ctx.fillRect(0, 0, PANEL_W, 3);

  airspeed(ctx, 132, 190, 104, knots);
  attitude(ctx, 392, 190, 118, flight.pitch, flight.bank);
  altimeter(ctx, 652, 190, 112, feet);
  hsi(ctx, 912, 190, 114, flight.heading, nav.course, nav.loc, nav.gs, nav.ilsActive);
  vsi(ctx, 1140, 190, 96, fpm);

  // Right-hand column: radio and transponder, the sortie's clock, and the OAT.
  ctx.fillStyle = '#080d12';
  ctx.strokeStyle = 'rgba(159, 232, 255, 0.3)';
  ctx.lineWidth = 2;
  ctx.fillRect(1245, 70, 128, 246);
  ctx.strokeRect(1245, 70, 128, 246);
  const rows = [
    ['COM1', '118.30'],
    ['NAV1', '110.90'],
    ['XPDR', '7000'],
    ['OAT', `${Math.round(nav.oat)}°C`],
    ['WIND', `${Math.round(nav.windSpeed)}/${String(Math.round(nav.windFrom)).padStart(3, '0')}`],
  ];
  rows.forEach(([label, value], index) => {
    const y = 100 + index * 44;
    text(ctx, label, 1256, y, 17, 'rgba(159, 232, 255, 0.55)', 'left', '700');
    text(ctx, value, 1362, y, 25, index === 4 ? AMBER : GREEN, 'right', '700');
  });

  // Lower row: fuel, hull, throttle, annunciators.
  barGauge(ctx, 130, 420, 190, 26, flight.fuel / 100, flight.fuel < 18 ? ALARM : GREEN, 'FUEL', `${Math.round(flight.fuel)}%`);
  barGauge(ctx, 372, 420, 190, 26, flight.hull / 100, flight.hull < 40 ? ALARM : CYAN, 'HULL', `${Math.round(flight.hull)}%`);
  barGauge(ctx, 606, 420, 190, 26, flight.throttle, AMBER, 'THROTTLE', `${Math.round(flight.throttle * 100)}%`);

  lamp(ctx, 760, 376, 128, 46, flight.stalled, ALARM, 'STALL');
  lamp(ctx, 900, 376, 128, 46, flight.fuel < 18, AMBER, 'LOW FUEL');
  lamp(ctx, 1040, 376, 128, 46, flight.updraft > 1.2, GREEN, 'UPDRAFT');
  lamp(ctx, 760, 434, 128, 46, flight.g > 4.2, AMBER, 'OVER G');
  lamp(ctx, 900, 434, 128, 46, nav.ilsActive, CYAN, 'ILS');
  lamp(ctx, 1040, 434, 128, 46, flight.onGround, GREEN, 'GROUND');

  // A little placard with the aircraft's name, as if riveted to the panel.
  ctx.fillStyle = 'rgba(159, 232, 255, 0.1)';
  ctx.fillRect(1188, 438, 186, 40);
  ctx.strokeStyle = 'rgba(159, 232, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1188, 438, 186, 40);
  text(ctx, 'ALPINE COURIER', 1281, 458, 20, 'rgba(234, 252, 255, 0.7)', 'center', '700');

  // Instrument glass: one faint sweep of reflected sky across the whole panel.
  const glass = ctx.createLinearGradient(0, 0, PANEL_W, PANEL_H * 0.7);
  glass.addColorStop(0, 'rgba(190, 230, 255, 0.06)');
  glass.addColorStop(0.4, 'rgba(255, 255, 255, 0.015)');
  glass.addColorStop(1, 'rgba(190, 230, 255, 0)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, PANEL_W, PANEL_H);
}

/** The physical cockpit shell, built in camera space and parented to the camera. */
function buildShell() {
  const group = new THREE.Group();
  group.name = 'CockpitShell';
  const frame = new THREE.MeshPhongMaterial({ color: '#33414d', shininess: 26, specular: '#4a5d6b', emissive: '#0f161d' });
  const trim = new THREE.MeshPhongMaterial({ color: '#46545f', shininess: 40, specular: '#6c7c88', emissive: '#121a22' });
  const dark = new THREE.MeshLambertMaterial({ color: '#0d1216' });

  // Glareshield: the wide lip above the panel that shades the glass.
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.42), frame);
  shield.position.set(0, -0.235, -0.98);
  shield.rotation.x = 0.18;
  group.add(shield);

  // A-pillars, raked back from the windscreen corners.
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.86, 0.1), frame);
    pillar.position.set(side * 0.63, 0.22, -0.86);
    pillar.rotation.z = side * -0.2;
    pillar.rotation.x = 0.16;
    group.add(pillar);

    const doorPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.12), frame);
    doorPost.position.set(side * 0.72, -0.18, -0.2);
    doorPost.rotation.z = side * 0.12;
    group.add(doorPost);

    // Side window frame and the wing strut visible past it.
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.06), trim);
    rail.position.set(side * 0.72, 0.42, -0.7);
    rail.rotation.x = 0.5;
    group.add(rail);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 0.9), frame);
  roof.position.set(0, 0.6, -0.62);
  roof.rotation.x = 0.08;
  group.add(roof);

  // The glareshield's lip, seen as a dark band across the top of the windscreen.
  const eyebrow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.06), dark);
  eyebrow.position.set(0, 0.235, -1.02);
  group.add(eyebrow);

  // Centre console and the throttle quadrant on the left.
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.8), trim);
  consoleBox.position.set(0, -0.62, -0.55);
  group.add(consoleBox);

  const throttleBase = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.36), trim);
  throttleBase.position.set(-0.34, -0.55, -0.5);
  group.add(throttleBase);
  const leverPivot = new THREE.Group();
  leverPivot.position.set(-0.34, -0.47, -0.42);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.035), new THREE.MeshPhongMaterial({ color: '#c9c4bb', shininess: 80 }));
  lever.position.set(0, 0.1, 0);
  leverPivot.add(lever);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), new THREE.MeshPhongMaterial({ color: '#e8542c', shininess: 60 }));
  knob.position.set(0, 0.21, 0);
  leverPivot.add(knob);
  group.add(leverPivot);

  // Yoke: a stubby U in front of the pilot, moved by roll and pitch.
  const yoke = new THREE.Group();
  yoke.position.set(0, -0.5, -0.66);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.34, 8), trim);
  column.rotation.x = Math.PI / 2 + 0.25;
  column.position.set(0, -0.08, 0.06);
  yoke.add(column);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), new THREE.MeshPhongMaterial({ color: '#161c21' }));
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.04, -0.06);
  yoke.add(bar);
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), new THREE.MeshPhongMaterial({ color: '#161c21' }));
    grip.position.set(side * 0.17, -0.03, -0.06);
    yoke.add(grip);
  }
  group.add(yoke);

  // Rudder pedals, low and just in frame.
  for (const side of [-1, 1]) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.24), trim);
    pedal.position.set(side * 0.18, -0.76, -0.72);
    pedal.rotation.x = -0.35;
    group.add(pedal);
  }

  // The compass, perched on the glareshield.
  const compassBody = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 12), trim);
  compassBody.position.set(0, -0.05, -0.84);
  group.add(compassBody);
  const compassCard = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), new THREE.MeshBasicMaterial({ color: '#e8e2cf' }));
  compassCard.rotation.x = -Math.PI / 2 + 0.3;
  compassCard.position.set(0, -0.018, -0.84);
  group.add(compassCard);
  const compassN = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.03), new THREE.MeshBasicMaterial({ color: '#c8452f' }));
  compassN.rotation.x = -Math.PI / 2 + 0.3;
  compassN.position.set(0, -0.015, -0.86);
  group.add(compassN);

  return { group, yoke, leverPivot, compassCard };
}

/** Build the cockpit, parent it to the camera, and return the per-frame updater. */
export function createCockpit(camera) {
  const canvas = document.createElement('canvas');
  canvas.width = PANEL_W * PANEL_SCALE;
  canvas.height = PANEL_H * PANEL_SCALE;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // No mipmaps: the panel is read at roughly 1:1, and regenerating a mip chain for a 1400 × 520
  // canvas on every redraw is the single most expensive thing in software GL.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.26, 0.468),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  face.name = 'InstrumentPanel';
  face.position.set(0, -0.47, -0.88);
  face.rotation.x = 0.1;

  const shell = buildShell();
  const group = new THREE.Group();
  group.name = 'Cockpit';
  group.add(shell.group, face);
  group.visible = false;
  camera.add(group);

  return {
    group,
    canvas,
    texture,
    setVisible(visible) {
      group.visible = visible;
    },
    /** Redraw the panel and move the yoke, throttle and compass card. */
    update(dt, view) {
      shell.yoke.rotation.z = -view.flight.bank * 0.5;
      shell.yoke.rotation.x = view.flight.pitch * 0.35;
      shell.yoke.position.z = -0.66 + view.flight.pitch * 0.05;
      shell.leverPivot.rotation.x = -0.5 + view.flight.throttle * 0.9;
      shell.compassCard.rotation.z = -view.flight.heading;
      drawPanel(canvas, view);
      texture.needsUpdate = true;
    },
  };
}

/** The eye point in aircraft space, exported so the camera rig and the shots agree. */
export const COCKPIT_EYE = CAMERA.cockpitEye;


// ---- Panel geometry, palette and unit conversions shared by every gauge above ----
const PANEL_W = 1400;
const PANEL_H = 520;
// The canvas is drawn at 0.75× the logical panel: 1050 × 390 pixels is still sharper than the panel
// is wide on a 1280 × 720 screen, and a third lighter to upload every redraw.
const PANEL_SCALE = 0.75;
const FONT = '"Helvetica Neue", "Inter", Arial, sans-serif';
const CYAN = '#9fe8ff';
const ICE = '#eafcff';
const AMBER = '#ffc46b';
const ALARM = '#ff6a54';
const GREEN = '#8affc0';

const KT = 1.94384;
const FT = 3.28084;
const FPM = 196.85;
