function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

export class KarplusStrongSynth {
  constructor(context) {
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 0.78;
    this.master.connect(context.destination);
    this.muted = false;
    this.voices = new Set();
  }

  pluck(frequency, speed) {
    const sampleRate = this.context.sampleRate;
    const duration = 2.2;
    const period = Math.max(2, Math.round(sampleRate / frequency));
    const buffer = this.context.createBuffer(
      1,
      Math.ceil(sampleRate * duration),
      sampleRate,
    );
    const samples = buffer.getChannelData(0);
    const delayLine = Float32Array.from(
      { length: period },
      () => Math.random() * 2 - 1,
    );
    const brightness = clamp(speed / 1200, 0, 1);
    const damping = 0.982 + brightness * 0.015;
    let cursor = 0;

    for (let index = 0; index < samples.length; index += 1) {
      const current = delayLine[cursor];
      const next = delayLine[(cursor + 1) % period];
      samples[index] = current;
      delayLine[cursor] = ((current + next) * 0.5) * damping;
      cursor = (cursor + 1) % period;
    }

    const source = this.context.createBufferSource();
    const envelope = this.context.createGain();
    const volume = 0.08 + brightness * 0.54;
    const now = this.context.currentTime;
    source.buffer = buffer;
    envelope.gain.setValueAtTime(this.muted ? 0 : volume, now);
    source.connect(envelope);
    envelope.connect(this.master);
    this.voices.add(source);
    source.start(now);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      envelope.disconnect();
    };
  }

  setMuted(muted) {
    this.muted = muted;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(muted ? 0 : 0.78, now, 0.015);
    if (muted) {
      for (const voice of this.voices) voice.stop(now + 0.02);
    }
  }
}
