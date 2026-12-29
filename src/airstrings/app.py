import sys

import cv2
import numpy as np
import pygame

from .audio import GuitarAudio
from .config import (
    CAMERA_HEIGHT,
    CAMERA_WIDTH,
    CROSSING_PIXELS,
    PLUCK_COOLDOWN_SECONDS,
    PROJECT_ROOT,
    STRING_COUNT,
    SYSTEM,
    TARGET_FPS,
    WINDOW_TITLE,
)
from .strings import StringCrossingDetector, ScaleSwitcher
from .tracking import HandTracker


def _camera_backend():
    if SYSTEM == "Darwin":
        return cv2.CAP_AVFOUNDATION
    if SYSTEM == "Windows":
        return cv2.CAP_DSHOW
    return cv2.CAP_V4L2


def open_camera(index=0):
    camera = cv2.VideoCapture(index, _camera_backend())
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


def _draw_strings(frame, string_positions, active_strings, scale_switcher=None):
    height, width = frame.shape[:2]
    for index, y in enumerate(string_positions):
        color = (60, 230, 255) if index in active_strings else (180, 180, 180)
        thickness = 5 if index in active_strings else 2
        cv2.line(frame, (int(width * 0.10), y), (int(width * 0.90), y), color, thickness)
        cv2.putText(
            frame,
            scale_switcher.note_for_string(index, len(string_positions))
            if scale_switcher is not None
            else str(index + 1),
            (int(width * 0.04), y + 8),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            color,
            2,
            cv2.LINE_AA,
        )


def run_app():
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

    tracker = HandTracker(max_hands=1)
    audio = GuitarAudio()
    detector = StringCrossingDetector(
        STRING_COUNT,
        CROSSING_PIXELS,
        PLUCK_COOLDOWN_SECONDS,
    )
    active_strings = set()
    active_until = 0.0
    scale_switcher = ScaleSwitcher()
    clock = pygame.time.Clock()

    cv2.namedWindow(WINDOW_TITLE, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(WINDOW_TITLE, CAMERA_WIDTH, CAMERA_HEIGHT)

    try:
        while True:
            read_ok, frame = camera.read()
            if not read_ok:
                continue

            frame = cv2.flip(frame, 1)
            result = tracker.process(frame)
            fingertips = tracker.fingertip_pixels(frame.shape, result)
            string_positions = detector.string_positions(frame.shape[0])
            plucked = detector.detect(fingertips, string_positions)

            now = pygame.time.get_ticks() / 1000.0
            if plucked:
                active_strings = {item[0] for item in plucked}
                active_until = now + 0.18
                for string_index, _x, _y in plucked:
                    audio.pluck(string_index)
            elif now > active_until:
                active_strings = set()

            tracker.draw_landmarks(frame, result)
            _draw_strings(frame, string_positions, active_strings, scale_switcher)

            for _x, y, _visibility in fingertips:
                cv2.circle(frame, (_x, y), 10, (0, 140, 255), -1)

            cv2.putText(
                frame,
                f"Scale {scale_switcher.scale_id}  M: mute  Q/Esc: quit",
                (24, 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.75,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )
            cv2.putText(
                frame,
                "Muted" if audio.muted else "Sound on",
                (24, 68),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (60, 230, 255) if not audio.muted else (80, 80, 255),
                2,
                cv2.LINE_AA,
            )

            cv2.imshow(WINDOW_TITLE, frame)
            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), ord("Q"), 27):
                break
            if key in (ord("m"), ord("M")):
                audio.toggle_mute()
            if key in (ord("1"), ord("2"), ord("3"), ord("4")):
                scale_switcher.set_scale(chr(key))

            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    return 0
            clock.tick(TARGET_FPS)
    finally:
        camera.release()
        cv2.destroyAllWindows()
        tracker.close()
        audio.close()
        pygame.quit()
    return 0


def main():
    return run_app()


if __name__ == "__main__":
    raise SystemExit(main())
