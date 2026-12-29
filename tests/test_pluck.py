from airstrings.pluck import (
    StringCrossingDetector,
    detects_crossing,
    segment_intersection_point,
)


def test_downward_crossing_is_detected():
    assert detects_crossing(220, 240, 230, 12)


def test_same_side_does_not_cross():
    assert not detects_crossing(210, 220, 230, 12)


def test_missing_hand_does_not_pluck():
    detector = StringCrossingDetector(6, 12, 0.12)
    assert detector.detect([], [230, 300, 370, 440, 510, 590]) == []


def test_segment_intersection_returns_the_string_strike_point():
    assert segment_intersection_point(
        (50, 20),
        (50, 80),
        (20, 50),
        (80, 50),
    ) == (50, 50)


