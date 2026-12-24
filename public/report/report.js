import { $, el, language, loadJson, run } from '/shared/dom.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const ORDER = ['high', 'medium', 'low'];

/** A page's text with the findings and the missed items marked. Passages can overlap, so it is cut at every edge. */
function markedPage(text, number, passages) {
  const here = passages.filter(({ page }) => page === number);
  const edges = [...new Set([0, text.length, ...here.flatMap(({ start, end }) => [start, end])])].sort((a, b) => a - b);
  return edges.slice(1).map((end, i) => {
    const piece = text.slice(edges[i], end), over = here.filter(passage => passage.start <= edges[i] && passage.end >= end);
    if (!over.length) return piece;
    const strongest = over.toSorted((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity)).find(({ id }) => id != null);
    const mark = el('mark', { className: strongest?.severity ?? 'missed' }, piece);
    if (!strongest) mark.title = TEXT.missed;
    mark.dataset.ids = over.map(({ id }) => id).filter(id => id != null).join(' ');
    return mark;
  });
}

function select(id) {
  for (const button of document.querySelectorAll('#findings button')) button.setAttribute('aria-pressed', button.dataset.id === String(id));
  const marks = [...document.querySelectorAll('#document mark')];
  for (const mark of marks) mark.classList.toggle('chosen', mark.dataset.ids.split(' ').includes(String(id)));
  const box = $('#document'), first = marks.find(mark => mark.classList.contains('chosen'));
  if (!first) return;
  const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const top = first.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 60;
  box.scrollTo({ top, behavior: smooth });
  if (matchMedia('(max-width: 800px)').matches) box.scrollIntoView({ block: 'nearest', behavior: smooth }); // it is below the list
}

function draw({ pages, findings, missed }) {
  const numbered = findings.map((finding, id) => ({ ...finding, id }));
  $('#summary').textContent = TEXT.summary(findings.length, missed.length);
  $('#findings').replaceChildren(...ORDER.flatMap(severity => {
    const group = numbered.filter(finding => finding.severity === severity).sort((a, b) => a.page - b.page || a.start - b.start);
    if (!group.length) return [];
    return [el('h3', { className: severity }, `${TEXT.severity[severity]} (${group.length})`), ...group.map(finding => {
      const button = el('button', { type: 'button', onclick: () => select(finding.id) },
        el('span', { className: 'muted' }, `${TEXT.category[finding.category]} · ${TEXT.page(finding.page)}`),
        el('span', {}, finding[language]),
        el('q', { lang: 'en' }, pages[finding.page - 1].slice(finding.start, finding.end)));
      if (finding.known) button.append(el('span', { className: 'muted' }, TEXT.known));
      button.dataset.id = finding.id;
      button.setAttribute('aria-pressed', 'false');
      return button;
    })];
  }));
  $('#document').replaceChildren(...pages.flatMap((text, i) =>
    [el('h3', {}, TEXT.page(i + 1)), el('p', { lang: 'en' }, ...markedPage(text, i + 1, [...numbered, ...missed]))]));
  $('#document').scrollTop = 0;
}

run(async () => {
  const { samples, accuracy } = await loadJson('/report/data.json');
  const picker = $('#sample');
  picker.replaceChildren(...samples.map(({ name }) => el('option', { value: name }, TEXT.samples[name])));
  picker.onchange = () => draw(samples.find(({ name }) => name === picker.value));
  draw(samples[0]);

  $('#accuracy').replaceChildren(...accuracy.map(({ model, high, highFound, important, importantFound, findings, alarms }) => el('tr', {},
    el('td', {}, TEXT.readers[model]), el('td', {}, TEXT.of(highFound, high)), el('td', {}, TEXT.of(importantFound, important)), el('td', {}, TEXT.of(alarms, findings)))));
});
