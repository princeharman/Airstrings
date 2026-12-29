import numpy as np
import pygame


GUITAR_FREQUENCIES = (82.41, 110.00, 146.83, 196.00, 246.94, 329.63)


def synthesize_pluck(frequency, sample_rate=44100, duration=1.8, seed=1):
    size = int(sample_rate * duration)
    period = max(2, round(sample_rate / frequency))
    ring = np.random.default_rng(seed).uniform(-1.0, 1.0, period)
    samples = np.zeros(size, dtype=np.float32)
    for index in range(size):
        samples[index] = ring[0]
        ring = np.roll(ring, -1)
        ring[-1] = 0.996 * 0.5 * (samples[index] + ring[-2])
    samples *= np.exp(-np.linspace(0, 5.5, size))
    return np.asarray(np.clip(samples * 0.55, -1.0, 1.0) * 32767, dtype=np.int16)


class GuitarAudio:
    def __init__(self, sample_rate=44100, duration=1.8):
        pygame.mixer.pre_init(sample_rate, -16, 2, 512)
        pygame.mixer.init()
        pygame.mixer.set_num_channels(12)
        self.muted = False
        self._cache = [
            pygame.sndarray.make_sound(
                np.column_stack((
                    synthesize_pluck(frequency, sample_rate, duration, seed=index + 1),
                    synthesize_pluck(frequency, sample_rate, duration, seed=index + 1),
                ))
            )
            for index, frequency in enumerate(GUITAR_FREQUENCIES)
        ]

    def pluck(self, string_index):
        if not self.muted:
            pygame.mixer.Sound.play(self._cache[string_index])

    def toggle_mute(self):
        self.muted = not self.muted
        if self.muted:
            pygame.mixer.stop()

    def close(self):
        pygame.mixer.quit()
