import numpy as np

from airstrings.audio import synthesize_pluck


def test_synthesize_pluck_returns_wav_samples():
    samples = synthesize_pluck(110.0, sample_rate=44100, duration=0.05, seed=7)
    assert isinstance(samples, np.ndarray)
    assert samples.dtype == np.int16
    assert samples.shape[0] == 2205
    assert np.max(np.abs(samples.astype(np.int32))) > 0
