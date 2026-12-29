import numpy as np
import pygame


GUITAR_FREQUENCIES = (82.41, 110.00, 146.83, 196.00, 246.94, 329.63)


class GuitarAudio:
    """Synthesizes Karplus-Strong guitar plucks without external audio files."""

    def __init__(self, sample_rate=44100, duration=1.8):
        pygame.mixer.pre_init(sample_rate, -16, 1, 512)
        pygame.mixer.init()
        pygame.mixer.set_num_channels(12)
        self.sample_rate = sample_rate
        self.duration = duration
        self.muted = False
        self._cache = {
            frequency: self._make_note(frequency)
            for frequency in GUITAR_FREQUENCIES
        }

    def _make_note(self, frequency):
        size = int(self.sample_rate * self.duration)
        period = max(2, round(self.sample_rate / frequency))
        ring = np.random.default_rng(
            seed=int(frequency * 100)
        ).uniform(-1.0, 1.0, period)

        samples = np.zeros(size, dtype=np.float32)
        value = ring.copy()
        for index in range(size):
            samples[index] = value[0]
            average = 0.996 * 0.5 * (value[0] + value[1])
            value = np.roll(value, -1)
            value[-1] = average

        envelope = np.exp(-np.linspace(0, 5.5, size))
        samples *= envelope
        samples = np.clip(samples * 0.55, -1.0, 1.0)
        pcm = np.asarray(samples * 32767, dtype=np.int16)
        return pygame.sndarray.make_sound(pcm)

    def pluck(self, string_index):
        if self.muted:
            return
        if 0 <= string_index < len(self._cache):
            frequency = GUITAR_FREQUENCIES[string_index]
            pygame.mixer.Sound.play(self._cache[frequency])

    def toggle_mute(self):
        self.muted = not self.muted
        if self.muted:
            pygame.mixer.stop()

    def close(self):
        pygame.mixer.quit()
