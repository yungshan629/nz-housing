/** Compares findings with labels. A finding matches a label when they share at least half of the shorter passage. */
const shared = (a, b) => (a.page === b.page ? Math.min(a.end, b.end) - Math.max(a.start, b.start) : 0);
export const matches = (a, b) => shared(a, b) >= Math.min(a.end - a.start, b.end - b.start) / 2;

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);

export function score(readings) { // [{ labels, kept, dropped }]
  const total = { labels: 0, found: 0, high: 0, highFound: 0, important: 0, importantFound: 0, findings: 0, alarms: 0, category: 0, severity: 0, dropped: 0 };
  const missed = [], alarms = [];
  for (const { name, labels, kept, dropped = [] } of readings) {
    for (const label of labels) {
      const found = kept.filter(finding => matches(finding, label));
      const hit = found.length > 0;
      total.labels += 1; total.found += hit;
      if (label.severity !== 'low') { total.important += 1; total.importantFound += hit; }
      if (label.severity === 'high') { total.high += 1; total.highFound += hit; }
      total.category += found.some(finding => finding.category === label.category);
      total.severity += found.some(finding => finding.severity === label.severity);
      if (!hit) missed.push({ name, ...label });
    }
    const wrong = kept.filter(finding => !labels.some(label => matches(finding, label)));
    total.findings += kept.length; total.alarms += wrong.length; total.dropped += dropped.length;
    alarms.push(...wrong.map(finding => ({ name, ...finding })));
  }
  return {
    ...total,
    rates: {
      high: percent(total.highFound, total.high), important: percent(total.importantFound, total.important), all: percent(total.found, total.labels),
      correct: percent(total.findings - total.alarms, total.findings), category: percent(total.category, total.found), severity: percent(total.severity, total.found),
    },
    missed, alarmList: alarms,
  };
}
