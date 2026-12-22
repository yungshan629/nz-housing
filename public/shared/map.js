/** Placing longitude/latitude outlines in an SVG. */
import { extent } from './dom.js';

const LATITUDE_SCALE = Math.cos((36.9 * Math.PI) / 180);

/**
 * Fits a map that is `width` pixels wide around some outlines, each a list of rings.
 * `limitHeight` turns the natural height into the one to use. Returns the height,
 * the scales, and `path`, which turns an outline into SVG path data.
 */
export function fitMap(outlines, width, limitHeight, padding = 10) {
  const points = outlines.flat(2);
  const [west, east] = extent(points.map(p => p[0]));
  const [south, north] = extent(points.map(p => p[1]));
  const spanX = (east - west) * LATITUDE_SCALE, spanY = north - south;
  const height = limitHeight(width * (spanY / spanX));
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const x = lon => width / 2 + (lon - (west + east) / 2) * LATITUDE_SCALE * scale;
  const y = lat => height / 2 - (lat - (south + north) / 2) * scale;
  const path = outline => outline.map(ring => `M${ring.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('L')}Z`).join('');
  return { height, x, y, path };
}

/** Puts a map's tooltip next to the pointer, inside the map. */
export function placeTip(tip, event, box) {
  const bounds = box.getBoundingClientRect();
  const px = event.clientX - bounds.left, py = event.clientY - bounds.top;
  const below = py + 14 + tip.offsetHeight <= bounds.height;
  tip.style.left = `${Math.max(0, Math.min(px + 12, bounds.width - tip.offsetWidth - 4))}px`;
  tip.style.top = `${below ? py + 14 : Math.max(0, py - tip.offsetHeight - 10)}px`;
}
