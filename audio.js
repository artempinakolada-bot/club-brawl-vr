// audio.js — Клубный DJ, натуральные звуки бокса, звон в ушах и живые выдохи

export class ClubAudio {
  constructor() {
    this.ctx = null;
    this.musicEnabled = true;
    this.voicesEnabled = true;
    this.musicVolume = 0.45;
    this.currentTrack = 0;
    this.isPlaying = false;
    this.step = 0;
    this.timer = null;
    this.masterMusicGain = null;
    this.musicFilter = null;
    this.djBroken = false;
    this.bassEnergy = 0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 18000;

      this.masterMusicGain = this.ctx.createGain();
      this.masterMusicGain.gain.value = this.musicEnabled ? this.musicVolume : 0;

      this.musicFilter.connect(this.masterMusicGain);
      this.masterMusicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  applySettings({ musicEnabled, trackIndex, musicVolume, voicesEnabled }) {
    if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
    if (typeof trackIndex === 'number') this.currentTrack = trackIndex;
    if (typeof musicVolume === 'number') this.musicVolume = musicVolume;
    if (typeof voicesEnabled === 'boolean') this.voicesEnabled = voicesEnabled;

    if (this.masterMusicGain && this.ctx) {
      const targetVol = (this.musicEnabled && !this.djBroken) ? this.musicVolume : 0;
      this.masterMusicGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.08);
    }
    if (this.musicEnabled && !this.isPlaying && this.ctx) {
      this.startMusic();
    }
  }

  startMusic() {
    this.init();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.step = 0;

    const tick = () => {
      if (!this.isPlaying) return;
      if (this.musicEnabled && !this.djBroken && this.ctx.state === 'running') {
        this.playBeatStep(this.step);
      } else {
        this.bassEnergy *= 0.85;
      }
      this.step = (this.step + 1) % 16;
      const bpm = this.currentTrack === 0 ? 122 : (this.currentTrack === 1 ? 136 : 128);
      this.timer = setTimeout(tick, (60 / bpm / 4) * 1000);
    };
    tick();
  }
    playBeatStep(step) {
    const now = this.ctx.currentTime;
    if (step % 4 === 0) {
      this.triggerKick(now);
      this.bassEnergy = 1.0;
    } else {
      this.bassEnergy *= 0.78;
    }
    if (step % 2 === 1) this.triggerHat(now, step % 4 === 2 ? 0.14 : 0.06);
    if (step === 4 || step === 12) this.triggerSnare(now);

    if (this.currentTrack === 0) {
      const notes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42];
      if (step % 2 === 0) this.triggerBass(now, notes.at((step / 2) % notes.length), 0.22, 'triangle');
      if (step === 0 || step === 6 || step === 10) this.triggerChord(now, [220, 261.63, 329.63], 0.35);
    } else if (this.currentTrack === 1) {
      const notes = [41.2, 41.2, 43.65, 41.2, 49.0, 41.2, 43.65, 36.71];
      this.triggerBass(now, notes.at(step % notes.length), 0.14, 'sawtooth');
      if (step === 2 || step === 10 || step === 14) this.triggerSynthLead(now, 329.63, 0.12);
    } else {
      if (step === 0 || step === 6 || step === 10) this.triggerBass(now, 46.25, 0.35, 'sine');
      const cowbellPattern = new Array(0, 3, 6, 8, 10, 14);
      const cowbellNotes = new Array(587.33, 587.33, 698.46, 587.33, 523.25, 466.16);
      const idx = cowbellPattern.indexOf(step);
      if (idx !== -1) this.triggerCowbell(now, cowbellNotes.at(idx));
    }
  }

  triggerKick(t) {
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(145, t); osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    g.gain.setValueAtTime(0.75, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g); g.connect(this.musicFilter); osc.start(t); osc.stop(t + 0.25);
  }

  triggerSnare(t) {
    const size = this.ctx.sampleRate * 0.15;
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const flt = this.ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1400;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.01, t + 0.14);
    src.connect(flt); flt.connect(g); g.connect(this.musicFilter); src.start(t);
  }

  triggerHat(t, vol) {
    const size = this.ctx.sampleRate * 0.05;
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const flt = this.ctx.createBiquadFilter(); flt.type = 'highpass'; flt.frequency.value = 7500;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(flt); flt.connect(g); g.connect(this.musicFilter); src.start(t);
  }

  triggerBass(t, freq, dur, type) {
    const osc = this.ctx.createOscillator(), flt = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    flt.type = 'lowpass'; flt.frequency.setValueAtTime(280, t);
    g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(flt); flt.connect(g); g.connect(this.musicFilter); osc.start(t); osc.stop(t + dur + 0.01);
  }

  triggerChord(t, freqs, dur) {
    freqs.forEach((f) => {
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g); g.connect(this.musicFilter); osc.start(t); osc.stop(t + dur + 0.02);
    });
  }

  triggerSynthLead(t, freq, dur) {
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.musicFilter); osc.start(t); osc.stop(t + dur + 0.01);
  }

  triggerCowbell(t, freq) {
    const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain();
    o1.type = 'square'; o2.type = 'square';
    o1.frequency.setValueAtTime(freq, t); o2.frequency.setValueAtTime(freq * 1.48, t);
    g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o1.connect(g); o2.connect(g); g.connect(this.musicFilter);
    o1.start(t); o2.start(t); o1.stop(t + 0.17); o2.stop(t + 0.17);
  }

  // Натуральный многослойный звук удара (кость + шлепок кожи + воздух)
  playPunch(type = 'jab', power = 1) {
    this.init();
    const now = this.ctx.currentTime;
    const vol = Math.min(1.0, 0.45 + power * 0.45);

    // 1. Низкочастотный удар массы (кость/корпус)
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    bodyOsc.type = 'sine';
    const startF = type === 'block' ? 95 : (type === 'hook' || type === 'uppercut' ? 145 : 125);
    bodyOsc.frequency.setValueAtTime(startF, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(26, now + 0.14);

    bodyGain.gain.setValueAtTime(vol * 0.95, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.16);

    // 2. Хлёсткий удар кожи (шумовой импульс через фильтр)
    const slapDur = type === 'slap' ? 0.09 : 0.055;
    const size = Math.floor(this.ctx.sampleRate * slapDur);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.35));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = type === 'slap' ? 1650 : (type === 'block' ? 420 : 880);
    filter.Q.value = type === 'slap' ? 1.8 : 1.1;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(type === 'slap' ? vol * 1.1 : vol * 0.75, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + slapDur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);
  }

  // Контузия / звон в ушах игрока при сильном пропущенном ударе в голову
  playEarRing(intensity = 1.0) {
    this.init();
    const now = this.ctx.currentTime;

    // Приглушаем музыку клуба (эффект оглушения)
    if (this.musicFilter) {
      this.musicFilter.frequency.cancelScheduledValues(now);
      this.musicFilter.frequency.setValueAtTime(280, now);
      this.musicFilter.frequency.exponentialRampToValueAtTime(18000, now + 3.2);
    }

    // Высокий звон в ушах
    const ringOsc = this.ctx.createOscillator();
    const ringGain = this.ctx.createGain();
    ringOsc.type = 'sine';
    ringOsc.frequency.setValueAtTime(3400, now);
    ringGain.gain.setValueAtTime(0.001, now);
    ringGain.gain.linearRampToValueAtTime(0.14 * intensity, now + 0.08);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);

    ringOsc.connect(ringGain);
    ringGain.connect(this.ctx.destination);
    ringOsc.start(now);
    ringOsc.stop(now + 3.1);
  }

  playGlassShatter() {
    this.init();
    const now = this.ctx.currentTime;
    const size = Math.floor(this.ctx.sampleRate * 0.28);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.3));

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    noise.connect(hp); hp.connect(g); g.connect(this.ctx.destination);
    noise.start(now);
  }

  playDrink() {
    this.init();
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((offset) => {
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now + offset);
      osc.frequency.exponentialRampToValueAtTime(340, now + offset + 0.14);
      gain.gain.setValueAtTime(0.3, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now + offset); osc.stop(now + offset + 0.16);
    });
  }

  // Натуральный человеческий выдох / кряхтение от удара (без робо-голоса)
  playVocalGrunt(pitch = 1.0, isPain = false) {
    if (!this.voicesEnabled) return;
    this.init();
    const now = this.ctx.currentTime;
    const dur = isPain ? 0.24 : 0.14;
    const size = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const env = Math.sin((i / size) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime((isPain ? 420 : 310) * pitch, now);
    formant.frequency.exponentialRampToValueAtTime(220 * pitch, now + dur);
    formant.Q.value = 4.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isPain ? 0.45 : 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(formant);
    formant.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  speak(text, pitch = 1.0, isPain = false) {
    this.playVocalGrunt(pitch, isPain);
  }
}
