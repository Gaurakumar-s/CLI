/**
 * aiClient.js
 * -----------
 * Thin abstraction over the underlying chat-completion API so the rest
 * of the agent doesn't need to know whether we're talking to OpenAI or
 * Anthropic. Exposes a single `chat({ messages, temperature })` function
 * that returns a string.
 *
 * The provider is selected via the AI_PROVIDER env var ("openai" or
 * "anthropic"). If it's missing we default to "openai".
 */

const OpenAI = require('openai');
const axios = require('axios');

const PROVIDER = (process.env.AI_PROVIDER || 'openai').toLowerCase();
const MODEL = process.env.AI_MODEL || (PROVIDER === 'anthropic' ? 'claude-sonnet-4-5' : 'gpt-4o-mini');
const DEFAULT_TEMP = parseFloat(process.env.AI_TEMPERATURE || '0.4');

let openaiClient = null;

function getOpenAIClient() {
  if (openaiClient) return openaiClient;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey.includes('your-openai-api-key')) {
    throw new Error(
      'OPENAI_API_KEY is missing or still set to the placeholder.\n' +
      'Edit your .env file and add a real key, then restart.'
    );
  }
  openaiClient = new OpenAI({ apiKey });
  return openaiClient;
}

async function chatOpenAI({ messages, temperature, maxTokens }) {
  const client = getOpenAIClient();
  const completion = await client.chat.completions.create({
    model: MODEL,
    messages,
    temperature: temperature ?? DEFAULT_TEMP,
    max_tokens: maxTokens || 4096,
  });
  return completion.choices?.[0]?.message?.content?.trim() || '';
}

async function chatAnthropic({ messages, temperature, maxTokens }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey.includes('your-anthropic')) {
    throw new Error('ANTHROPIC_API_KEY is missing — set it in .env or switch AI_PROVIDER to openai.');
  }

  // Anthropic's messages API expects the system prompt as its own field.
  const systemMessages = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const userAssistantMessages = messages
    .filter(m => m.role !== 'system')
    .map(m => ({ role: m.role === 'agent' ? 'assistant' : m.role, content: m.content }));

  const res = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model: MODEL,
      max_tokens: maxTokens || 4096,
      temperature: temperature ?? DEFAULT_TEMP,
      system: systemMessages || undefined,
      messages: userAssistantMessages,
    },
    {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      timeout: 120_000,
    }
  );

  const content = res.data?.content?.[0]?.text;
  return (content || '').trim();
}

/**
 * The single entry-point used by every other module.
 * @param {{ messages: Array<{role:string,content:string}>, temperature?: number, maxTokens?: number }} opts
 * @returns {Promise<string>}
 */
async function chat(opts) {
  if (!opts || !Array.isArray(opts.messages)) {
    throw new Error('chat() requires a messages array.');
  }
  if (PROVIDER === 'anthropic') return chatAnthropic(opts);
  return chatOpenAI(opts);
}

function describeProvider() {
  return { provider: PROVIDER, model: MODEL };
}

module.exports = { chat, describeProvider };
