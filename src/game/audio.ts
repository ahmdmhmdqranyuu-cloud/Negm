/**
 * Procedural Web Audio synthesizer for NAJM ALMALAEB match audio:
 * - Referee whistle (dual-tone FM)
 * - Leather ball kick impact
 * - Goalpost metallic clang
 * - Crowd cheer swell on goals / close shots
 */
export class StadiumAudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private crowdGain: GainNode | null = null;
  private crowdStarted = false;

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(muted ? 0 : 0.04, this.ctx.currentTime, 0.08);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.ctx && !this.crowdStarted) {
      this.startAmbientCrowd();
    }
  }

  private startAmbientCrowd() {
    if (!this.ctx) return;
    this.crowdStarted = true;
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Pink/brownish stadium crowd murmur filter
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.7;

    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = this.muted ? 0 : 0.04;

    noise.connect(filter);
    filter.connect(this.crowdGain);
    this.crowdGain.connect(this.ctx.destination);
    noise.start();
  }

  playWhistle(pattern: 'kickoff' | 'goal' | 'short' = 'kickoff') {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const bursts = pattern === 'goal' ? [0, 0.22] : pattern === 'kickoff' ? [0] : [0];
    const dur = pattern === 'goal' ? 0.35 : pattern === 'kickoff' ? 0.42 : 0.18;

    for (const offset of bursts) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const peaLfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const master = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(2860, now + offset);
      osc2.frequency.setValueAtTime(2940, now + offset);

      peaLfo.frequency.value = 38;
      lfoGain.gain.value = 95;
      peaLfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);

      master.gain.setValueAtTime(0.001, now + offset);
      master.gain.exponentialRampToValueAtTime(0.11, now + offset + 0.025);
      master.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

      osc1.connect(master);
      osc2.connect(master);
      master.connect(this.ctx.destination);

      osc1.start(now + offset);
      osc2.start(now + offset);
      peaLfo.start(now + offset);

      osc1.stop(now + offset + dur + 0.02);
      osc2.stop(now + offset + dur + 0.02);
      peaLfo.stop(now + offset + dur + 0.02);
    }
  }

  playKick(power = 0.7) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const startFreq = 135 + power * 45;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    const vol = Math.min(0.28, 0.1 + power * 0.16);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playGoalPostClang() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.35);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playCrowdRoar(intensity = 1.0) {
    if (this.muted || !this.crowdGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const peak = Math.min(0.24, 0.08 + intensity * 0.14);
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setTargetAtTime(peak, now, 0.15);
    this.crowdGain.gain.setTargetAtTime(0.04, now + 1.8, 0.9);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
