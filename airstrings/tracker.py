import cv2
import mediapipe as mp


class HandTracker:
    def __init__(self, max_hands=2):
        self.mp_hands = mp.solutions.hands
        self.mp_drawing = mp.solutions.drawing_utils
        self.tracker = self.mp_hands.Hands(
            static_image_mode=False,
            max_num_hands=max_hands,
        min_detection_confidence=0.45,
        min_tracking_confidence=0.35,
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
        output = []
        for hand in result.multi_hand_landmarks:
            for landmark_index in (4, 8, 12, 16, 20):
                point = hand.landmark[landmark_index]
                output.append((int(point.x * width), int(point.y * height)))
        return output

    def hand_states(self, frame_shape, result, pinch_threshold=0.05):
        if not result.multi_hand_landmarks:
            return []
        height, width = frame_shape[:2]
        states = []
        for hand in result.multi_hand_landmarks:
            landmarks = hand.landmark
            landmark_points = [
                (
                    int(landmarks[index].x * width),
                    int(landmarks[index].y * height),
                )
                for index in (4, 8, 12, 16, 20)
            ]
            fingertips = [
                (
                    int(landmarks[index].x * width),
                    int(landmarks[index].y * height),
                )
                for index in (8, 12, 16, 20)
            ]
            index_tip = (
                int(landmarks[8].x * width),
                int(landmarks[8].y * height),
            )
            thumb = (
                int(landmarks[4].x * width),
                int(landmarks[4].y * height),
            )
            pinch_distance = (
                (landmarks[4].x - landmarks[8].x) ** 2
                + (landmarks[4].y - landmarks[8].y) ** 2
            ) ** 0.5
            pinch_point = (
                int(((landmarks[4].x + landmarks[8].x) * 0.5) * width),
                int(((landmarks[4].y + landmarks[8].y) * 0.5) * height),
            )
            index_straight = landmarks[8].y < landmarks[6].y
            middle_straight = landmarks[12].y < landmarks[10].y
            states.append({
                "fingertips": fingertips,
                "index_tip": index_tip,
                "thumb": thumb,
                "pinch_point": pinch_point,
                "index_extended": index_straight,
                "middle_extended": middle_straight,
                "first_two_straight": index_straight and middle_straight,
                "pinching": pinch_distance <= pinch_threshold,
                "landmark_points": landmark_points,
                "all_landmarks": [
                    (
                        int(point.x * width),
                        int(point.y * height),
                    )
                    for point in landmarks
                ],
            })
        return states

    def draw_landmarks(self, frame, result):
        if not result.multi_hand_landmarks:
            return

        height, width = frame.shape[:2]
        for hand in result.multi_hand_landmarks:
            points = [
                (
                    int(landmark.x * width),
                    int(landmark.y * height),
                )
                for landmark in hand.landmark
            ]

            for start_index, end_index in self.mp_hands.HAND_CONNECTIONS:
                cv2.line(
                    frame,
                    points[start_index],
                    points[end_index],
                    (235, 235, 235),
                    2,
                    cv2.LINE_AA,
                )

            for landmark_index, point in enumerate(points):
                if landmark_index in (4, 8, 12, 16, 20):
                    cv2.circle(frame, point, 5, (255, 255, 255), -1)
                    cv2.circle(frame, point, 8, (235, 235, 235), 1)
                else:
                    cv2.circle(frame, point, 3, (70, 80, 255), -1)

    def close(self):
        self.tracker.close()
