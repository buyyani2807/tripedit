Third-party files served with the app (all Apache License 2.0):
- mediapipe/: @mediapipe/tasks-vision 1.3.0 (vision_bundle.mjs and the wasm runtime), from npm.
- models/selfie_multiclass.tflite: MediaPipe selfie multiclass segmenter (256x256, float32).
- models/magic_touch.tflite: MediaPipe interactive segmenter (MagicTouch).
- models/blaze_face_short_range.tflite: MediaPipe face detector (BlazeFace short range).
- models/face_landmarker.task: MediaPipe face landmarker with blendshapes (eyes, smile) for Best shots.
Models from https://storage.googleapis.com/mediapipe-models/. Model cards: https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter
They run in the browser; photos are not uploaded.
