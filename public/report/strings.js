/** Text that report.js writes at run time. Fixed text lives in each language's index.html. */
export const STRINGS = {
  en: {
    samples: { 'plaster-1995': '1995 plaster house', 'split-level-1983': '1983 split-level house', 'lim-coastal': 'LIM, coastal property' },
    severity: { high: 'Settle before you commit', medium: 'Price it or ask', low: 'Upkeep and small matters' },
    category: {
      weathertight: 'Weathertightness', moisture: 'Damp', roof: 'Roof', structure: 'Structure', timber: 'Timber', plumbing: 'Plumbing and drains', electrical: 'Electrical',
      asbestos: 'Asbestos and lead', consent: 'Consents and legal', hazard: 'Natural hazards and land', insulation: 'Insulation and heating', safety: 'Safety', not_checked: 'Not checked',
    },
    page: n => `Page ${n}`, known: 'From the list of known building types, not from the AI', missed: 'The AI missed this',
    summary: (found, missed) => `${found} findings. ${missed ? `The AI missed ${missed} item${missed === 1 ? '' : 's'}, underlined with dashes in the document.` : 'Nothing in this document was missed.'}`,
    readers: { rules: 'Word search, no AI', 'glm-4.7-flash': 'GLM 4.7 Flash', 'gpt-oss-120b-low': 'gpt-oss-120b (used here)', 'mistral-small-3.1': 'Mistral Small 3.1' },
    of: (part, whole) => `${part} of ${whole}`,
  },
  zh: {
    samples: { 'plaster-1995': '1995 年灰泥外牆的房子', 'split-level-1983': '1983 年錯層的房子', 'lim-coastal': '海邊房子的 LIM' },
    severity: { high: '決定買之前要先弄清楚', medium: '要估價或問清楚', low: '保養和小問題' },
    category: {
      weathertight: '外牆防水', moisture: '潮濕', roof: '屋頂', structure: '結構', timber: '木材', plumbing: '水管和排水', electrical: '電力',
      asbestos: '石棉和鉛', consent: '許可和法律', hazard: '天災和土地', insulation: '隔熱和暖氣', safety: '安全', not_checked: '沒有檢查到',
    },
    page: n => `第 ${n} 頁`, known: '來自已知問題清單，不是 AI 找到的', missed: 'AI 漏掉了這一項',
    summary: (found, missed) => `找到 ${found} 項。${missed ? `AI 漏掉 ${missed} 項，在原文裡用虛線標出。` : '這份文件沒有漏掉任何一項。'}`,
    readers: { rules: '關鍵字搜尋，沒有 AI', 'glm-4.7-flash': 'GLM 4.7 Flash', 'gpt-oss-120b-low': 'gpt-oss-120b（本頁使用）', 'mistral-small-3.1': 'Mistral Small 3.1' },
    of: (part, whole) => `${whole} 項中 ${part} 項`,
  },
};
