import platform
import sys
import time
from datetime import datetime

import cv2
import numpy as np
import pygame

from .audio import GuitarAudio
from .effects import StringSparkEffect
from .config import (
    CAMERA_HEIGHT,
    CAMERA_WIDTH,
    CROSSING_PIXELS,
    PLUCK_COOLDOWN_SECONDS,
    PLUCK_EFFECT_DURATION_MS,
    PROJECT_ROOT,
    STRING_COUNT,
    SYSTEM,
    TARGET_FPS,
    WINDOW_TITLE,
    STRETCH_MIN_PX,
    STRING_RESIZE_RADIUS,
)
from .pluck import StringCrossingDetector, segment_intersection_point
from .strings import (
    draw_strings,
    string_positions,
    ScaleSwitcher,
    StringStore,
    StretchGesture,
    plucked_string_points,
    pitch_for_midpoint,
)
from .tracker import HandTracker
from .pluck import segments_intersect


def camera_backend(system=None):
    system = system or platform.system()
    if system == "Darwin":
        return cv2.CAP_AVFOUNDATION
    if system == "Windows":
        return cv2.CAP_DSHOW
    return cv2.CAP_V4L2


def open_camera(index=0):
    camera = cv2.VideoCapture(index, camera_backend(SYSTEM))
    if not camera.isOpened():
        camera.release()
        return None
    camera.set(cv2.CAP_PROP_FRAME_WIDTH, CAMERA_WIDTH)
    camera.set(cv2.CAP_PROP_FRAME_HEIGHT, CAMERA_HEIGHT)
    camera.set(cv2.CAP_PROP_FPS, TARGET_FPS)
    return camera


def verify_camera(index=0):
    camera = open_camera(index)
    if camera is None:
        return False
    read_ok, frame = camera.read()
    camera.release()
    return bool(read_ok and frame is not None)




def run():
    PROJECT_ROOT.mkdir(parents=True, exist_ok=True)
    pygame.init()

    camera = open_camera()
    if camera is None:
        pygame.quit()
        print(
            "Camera not found. Check OS camera permissions and close apps using "
            "the webcam, then run AirStrings again.",
            file=sys.stderr,
        )
        return 1

    tracker = HandTracker(max_hands=2)
    audio = GuitarAudio()
    scale_switcher = ScaleSwitcher()
    custom_strings = StringStore(max_strings=8)
    stretch = StretchGesture(
        min_distance=STRETCH_MIN_PX,
        string_store=custom_strings,
    )
    two_hand_line = None
    previous_finger_points = {}
    last_custom_pluck = {}
    pinch_drafts = {}
    resizing = {}
    string_waves = []
    string_sparks = StringSparkEffect()
    clock = pygame.time.Clock()
    recording = False
    recording_started = 0.0
    recorder = None

    cv2.namedWindow(WINDOW_TITLE, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(WINDOW_TITLE, CAMERA_WIDTH, CAMERA_HEIGHT)

    try:
        while True:
            read_ok, frame = camera.read()
            if not read_ok:
                continue

            frame = cv2.flip(frame, 1)
            result = tracker.process(frame)
            hand_states = tracker.hand_states(frame.shape, result)
            fingertips = []
            for hand_index, hand in enumerate(hand_states):
                fingertips.extend(hand["fingertips"])

            extended_hands = [
                hand for hand in hand_states
                if (
                    hand["first_two_straight"]
                    and len(hand_states) == 2
                )
            ]
            stretch_points = None
            if len(extended_hands) >= 2:
                stretch_points = [
                    extended_hands[0]["index_tip"],
                    extended_hands[1]["index_tip"],
                ]
            stretch_line, _released = stretch.update(stretch_points, frame.shape[0])
            now = pygame.time.get_ticks() / 1000.0

            custom_segments = [
                (record.start, record.end)
                for record in custom_strings.strings
            ]

            for hand_index, hand in enumerate(hand_states):
                if not hand["pinching"]:
                    resizing.pop(hand_index, None)
                    continue
                point = hand["pinch_point"]
                if hand_index in resizing:
                    record_index, end_name = resizing[hand_index]
                    if 0 <= record_index < len(custom_strings.strings):
                        record = custom_strings.strings[record_index]
                        if end_name == "start":
                            record.start = point
                        else:
                            record.end = point
                        record.pitch = pitch_for_midpoint(
                            (record.start[1] + record.end[1]) / 2,
                            frame.shape[0],
                        )
                    continue
                for record_index, record in enumerate(custom_strings.strings):
                    start_distance = (
                        (point[0] - record.start[0]) ** 2
                        + (point[1] - record.start[1]) ** 2
                    ) ** 0.5
                    end_distance = (
                        (point[0] - record.end[0]) ** 2
                        + (point[1] - record.end[1]) ** 2
                    ) ** 0.5
                    if start_distance <= STRING_RESIZE_RADIUS:
                        resizing[hand_index] = (record_index, "start")
                        break
                    if end_distance <= STRING_RESIZE_RADIUS:
                        resizing[hand_index] = (record_index, "end")
                        break

            custom_segments = [
                (record.start, record.end)
                for record in custom_strings.strings
            ]

            for hand_index, hand in enumerate(hand_states):
                for finger_index, point in enumerate(hand["fingertips"]):
                    point_id = (hand_index, finger_index)
                    previous = previous_finger_points.get(point_id)
                    previous_finger_points[point_id] = point
                    if previous is None:
                        continue
                    speed = (
                        (point[0] - previous[0]) ** 2
                        + (point[1] - previous[1]) ** 2
                    ) ** 0.5
                    if speed <= 15.0:
                        continue
                    for string_index, (start, end) in enumerate(custom_segments):
                        if not segments_intersect(previous, point, start, end):
                            continue
                        key = (string_index, hand_index)
                        if now - last_custom_pluck.get(key, 0.0) >= 0.12:
                            last_custom_pluck[key] = now
                            pitch_index = string_index % STRING_COUNT
                            if string_index < len(custom_strings.strings):
                                pitch_index = string_index % STRING_COUNT
                            audio.pluck(pitch_index)
                            cross_point = segment_intersection_point(
                                previous,
                                point,
                                start,
                                end,
                            ) or point
                            strength = min(1.0, max(0.35, speed / 60.0))
                            string_waves.append({
                                "start": start,
                                "end": end,
                                "cross_point": cross_point,
                                "started": now,
                                "until": now + PLUCK_EFFECT_DURATION_MS / 1000.0,
                                "strength": strength,
                            })
                            string_sparks.spawn(
                                start,
                                end,
                                cross_point,
                                now,
                                strength,
                            )

            tracker.draw_landmarks(frame, result)

            for record in custom_strings.strings:
                cv2.line(
                    frame,
                    record.start,
                    record.end,
                    (255, 255, 255),
                    2,
                    cv2.LINE_AA,
                )

            active_waves = []
            if string_waves:
                wave_glow = np.zeros_like(frame)
                wave_highlight = np.zeros_like(frame)
                max_fade = 0.0
                for effect in string_waves:
                    if effect["until"] <= now:
                        continue
                    elapsed = now - effect["started"]
                    fade = max(
                        0.0,
                        1.0 - elapsed / (PLUCK_EFFECT_DURATION_MS / 1000.0),
                    )
                    max_fade = max(max_fade, fade)
                    points = plucked_string_points(
                        effect["start"],
                        effect["end"],
                        effect["cross_point"],
                        elapsed,
                        effect["strength"],
                    )
                    cv2.polylines(
                        wave_glow,
                        [points],
                        False,
                        (232, 214, 255),
                        4,
                        cv2.LINE_AA,
                    )
                    cv2.polylines(
                        wave_highlight,
                        [points],
                        False,
                        (255, 255, 255),
                        2,
                        cv2.LINE_AA,
                    )
                    active_waves.append(effect)
                if max_fade:
                    glow_alpha = 0.3 * max_fade
                    highlight_alpha = 0.8 * max_fade
                    cv2.addWeighted(
                        wave_glow, glow_alpha, frame, 1.0 - glow_alpha,
                        0, dst=frame,
                    )
                    cv2.addWeighted(
                        wave_highlight, highlight_alpha, frame,
                        1.0 - highlight_alpha, 0, dst=frame,
                    )
                string_waves = active_waves

            string_sparks.draw(frame, now)

            cv2.putText(
                frame,
                f"Scale {scale_switcher.scale_id}  M: mute  1-4: scales  Q/Esc: quit",
                (24, 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.75,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )
            cv2.putText(
                frame,
                f"FPS: {clock.get_fps():.1f}",
                (24, frame.shape[0] - 24),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )


            if recorder is not None:
                recorder.write(frame)
            cv2.imshow(WINDOW_TITLE, frame)

            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), ord("Q"), 27):
                break
            if key in (ord("r"), ord("R")):
                if recording:
                    recorder.release()
                    recorder = None
                    recording = False
                else:
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"airstrings_{timestamp}.mp4"
                    recorder = cv2.VideoWriter(
                        str(PROJECT_ROOT / filename),
                        cv2.VideoWriter_fourcc(*"mp4v"),
                        TARGET_FPS,
                        (CAMERA_WIDTH, CAMERA_HEIGHT),
                    )
                    recording = True
                    recording_started = time.monotonic()
            if key in (ord("m"), ord("M")):
                audio.toggle_mute()
            if key in (ord("1"), ord("2"), ord("3"), ord("4")):
                scale_switcher.set_scale(chr(key))

            clock.tick(TARGET_FPS)
    finally:
        if recorder is not None:
            recorder.release()
        camera.release()
        cv2.destroyAllWindows()
        tracker.close()
        audio.close()
        pygame.quit()
    return 0


def main():
    return run()


if __name__ == "__main__":
    raise SystemExit(main())
