import platform
from pathlib import Path


SYSTEM = platform.system()
PROJECT_ROOT = Path.home() / "AirStrings"
WINDOW_TITLE = "AirStrings"
CAMERA_WIDTH = 1280
CAMERA_HEIGHT = 720
TARGET_FPS = 30
STRING_COUNT = 6
CROSSING_PIXELS = 12
PLUCK_COOLDOWN_SECONDS = 0.12
SCALES = {
    "1": ["A2", "C3", "D3", "E3", "G3", "A3", "C4", "D4", "E4", "G4", "A4"],
    "2": ["A2", "B2", "C#3", "E3", "F#3", "A3", "B3", "C#4", "E4", "F#4", "A4"],
    "3": ["A2", "C3", "D3", "Eb3", "E3", "G3", "A3", "C4", "D4", "Eb4", "E4", "G4", "A4"],
    "4": ["A2", "B2", "C3", "D3", "E3", "F#3", "G3", "A3", "B3", "C4", "D4", "E4", "F#4", "G4", "A4"],
}
DEFAULT_SCALE = "1"
