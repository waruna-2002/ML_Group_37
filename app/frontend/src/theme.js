// Shared ripeness colours used by every chart and status dot
export const TONES = {
  unripe: "#D99B26",
  ripe: "#E07A6B",
  overripe: "#D93829",
  spoiled: "#8F241D",
};

// Tailwind background classes that match the chart colours
export const DOTS = {
  unripe: "bg-warn",
  ripe: "bg-coral",
  overripe: "bg-brand",
  spoiled: "bg-defect",
};

// Chart tooltip style that follows the active light or dark theme
export const TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-card)",
  borderColor: "var(--border-card)",
  borderRadius: "10px",
  fontSize: "11px",
  color: "var(--text-primary)",
};

// Neutral axis and grid colours that work on both themes
export const AXIS_COLOR = "#9AA4B2";
export const GRID_COLOR = "rgba(154,164,178,0.18)";
