import { $, el, language, loadJson, run } from '/shared/dom.js';
import { findSuburb, localLinks } from './locals.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const HEADLINES = 15;
let items, headlines, chosen = null, city = '';

function article(item) {
  const translated = language === 'zh' && item.titleZh;
  const link = el('a', { href: item.link }, translated || item.title);
  const about = [TEXT.day(new Date(item.date)), item.city ? [item.suburb, item.city].filter(Boolean).join(', ') : TEXT.sources[item.source], item.site ?? TEXT.topics[item.topic]].filter(Boolean).join(' · ');
  const summary = item[language];
  const why = item.pending ? TEXT.pending : item.city ? '' : TEXT.noSummary;
  return el('article', {},
    el('p', { className: 'muted' }, about),
    el('h2', { lang: translated || language === 'en' ? '' : 'en' }, link),
    ...(translated ? [el('p', { className: 'muted original', lang: 'en' }, item.title)] : []),
    ...(summary || why ? [el('p', summary ? {} : { className: 'muted' }, summary || why)] : []),
    ...(item.also?.length ? [el('p', { className: 'muted' }, TEXT.also, ...item.also.flatMap(({ site, link: href }, i) => [i ? ', ' : '', el('a', { href }, site)]))] : []));
}

function drawHeadlines(count) {
  const rows = headlines.slice(0, count).map(({ link, title, outlet, date }) => el('li', {},
    el('a', { href: link, lang: 'en' }, title), el('span', { className: 'muted' }, `${outlet} · ${TEXT.day(new Date(date))}`)));
  $('#headlines').replaceChildren(...rows);
  const rest = headlines.length - rows.length;
  $('#more').hidden = !rest;
  $('#more').textContent = TEXT.more(rest);
  $('#more').onclick = () => { drawHeadlines(Infinity); $(`#headlines li:nth-child(${count + 1}) a`).focus(); };
  $('#no-headlines').hidden = headlines.length > 0;
}

function draw() {
  const counts = Object.keys(TEXT.topics).map(topic => [topic, items.filter(item => item.topic === topic).length]).filter(([topic, count]) => count || topic === 'local');
  $('#topics').replaceChildren(...[[null, items.length], ...counts].map(([topic, count]) => {
    const button = el('button', { type: 'button', onclick: () => { chosen = topic; draw(); $(`#topics [aria-pressed=true]`).focus(); } }, `${topic ? TEXT.topics[topic] : TEXT.all} ${count}`);
    button.setAttribute('aria-pressed', topic === chosen);
    return button;
  }));
  $('#cities').hidden = chosen !== 'local';
  const cities = [...new Set(['Auckland', 'Wellington', 'Christchurch', ...items.map(item => item.city).filter(Boolean)])];
  $('#city').replaceChildren(...['', ...cities].map(name => el('option', { value: name, selected: name === city }, name || TEXT.all)));
  const shown = items.filter(item => !chosen || (item.topic === chosen && (chosen !== 'local' || !city || item.city === city)));
  $('#news').replaceChildren(...(shown.length ? shown.map(article) : [el('p', { className: 'muted' }, chosen === 'local' ? TEXT.noPosts : TEXT.empty)]));
}

run(async () => {
  const news = await loadJson('/news/items.json');
  const local = (news.local ?? []).map(item => ({ ...item, topic: 'local' })), links = new Set(local.map(item => item.link));
  items = [...local, ...news.items.filter(item => !item.outlet)].sort((a, b) => b.date.localeCompare(a.date));
  headlines = news.items.filter(item => item.outlet && !links.has(item.link));
  $('#checked').textContent = [
    news.checked && TEXT.checked(new Date(news.checked)),
    news.failing.length && TEXT.failing(news.failing.map(name => TEXT.sources[name] ?? name)),
  ].filter(Boolean).join(' ');
  $('#city').addEventListener('change', event => { city = event.target.value; draw(); });
  draw();
  drawHeadlines(HEADLINES);
});

function drawLocals(cities) {
  const text = $('#suburb').value, found = findSuburb(cities, text);
  $('#unknown').textContent = text && !found ? TEXT.unknown : '';
  if (!found) return $('#locals').replaceChildren();
  const { place, subreddit, links } = localLinks(found.suburb, found.city);
  $('#locals').replaceChildren(...Object.entries(links).map(([site, href]) => {
    const [name, about] = TEXT.locals[site];
    return el('li', {}, el('a', { href, target: '_blank', rel: 'noopener' }, `${name}: ${place}`),
      el('span', { className: 'muted' }, typeof about === 'function' ? about(subreddit) : about));
  }));
}

run(async () => {
  const cities = await loadJson('/news/suburbs.json');
  $('#suburbs').append(...Object.entries(cities).flatMap(([city, suburbs]) => suburbs.map(suburb => el('option', { value: `${suburb}, ${city}` }))));
  $('#suburb').addEventListener('change', () => drawLocals(cities));
  drawLocals(cities);
});
