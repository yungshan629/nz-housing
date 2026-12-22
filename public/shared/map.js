/** Placing longitude/latitude outlines in an SVG. */
import { extent, svg } from './dom.js';

/**
 * Fits a map that is `width` pixels wide around some outlines, each a list of rings.
 * `limitHeight` turns the natural height into the one to use. Returns the height,
 * the scales, and `path`, which turns an outline into SVG path data.
 */
export function fitMap(outlines, width, limitHeight, padding = 10) {
  const [west, east, south, north] = bounds(outlines.flat());
  const squeeze = Math.cos(((south + north) / 2) * (Math.PI / 180)); // a degree of longitude is shorter than one of latitude
  const spanX = (east - west) * squeeze, spanY = north - south;
  const height = limitHeight(width * (spanY / spanX));
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const x = lon => width / 2 + (lon - (west + east) / 2) * squeeze * scale;
  const y = lat => height / 2 - (lat - (south + north) / 2) * scale;
  const path = outline => outline.map(ring => `M${ring.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('L')}Z`).join('');
  return { width, height, x, y, path };
}

/** [west, east, south, north] of some rings. */
function bounds(rings) {
  const points = rings.flat();
  return [...extent(points.map(p => p[0])), ...extent(points.map(p => p[1]))];
}

/** An outline to frame a map with: the area and the country around it, at least `minimum` degrees each way. */
export function surroundings(outline, minimum = 0.45) {
  const [west, east, south, north] = bounds(outline);
  const x = (west + east) / 2, y = (south + north) / 2;
  const dx = Math.max((east - west) * 0.6, minimum * 1.3), dy = Math.max((north - south) * 0.6, minimum);
  return [[[x - dx, y - dy], [x + dx, y + dy]]];
}

/** Writes names on a map, first come first served: a label that would collide is left out. */
export function drawLabels(map, areas, { x, y, width, height }) {
  const placed = [];
  for (const { name, outline } of areas) {
    const largest = outline.toSorted((a, b) => b.length - a.length)[0];
    if (!largest) continue;
    const [west, east, south, north] = bounds([largest]);
    const cx = x((west + east) / 2), cy = y((south + north) / 2), length = name.length * 5.6 + 4;
    const outside = cx - length / 2 < 2 || cx + length / 2 > width - 2 || cy < 10 || cy > height - 6;
    if (outside || placed.some(p => Math.abs(p.cx - cx) < (p.length + length) / 2 && Math.abs(p.cy - cy) < 14)) continue;
    placed.push({ cx, cy, length });
    const label = svg('text', { x: cx, y: cy + 4 });
    label.textContent = name;
    map.append(label);
  }
}

/** Puts a map's tooltip next to the pointer, inside the map. */
export function placeTip(tip, event, box) {
  const frame = box.getBoundingClientRect();
  const px = event.clientX - frame.left, py = event.clientY - frame.top;
  const below = py + 14 + tip.offsetHeight <= frame.height;
  tip.style.left = `${Math.max(0, Math.min(px + 12, frame.width - tip.offsetWidth - 4))}px`;
  tip.style.top = `${below ? py + 14 : Math.max(0, py - tip.offsetHeight - 10)}px`;
}
