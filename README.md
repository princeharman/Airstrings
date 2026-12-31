# AirStrings-https://airstrings11.vercel.app

AirStrings is a webcam instrument played in the air. Pinch with both hands to
draw a string, release to leave it suspended, then swipe a fingertip across it
to play. Longer strings sound lower; faster swipes are louder and brighter.
Hold both palms open for one second to clear all saved strings.

The browser app uses MediaPipe Hand Landmarker (21 landmarks per hand), Canvas
2D for the instrument, and the Web Audio API. Audio is synthesized in real time
with the Karplus–Strong algorithm; no audio samples are used. Camera frames are
processed in the browser and are not uploaded.

The browser opens with a full-screen Unicorn Studio scene behind the CD and
guitar animation. Click anywhere on the guitar to open the instrument. The
scenes load from Unicorn Studio's public CDN; the webcam is not requested until
you start the camera.

## Browser app

Requires Node.js 20.19+ and npm. Run it from the `web` directory:

```text
cd web
npm install
npm run dev
```

Open the localhost URL printed by Vite and allow camera access. Camera access
requires localhost or HTTPS. The first launch downloads the hand-landmarker
model from Google's public MediaPipe model hosting. The displayed inference
time is measured on your device; approximately 11 ms/frame is a target, not a
hardware-independent guarantee.

To create a production build:

```text
npm run build
```

The build output is written to `web/dist`.

## Python prototype

The original Python webcam prototype remains available and requires Python
3.11:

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
