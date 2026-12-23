/** Small helpers shared by every page. */
export const language = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en';

export const $ = selector => document.querySelector(selector);
export const extent = values => values.reduce(([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)], [Infinity, -Infinity]);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function svg(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  return node;
}

export async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/** Runs draw again whenever the element is visible and its width changes. */
export function onWidthChange(element, draw) {
  let width = element.clientWidth;
  new ResizeObserver(() => {
    if (!element.clientWidth || element.clientWidth === width) return;
    width = element.clientWidth;
    draw();
  }).observe(element);
}

/** Starts a page and shows its error message if anything fails. */
export function run(start) {
  start().catch(error => {
    console.error(error);
    $('#error').hidden = false;
  });
}

/** The address of an area's data file: file names have no macrons. */
export const fileName = area => encodeURIComponent(area.normalize('NFD').replace(/\p{M}/gu, ''));
