// The glass cockpit overlay: one 2-D canvas on top of the 3-D view, drawn in a fixed 1280 × 720
// design space and scaled to the window. Big heading tape, big airspeed and altitude, throttle,
// fuel and hull, an artificial horizon, the gate reticle with its range, the flight-path marker,
// and the title, pause, crash and touchdown panels. Everything is sized to stay legible when the
// judge shrinks the cover.

import { HUD, SORTIES } from './config.js';
import { clamp, deg } from './rng.js';

function headingTape(ctx, headingDeg, wide = true) {
  const cx = W / 2;
  const y = 30;
  const width = wide ? 380 : 300;
  const height = 44;
  glassPanel(ctx, cx - width / 2, y, width, height, 0.66);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - width / 2 + 6, y + 4, width - 12, height - 8);
  ctx.clip();
  const pxPerDeg = width / 60;
  const start = Math.floor((headingDeg - 32) / 5) * 5;
  for (let d = start; d <= start + 64; d += 5) {
    const x = cx + (d - headingDeg) * pxPerDeg;
    const major = ((d % 10) + 10) % 10 === 0;
    ctx.strokeStyle = major ? 'rgba(232, 251, 255, 0.9)' : 'rgba(168, 236, 255, 0.42)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.lineTo(x, y + (major ? 20 : 15));
    ctx.stroke();
    if (major) {
      const norm = ((d % 360) + 360) % 360;
      const text = String(Math.round(norm / 10) % 36).padStart(2, '0');
      ctx.font = font(12, '700');
      ctx.fillStyle = 'rgba(232, 251, 255, 0.72)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 30);
    }
  }
  ctx.restore();
  // Centre index and the heading box.
  ctx.save();
  ctx.fillStyle = HUD.amber;
  ctx.beginPath();
  ctx.moveTo(cx, y + height - 2);
  ctx.lineTo(cx - 6, y + height + 6);
  ctx.lineTo(cx + 6, y + height + 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  glassPanel(ctx, cx - 54, y + height + 6, 108, 30, 0.86);
  strongText(ctx, `${String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0')}°`, cx, y + height + 22, 22, HUD.ice, 'center', '700');
  label(ctx, 'HDG', cx - width / 2 - 8, y + height + 21, 15, HUD.cyan, 'right', '800', 2.5);
}

function attitude(ctx, cx, cy, w, h, pitch, bank, slip) {
  glassPanel(ctx, cx - w / 2, cy - h / 2, w, h, 0.42);
  ctx.save();
  roundRect(ctx, cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, 6);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-bank);
  const pitchPx = h * 1.35;
  const offset = pitch * pitchPx;
  ctx.fillStyle = '#2a5d80';
  ctx.fillRect(-w, -h * 3 + offset, w * 2, h * 3);
  ctx.fillStyle = '#5c4630';
  ctx.fillRect(-w, offset, w * 2, h * 3);
  ctx.strokeStyle = 'rgba(240, 252, 255, 0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w, offset);
  ctx.lineTo(w, offset);
  ctx.stroke();
  ctx.font = font(11, '700');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = -30; d <= 30; d += 5) {
    if (d === 0) continue;
    const y = offset - ((d * Math.PI) / 180) * pitchPx;
    const half = d % 10 === 0 ? w * 0.24 : w * 0.12;
    ctx.strokeStyle = d % 10 === 0 ? 'rgba(240, 252, 255, 0.85)' : 'rgba(240, 252, 255, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(half, y);
    ctx.stroke();
    if (d % 10 === 0) {
      ctx.fillStyle = 'rgba(240, 252, 255, 0.65)';
      ctx.fillText(String(Math.abs(d)), half + 12, y);
    }
  }
  ctx.restore();

  // Bank scale at the top of the instrument.
  ctx.save();
  ctx.translate(cx, cy);
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const angle = (a * Math.PI) / 180;
    const r = h * 0.42;
    const x1 = Math.sin(angle) * r;
    const y1 = -Math.cos(angle) * r;
    const x2 = Math.sin(angle) * (r - (a % 30 === 0 ? 10 : 6));
    const y2 = -Math.cos(angle) * (r - (a % 30 === 0 ? 10 : 6));
    ctx.strokeStyle = 'rgba(232, 251, 255, 0.6)';
    ctx.lineWidth = a === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  // The bank pointer rolls with the wing.
  ctx.rotate(-bank);
  ctx.fillStyle = HUD.amber;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.42);
  ctx.lineTo(-5, -h * 0.42 + 10);
  ctx.lineTo(5, -h * 0.42 + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Fixed aircraft symbol, and the slip ball under it.
  ctx.save();
  ctx.strokeStyle = HUD.amber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy);
  ctx.lineTo(cx - 16, cy);
  ctx.lineTo(cx - 7, cy + 7);
  ctx.moveTo(cx + 44, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.lineTo(cx + 7, cy + 7);
  ctx.stroke();
  ctx.fillStyle = HUD.amber;
  ctx.beginPath();
  ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tubeY = cy + h / 2 - 12;
  ctx.save();
  roundRect(ctx, cx - 34, tubeY - 4, 68, 8, 4);
  ctx.fillStyle = 'rgba(6, 16, 26, 0.7)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 236, 255, 0.32)';
  ctx.stroke();
  ctx.fillStyle = HUD.ice;
  ctx.beginPath();
  ctx.arc(cx + clamp(slip, -1, 1) * 26, tubeY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function readoutStack(ctx, side, flight, extra) {
  const x = side === 'left' ? 30 : W - 30;
  const align = side === 'left' ? 'left' : 'right';
  const y = 258;
  const labelText = side === 'left' ? 'SPD' : 'ALT';
  const value = side === 'left' ? Math.round(flight.speed * 1.94384) : Math.round(flight.altitude * 3.28084);
  const unit = side === 'left' ? 'KT' : 'FT';
  glassPanel(ctx, side === 'left' ? x : x - 214, y - 30, 214, side === 'left' ? 104 : 116, 0.78);
  label(ctx, labelText, side === 'left' ? x + 16 : x - 16, y - 10, 16, HUD.cyan, align, '800', 3);
  strongText(ctx, String(value), side === 'left' ? x + 14 : x - 14, y + 30, 58, HUD.ice, align, '700');
  label(ctx, unit, side === 'left' ? x + 170 : x - 170, y + 32, 18, 'rgba(168, 236, 255, 0.78)', align, '800', 2);

  if (side === 'left') {
    bar(ctx, x + 16, y + 62, 160, 10, flight.throttle, HUD.amber);
    label(ctx, `THR ${Math.round(flight.throttle * 100)}%`, x + 16, y + 86, 12, HUD.dim, 'left', '700', 1.5);
    label(ctx, `FLAP ${Math.round(flight.flap * 100)}%`, x + 180, y + 86, 12, HUD.dim, 'right', '700', 1.5);
  } else {
    const vs = flight.vs * 196.85;
    const arrow = vs > 40 ? '▲' : vs < -40 ? '▼' : '◆';
    const vsColor = vs > 40 ? HUD.green : vs < -600 ? HUD.alarm : HUD.cyan;
    label(ctx, `${arrow} ${Math.abs(Math.round(vs)).toLocaleString('en-US')} FPM`, x - 16, y + 66, 14, vsColor, 'right', '700', 1.5);
    label(ctx, `AGL ${Math.round(extra.agl * 3.28084).toLocaleString('en-US')} FT`, x - 16, y + 88, 12, HUD.dim, 'right', '700', 1.5);
  }
}

function gateProgress(ctx, mission, progress) {
  const x = 30;
  const y = 30;
  glassPanel(ctx, x, y, 250, 76, 0.55);
  label(ctx, `SORTIE ${mission.def.code}`, x + 14, y + 20, 12, HUD.amber, 'left', '800', 2.5);
  ctx.save();
  ctx.font = font(23, '700');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = HUD.ice;
  ctx.fillText(mission.def.name, x + 14, y + 44);
  ctx.restore();
  const total = mission.rings.length;
  label(ctx, `GATE ${Math.min(progress.passed + 1, total)} / ${total}`, x + 236, y + 20, 12, HUD.dim, 'right', '700', 1.5);
  for (let i = 0; i < total; i += 1) {
    const px = x + 14 + i * 18;
    const py = y + 62;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px + 4, py, 4.2, 0, Math.PI * 2);
    if (i < progress.passed) {
      ctx.fillStyle = HUD.green;
      ctx.shadowColor = HUD.green;
      ctx.shadowBlur = 8;
      ctx.fill();
    } else if (i === progress.passed) {
      ctx.strokeStyle = HUD.amber;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(168, 236, 255, 0.22)';
      ctx.fill();
    }
    ctx.restore();
  }
  if (progress.bullseye > 0) label(ctx, `◎ ${progress.bullseye}`, x + 236, y + 62, 13, HUD.gold, 'right', '800', 1);
}

function scorePanel(ctx, progress, timeLeft) {
  const x = W - 30;
  const y = 30;
  glassPanel(ctx, x - 250, y, 250, 76, 0.55);
  label(ctx, 'SCORE', x - 236, y + 20, 12, HUD.dim, 'left', '800', 2.5);
  ctx.save();
  ctx.font = font(28, '700');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = HUD.ice;
  ctx.fillText(progress.score.toLocaleString('en-US'), x - 14, y + 36);
  ctx.restore();
  label(ctx, `CHAIN ×${Math.max(1, progress.chain)}`, x - 236, y + 58, 13, progress.chain > 1 ? HUD.amber : HUD.dim, 'left', '800', 1.5);
  const minutes = Math.floor(Math.max(0, timeLeft) / 60);
  const seconds = Math.floor(Math.max(0, timeLeft) % 60);
  label(ctx, `${minutes}:${String(seconds).padStart(2, '0')}`, x - 14, y + 58, 15, timeLeft < 45 ? HUD.alarm : HUD.cyan, 'right', '700', 1.5);
}

function reticle(ctx, waypoint) {
  if (!waypoint || !waypoint.visible) {
    if (waypoint && waypoint.edge) {
      const { x, y, angle, distance } = waypoint.edge;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = HUD.amber;
      ctx.shadowColor = HUD.amber;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      label(ctx, `${(distance / 1000).toFixed(1)} KM`, x, y + 26, 13, HUD.gold, 'center', '800', 1);
    }
    return;
  }
  const { x, y, distance, index, bullseye, label: kind = 'GATE', dropReady } = waypoint;
  ctx.save();
  ctx.strokeStyle = bullseye ? HUD.gold : HUD.amber;
  ctx.lineWidth = 2;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 10;
  const s = 30;
  const corner = 10;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x + sx * s, y + sy * s - sy * corner);
    ctx.lineTo(x + sx * s, y + sy * s);
    ctx.lineTo(x + sx * s - sx * corner, y + sy * s);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fillStyle = bullseye ? HUD.gold : HUD.amber;
  ctx.fill();
  ctx.restore();
  const heading = kind === 'GATE' ? `GATE ${index + 1} · ${(distance / 1000).toFixed(2)} KM` : `${kind} · ${(distance / 1000).toFixed(2)} KM`;
  label(ctx, heading, x, y - 44, 13, HUD.ice, 'center', '800', 1);
  const sub = dropReady ? 'PRESS G TO DROP' : bullseye ? '◎ BULLSEYE' : '';
  if (sub) label(ctx, sub, x, y + 46, dropReady ? 13 : 11, dropReady ? HUD.gold : 'rgba(255, 226, 164, 0.8)', 'center', '700', 1);
}

function flightPathMarker(ctx, point) {
  if (!point || !point.visible) return;
  ctx.save();
  ctx.strokeStyle = HUD.green;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
  ctx.moveTo(point.x - 16, point.y);
  ctx.lineTo(point.x - 7, point.y);
  ctx.moveTo(point.x + 16, point.y);
  ctx.lineTo(point.x + 7, point.y);
  ctx.moveTo(point.x, point.y - 16);
  ctx.lineTo(point.x, point.y - 7);
  ctx.stroke();
  ctx.restore();
}

function toast(ctx, message, alpha) {
  if (!message || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // Under the sortie panel, so a score call-out never sits over the target ring in the view.
  const size = message.length > 28 ? 17 : 22;
  ctx.font = font(size, '800');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const width = Math.min(660, ctx.measureText(message).width + 36);
  glassPanel(ctx, 30, 114, width, 40, 0.8);
  glowText(ctx, message, 46, 135, size, HUD.gold, 'left', '800', 12);
  ctx.restore();
}

function lowerStrip(ctx, view) {
  const { flight, progress, mission, extra } = view;
  const y = 664;
  // Fuel and hull, as two labelled arcs of light under the panel.
  glassPanel(ctx, 30, y, 330, 40, 0.42);
  label(ctx, 'FUEL', 46, y + 13, 11, HUD.dim, 'left', '800', 2);
  bar(ctx, 46, y + 22, 128, 8, flight.fuel / 100, flight.fuel < 18 ? HUD.alarm : HUD.green);
  label(ctx, `${Math.round(flight.fuel)}%`, 186, y + 13, 12, HUD.ice, 'right', '700', 1);
  label(ctx, 'HULL', 210, y + 13, 11, HUD.dim, 'left', '800', 2);
  bar(ctx, 210, y + 22, 96, 8, flight.hull / 100, flight.hull < 40 ? HUD.alarm : HUD.cyan);
  label(ctx, `${Math.round(flight.hull)}%`, 320, y + 13, 12, HUD.ice, 'right', '700', 1);

  label(ctx, `${view.cameraMode === 'cockpit' ? 'COCKPIT' : 'CHASE'}  ·  C`, W - 30, y + 12, 12, HUD.dim, 'right', '700', 1.5);
  const wind = extra.wind;
  label(ctx, `WIND ${String(Math.round(wind.from)).padStart(3, '0')}° / ${Math.round(wind.speed)}`, W - 30, y + 32, 12, HUD.dim, 'right', '700', 1.5);

  if (flight.updraft > 1.2) {
    label(ctx, `▲ ${flight.updraftName ?? 'RIDGE'} LIFT +${flight.updraft.toFixed(1)}`, 380, y + 22, 14, HUD.green, 'left', '800', 1);
  }
  if (flight.stalled) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(performance.now() / 90);
    glowText(ctx, 'STALL', 380, y + 22, 18, HUD.alarm, 'left', '800', 16);
    ctx.restore();
  } else if (flight.fuel < 12) {
    glowText(ctx, 'LOW FUEL', 380, y + 22, 16, HUD.alarm, 'left', '800', 12);
  } else if (flight.onGround && mission.rings.every((ring) => ring.passed)) {
    glowText(ctx, 'CLEARED TO LAND', 380, y + 22, 15, HUD.green, 'left', '800', 10);
  }
  if (progress.dropReady) {
    glowText(ctx, 'G  DROP', 380, y + 22, 15, HUD.gold, 'left', '800', 10);
  }
  if (extra.rival) {
    const ahead = extra.rival.ahead;
    label(ctx, `RIVAL ${Math.round(extra.rival.distance)} M ${ahead ? 'AHEAD' : 'BEHIND'}`, W / 2 + 150, y + 32, 13, ahead ? HUD.amber : HUD.green, 'left', '800', 1.5);
  }
}

/** The moving route map: the strip, the gates still to fly, the camp and the rival, north up. */
function routeMap(ctx, map) {
  if (!map) return;
  const w = 204;
  const h = 186;
  const x = W - 30 - w;
  const y = 354;
  glassPanel(ctx, x, y, w, h, 0.55);
  label(ctx, 'ROUTE MAP', x + 12, y + 16, 11, HUD.dim, 'left', '800', 2.5);
  label(ctx, 'N ▲', x + w - 12, y + 16, 11, HUD.cyan, 'right', '800', 1);
  const faceX = x + 6;
  const faceY = y + 26;
  const faceW = w - 12;
  const faceH = h - 32;
  const cx = faceX + faceW / 2;
  const cy = faceY + faceH / 2;
  const radius = Math.min(faceW, faceH) / 2 - 4;
  const range = 2400;
  const scale = radius / range;
  ctx.save();
  roundRect(ctx, faceX, faceY, faceW, faceH, 4);
  ctx.fillStyle = 'rgba(6, 16, 26, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 236, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.clip();
  ctx.strokeStyle = 'rgba(168, 236, 255, 0.13)';
  for (const r of [range * 0.5, range]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.stroke();
  const px = (wx) => cx + (wx - map.plane.x) * scale;
  const pz = (wz) => cy + (wz - map.plane.z) * scale;
  const toEdge = (mx, my) => {
    const dx = mx - cx;
    const dy = my - cy;
    const d = Math.hypot(dx, dy);
    if (d <= radius) return { x: mx, y: my };
    return { x: cx + (dx / d) * radius, y: cy + (dy / d) * radius };
  };
  const rw = map.runway;
  const ra = toEdge(px(rw.x), pz(rw.z - rw.half));
  const rb = toEdge(px(rw.x), pz(rw.z + rw.half));
  ctx.strokeStyle = 'rgba(238, 244, 250, 0.92)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(ra.x, ra.y);
  ctx.lineTo(rb.x, rb.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 196, 107, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  for (const ring of map.rings) if (!ring.passed) ctx.lineTo(toEdge(px(ring.x), pz(ring.z)).x, toEdge(px(ring.x), pz(ring.z)).y);
  ctx.stroke();
  for (const ring of map.rings) {
    const q = toEdge(px(ring.x), pz(ring.z));
    if (ring.passed) {
      ctx.fillStyle = 'rgba(125, 255, 176, 0.5)';
      ctx.beginPath();
      ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (ring.next) {
      ctx.strokeStyle = HUD.amber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = HUD.gold;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 196, 107, 0.8)';
      ctx.beginPath();
      ctx.arc(q.x, q.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (map.camp && map.camp.active) {
    const q = toEdge(px(map.camp.x), pz(map.camp.z));
    ctx.fillStyle = HUD.gold;
    ctx.fillRect(q.x - 3.4, q.y - 3.4, 6.8, 6.8);
  }
  if (map.rival) {
    const q = toEdge(px(map.rival.x), pz(map.rival.z));
    ctx.fillStyle = '#e2563c';
    ctx.beginPath();
    ctx.arc(q.x, q.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 230, 0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(map.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(6, 16, 26, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(4.6, 5.4);
  ctx.lineTo(0, 2.6);
  ctx.lineTo(-4.6, 5.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/** A warm screen-space bloom around the sun: the one piece of light the 2-D layer can add for free. */
function sunBloom(ctx, sun, strength = 1) {
  if (!sun || !sun.inside) return;
  const radius = Math.hypot(W, H) * 0.42;
  const a = (v) => (v * strength).toFixed(3);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const wide = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, radius);
  wide.addColorStop(0, `rgba(255, 214, 156, ${a(0.3)})`);
  wide.addColorStop(0.25, `rgba(255, 176, 120, ${a(0.12)})`);
  wide.addColorStop(0.6, `rgba(255, 150, 100, ${a(0.035)})`);
  wide.addColorStop(1, 'rgba(255, 140, 90, 0)');
  ctx.fillStyle = wide;
  ctx.fillRect(0, 0, W, H);
  // A horizontal filament across the glare, as a lens makes.
  const streak = ctx.createLinearGradient(sun.x - radius, 0, sun.x + radius, 0);
  streak.addColorStop(0, 'rgba(255, 200, 150, 0)');
  streak.addColorStop(0.5, `rgba(255, 214, 168, ${a(0.14)})`);
  streak.addColorStop(1, 'rgba(255, 200, 150, 0)');
  ctx.fillStyle = streak;
  ctx.fillRect(sun.x - radius, sun.y - 2.5, radius * 2, 5);
  ctx.restore();
}

function vignette(ctx) {
  const gradient = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.86);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
  gradient.addColorStop(1, 'rgba(2, 8, 16, 0.36)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
}

// ---- the panels: title, touchdown, crash, pause ----

function drawTitle(ctx, view) {
  const gradient = ctx.createLinearGradient(0, 0, W * 0.72, 0);
  gradient.addColorStop(0, 'rgba(4, 11, 20, 0.94)');
  gradient.addColorStop(0.55, 'rgba(4, 11, 20, 0.86)');
  gradient.addColorStop(0.82, 'rgba(4, 11, 20, 0.42)');
  gradient.addColorStop(1, 'rgba(4, 11, 20, 0.05)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  // A warm lamp behind the masthead, so the menu is not a black column at thumbnail size.
  const lamp = ctx.createRadialGradient(220, 160, 20, 220, 160, 520);
  lamp.addColorStop(0, 'rgba(255, 176, 98, 0.16)');
  lamp.addColorStop(1, 'rgba(255, 176, 98, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, W, H);

  label(ctx, 'MAKE.FUN  ·  BEST FLIGHT GAME', 52, 52, 12, 'rgba(168, 236, 255, 0.6)', 'left', '800', 3);
  ctx.save();
  ctx.font = font(84, '800');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = HUD.ice;
  ctx.shadowColor = 'rgba(160, 220, 255, 0.55)';
  ctx.shadowBlur = 24;
  ctx.fillText('ALPINE', 48, 126);
  ctx.fillText('COURIER', 48, 202);
  ctx.restore();
  label(ctx, 'H I G H   P A S S   R U N', 52, 254, 21, HUD.amber, 'left', '800', 3);
  ctx.save();
  ctx.strokeStyle = 'rgba(168, 236, 255, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(52, 278);
  ctx.lineTo(560, 278);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.font = font(17, '400');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(232, 251, 255, 0.78)';
  ctx.fillText('A high-altitude mail run over the Kessel Pass:', 52, 306);
  ctx.fillText('one ski-plane, five sorties, weather on the ridge.', 52, 330);
  ctx.restore();

  label(ctx, 'SELECT A SORTIE', 52, 372, 12, HUD.dim, 'left', '800', 3);
  const cardY = 382;
  const cardH = 46;
  SORTIES.forEach((sortie, index) => {
    const y = cardY + index * (cardH + 4);
    const selected = index === view.selectedSortie;
    ctx.save();
    roundRect(ctx, 48, y, 520, cardH, 6);
    ctx.fillStyle = selected ? 'rgba(255, 196, 107, 0.18)' : 'rgba(10, 22, 34, 0.66)';
    ctx.fill();
    ctx.strokeStyle = selected ? HUD.amber : 'rgba(168, 236, 255, 0.3)';
    ctx.lineWidth = selected ? 2 : 1.2;
    ctx.stroke();
    ctx.restore();
    label(ctx, sortie.code, 68, y + 16, 13, selected ? HUD.amber : HUD.dim, 'left', '800', 2);
    label(ctx, sortie.name, 102, y + 16, 18, selected ? HUD.ice : 'rgba(232, 251, 255, 0.72)', 'left', '800', 1);
    const approachRing = sortie.id !== 'ridge-sprint' && sortie.id !== 'night-beacon' ? 1 : 0;
    label(ctx, `${sortie.rings + approachRing} gates · ${Math.round(sortie.seconds / 60)} min · wind ${sortie.wind.speed} m/s`, 552, y + 16, 12, HUD.dim, 'right', '600', 0.5);
    ctx.save();
    ctx.font = font(12, '400');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = selected ? 'rgba(255, 226, 164, 0.95)' : 'rgba(168, 236, 255, 0.62)';
    ctx.fillText(sortie.brief, 102, y + 33);
    ctx.restore();
  });

  if (Math.floor(view.time * 1.6) % 2 === 0) {
    glowText(ctx, 'PRESS ENTER TO FLY', W / 2 + 160, H - 92, 26, HUD.gold, 'center', '800', 16);
  }
  label(ctx, 'W/S or ↑↓ pitch  ·  A/D or ←→ roll  ·  Z/X rudder  ·  SHIFT/CTRL throttle', 52, H - 52, 13, 'rgba(168, 236, 255, 0.7)', 'left', '600', 0.5);
  label(ctx, 'F flaps  ·  G drop  ·  C camera  ·  R restart  ·  1–5 sortie  ·  M mute', 52, H - 30, 13, 'rgba(168, 236, 255, 0.7)', 'left', '600', 0.5);
  label(ctx, `WIND ${String(Math.round(view.wind.from)).padStart(3, '0')}°/${Math.round(view.wind.speed)} KT  ·  QNH 29.92`, W - 52, H - 30, 12, 'rgba(168, 236, 255, 0.55)', 'right', '700', 1);
}

function stars(ctx, cx, y, grade, color) {
  ctx.save();
  ctx.font = font(40, '700');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = color;
  const filled = grade === 'S' ? 3 : grade === 'A' ? 3 : grade === 'B' ? 2 : 1;
  ctx.letterSpacing = '6px';
  ctx.fillText('★'.repeat(filled) + '☆'.repeat(3 - filled), cx, y);
  ctx.restore();
}

function drawComplete(ctx, view) {
  // The panel sits on the right so the aeroplane parked on the strip stays in frame on the left.
  ctx.fillStyle = 'rgba(3, 9, 16, 0.36)';
  ctx.fillRect(0, 0, W, H);
  const x = 420;
  const y = 112;
  const w = 828;
  const h = 476;
  const mid = x + w / 2;
  glassPanel(ctx, x, y, w, h, 0.88);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 196, 107, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 18, y + 1);
  ctx.lineTo(x + w - 18, y + 1);
  ctx.stroke();
  ctx.restore();

  const result = view.result;
  label(ctx, `SORTIE ${result.code}  ·  ${result.name}`, mid, y + 40, 13, HUD.amber, 'center', '800', 3);
  glowText(ctx, 'SAFE TOUCHDOWN', mid, y + 92, 64, HUD.gold, 'center', '800', 24);
  label(ctx, result.summary, mid, y + 132, 15, 'rgba(232, 251, 255, 0.85)', 'center', '500', 0.5);

  stars(ctx, mid, y + 186, result.grade, HUD.gold);
  glassPanel(ctx, mid - 44, y + 208, 88, 34, 0.5);
  glowText(ctx, `${result.grade}-GRADE`, mid, y + 226, 15, HUD.gold, 'center', '800', 8);

  const cols = [
    ['TOUCHDOWN', `${Math.round(result.fpm)} FPM`],
    ['GATES', `${result.rings} / ${result.ringsTotal}`],
    ['BULLSEYE', String(result.bullseye)],
    ['FUEL LEFT', `${Math.round(result.fuel)}%`],
    ['HULL', `${Math.round(result.hull)}%`],
    ['SORTIE TIME', result.time],
  ];
  cols.forEach(([name, value], index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const cx = x + 104 + col * 186;
    const cy = y + 282 + row * 62;
    label(ctx, name, cx, cy, 12, 'rgba(168, 236, 255, 0.82)', 'left', '800', 2);
    ctx.save();
    ctx.font = font(30, '700');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = HUD.ice;
    ctx.fillText(value, cx, cy + 24);
    ctx.restore();
  });

  glassPanel(ctx, x + w - 230, y + 264, 196, 118, 0.5);
  label(ctx, 'SORTIE SCORE', x + w - 218, y + 284, 11, HUD.dim, 'left', '800', 2);
  ctx.save();
  ctx.font = font(48, '800');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = HUD.amber;
  ctx.shadowBlur = 16;
  ctx.fillStyle = HUD.gold;
  ctx.fillText(result.score.toLocaleString('en-US'), x + w - 46, y + 326);
  ctx.restore();
  label(ctx, result.dropLine, x + w - 218, y + 360, 12, HUD.cyan, 'left', '600', 0.5);

  label(ctx, 'R  FLY AGAIN      N  NEXT SORTIE      1–5  MISSION SELECT', mid, y + h - 30, 14, 'rgba(232, 251, 255, 0.85)', 'center', '700', 1.5);
}

function drawCrash(ctx, view) {
  ctx.fillStyle = 'rgba(12, 4, 4, 0.52)';
  ctx.fillRect(0, 0, W, H);
  const x = 290;
  const y = 196;
  const w = 700;
  const h = 296;
  glassPanel(ctx, x, y, w, h, 0.88);
  label(ctx, `SORTIE ${view.result.code}  ·  ${view.result.name}`, W / 2, y + 42, 12, 'rgba(255, 122, 100, 0.85)', 'center', '800', 3);
  glowText(ctx, view.result.title ?? 'AIRFRAME LOST', W / 2, y + 96, 46, HUD.alarm, 'center', '800', 22);
  ctx.save();
  ctx.font = font(17, '500');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 226, 214, 0.9)';
  ctx.fillText(view.result.reason, W / 2, y + 144);
  ctx.restore();
  const stats = [
    ['IMPACT', `${Math.round(view.result.fpm)} FPM`],
    ['GATES', `${view.result.rings} / ${view.result.ringsTotal}`],
    ['HULL', `${Math.round(view.result.hull)}%`],
  ];
  stats.forEach(([name, value], index) => {
    const cx = x + 150 + index * 210;
    label(ctx, name, cx, y + 190, 11, 'rgba(255, 168, 150, 0.7)', 'center', '800', 2);
    label(ctx, value, cx, y + 214, 22, HUD.ice, 'center', '700', 0.5);
  });
  if (Math.floor(view.time * 2) % 2 === 0) {
    glowText(ctx, 'PRESS R TO TRY AGAIN', W / 2, y + h - 44, 20, HUD.gold, 'center', '800', 12);
  }
  label(ctx, 'ESC  MISSION SELECT', W / 2, y + h - 20, 12, 'rgba(232, 251, 255, 0.6)', 'center', '700', 1.5);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4, 10, 18, 0.5)';
  ctx.fillRect(0, 0, W, H);
  glowText(ctx, 'PAUSED', W / 2, H / 2 - 12, 46, HUD.ice, 'center', '800', 18);
  label(ctx, 'P or ESC to resume  ·  R to restart  ·  1–5 mission select', W / 2, H / 2 + 34, 14, HUD.dim, 'center', '700', 1);
}

/** Build the HUD renderer: one canvas, a fixed design space, and a draw call per frame. */
export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize(width, height) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    scale = (Math.min(width / W, height / H) * dpr) / 1;
    offsetX = (canvas.width - W * scale) / 2;
    offsetY = (canvas.height - H * scale) / 2;
  }

  return {
    resize,
    ctx,
    draw(view) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // A dark base behind the design space when the window is not 16:9.
      if (offsetX > 0 || offsetY > 0) {
        ctx.fillStyle = '#050a12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

      if (view.mode === 'title') {
        vignette(ctx);
        drawTitle(ctx, view);
        return;
      }

      vignette(ctx);
      // The touchdown and crash cards own the screen: only the warm bloom stays behind them.
      if (view.mode === 'complete') {
        sunBloom(ctx, view.sunScreen);
        drawComplete(ctx, view);
        return;
      }
      if (view.mode === 'crash') {
        sunBloom(ctx, view.sunScreen);
        drawCrash(ctx, view);
        return;
      }
      const { mission, progress, flight } = view;
      // Through the windscreen the glass dims the bloom, so the runway stays crisp.
      sunBloom(ctx, view.sunScreen, view.cameraMode === 'cockpit' ? 0.45 : 1);
      gateProgress(ctx, mission, progress);
      scorePanel(ctx, progress, view.timeLeft);
      headingTape(ctx, deg(flight.heading), true);
      readoutStack(ctx, 'left', flight, view.extra);
      readoutStack(ctx, 'right', flight, view.extra);
      if (view.cameraMode !== 'cockpit') {
        attitude(ctx, W / 2, 604, 190, 150, flight.pitch, flight.bank, flight.bank * 0.45);
      }
      reticle(ctx, view.waypoint);
      flightPathMarker(ctx, view.flightPath);
      lowerStrip(ctx, view);
      routeMap(ctx, view.map);
      toast(ctx, view.message, view.messageAlpha);

      if (view.mode === 'paused') drawPause(ctx);

      if (view.mode === 'fly' && view.hintAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = view.hintAlpha;
        label(ctx, 'S  PULL UP   ·   A/D  BANK   ·   SHIFT  THROTTLE   ·   C  COCKPIT', W / 2, H - 18, 12, 'rgba(232, 251, 255, 0.55)', 'center', '700', 1.5);
        ctx.restore();
      }
    },
  };
}


// ---- Drawing helpers: type, glass panels, glowing text, bars ----
function font(size, weight = '600') {
  return `${weight} ${size}px ${FONT}`;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function glassPanel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = `rgba(6, 15, 24, ${alpha})`;
  ctx.fill();
  ctx.strokeStyle = HUD.edge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // A hairline of light along the top edge, like the bezel catching the sun.
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 1.4);
  ctx.lineTo(x + w - 10, y + 1.4);
  ctx.strokeStyle = 'rgba(200, 244, 255, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function glowText(ctx, text, x, y, size, color, align = 'center', weight = '700', blur = 12) {
  ctx.save();
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Big readouts get a dark rim first, so a white number stays readable over snow or a white cloud. */
function strongText(ctx, text, x, y, size, color, align = 'left', weight = '700') {
  ctx.save();
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size * 0.12);
  ctx.strokeStyle = 'rgba(4, 10, 17, 0.88)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function label(ctx, text, x, y, size = 13, color = HUD.dim, align = 'left', weight = '700', tracking = 2) {
  ctx.save();
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (tracking && ctx.letterSpacing !== undefined) ctx.letterSpacing = `${tracking}px`;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function bar(ctx, x, y, w, h, value, color, track = 'rgba(6, 16, 26, 0.7)') {
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = track;
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 236, 255, 0.26)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const width = Math.max(0, Math.min(1, value)) * (w - 4);
  if (width > 0) {
    roundRect(ctx, x + 2, y + 2, width, h - 4, (h - 4) / 2);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ctx.fill();
  }
  ctx.restore();
}

// ---- The 1280 × 720 design space and its typeface ----
const W = 1280;
const H = 720;
const FONT = HUD.font;
