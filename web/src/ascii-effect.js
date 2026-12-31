export const SOURCE_IMAGE_URL =
  "https://21st.dev/ascii-editor/demos/generated/ref-002.webp";

export const RENDER_MODES = [
  "characters",
  "dither",
  "mosaic",
  "pixel",
  "dots",
  "cross",
  "diamond",
  "voxel",
  "lego",
  "mixed",
  "lines",
  "diagonal",
  "braille",
  "disco",
  "hexdump",
  "matrix",
  "rings",
  "hearts",
  "stars",
  "hexagons",
  "triangles",
  "bubbles",
  "hatch",
  "contour",
  "halfblocks",
];

export const DEFAULT_PARAMS = {
  renderMode: "dither",
  bgMode: "none",
  bgBlur: 12,
  bgOpacity: 90,
  cellSize: 9,
  coverage: 100,
  invert: false,
  styleBlend: "source-over",
  charSet: "standard",
  customChars: "",
  brightness: 0,
  contrast: 158,
  edgeEmphasis: 0,
  density: 20,
  toneCurve: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  tint: "#3ca6ff",
  tintOpacity: 0,
  overlayBlend: "multiply",
  saturation: 100,
  grayscale: 0,
  blurType: "off",
  blurAmount: 35,
  blurAngle: 0,
  directionalBothSides: false,
  tiltFocus: 35,
  tiltPosition: 50,
  tiltFeather: 15,
  lensFocus: 40,
  blurCenterX: 50,
  blurCenterY: 50,
  progressivePosition: 55,
  progressiveReverse: false,
  pfx: {
    vignette: { enabled: false, intensity: 38 },
    scanLines: { enabled: false, intensity: 40 },
    chromatic: { enabled: false, intensity: 15 },
    bloom: { enabled: false, intensity: 25 },
    filmGrain: { enabled: false, intensity: 30 },
    glitch: { enabled: false, intensity: 20 },
    pixelate: { enabled: false, intensity: 15 },
    halftone: { enabled: false, intensity: 20 },
    filmDust: { enabled: false, intensity: 20 },
  },
  animated: true,
  animStyle: "shimmer",
  animSpeed: { enabled: true, intensity: 100 },
  animIntensity: { enabled: true, intensity: 60 },
  lights: { enabled: false, points: [] },
  mask: {
    enabled: false,
    tool: "freehand",
    brushSize: 30,
    showOverlay: false,
    invert: false,
    dataUrl: null,
    shapes: [],
  },
};

const CHARACTER_SETS = {
  standard: " .,:;!+*?%S#@",
  blocks: " ░▒▓█",
  binary: " 01",
  minimal: " .:-=+*#",
};
const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const BRAILLE_DOTS = [
  [0.25, 0.2], [0.25, 0.4], [0.25, 0.6], [0.25, 0.8],
  [0.7, 0.2], [0.7, 0.4], [0.7, 0.6], [0.7, 0.8],
];
const clamp = (value, min = 0, max = 255) => Math.min(max, Math.max(min, value));
const smoothstep = (edge0, edge1, value) => {
  const amount = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return amount * amount * (3 - 2 * amount);
};

function hashCell(x, y, seed = 0) {
  let value = Math.imul(x + 1, 0x45d9f3b) ^ Math.imul(y + 1, 0x119de1f3) ^ seed;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

export function luminance(red, green, blue) {
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

export function liftLowLightRgb(rgb, averageLuminance) {
  const lift = 1 - smoothstep(12, 48, averageLuminance);
  if (lift <= 0) return rgb;
  const gamma = 1 - 0.75 * lift;
  return rgb.map((channel) => Math.round(clamp(255 * (channel / 255) ** gamma)));
}

function hexToRgb(hex) {
  const normalized = /^#[\da-f]{6}$/i.test(hex) ? hex.slice(1) : "3ca6ff";
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function blendChannel(base, tint, mode) {
  if (mode === "multiply") return (base * tint) / 255;
  if (mode === "screen") return 255 - ((255 - base) * (255 - tint)) / 255;
  if (mode === "overlay") {
    return base < 128
      ? (2 * base * tint) / 255
      : 255 - (2 * (255 - base) * (255 - tint)) / 255;
  }
  return tint;
}

function toneCurveValue(value, points = []) {
  if (points.length < 2) return value;
  const sorted = [...points].sort((a, b) => a.x - b.x);
  if (value <= sorted[0].x) return sorted[0].y;
  for (let index = 1; index < sorted.length; index += 1) {
    const right = sorted[index];
    const left = sorted[index - 1];
    if (value <= right.x) {
      const fraction = (value - left.x) / Math.max(0.0001, right.x - left.x);
      return left.y + (right.y - left.y) * fraction;
    }
  }
  return sorted.at(-1).y;
}

export function adjustRgb(rgb, params = DEFAULT_PARAMS) {
  const brightness = Number(params.brightness) * 2.55;
  const contrast = Number(params.contrast ?? 100) / 100;
  const saturation = Number(params.saturation ?? 100) / 100;
  const grayscale = clamp(Number(params.grayscale) || 0, 0, 100) / 100;
  let color = rgb.map((channel) => {
    const value = params.invert ? 255 - channel : channel;
    return clamp((value + brightness - 128) * contrast + 128);
  });
  let gray = luminance(...color);
  color = color.map((channel) => channel * saturation + gray * (1 - saturation));
  gray = luminance(...color);
  color = color.map((channel) => channel * (1 - grayscale) + gray * grayscale);
  const curvedLuminance = toneCurveValue(luminance(...color) / 255, params.toneCurve) * 255;
  const currentLuminance = luminance(...color);
  const scale = currentLuminance > 0 ? curvedLuminance / currentLuminance : 0;
  color = color.map((channel) => clamp(channel * scale));

  const tint = hexToRgb(params.tint ?? "#3ca6ff");
  const tintAmount = clamp(Number(params.tintOpacity) || 0, 0, 100) / 100;
  return color.map((channel, index) => {
    const blended = blendChannel(channel, tint[index], params.overlayBlend);
    return Math.round(clamp(channel * (1 - tintAmount) + blended * tintAmount));
  });
}

function createCanvas(width = 1, height = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawCover(context, image, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawnWidth = image.width * scale;
  const drawnHeight = image.height * scale;
  context.drawImage(
    image,
    (width - drawnWidth) / 2,
    (height - drawnHeight) / 2,
    drawnWidth,
    drawnHeight,
  );
}

function sampleCells(imageData, width, height, cellSize) {
  const columns = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const cells = new Array(columns * rows);
  const { data } = imageData;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const left = column * cellSize;
      const top = row * cellSize;
      const right = Math.min(width, left + cellSize);
      const bottom = Math.min(height, top + cellSize);
      let red = 0;
      let green = 0;
      let blue = 0;
      let topRed = 0;
      let topGreen = 0;
      let topBlue = 0;
      let bottomRed = 0;
      let bottomGreen = 0;
      let bottomBlue = 0;
      let total = 0;
      let upperTotal = 0;
      let lowerTotal = 0;
      const split = top + Math.ceil((bottom - top) / 2);

      for (let y = top; y < bottom; y += 1) {
        for (let x = left; x < right; x += 1) {
          const offset = (y * width + x) * 4;
          const r = data[offset];
          const g = data[offset + 1];
          const b = data[offset + 2];
          red += r;
          green += g;
          blue += b;
          total += 1;
          if (y < split) {
            topRed += r;
            topGreen += g;
            topBlue += b;
            upperTotal += 1;
          } else {
            bottomRed += r;
            bottomGreen += g;
            bottomBlue += b;
            lowerTotal += 1;
          }
        }
      }

      const color = [red / total, green / total, blue / total];
      cells[row * columns + column] = {
        color,
        topColor: upperTotal
          ? [topRed / upperTotal, topGreen / upperTotal, topBlue / upperTotal]
          : color,
        bottomColor: lowerTotal
          ? [bottomRed / lowerTotal, bottomGreen / lowerTotal, bottomBlue / lowerTotal]
          : color,
        luma: luminance(...color),
        edge: 0,
      };
    }
  }

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const current = cells[row * columns + column];
      const right = cells[row * columns + Math.min(columns - 1, column + 1)];
      const below = cells[Math.min(rows - 1, row + 1) * columns + column];
      current.edge = (Math.abs(current.luma - right.luma) + Math.abs(current.luma - below.luma)) / 2;
    }
  }
  return { cells, columns, rows };
}

function exposeDarkSource(cells, columns, rows) {
  const mean = cells.reduce((sum, cell) => sum + cell.luma, 0) / cells.length;
  if (mean >= 48) return;
  for (const cell of cells) {
    cell.color = liftLowLightRgb(cell.color, mean);
    cell.topColor = liftLowLightRgb(cell.topColor, mean);
    cell.bottomColor = liftLowLightRgb(cell.bottomColor, mean);
    cell.luma = luminance(...cell.color);
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const index = row * columns + column;
      const right = cells[row * columns + Math.min(columns - 1, column + 1)];
      const below = cells[Math.min(rows - 1, row + 1) * columns + column];
      cells[index].edge = (Math.abs(cells[index].luma - right.luma) + Math.abs(cells[index].luma - below.luma)) / 2;
    }
  }
}

function polygon(context, points, fill, stroke = fill, lineWidth = 1) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (let index = 1; index < points.length; index += 1) {
    context.lineTo(points[index][0], points[index][1]);
  }
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth;
    context.stroke();
  }
}

function drawStar(context, centerX, centerY, radius, fill) {
  const points = [];
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const pointRadius = index % 2 === 0 ? radius : radius * 0.44;
    points.push([
      centerX + Math.cos(angle) * pointRadius,
      centerY + Math.sin(angle) * pointRadius,
    ]);
  }
  polygon(context, points, fill);
}

function drawHeart(context, centerX, centerY, size, fill) {
  const half = size / 2;
  context.beginPath();
  context.moveTo(centerX, centerY + half * 0.72);
  context.bezierCurveTo(centerX - size, centerY, centerX - half, centerY - half, centerX, centerY - half * 0.25);
  context.bezierCurveTo(centerX + half, centerY - half, centerX + size, centerY, centerX, centerY + half * 0.72);
  context.fillStyle = fill;
  context.fill();
}

function drawHexagon(context, x, y, size, fill) {
  const centerX = x + size / 2;
  const centerY = y + size / 2;
  const radius = size * 0.48;
  const points = Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 3) * index;
    return [centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius];
  });
  polygon(context, points, fill);
}

function drawVoxel(context, x, y, size, fill, lightness) {
  const depth = size * 0.22;
  const top = y + depth;
  const center = x + size / 2;
  polygon(context, [[x, top], [center, y], [x + size, top], [center, top + depth]], fill);
  polygon(context, [[x, top], [center, top + depth], [center, y + size], [x, y + size]], fill);
  polygon(context, [[center, top + depth], [x + size, top], [x + size, y + size], [center, y + size]], fill);
  if (lightness > 0.72) {
    context.fillStyle = "rgba(255,255,255,.2)";
    context.fillRect(x + size * 0.25, y + size * 0.55, size * 0.08, size * 0.18);
  }
}

function validComposite(value) {
  const allowed = new Set([
    "source-over", "multiply", "screen", "overlay", "darken", "lighten",
    "color-dodge", "color-burn", "hard-light", "soft-light", "difference",
    "exclusion", "hue", "saturation", "color", "luminosity",
  ]);
  return allowed.has(value) ? value : "source-over";
}

function selectCharacters(params) {
  const chars = params.customChars?.length
    ? params.customChars
    : CHARACTER_SETS[params.charSet] || CHARACTER_SETS.standard;
  return Array.from(chars);
}

function drawCell(context, cell, x, y, size, column, row, params, time, frame) {
  const random = hashCell(column, row);
  if (random * 100 >= clamp(Number(params.coverage), 0, 100)) return;
  const density = clamp(Number(params.density), 0, 100) / 100;
  const speed = (params.animSpeed?.enabled ? params.animSpeed.intensity / 100 : 1);
  const strength = (params.animIntensity?.enabled ? params.animIntensity.intensity / 100 : 0) * 0.22;
  const phase = time * speed;
  let animation = 0;

  if (params.animated) {
    if (params.animStyle === "wave") animation = Math.sin(column * 0.11 + phase) * strength;
    else if (params.animStyle === "pulse") animation = Math.sin(phase * 2) * strength;
    else if (params.animStyle === "ripple") {
      const distance = Math.hypot(column - 50, row - 30);
      animation = Math.sin(distance * 0.18 - phase * 2) * strength;
    } else if (params.animStyle === "flicker") {
      animation = (hashCell(column, row, Math.floor(time * 10)) - 0.5) * strength * 2;
    } else animation = Math.sin(phase * 2.4 + (column + row) * 0.17) * strength;
  }

  const sampledLightness = clamp(
    cell.luma + animation * 255 + cell.edge * (Number(params.edgeEmphasis) || 0) * 0.35,
  ) / 255;
  const lightness = params.invert ? 1 - sampledLightness : sampledLightness;
  const color = adjustRgb(cell.color, params);
  const cssColor = `rgb(${color[0]} ${color[1]} ${color[2]})`;
  const alpha = 0.45 + density * 0.55;
  const inset = Math.max(0.35, size * (0.12 + (1 - density) * 0.12));
  const innerSize = Math.max(1, size - inset * 2);
  const centerX = x + size / 2;
  const centerY = y + size / 2;
  context.fillStyle = cssColor;
  context.strokeStyle = cssColor;
  context.lineWidth = Math.max(0.7, size * 0.085);
  context.globalAlpha = alpha;

  switch (params.renderMode) {
    case "characters": {
      const chars = selectCharacters(params);
      if (!chars.length) break;
      const index = Math.round(lightness * (chars.length - 1));
      context.font = `${Math.max(5, size * (0.68 + density * 0.22))}px "DM Mono", monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(chars[index], centerX, centerY);
      break;
    }
    case "dither": {
      const threshold = (BAYER_4[row % 4][column % 4] + 0.5) / 16;
      if (lightness > threshold * (0.58 + (1 - density) * 0.5)) {
        const dotSize = Math.max(1, size * (0.22 + lightness * (0.15 + density * 0.32)));
        context.fillRect(centerX - dotSize / 2, centerY - dotSize / 2, dotSize, dotSize);
      }
      break;
    }
    case "mosaic":
      context.fillRect(x, y, size, size);
      break;
    case "pixel": {
      const block = size * (0.38 + density * 0.45);
      context.fillRect(centerX - block / 2, centerY - block / 2, block, block);
      break;
    }
    case "dots":
    case "bubbles": {
      const radius = Math.max(0.7, size * (0.12 + lightness * (0.16 + density * 0.28)));
      context.beginPath();
      context.arc(centerX, centerY, radius, 0, Math.PI * 2);
      context.fill();
      if (params.renderMode === "bubbles") {
        context.globalAlpha = alpha * 0.6;
        context.fillStyle = "rgba(255,255,255,.8)";
        context.beginPath();
        context.arc(centerX - radius * 0.28, centerY - radius * 0.32, Math.max(0.5, radius * 0.2), 0, Math.PI * 2);
        context.fill();
      }
      break;
    }
    case "cross":
      context.beginPath();
      context.moveTo(centerX - innerSize * 0.38, centerY);
      context.lineTo(centerX + innerSize * 0.38, centerY);
      context.moveTo(centerX, centerY - innerSize * 0.38);
      context.lineTo(centerX, centerY + innerSize * 0.38);
      context.stroke();
      break;
    case "diamond":
      polygon(context, [[centerX, y + inset], [x + size - inset, centerY], [centerX, y + size - inset], [x + inset, centerY]], cssColor);
      break;
    case "voxel":
      drawVoxel(context, x + inset, y + inset, innerSize, cssColor, lightness);
      break;
    case "lego": {
      const blockWidth = innerSize * 0.86;
      const blockHeight = innerSize * (0.45 + lightness * 0.3);
      const blockX = centerX - blockWidth / 2;
      const blockY = centerY - blockHeight / 2;
      context.beginPath();
      context.roundRect(blockX, blockY, blockWidth, blockHeight, Math.max(1, size * 0.12));
      context.fill();
      context.globalAlpha = alpha * 0.65;
      context.fillStyle = "rgba(255,255,255,.7)";
      context.beginPath();
      context.arc(centerX, blockY + blockHeight * 0.25, size * 0.11, 0, Math.PI * 2);
      context.fill();
      break;
    }
    case "mixed": {
      const modes = ["dots", "diamond", "cross", "triangles", "hexagons"];
      const mode = modes[Math.floor(random * modes.length)];
      if (mode === "dots") {
        context.beginPath();
        context.arc(centerX, centerY, innerSize * (0.18 + lightness * 0.22), 0, Math.PI * 2);
        context.fill();
      } else if (mode === "diamond") {
        polygon(context, [[centerX, y + inset], [x + size - inset, centerY], [centerX, y + size - inset], [x + inset, centerY]], cssColor);
      } else if (mode === "cross") {
        context.beginPath();
        context.moveTo(centerX - innerSize * 0.35, centerY);
        context.lineTo(centerX + innerSize * 0.35, centerY);
        context.moveTo(centerX, centerY - innerSize * 0.35);
        context.lineTo(centerX, centerY + innerSize * 0.35);
        context.stroke();
      } else if (mode === "triangles") {
        polygon(context, [[x + inset, y + size - inset], [centerX, y + inset], [x + size - inset, y + size - inset]], cssColor);
      } else drawHexagon(context, x + inset, y + inset, innerSize, cssColor);
      break;
    }
    case "lines": {
      const lineWidth = innerSize * (0.2 + lightness * 0.8);
      context.beginPath();
      context.moveTo(centerX - lineWidth / 2, centerY);
      context.lineTo(centerX + lineWidth / 2, centerY);
      context.stroke();
      break;
    }
    case "diagonal": {
      const lineLength = innerSize * (0.3 + lightness * 0.68);
      context.beginPath();
      context.moveTo(centerX - lineLength / 2, centerY + lineLength / 2);
      context.lineTo(centerX + lineLength / 2, centerY - lineLength / 2);
      context.stroke();
      break;
    }
    case "braille": {
      const activeDots = Math.ceil(lightness * 8 * (0.35 + density * 0.65));
      const radius = Math.max(0.55, size * 0.075);
      for (let index = 0; index < activeDots; index += 1) {
        const [dotX, dotY] = BRAILLE_DOTS[index];
        context.beginPath();
        context.arc(x + size * dotX, y + size * dotY, radius, 0, Math.PI * 2);
        context.fill();
      }
      break;
    }
    case "disco": {
      const hue = (Math.round((cell.color[0] + cell.color[1] + cell.color[2]) / 3) + time * 35) % 360;
      context.fillStyle = `hsl(${hue} 92% ${35 + lightness * 35}%)`;
      context.beginPath();
      context.arc(centerX, centerY, innerSize * (0.18 + lightness * 0.25), 0, Math.PI * 2);
      context.fill();
      break;
    }
    case "hexdump": {
      const digit = Math.floor(lightness * 15).toString(16).toUpperCase();
      context.font = `${Math.max(5, size * 0.75)}px "DM Mono", monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(digit, centerX, centerY);
      break;
    }
    case "matrix": {
      const rain = Math.floor((phase * 5 + column * 3 + random * 20) % Math.max(1, rows));
      if ((row + rain) % Math.max(2, Math.floor(4 - density * 2)) === 0 || lightness > 0.72) {
        context.fillStyle = `rgba(${35 + Math.round(lightness * 55)},${165 + Math.round(lightness * 90)},${60 + Math.round(lightness * 90)},.92)`;
        context.font = `${Math.max(5, size * 0.8)}px monospace`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText((hashCell(column, row, frame) > 0.5 ? "1" : "0"), centerX, centerY);
      }
      break;
    }
    case "rings": {
      const ringCount = 1 + Math.floor(lightness * (1 + density * 2));
      for (let index = 0; index < ringCount; index += 1) {
        const radius = (innerSize * 0.48 * (index + 1)) / ringCount;
        context.beginPath();
        context.arc(centerX, centerY, radius, 0, Math.PI * 2);
        context.stroke();
      }
      break;
    }
    case "hearts":
      drawHeart(context, centerX, centerY, innerSize * (0.3 + lightness * 0.45), cssColor);
      break;
    case "stars":
      drawStar(context, centerX, centerY, innerSize * (0.2 + lightness * 0.28), cssColor);
      break;
    case "hexagons":
      drawHexagon(context, x + inset, y + inset, innerSize, cssColor);
      break;
    case "triangles": {
      const first = [[x + inset, y + inset], [x + size - inset, y + inset], [x + inset, y + size - inset]];
      const second = [[x + size - inset, y + inset], [x + size - inset, y + size - inset], [x + inset, y + size - inset]];
      polygon(context, first, cssColor);
      context.globalAlpha = alpha * (0.38 + lightness * 0.4);
      polygon(context, second, `rgb(${clamp(color[0] + 28)} ${clamp(color[1] + 28)} ${clamp(color[2] + 28)})`);
      break;
    }
    case "hatch": {
      const count = 1 + Math.floor(lightness * (1 + density * 3));
      for (let index = 0; index < count; index += 1) {
        const offset = (index / count) * size;
        context.beginPath();
        context.moveTo(x + offset, y + size);
        context.lineTo(x + Math.min(size, offset + size * 0.38), y);
        context.stroke();
      }
      if (lightness < 0.4) {
        context.beginPath();
        context.moveTo(x, y + size * 0.3);
        context.lineTo(x + size * 0.7, y + size);
        context.stroke();
      }
      break;
    }
    case "contour": {
      const levels = 1 + Math.floor(lightness * (1 + density * 4));
      for (let index = 1; index <= levels; index += 1) {
        const radius = (innerSize * 0.48 * index) / (levels + 0.35);
        context.beginPath();
        context.ellipse(centerX, centerY, radius, radius * (0.72 + random * 0.2), time * 0.08, 0, Math.PI * 2);
        context.stroke();
      }
      break;
    }
    case "halfblocks": {
      const topColor = adjustRgb(cell.topColor, params);
      const bottomColor = adjustRgb(cell.bottomColor, params);
      context.globalAlpha = alpha;
      context.fillStyle = `rgb(${topColor[0]} ${topColor[1]} ${topColor[2]})`;
      context.fillRect(x, y, size, size / 2);
      context.fillStyle = `rgb(${bottomColor[0]} ${bottomColor[1]} ${bottomColor[2]})`;
      context.fillRect(x, y + size / 2, size, size - size / 2);
      break;
    }
    default:
      context.fillRect(x, y, size, size);
  }
  context.globalAlpha = 1;
}

function blendMaskedBlur(originalCanvas, blurredCanvas, targetCanvas, width, height, params) {
  const originalContext = originalCanvas.getContext("2d", { willReadFrequently: true });
  const blurredContext = blurredCanvas.getContext("2d", { willReadFrequently: true });
  const outputContext = targetCanvas.getContext("2d", { willReadFrequently: true });
  const original = originalContext.getImageData(0, 0, width, height);
  const blurred = blurredContext.getImageData(0, 0, width, height);
  const output = outputContext.createImageData(width, height);
  const type = params.blurType;
  const focusY = (Number(params.tiltPosition) / 100) * height;
  const halfFocus = (Number(params.tiltFocus) / 100) * height / 2;
  const feather = Math.max(1, (Number(params.tiltFeather) / 100) * height);
  const centerX = (Number(params.blurCenterX) / 100) * width;
  const centerY = (Number(params.blurCenterY) / 100) * height;
  const lensRadius = (Number(params.lensFocus) / 100) * Math.min(width, height) / 2;
  const progressive = (Number(params.progressivePosition) / 100) * (type === "progressive" ? width : height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let amount = 0.5;
      if (type === "tiltshift") {
        amount = smoothstep(halfFocus, halfFocus + feather, Math.abs(y - focusY));
      } else if (type === "lens" || type === "radial") {
        const distance = Math.hypot(x - centerX, y - centerY);
        amount = type === "lens"
          ? smoothstep(lensRadius * 0.8, lensRadius * 1.25, distance)
          : smoothstep(0, Math.max(width, height) * 0.72, distance);
      } else if (type === "progressive") {
        const position = (type === "progressive" ? x : y);
        const normalized = params.progressiveReverse ? progressive - position : position - progressive;
        amount = smoothstep(0, width * 0.45, normalized);
      }
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        output.data[offset + channel] = original.data[offset + channel] * (1 - amount)
          + blurred.data[offset + channel] * amount;
      }
      output.data[offset + 3] = original.data[offset + 3];
    }
  }
  outputContext.putImageData(output, 0, 0);
}

function applyBlur(effectCanvas, blurCanvas, params) {
  const width = effectCanvas.width;
  const height = effectCanvas.height;
  const context = blurCanvas.getContext("2d", { willReadFrequently: true });
  const effectContext = effectCanvas.getContext("2d");
  context.clearRect(0, 0, width, height);
  const type = params.blurType;
  const amount = Math.max(0, Number(params.blurAmount) * 0.15);
  if (!type || type === "off" || amount === 0) {
    context.drawImage(effectCanvas, 0, 0);
    return blurCanvas;
  }

  if (type === "motion") {
    const angle = (Number(params.blurAngle) * Math.PI) / 180;
    const steps = 7;
    for (let index = 0; index < steps; index += 1) {
      const position = index / (steps - 1) - 0.5;
      if (!params.directionalBothSides && position < 0) continue;
      context.globalAlpha = 1 / steps;
      context.drawImage(
        effectCanvas,
        Math.cos(angle) * amount * position,
        Math.sin(angle) * amount * position,
      );
    }
    context.globalAlpha = 1;
    return blurCanvas;
  }

  context.filter = `blur(${amount}px)`;
  context.drawImage(effectCanvas, 0, 0);
  context.filter = "none";
  if (["tiltshift", "lens", "radial", "progressive"].includes(type)) {
    blendMaskedBlur(effectCanvas, blurCanvas, blurCanvas, width, height, params);
  }
  return blurCanvas;
}

function enabledEffect(pfx, key) {
  return pfx?.[key]?.enabled ? clamp(Number(pfx[key].intensity) || 0, 0, 100) / 100 : 0;
}

function applyPostEffects(context, canvas, params, frame) {
  const pfx = params.pfx ?? {};
  const strengths = {
    scanLines: enabledEffect(pfx, "scanLines"),
    vignette: enabledEffect(pfx, "vignette"),
    bloom: enabledEffect(pfx, "bloom"),
    chromatic: enabledEffect(pfx, "chromatic"),
    filmGrain: enabledEffect(pfx, "filmGrain"),
    glitch: enabledEffect(pfx, "glitch"),
    halftone: enabledEffect(pfx, "halftone"),
    pixelate: enabledEffect(pfx, "pixelate"),
    filmDust: enabledEffect(pfx, "filmDust"),
  };
  if (!Object.values(strengths).some((value) => value > 0)) return;
  const { width, height } = canvas;

  if (strengths.pixelate > 0) {
    const scratch = createCanvas(Math.max(1, Math.round(width / (1 + strengths.pixelate * 5))), Math.max(1, Math.round(height / (1 + strengths.pixelate * 5))));
    const scratchContext = scratch.getContext("2d");
    scratchContext.imageSmoothingEnabled = false;
    scratchContext.drawImage(canvas, 0, 0, scratch.width, scratch.height);
    context.clearRect(0, 0, width, height);
    context.imageSmoothingEnabled = false;
    context.drawImage(scratch, 0, 0, width, height);
    context.imageSmoothingEnabled = true;
  }

  const image = context.getImageData(0, 0, width, height);
  const original = new Uint8ClampedArray(image.data);
  const { data } = image;
  const glitchSeed = Math.floor(frame / 4);
  const offset = Math.max(1, Math.round(strengths.chromatic * 5));

  for (let y = 0; y < height; y += 1) {
    const glitchRow = strengths.glitch > 0
      && hashCell(Math.floor(y / 5), glitchSeed, 13) < strengths.glitch * 0.08;
    const shift = glitchRow ? Math.round((hashCell(y, glitchSeed, 19) - 0.5) * strengths.glitch * 40) : 0;
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const sourceX = clamp(x - shift, 0, width - 1);
      const source = (y * width + sourceX) * 4;
      let red = original[source];
      let green = original[source + 1];
      let blue = original[source + 2];
      if (strengths.chromatic > 0) {
        red = original[(y * width + clamp(x + offset, 0, width - 1)) * 4];
        blue = original[(y * width + clamp(x - offset, 0, width - 1)) * 4 + 2];
      }
      const gray = luminance(red, green, blue);
      if (strengths.bloom > 0) {
        const glow = Math.max(0, gray - 150) * strengths.bloom * 0.42;
        red += glow;
        green += glow;
        blue += glow;
      }
      if (strengths.scanLines > 0 && y % 3 === 0) {
        const factor = 1 - strengths.scanLines * 0.32;
        red *= factor;
        green *= factor;
        blue *= factor;
      }
      if (strengths.vignette > 0) {
        const nx = (x - width / 2) / Math.max(1, width / 2);
        const ny = (y - height / 2) / Math.max(1, height / 2);
        const vignette = 1 - smoothstep(0.35, 1.25, Math.hypot(nx, ny)) * strengths.vignette * 0.78;
        red *= vignette;
        green *= vignette;
        blue *= vignette;
      }
      if (strengths.halftone > 0) {
        const cell = Math.max(2, Math.round(3 + strengths.halftone * 7));
        if ((x % cell) < cell * (0.2 + gray / 255 * 0.55)
          && (y % cell) < cell * (0.2 + gray / 255 * 0.55)) {
          const amount = 1 - strengths.halftone * 0.45;
          red *= amount;
          green *= amount;
          blue *= amount;
        }
      }
      if (strengths.filmGrain > 0) {
        const noise = (hashCell(x + frame, y, frame) - 0.5) * strengths.filmGrain * 55;
        red += noise;
        green += noise;
        blue += noise;
      }
      data[index] = clamp(red);
      data[index + 1] = clamp(green);
      data[index + 2] = clamp(blue);
    }
  }
  context.putImageData(image, 0, 0);

  if (strengths.filmDust > 0) {
    const count = Math.round(width * height * strengths.filmDust * 0.000018);
    context.save();
    context.fillStyle = "rgba(255,255,255,.72)";
    for (let index = 0; index < count; index += 1) {
      const x = hashCell(index, frame, 73) * width;
      const y = hashCell(index, frame, 91) * height;
      const size = 0.5 + hashCell(index, frame, 37) * 1.5;
      context.fillRect(x, y, size, size);
    }
    context.restore();
  }
}

function drawLights(context, width, height, lights) {
  if (!lights?.enabled) return;
  for (const point of lights.points ?? []) {
    const x = clamp(Number(point.x) * width, 0, width);
    const y = clamp(Number(point.y) * height, 0, height);
    const radius = Math.max(1, Number(point.radius) || 1);
    const strength = clamp(Number(point.intensity) || 0, 0, 100) / 100;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(94,187,255,${strength * 0.42})`);
    gradient.addColorStop(1, "rgba(94,187,255,0)");
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

function drawPointerGlow(context, width, height, cursor) {
  if (!cursor.active) return;
  const radius = Math.max(220, Math.min(width, height) * 0.3);
  const gradient = context.createRadialGradient(cursor.x, cursor.y, 0, cursor.x, cursor.y, radius);
  gradient.addColorStop(0, "rgba(75,181,255,.32)");
  gradient.addColorStop(0.35, "rgba(75,181,255,.13)");
  gradient.addColorStop(1, "rgba(75,181,255,0)");
  context.save();
  context.globalCompositeOperation = "screen";
  context.fillStyle = gradient;
  context.fillRect(cursor.x - radius, cursor.y - radius, radius * 2, radius * 2);
  context.restore();
}

export function createAsciiRenderer({
  canvas,
  imageUrl = SOURCE_IMAGE_URL,
  params = {},
  onError = () => {},
}) {
  const settings = { ...DEFAULT_PARAMS, ...params };
  settings.pfx = Object.fromEntries(
    Object.keys(DEFAULT_PARAMS.pfx).map((key) => [
      key,
      { ...DEFAULT_PARAMS.pfx[key], ...params.pfx?.[key] },
    ]),
  );
  settings.mask = { ...DEFAULT_PARAMS.mask, ...params.mask };
  settings.lights = { ...DEFAULT_PARAMS.lights, ...params.lights };
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const sourceCanvas = createCanvas();
  const sampleContext = sourceCanvas.getContext("2d", { willReadFrequently: true });
  const effectCanvas = createCanvas();
  const effectContext = effectCanvas.getContext("2d", { willReadFrequently: true });
  const blurCanvas = createCanvas();
  const outputCanvas = createCanvas();
  const outputContext = outputCanvas.getContext("2d", { willReadFrequently: true });
  const maskCanvas = createCanvas();
  let image;
  let maskImage = null;
  let cells = [];
  let columns = 0;
  let rows = 0;
  let width = 0;
  let height = 0;
  let frame = 0;
  let previousFrameTime = 0;
  let disposed = false;
  let resizeObserver;
  let animationFrame = null;
  let lastMaskUrl = null;
  let pendingMaskUrl = null;
  let imageReady = false;
  const cursor = { x: 0, y: 0, active: false };
  const pointerSurface = canvas.closest(".ascii-page") ?? canvas.parentElement;

  function handlePointerMove(event) {
    const bounds = pointerSurface.getBoundingClientRect();
    cursor.x = clamp(event.clientX - bounds.left, 0, width || bounds.width);
    cursor.y = clamp(event.clientY - bounds.top, 0, height || bounds.height);
    cursor.active = true;
    pointerSurface.classList.add("has-pointer");
    pointerSurface.style.setProperty("--cursor-x", `${cursor.x}px`);
    pointerSurface.style.setProperty("--cursor-y", `${cursor.y}px`);
    const tiltX = ((cursor.y / Math.max(1, height) - 0.5) * -8).toFixed(2);
    const tiltY = ((cursor.x / Math.max(1, width) - 0.5) * 8).toFixed(2);
    canvas.style.setProperty("--tilt-x", `${tiltX}deg`);
    canvas.style.setProperty("--tilt-y", `${tiltY}deg`);
  }

  function handlePointerLeave() {
    cursor.active = false;
    pointerSurface.classList.remove("has-pointer");
    canvas.style.setProperty("--tilt-x", "0deg");
    canvas.style.setProperty("--tilt-y", "0deg");
  }

  pointerSurface.addEventListener("pointermove", handlePointerMove, { passive: true });
  pointerSurface.addEventListener("pointerleave", handlePointerLeave, { passive: true });
  pointerSurface.addEventListener("pointercancel", handlePointerLeave, { passive: true });

  const ready = new Promise((resolve, reject) => {
    image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (disposed) return;
      imageReady = true;
      resize();
      resolve();
      animationFrame = requestAnimationFrame(loop);
    };
    image.onerror = () => {
      const error = new Error(`Could not load the ASCII source image: ${imageUrl}`);
      reject(error);
      onError(error);
    };
    image.src = imageUrl;
  });

  function resize() {
    if (!imageReady || disposed) return;
    const bounds = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(bounds.width));
    const nextHeight = Math.max(1, Math.round(bounds.height));
    if (nextWidth === width && nextHeight === height && cells.length) return;
    width = nextWidth;
    height = nextHeight;
    for (const target of [canvas, sourceCanvas, effectCanvas, blurCanvas, outputCanvas, maskCanvas]) {
      target.width = width;
      target.height = height;
    }
    context.imageSmoothingEnabled = true;
    sampleContext.imageSmoothingEnabled = true;
    drawCover(sampleContext, image, width, height);
    const sample = sampleContext.getImageData(0, 0, width, height);
    const sampled = sampleCells(sample, width, height, Math.max(2, Number(settings.cellSize) || 9));
    exposeDarkSource(sampled.cells, sampled.columns, sampled.rows);
    cells = sampled.cells;
    columns = sampled.columns;
    rows = sampled.rows;
    render(performance.now());
  }

  function drawBackground() {
    outputContext.clearRect(0, 0, width, height);
    const mode = settings.bgMode;
    if (mode === "solid") {
      outputContext.fillStyle = settings.bgColor ?? "#080b11";
      outputContext.fillRect(0, 0, width, height);
    } else if (mode === "original") {
      outputContext.globalAlpha = clamp(Number(settings.bgOpacity), 0, 100) / 100;
      drawCover(outputContext, image, width, height);
      outputContext.globalAlpha = 1;
    } else if (mode === "blurred") {
      outputContext.save();
      outputContext.globalAlpha = clamp(Number(settings.bgOpacity), 0, 100) / 100;
      outputContext.filter = `blur(${Math.max(0, Number(settings.bgBlur) || 0)}px)`;
      drawCover(outputContext, image, width, height);
      outputContext.restore();
      outputContext.filter = "none";
    }
  }

  function render(timestamp) {
    if (disposed || !width || !height || !cells.length) return;
    if (timestamp - previousFrameTime < 1000 / 30) return;
    previousFrameTime = timestamp;
    frame += 1;
    effectContext.clearRect(0, 0, width, height);
    effectContext.save();
    effectContext.globalCompositeOperation = validComposite(settings.styleBlend);
    const cellSize = Math.max(2, Number(settings.cellSize) || 9);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const cell = cells[row * columns + column];
        const x = column * cellSize;
        const y = row * cellSize;
        const dx = x + cellSize / 2 - cursor.x;
        const dy = y + cellSize / 2 - cursor.y;
        const distance = Math.hypot(dx, dy);
        const influence = cursor.active ? 1 - smoothstep(0, 210, distance) : 0;
        const ripple = Math.sin(distance * 0.035 - timestamp * 0.003) * influence * 4;
        const displacement = influence * (8 + ripple);
        const offsetX = distance > 0 ? (dx / distance) * displacement : 0;
        const offsetY = distance > 0 ? (dy / distance) * displacement : 0;
        const depthSize = cellSize * (1 + influence * 0.24);
        drawCell(
          effectContext,
          cell,
          x + offsetX - (depthSize - cellSize) / 2,
          y + offsetY - (depthSize - cellSize) / 2,
          depthSize,
          column,
          row,
          settings,
          timestamp / 1000,
          frame,
        );
      }
    }
    effectContext.restore();

    const renderedEffect = applyBlur(effectCanvas, blurCanvas, settings);
    drawBackground();
    outputContext.save();
    outputContext.globalCompositeOperation = validComposite(settings.styleBlend);
    outputContext.drawImage(renderedEffect, 0, 0);
    outputContext.restore();
    applyPostEffects(outputContext, outputCanvas, settings, frame);
    drawLights(outputContext, width, height, settings.lights);
    drawPointerGlow(outputContext, width, height, cursor);
    applyMask();
    context.clearRect(0, 0, width, height);
    context.drawImage(outputCanvas, 0, 0);
  }

  function loadMask(url) {
    if (pendingMaskUrl === url || lastMaskUrl === url) return;
    pendingMaskUrl = url;
    const nextMask = new Image();
    nextMask.onload = () => {
      if (!disposed && pendingMaskUrl === url) {
        maskImage = nextMask;
        lastMaskUrl = url;
        pendingMaskUrl = null;
        render(performance.now());
      }
    };
    nextMask.onerror = () => {
      if (pendingMaskUrl === url) {
        pendingMaskUrl = null;
        lastMaskUrl = url;
      }
      maskImage = null;
      onError(new Error("Could not load the ASCII reveal mask."));
    };
    nextMask.src = url;
  }

  function applyMask() {
    const mask = settings.mask;
    if (!mask?.enabled || !mask.dataUrl) return;
    if (lastMaskUrl !== mask.dataUrl) {
      loadMask(mask.dataUrl);
      return;
    }
    if (!maskImage) return;
    const maskContext = maskCanvas.getContext("2d", { willReadFrequently: true });
    maskContext.clearRect(0, 0, width, height);
    drawCover(maskContext, maskImage, width, height);
    const maskData = maskContext.getImageData(0, 0, width, height).data;
    const sourceContext = sourceCanvas.getContext("2d", { willReadFrequently: true });
    const sourceData = sourceContext.getImageData(0, 0, width, height).data;
    const output = outputContext.getImageData(0, 0, width, height);
    for (let index = 0; index < output.data.length; index += 4) {
      let reveal = luminance(maskData[index], maskData[index + 1], maskData[index + 2]) / 255;
      if (mask.invert) reveal = 1 - reveal;
      reveal *= maskData[index + 3] / 255;
      for (let channel = 0; channel < 3; channel += 1) {
        output.data[index + channel] = output.data[index + channel] * (1 - reveal)
          + sourceData[index + channel] * reveal;
      }
    }
    outputContext.putImageData(output, 0, 0);
  }

  function loop(timestamp) {
    if (disposed) return;
    render(timestamp);
    animationFrame = requestAnimationFrame(loop);
  }

  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  return {
    ready,
    params: settings,
    dispose() {
      disposed = true;
      resizeObserver.disconnect();
      pointerSurface.removeEventListener("pointermove", handlePointerMove);
      pointerSurface.removeEventListener("pointerleave", handlePointerLeave);
      pointerSurface.removeEventListener("pointercancel", handlePointerLeave);
      pointerSurface.classList.remove("has-pointer");
      canvas.style.setProperty("--tilt-x", "0deg");
      canvas.style.setProperty("--tilt-y", "0deg");
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    },
  };
}
