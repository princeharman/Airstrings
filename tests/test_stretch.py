from airstrings.strings import StretchGesture, StringStore
from airstrings.pluck import segments_intersect


def test_two_index_fingerpoints_create_200px_live_string():
    gesture = StretchGesture(min_distance=60)
    for distance in (220, 240, 260, 280, 300, 320, 340, 360, 380):
        live, saved = gesture.update([(100, 200), (100 + distance, 200)], 720)
    assert live == ((100, 200), (480, 200))
    assert saved is not None
    assert len(gesture.string_store.strings) == 1


def test_bringing_fingerpoints_together_saves_live_string():
    store = StringStore(max_strings=8)
    gesture = StretchGesture(min_distance=60, string_store=store)
    for distance in range(220, 420, 20):
        gesture.update([(100, 200), (100 + distance, 200)], 720)
    live, saved = gesture.update([(180, 200), (220, 200)], 720)
    assert live is None
    assert saved is None
    assert len(store.strings) == 1


def test_short_string_is_discarded():
    store = StringStore(max_strings=8)
    gesture = StretchGesture(min_distance=60, string_store=store)
    live, saved = gesture.update([(100, 200), (150, 200)], 720)
    assert live is None
    assert saved is None
    live, saved = gesture.update(None, 720)
    assert live is None
    assert saved is None
    assert len(store.strings) == 0


def test_dropping_one_hand_saves_live_string():
    store = StringStore(max_strings=8)
    gesture = StretchGesture(min_distance=60, string_store=store)
    for distance in range(220, 420, 20):
        live, saved = gesture.update([(100, 200), (100 + distance, 200)], 720)
    assert live is not None
    assert saved is not None
    live, saved = gesture.update(None, 720)
    assert live is None
    assert saved is None
    assert len(store.strings) == 1


def test_ninth_saved_string_evicts_oldest():
    store = StringStore(max_strings=8)
    for index in range(9):
        gesture = StretchGesture(min_distance=60, string_store=store)
        distance = 220 + index * 20
        for _ in range(8):
            gesture.update([(100, 200), (100 + distance, 200)], 720)
    assert len(store.strings) == 8
    assert store.strings[0].start == (100, 200)


def test_crossing_custom_string_requires_segment_intersection():
    assert segments_intersect(
        (0, 220),
        (80, 220),
        (40, 219),
        (40, 221),
    )
    assert not segments_intersect(
        (0, 220),
        (80, 220),
        (140, 219),
        (140, 221),
    )


