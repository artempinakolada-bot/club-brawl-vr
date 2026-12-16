// audio.js — Клубный DJ-синтезатор, звуки драк, стекла и озвучка NPC

export class ClubAudio {
  constructor() {
    this.ctx = null;
    this.musicEnabled = true;
    this.voicesEnabled = true;
    this.musicVolume = 0.45;
    this.currentTrack = 0; // 0: Deep House, 1: Dark Techno, 2: Drift Phonk
    this.isPlaying = false;
    this.step = 0;
    this.timer = null;
    this.masterMusicGain = null;
    this.djBroken = false;
    this.bassEnergy = 0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterMusicGain = this.ctx.createGain();
      this.masterMusicGain.gain.value = this.musicEnabled ? this.musicVolume : 0;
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
      const stepMs = (60 / bpm / 4) * 1000;
      this.timer = setTimeout(tick, stepMs);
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

    if (step % 2 === 1) {
      this.triggerHat(now, step % 4 === 2 ? 0.14 : 0.06);
    }

    if (step === 4 || step === 12) {
      this.triggerSnare(now);
    }

    if (this.currentTrack === 0) {
      const notes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42];
      if (step % 2 === 0) {
        this.triggerBass(now, notes[(step / 2) % notes.length], 0.22, 'triangle');
      }
      if (step === 0 || step === 6 || step === 10) {
        this.triggerChord(now, [220, 261.63, 329.63], 0.35);
      }
    } else if (this.currentTrack === 1) {
      const notes = [41.2, 41.2, 43.65, 41.2, 49.0, 41.2, 43.65, 36.71];
      this.triggerBass(now, notes[step % notes.length], 0.14, 'sawtooth');
      if (step === 2 || step === 10 || step === 14) {
        this.triggerSynthLead(now, 329.63, 0.12);
      }
    } else {
      if (step === 0 || step === 6 || step === 10) {
        this.triggerBass(now, 46.25, 0.35, 'sine');
      }
      const cowbellPattern = new Array(0, 3, 6, 8, 10, 14);
      const cowbellNotes = [587.33, 587.33, 698.46, 587.33, 523.25, 466.16];
      const idx = cowbellPattern.indexOf(step);
      if (idx !== -1) {
        this.triggerCowbell(now, cowbellNotes[idx]);
      }
    }
  }

  triggerKick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);

    gain.gain.setValueAtTime(0.75, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.masterMusicGain);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  triggerSnare(time) {
    const bufferSize = this.ctx.sampleRate * 0.15;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusicGain);
    noise.start(time);
  }

  triggerHat(time, vol) {
    const bufferSize = this.ctx.sampleRate * 0.05;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7500;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusicGain);
    noise.start(time);
  }
  triggerBass(time, freq, duration, type) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, time);

    gain.gain.setValueAtTime(0.45, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusicGain);
    osc.start(time);
    osc.stop(time + duration + 0.01);
  }

  triggerChord(time, freqs, duration) {
    freqs.forEach((f) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, time);
      gain.gain.setValueAtTime(0.07, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(gain);
      gain.connect(this.masterMusicGain);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    });
  }

  triggerSynthLead(time, freq, duration) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.09, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(gain);
    gain.connect(this.masterMusicGain);
    osc.start(time);
    osc.stop(time + duration + 0.01);
  }

  triggerCowbell(time, freq) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'square';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.48, time);

    gain.gain.setValueAtTime(0.14, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterMusicGain);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.17);
    osc2.stop(time + 0.17);
  }

  playPunch(isSlap = false, power = 1) {
    this.init();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isSlap ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isSlap ? 420 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(isSlap ? 95 : 32, now + (isSlap ? 0.11 : 0.16));

    const vol = Math.min(1.0, 0.35 + power * 0.45);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playGlassShatter() {
    this.init();
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const delay = i * 0.025;
      osc.frequency.setValueAtTime(2200 + Math.random() * 3500, now + delay);
      osc.frequency.exponentialRampToValueAtTime(600, now + delay + 0.12);

      gain.gain.setValueAtTime(0.22, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.13);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.14);
    }
  }

  playDrink() {
    this.init();
    const now = this.ctx.currentTime;
    [0, 0.18].forEach((offset) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, now + offset);
      osc.frequency.exponentialRampToValueAtTime(420, now + offset + 0.12);
      gain.gain.setValueAtTime(0.28, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  }

  speak(text, pitch = 1.0, rate = 1.05) {
    if (!this.voicesEnabled || !('speechSynthesis' in window)) return;
    if (window.speechSynthesis.speaking) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ru-RU';
    utter.pitch = pitch;
    utter.rate = rate;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  }
}
