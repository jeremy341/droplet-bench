/* AM4113T(R9) video modes, mirrored from AM4113T_VIDEO_MODES in backend/camera_service.py. */
export const VIDEO_MODES = {
  "1280x1024": [10, 20],
  "640x480": [10, 20, 30],
} as const;

export type Resolution = keyof typeof VIDEO_MODES;

export const RESOLUTIONS: { value: Resolution; label: string }[] = [
  { value: "1280x1024", label: "1280 × 1024" },
  { value: "640x480", label: "640 × 480" },
];

export const fpsOptions = (r: Resolution) => VIDEO_MODES[r].map((n) => ({ value: String(n), label: `${n} FPS` }));

export const CAMERA_LOCK = "Camera control is not wired yet";
