export const FLOORS = [
  { index: 0, label: "Ground Floor", short: "GF", elevation: 0.4 },
  { index: 1, label: "First Floor", short: "1F", elevation: 3.95 },
  { index: 2, label: "Second Floor", short: "2F", elevation: 7.5 },
  { index: 3, label: "Third Floor", short: "3F", elevation: 11.05 },
  { index: 4, label: "Fourth Floor", short: "4F", elevation: 14.6 },
  { index: 5, label: "Fifth Floor", short: "5F", elevation: 18.15 },
];

export const FLOOR_HEIGHT = 3.55;
export const BUILDING_WIDTH = 68;
export const BUILDING_DEPTH = 20;
export const BAY_COUNT = 20;
export const BAY_WIDTH = 3.25;
export const START_X = -30.875;
export const ENTRANCE_X = 5.2;

// Exact palette sampled from the 4 Rathinam College photographs
export const RATHINAM_PALETTE = {
  khakiBeige: "#ab9767",
  creamBeige: "#d7ccb1",
  darkBrown: "#564233",
  pilasterBrown: "#614b39",
  plinthGrey: "#8f8c85",
  stoneCladding: "#494745",
  greenReliefPanel: "#748f77",
  canopyWhite: "#eae7df",
  graniteSteps: "#26282b",
  windowFrameWhite: "#eceae4",
  windowGlassBlue: "#5f93b5",
  lateriteGround: "#a87043",
  electricHighlight: "#38bdf8",
};

// Bay color pattern matching the alternating khaki & cream strips seen in Photos 2 & 4
export const BAY_STRIP_PATTERN = [
  "khaki", "cream", "khaki", "khaki", "cream",
  "khaki", "khaki", "khaki", "khaki", "cream",
  "cream", "cream", "khaki", "khaki", "cream",
  "khaki", "khaki", "cream", "khaki", "khaki",
];

export const CAMERA_PRESETS = {
  front: { position: [8, 13, 56], target: [2, 8.5, 0], label: "Front Facade" },
  entrance: { position: [10, 4.8, 25], target: [4.5, 3.2, 8], label: "Main Entrance" },
  left: { position: [-54, 15, 22], target: [-6, 8, 0], label: "Left Side" },
  right: { position: [56, 15, 22], target: [8, 8, 0], label: "Right Side" },
  back: { position: [-4, 15, -54], target: [0, 8.5, 0], label: "Rear View" },
  aerial: { position: [38, 36, 48], target: [0, 7, 0], label: "Aerial Campus" },
};
