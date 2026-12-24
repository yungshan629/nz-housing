/**
 * Sends the labelled documents to models on Cloudflare Workers AI and saves their answers in runs/.
 *
 *   node evals/report/run.js --requests tune     writes the requests to evals/report/requests.json and sends nothing
 *   node evals/report/run.js tune gpt-oss-120b ...  needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (Workers AI: read)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { messages, parts } from '../../public/report/read.js';
import { documents } from './documents.js';

export const SETTINGS = { max_tokens: 12_000, temperature: 0 };
/** Set-ups that were compared. Thinking is off or low where the model allows it, because a visitor waits for the answer. */
export const MODELS = {
  'gpt-oss-120b': { model: '@cf/openai/gpt-oss-120b' },
  'gpt-oss-120b-low': { model: '@cf/openai/gpt-oss-120b', reasoning_effort: 'low' },
  'gpt-oss-20b': { model: '@cf/openai/gpt-oss-20b', reasoning_effort: 'low' },
  'gemma-4-26b': { model: '@cf/google/gemma-4-26b-a4b-it', chat_template_kwargs: { enable_thinking: false } },
  'glm-4.7-flash': { model: '@cf/zai-org/glm-4.7-flash', chat_template_kwargs: { enable_thinking: false } },
  'mistral-small-3.1': { model: '@cf/mistralai/mistral-small-3.1-24b-instruct' },
};
export const requests = set => documents(set).flatMap(({ name, pages }) => parts(pages).map((part, i) => ({ name, part: i, body: { messages: messages(part), ...SETTINGS } })));
export const fileFor = (set, name) => new URL(`./runs/${set}-${name}.json`, import.meta.url);

async function send(model, body) {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  const started = Date.now();
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${model}: ${response.status} ${await response.text()}`);
  const { result } = await response.json();
  return { answer: result.choices?.[0]?.message?.content ?? result.response, neurons: result.usage?.neurons, ms: Date.now() - started };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [first, ...rest] = process.argv.slice(2);
  if (first === '--requests') {
    writeFileSync(new URL('./requests.json', import.meta.url), JSON.stringify({ set: rest[0], models: MODELS, requests: requests(rest[0]) }));
  } else {
    mkdirSync(new URL('./runs/', import.meta.url), { recursive: true });
    for (const chosen of rest) {
      const { model, ...options } = MODELS[chosen], answers = [];
      for (const { name, part, body } of requests(first)) answers.push({ name, part, ...await send(model, { ...body, ...options }) });
      writeFileSync(fileFor(first, chosen), `${JSON.stringify({ model: chosen, set: first, answers }, null, 1)}\n`);
    }
  }
}
