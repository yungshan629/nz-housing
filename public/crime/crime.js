const KINDS = {
  burglary: '住宅入室竊盜',
  car: '整台車被偷',
  from_car: '車內財物或零件被偷',
  assault: '住家以外的傷害',
};
const COLUMNS = [
  ['area', '小區'], ['board', '地區'], ['burglary', '入室竊盜'], ['car', '車被偷'],
  ['from_car', '車內財物'], ['assault', '傷害'], ['pop', '居民'],
];
const WEST = ['Henderson-Massey', 'Waitakere Ranges', 'Whau'];
const WEST_KEY = 'west';
const REMOTE = ['Great Barrier', 'Rodney', 'Franklin']; // left out when framing the whole-city map
const MIN_RESIDENTS = 1000;
const LATITUDE_SCALE = Math.cos((36.9 * Math.PI) / 180);

const state = { kind: 'burglary', board: WEST_KEY, search: '', sort: 'burglary', direction: 1 };
let boards, areas, shapes;

const $ = selector => document.querySelector(selector);
const rate = x => (x == null ? '－' : x.toFixed(1));
const percent = x => (x == null ? '－' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}%`);
const extent = values => values.reduce(([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)], [Infinity, -Infinity]);
const selected = board => !state.board || (state.board === WEST_KEY ? WEST.includes(board) : board === state.board);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function svg(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  return node;
}

function changeText(change) {
  return el('span', { className: change < 0 ? 'down' : change > 0 ? 'up' : '' }, percent(change));
}

/** Quintile limits, rounded to the nearest half. */
function limits() {
  const rates = areas.map(a => a[state.kind].rate).filter(r => r != null).sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map(p => Math.round(rates[Math.floor(p * rates.length)] * 2) / 2);
}

function period(latest, yearsAgo) {
  const [year, month] = latest.split('-').map(Number);
  const text = offset => {
    const date = new Date(Date.UTC(year - yearsAgo, month - 1 - offset));
    return `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月`;
  };
  return `${text(11)}到 ${text(0)}`;
}

function drawKinds() {
  const city = boards.find(b => b.board === 'Auckland');
  $('#kinds').replaceChildren(...Object.entries(KINDS).map(([kind, name]) => {
    const button = el('button', { type: 'button' },
      el('span', {}, name),
      el('b', {}, rate(city[kind].rate)),
      el('span', { className: 'muted' }, '每千人，比三年前 ', changeText(city[kind].change)));
    button.dataset.kind = kind;
    button.onclick = () => {
      Object.assign(state, { kind, sort: kind, direction: 1 });
      draw();
    };
    return button;
  }));
}

function drawLegend(cuts) {
  const labels = [`低於 ${cuts[0]}`, ...[0, 1, 2].map(i => `${cuts[i]} 到 ${cuts[i + 1]}`), `${cuts[3]} 以上`];
  const entry = (color, label) => {
    const swatch = el('i');
    swatch.style.background = color;
    return el('span', {}, swatch, label);
  };
  $('#legend').replaceChildren(...labels.map((l, i) => entry(`var(--bin-${i})`, l)), entry('transparent', '居民太少'));
}

function tipContent(area) {
  const { n, rate: r } = area[state.kind];
  const residents = area.pop.toLocaleString();
  let detail = `居民約 ${residents} 人，太少，不算比率。兩年 ${n} 件。`;
  if (r != null) {
    // Approximate 95% range for a count, widened when there are very few cases.
    const spread = 1.96 * Math.sqrt(n);
    const perYear = count => ((Math.max(0, count) / 2 / area.pop) * 1000).toFixed(1);
    detail = `${KINDS[state.kind]}：每千人每年 ${rate(r)} 件，大概範圍 ${perYear(n - spread)} 到 ${perYear(n + spread + (n < 5 ? 3 : 0))}。兩年共 ${n} 件，居民約 ${residents} 人。`;
  }
  return [el('b', {}, area.area + (area.commercial ? '（商業區）' : '')), el('div', {}, area.board), el('div', {}, detail)];
}

function drawMap(cuts) {
  const box = $('#map');
  const framed = areas.filter(a => (state.board ? selected(a.board) : !REMOTE.includes(a.board) && a.pop >= MIN_RESIDENTS));
  const points = framed.flatMap(a => shapes[a.code].flat());
  const [west, east] = extent(points.map(p => p[0]));
  const [south, north] = extent(points.map(p => p[1]));
  const spanX = (east - west) * LATITUDE_SCALE, spanY = north - south;

  const width = box.clientWidth, padding = 10;
  const height = Math.min(620, Math.max(320, width * Math.min(1.15, spanY / spanX)));
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const x = lon => width / 2 + (lon - (west + east) / 2) * LATITUDE_SCALE * scale;
  const y = lat => height / 2 - (lat - (south + north) / 2) * scale;

  const map = svg('svg', {
    viewBox: `0 0 ${width} ${height}`, height, role: 'img',
    'aria-label': `奧克蘭各小區${KINDS[state.kind]}每千人每年件數地圖，數值見下方表格`,
  });
  const tip = el('div', { className: 'tip', hidden: true });
  const show = (event, area) => {
    tip.replaceChildren(...tipContent(area));
    tip.hidden = false;
    const bounds = box.getBoundingClientRect();
    const px = event.clientX - bounds.left, py = event.clientY - bounds.top;
    const below = py + 14 + tip.offsetHeight <= height;
    tip.style.left = `${Math.max(0, Math.min(px + 12, width - tip.offsetWidth - 4))}px`;
    tip.style.top = `${below ? py + 14 : Math.max(0, py - tip.offsetHeight - 10)}px`;
  };

  for (const area of areas) {
    const r = area[state.kind].rate;
    const path = svg('path', {
      d: shapes[area.code].map(ring => `M${ring.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('L')}Z`).join(''),
    });
    path.style.fill = r == null ? 'transparent' : `var(--bin-${cuts.filter(c => r >= c).length})`;
    path.style.opacity = selected(area.board) ? 1 : 0.25;
    path.onpointermove = path.onpointerdown = event => show(event, area);
    path.onpointerleave = () => { tip.hidden = true; };
    map.append(path);
  }
  if (state.board) drawLabels(map, framed, x, y, width);
  box.replaceChildren(map, tip);
}

/** Name the most populous areas first and skip any label that would collide. */
function drawLabels(map, framed, x, y, width) {
  const placed = [];
  for (const area of framed.filter(a => a.pop >= MIN_RESIDENTS).sort((a, b) => b.pop - a.pop)) {
    const largest = shapes[area.code].toSorted((a, b) => b.length - a.length)[0];
    if (!largest) continue;
    const [w, e] = extent(largest.map(p => p[0])), [s, n] = extent(largest.map(p => p[1]));
    const cx = x((w + e) / 2), cy = y((s + n) / 2), length = area.area.length * 5.6 + 4;
    const outside = cx - length / 2 < 2 || cx + length / 2 > width - 2;
    if (outside || placed.some(p => Math.abs(p.cx - cx) < (p.length + length) / 2 && Math.abs(p.cy - cy) < 14)) continue;
    placed.push({ cx, cy, length });
    const label = svg('text', { x: cx, y: cy + 4 });
    label.textContent = area.area;
    map.append(label);
  }
}

function drawBoards() {
  // Great Barrier has about 1,200 residents, so its rate must not set the scale.
  const longest = Math.max(...boards.filter(b => b.board !== 'Great Barrier').map(b => b[state.kind].rate));
  $('#boards').replaceChildren(...boards.toSorted((a, b) => a[state.kind].rate - b[state.kind].rate).map(row => {
    const isCity = row.board === 'Auckland', key = isCity ? '' : row.board;
    const { rate: r, change } = row[state.kind];
    const bar = el('i');
    bar.style.width = `${Math.min(100, (r / longest) * 100)}%`;
    const button = el('button', { type: 'button', className: isCity ? 'all' : '' },
      el('span', {}, isCity ? '全奧克蘭' : row.board), bar, el('span', {}, rate(r)), changeText(change));
    button.setAttribute('aria-pressed', state.board === key);
    button.onclick = () => { state.board = key; draw(); };
    return button;
  }));
}

function drawTable() {
  const value = area => (KINDS[state.sort] ? area[state.sort].rate : area[state.sort]);
  const search = state.search.trim().toLowerCase();
  const rows = areas
    .filter(a => (search ? a.area.toLowerCase().includes(search) : selected(a.board)))
    .sort((a, b) => {
      const p = value(a), q = value(b);
      if (p == null || q == null) return (p == null) - (q == null);
      return state.direction * (typeof p === 'string' ? p.localeCompare(q) : p - q);
    });
  $('#rows').replaceChildren(...rows.map(a => el('tr', {}, ...[
    a.area + (a.commercial ? '　商' : ''), a.board,
    ...Object.keys(KINDS).map(k => rate(a[k].rate)), a.pop.toLocaleString(),
  ].map(text => el('td', {}, text)))));
  $('#columns').replaceChildren(...COLUMNS.map(([key, name]) => {
    const active = state.sort === key;
    const button = el('button', { type: 'button' }, name + (active ? (state.direction > 0 ? ' ▲' : ' ▼') : ''));
    button.onclick = () => {
      state.direction = active ? -state.direction : 1;
      state.sort = key;
      drawTable();
    };
    const header = el('th', {}, button);
    if (active) header.setAttribute('aria-sort', state.direction > 0 ? 'ascending' : 'descending');
    return header;
  }));
}

function draw() {
  const cuts = limits();
  for (const node of document.querySelectorAll('[data-kind-name]')) node.textContent = KINDS[state.kind];
  for (const button of document.querySelectorAll('#kinds button')) button.setAttribute('aria-pressed', button.dataset.kind === state.kind);
  $('#board').value = state.board;
  drawLegend(cuts);
  drawMap(cuts);
  drawBoards();
  drawTable();
}

async function load(name) {
  const response = await fetch(`data/${name}.json`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.json();
}

async function start() {
  const [boardData, areaData, shapeData] = await Promise.all(['boards', 'areas', 'shapes'].map(load));
  boards = boardData.rows;
  areas = areaData.rows;
  shapes = shapeData;

  for (const node of document.querySelectorAll('[data-rate]')) {
    node.textContent = rate(boards.find(b => b.board === node.dataset.rate).burglary.rate);
  }
  $('[data-period=now]').textContent = period(boardData.latest, 0);
  $('[data-period=before]').textContent = period(boardData.latest, 3);

  const names = [...new Set(areas.map(a => a.board))].sort();
  $('#board').replaceChildren(new Option('西奧克蘭三區', WEST_KEY), new Option('全奧克蘭', ''), ...names.map(n => new Option(n, n)));
  $('#board').onchange = event => { state.board = event.target.value; draw(); };
  $('#search').oninput = event => { state.search = event.target.value; drawTable(); };

  drawKinds();
  draw();
  let width = $('#map').clientWidth;
  new ResizeObserver(() => {
    if ($('#map').clientWidth === width) return;
    width = $('#map').clientWidth;
    drawMap(limits());
  }).observe($('#map'));
}

start().catch(error => {
  console.error(error);
  $('#error').hidden = false;
});
