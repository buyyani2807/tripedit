Third-party files served with the app (Apache License 2.0 unless noted):
- mediapipe/: @mediapipe/tasks-vision 1.3.0 (vision_bundle.mjs and the wasm runtime), from npm.
- models/selfie_multiclass.tflite: MediaPipe selfie multiclass segmenter (256x256, float32).
- models/magic_touch.tflite: MediaPipe interactive segmenter (MagicTouch).
- models/blaze_face_short_range.tflite: MediaPipe face detector (BlazeFace short range).
- models/face_landmarker.task: MediaPipe face landmarker with blendshapes (eyes, smile) for Best shots.
Models from https://storage.googleapis.com/mediapipe-models/. Model cards: https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter
They run in the browser; photos are not uploaded.
- faceapi/ (MIT, see faceapi/LICENSE): @vladmandic/face-api 1.7.15 from npm: face-api.esm.js (with TensorFlow.js) and the
  face recognition model (face_recognition_model*, 128 numbers per face), used to tell which photos show the same person.
- mp4muxer/ (MIT, see mp4muxer/LICENSE): mp4-muxer 5.2.2 from npm (build/mp4-muxer.js). It puts the H.264 and AAC that WebCodecs
  encodes into an MP4 file when a reel is exported on an iPhone (startRec in src/core.js).
