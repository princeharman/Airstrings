# AirStrings

AirStrings is a cross-platform webcam guitar. A fingertip crossing one of six
horizontal strings triggers a synthesized plucked-guitar note.

## Setup

Requires Python 3.11.

```text
python3.11 -m venv .venv
source .venv/bin/activate
pip install -e .
```

On Windows, activate with:

```text
.venv\Scripts\activate
```

## Run

```text
python -m airstrings.main
```

Press `Q` or `Esc` to quit. Press `R` to redraw string lines using the current
mouse position. Press `M` to mute or unmute audio.

Press `1` through `4` to switch between the configured musical scales.

The app uses the index-finger tip (MediaPipe landmark 8) and requests camera
permission through OpenCV. If no camera is found, it continues in a preview
window and displays an actionable error.
