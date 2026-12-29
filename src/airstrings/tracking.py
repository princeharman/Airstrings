import cv2


class HandTracker:
    """Wraps MediaPipe Hands and exposes index-finger tip coordinates."""

    def __init__(self, max_hands=1):
        import mediapipe as mp

        self.mp_hands = mp.solutions.hands
        self.mp_drawing = mp.solutions.drawing_utils
        self.tracker = self.mp_hands.Hands(
            static_image_mode=False,
            max_num_hands=max_hands,
            min_detection_confidence=0.6,
            min_tracking_confidence=0.5,
        )

    def process(self, frame):
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        rgb.flags.writeable = False
        result = self.tracker.process(rgb)
        rgb.flags.writeable = True
        return result

    def fingertip_pixels(self, frame_shape, result):
        if not result.multi_hand_landmarks:
            return []

        height, width = frame_shape[:2]
        fingertips = []
        for hand_landmarks in result.multi_hand_landmarks:
            landmark = hand_landmarks.landmark[8]
            fingertips.append((
                int(landmark.x * width),
                int(landmark.y * height),
                landmark.visibility if hasattr(landmark, "visibility") else 1.0,
            ))
        return fingertips

    def draw_landmarks(self, frame, result):
        if not result.multi_hand_landmarks:
            return
        for hand_landmarks in result.multi_hand_landmarks:
            self.mp_drawing.draw_landmarks(
                frame,
                hand_landmarks,
                self.mp_hands.HAND_CONNECTIONS,
            )

    def close(self):
        self.tracker.close()
