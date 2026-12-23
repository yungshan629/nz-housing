/** Where the homes are kept: this browser on the public page, the owner's database under /my/. */
const KEY = 'homes';

export const isPrivate = location.pathname.startsWith('/my/');

const inBrowser = {
  async load() {
    try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
  },
  write({ homes, limits, weights }) {
    try { localStorage.setItem(KEY, JSON.stringify({ homes, limits, weights })); } catch { /* storage is blocked */ }
  },
  async saveSettings(state) { this.write(state); },
  async saveHome(state) { this.write(state); },
  async removeHome(state) { this.write(state); },
};

async function call(method, path, body) {
  const response = await fetch(`/my/api/${path}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`);
  return response.json();
}
const homePath = id => `homes/${encodeURIComponent(id)}`;

const inDatabase = {
  async load() {
    const { homes, settings, emails } = await call('GET', 'homes');
    return { ...settings, homes, emails };
  },
  saveSettings: ({ limits, weights }) => call('PUT', 'settings', { limits, weights }),
  saveHome: (state, home, changes = home) => call('PUT', homePath(home.id), changes),
  removeHome: (state, home) => call('DELETE', homePath(home.id)),
};

export const storage = isPrivate ? inDatabase : inBrowser;
