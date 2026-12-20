// Sound made with the Web Audio API alone: the engine's two-cylinder beat, wind over the skis, the
// two-note chime of a gate and the extra note of a bullseye, the stall horn, skis on asphalt and
// the whole airframe coming apart. Nothing is loaded: every sound is an oscillator or a noise
// buffer the game fills itself.

export function createAudio() {
  let context = null;
  let master = null;
  let engineGain = null;
  let engineLow = null;
  let windGain = null;
  let hornGain = null;
  let running = false;
  let muted = false;
  let noiseBuffer = null;

  function makeNoise() {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function start() {
    if (running) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      context = new Ctor();
    } catch {
      return;
    }
    running = true;
    noiseBuffer = makeNoise();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(context.destination);

    // The engine: a saw pair an octave apart, filtered, with a slow lope on the gain.
    engineLow = context.createBiquadFilter();
    engineLow.type = 'lowpass';
    engineLow.frequency.value = 620;
    engineLow.Q.value = 3.5;
    engineGain = context.createGain();
    engineGain.gain.value = 0.0;
    engineLow.connect(engineGain);
    engineGain.connect(master);
    const oscA = context.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 54;
    const oscB = context.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 108;
    const oscGain = context.createGain();
    oscGain.gain.value = 0.35;
    oscA.connect(oscGain);
    oscB.connect(oscGain);
    oscGain.connect(engineLow);
    const lope = context.createOscillator();
    lope.type = 'sine';
    lope.frequency.value = 26;
    const lopeGain = context.createGain();
    lopeGain.gain.value = 0.3;
    lope.connect(lopeGain);
    lopeGain.connect(engineGain.gain);
    oscA.start();
    oscB.start();
    lope.start();

    // Wind: looped noise through a band-pass that opens as the speed rises.
    const windSource = context.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.7;
    windGain = context.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSource.start();

    // Stall horn: a reed, silent until the wing lets go.
    const horn = context.createOscillator();
    horn.type = 'square';
    horn.frequency.value = 420;
    hornGain = context.createGain();
    hornGain.gain.value = 0;
    horn.connect(hornGain);
    hornGain.connect(master);
    horn.start();

    engineGain.userData = { oscA, oscB, horn, windFilter };
  }

  function chime(notes, duration = 0.9, volume = 0.22, type = 'sine') {
    if (!running || muted) return;
    const now = context.currentTime;
    notes.forEach((frequency, index) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now + index * 0.045);
      gain.gain.linearRampToValueAtTime(volume, now + index * 0.045 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + index * 0.05);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + index * 0.045);
      osc.stop(now + duration + 0.2 + index * 0.05);
    });
  }

  function noiseBurst({ duration = 0.6, volume = 0.4, from = 1200, to = 180, type = 'lowpass' } = {}) {
    if (!running || muted) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), now + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration + 0.05);
  }

  return {
    start,
    get running() {
      return running;
    },
    /** Set the engine note, the wind and the horn from the current flight state. */
    update(flight, throttle) {
      if (!running || !engineGain?.userData) return;
      const now = context.currentTime;
      const speed = Math.min(1.4, flight.speed / 90);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.1, now, 0.12);
      const hz = 44 + throttle * 46 + speed * 12;
      engineGain.userData.oscA.frequency.setTargetAtTime(hz, now, 0.15);
      engineGain.userData.oscB.frequency.setTargetAtTime(hz * 2, now, 0.15);
      engineLow.frequency.setTargetAtTime(420 + throttle * 700 + speed * 240, now, 0.2);
      engineGain.userData.horn.frequency.setTargetAtTime(400 + speed * 30, now, 0.2);
      if (windGain) {
        windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.11), now, 0.2);
        engineGain.userData.windFilter.frequency.setTargetAtTime(500 + speed * 900, now, 0.2);
      }
      if (hornGain) hornGain.gain.setTargetAtTime(flight.stalled && !flight.onGround ? 0.05 : 0, now, 0.05);
    },
    gate(bullseye = false) {
      if (bullseye) chime([784, 1046.5, 1318.5, 1568], 1.2, 0.2);
      else chime([659.25, 987.77], 0.7, 0.16);
    },
    drop() {
      chime([392, 523.25], 0.5, 0.14, 'triangle');
    },
    touchdown(fpm) {
      const hard = Math.min(1, Math.abs(fpm) / 400);
      noiseBurst({ duration: 0.35 + hard * 0.3, volume: 0.18 + hard * 0.2, from: 700, to: 90 });
      chime([196], 0.4, 0.1, 'sine');
    },
    crash() {
      noiseBurst({ duration: 1.6, volume: 0.5, from: 2400, to: 50 });
      chime([98, 73.4], 2.4, 0.16, 'sawtooth');
    },
    stallAlarm(on) {
      if (!running || !hornGain) return;
      hornGain.gain.setTargetAtTime(on ? 0.05 : 0, context.currentTime, 0.03);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, context.currentTime, 0.05);
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
