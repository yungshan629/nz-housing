/** Line and bar charts over months or quarters, with a tooltip for the one under the pointer. */
import { el, svg } from './dom.js';

const HEIGHT = 260;
const TOP = 12, BOTTOM = 24, LEFT = 48;

/** The date `offset` months after a 'YYYY-MM' month. */
export function monthDate(month, offset = 0) {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m - 1 + offset));
}

/** Round axis values covering the range, about five of them. */
function ticks(low, high) {
  const rough = (high - low) / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= rough);
  const from = Math.floor(low / step), to = Math.ceil(high / step);
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}

/** Moves labels at the line ends apart, so that none covers another. */
function spread(positions) {
  const order = positions.map((_, i) => i).sort((a, b) => positions[a] - positions[b]);
  const placed = [...positions];
  for (let k = 1; k < order.length; k++) {
    const overlap = placed[order[k - 1]] + 16 - placed[order[k]];
    if (overlap <= 0) continue;
    placed[order[k]] += overlap;
    for (let j = 0; j <= k; j++) placed[order[j]] -= overlap / 2;
  }
  return placed;
}

/**
 * An empty chart and its scales. `right` is the space kept for labels at the line ends,
 * `values` decides the range of the vertical axis, and `every` is the months from one point to the next.
 */
function frame(box, { label, first, points, values, right, yearStep, axis, every = 1 }) {
  const width = box.clientWidth;
  const levels = ticks(Math.min(...values), Math.max(...values));
  const low = levels[0], high = levels.at(-1);
  const x = i => LEFT + (i / (points - 1)) * (width - LEFT - right);
  const y = v => HEIGHT - BOTTOM - ((v - low) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const chart = svg('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, height: HEIGHT, role: 'img', 'aria-label': label });
  const text = (content, attributes) => {
    const node = svg('text', attributes);
    node.textContent = content;
    chart.append(node);
  };
  for (const v of levels) {
    chart.append(svg('line', { class: v === 0 ? 'zero' : 'grid', x1: LEFT, x2: width - right, y1: y(v), y2: y(v) }));
    text(axis(v), { x: LEFT - 8, y: y(v) + 4, 'text-anchor': 'end' });
  }
  for (let month = 0; month <= (points - 1) * every; month++) {
    const date = monthDate(first, month);
    if (date.getUTCMonth() === 0 && date.getUTCFullYear() % yearStep === 0) {
      text(date.getUTCFullYear(), { x: x(month / every), y: HEIGHT - 6, 'text-anchor': 'middle' });
    }
  }
  return { box, chart, text, x, y, width, right, points };
}

/** Shows a tooltip for the point nearest the pointer; `mark` highlights it. */
function track({ box, chart, width, right, points }, content, mark) {
  const tip = el('div', { className: 'tip', hidden: true });
  chart.onpointermove = chart.onpointerdown = event => {
    const left = event.clientX - box.getBoundingClientRect().left;
    const position = (left - LEFT) / (width - LEFT - right);
    const i = Math.max(0, Math.min(points - 1, Math.round(position * (points - 1))));
    tip.replaceChildren(...content(i));
    tip.hidden = false;
    tip.style.left = `${left + 14 + tip.offsetWidth > width ? Math.max(0, left - tip.offsetWidth - 14) : left + 14}px`;
    tip.style.top = `${TOP}px`;
    mark(i);
  };
  chart.onpointerleave = () => { tip.hidden = true; mark(null); };
  box.replaceChildren(chart, tip);
}

/** Lines with their last value written at the end. Each series has a colour class, values and an end label. */
export function drawLines(box, { series, tip, ...options }) {
  const plot = frame(box, { points: series[0].values.length, values: series.flatMap(s => s.values).filter(v => v != null), ...options });
  const { chart, text, x, y, width, right } = plot;
  const labels = spread(series.map(({ values }) => y(values.findLast(v => v != null))));
  series.forEach(({ colour, values, end }, k) => {
    let path = '', pen = 'M';
    values.forEach((v, i) => {
      if (v == null) { pen = 'M'; return; }
      path += `${pen}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = 'L';
    });
    chart.append(svg('path', { class: `line ${colour}`, d: path }));
    const last = values.findLastIndex(v => v != null);
    chart.append(svg('circle', { class: `dot ${colour}`, r: 4, cx: x(last), cy: y(values[last]) }));
    if (end) text(end, { class: 'end', x: width - right + 10, y: labels[k] + 4 });
  });
  const cursor = svg('line', { class: 'cursor', y1: TOP, y2: HEIGHT - BOTTOM, visibility: 'hidden' });
  const dots = series.map(({ colour }) => svg('circle', { class: `dot ${colour}`, r: 5, visibility: 'hidden' }));
  chart.append(cursor, ...dots);
  track(plot, tip, i => {
    cursor.setAttribute('visibility', i == null ? 'hidden' : 'visible');
    if (i != null) { cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i)); }
    dots.forEach((dot, k) => {
      const v = i == null ? null : series[k].values[i];
      dot.setAttribute('visibility', v == null ? 'hidden' : 'visible');
      if (v != null) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(v)); }
    });
  });
}

/** One bar a point, above or below zero, with the last value written beside it. */
export function drawChanges(box, { values, end, tip, ...options }) {
  const plot = frame(box, { points: values.length, values: [0, ...values.filter(v => v != null)], ...options });
  const { chart, text, x, y, width, right } = plot;
  const step = x(1) - x(0), barWidth = step > 3 ? step - 1 : step * .75;
  const bars = values.map((v, i) => {
    const bar = svg('rect', {
      class: v < 0 ? 'fall' : 'rise', x: x(i) - barWidth / 2, width: barWidth,
      y: y(Math.max(0, v)), height: Math.abs(y(v) - y(0)),
    });
    chart.append(bar);
    return bar;
  });
  if (end) text(end, { class: 'end', x: width - right + 8, y: y(values.at(-1)) + 4 });
  track(plot, tip, i => bars.forEach((bar, k) => bar.classList.toggle('active', k === i)));
}
