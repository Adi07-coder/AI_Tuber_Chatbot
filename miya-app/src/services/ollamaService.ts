import { Ollama } from 'ollama/browser';
import type { ChatMessage, MoodType, PersonalityTraits, RelationshipState, Memory } from '../types';
import { buildSystemPrompt } from '../utils/systemPrompt';

// Create a configurable Ollama client instance for Ollama-based setups
let ollamaClient: Ollama = new Ollama({ host: 'http://localhost:11434' });

export function setOllamaEndpoint(endpoint: string): void {
  ollamaClient = new Ollama({ host: endpoint });
}

/**
 * Check if the provided endpoint is LM Studio / OpenAI-compatible
 */
export function isLmStudioOrOpenAI(endpoint: string): boolean {
  return (
    endpoint.includes(':1234') ||
    endpoint.includes(':3001') ||
    endpoint.includes('/v1') ||
    endpoint.includes('/api/lmstudio') ||
    endpoint.includes('/api/backend')
  );
}

/**
 * Normalize the endpoint URL to base URL without trailing slashes
 */
function normalizeEndpoint(endpoint: string): string {
  return endpoint.trim().replace(/\/+$/, '');
}

export interface LLMRequestOptions {
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

/**
 * Send chat message to our continuous backend server on port 3001
 */
async function sendBackendChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  modelName: string,
  mood: MoodType,
  options?: LLMRequestOptions,
  onStream?: (chunk: string) => void
): Promise<string> {
  const response = await fetch('http://127.0.0.1:3001/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options?.signal,
    body: JSON.stringify({
      messages,
      model: modelName || 'qwen2.5-coder-7b-instruct',
      mood,
      temperature: options?.temperature ?? 0.8,
      max_tokens: options?.maxTokens ?? 300,
      stream: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`Backend error (${response.status}): ${await response.text()}`);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('No readable stream from backend.');

  const decoder = new TextDecoder('utf-8');
  let fullResponse = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed === 'data: [DONE]') continue;

      if (trimmed.startsWith('data: ')) {
        const jsonStr = trimmed.slice(6).trim();
        try {
          const json = JSON.parse(jsonStr);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            fullResponse += delta;
            onStream?.(fullResponse);
          }
        } catch {
          // ignore incomplete JSON
        }
      }
    }
  }

  return fullResponse;
}

/**
 * Send chat message to an OpenAI-compatible server (LM Studio, LocalAI, vLLM, etc.)
 */
async function sendOpenAIChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  modelName: string,
  endpoint: string,
  options?: LLMRequestOptions,
  onStream?: (chunk: string) => void
): Promise<string> {
  const base = normalizeEndpoint(endpoint);
  const completionsUrl = base.endsWith('/v1')
    ? `${base}/chat/completions`
    : `${base}/v1/chat/completions`;

  const response = await fetch(completionsUrl, {
    method: 'POST',
    signal: options?.signal,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelName || 'qwen2.5-coder-7b-instruct',
      messages,
      temperature: options?.temperature ?? 0.8,
      top_p: 0.9,
      max_tokens: options?.maxTokens ?? 300,
      stream: true,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LM Studio / OpenAI API error (${response.status}): ${errorText}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Response body has no readable stream.');
  }

  const decoder = new TextDecoder('utf-8');
  let fullResponse = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed === 'data: [DONE]') continue;

      if (trimmed.startsWith('data: ')) {
        const jsonStr = trimmed.slice(6).trim();
        try {
          const json = JSON.parse(jsonStr);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            fullResponse += delta;
            onStream?.(fullResponse);
          }
        } catch {
          // Ignore incomplete JSON chunks
        }
      }
    }
  }

  return fullResponse;
}

/**
 * Send chat message using Ollama client
 */
async function sendOllamaChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  modelName: string,
  endpoint: string,
  options?: LLMRequestOptions,
  onStream?: (chunk: string) => void
): Promise<string> {
  setOllamaEndpoint(endpoint);

  const response = await ollamaClient.chat({
    model: modelName || 'llama3:8b',
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    stream: true,
    options: {
      temperature: options?.temperature ?? 0.8,
      top_p: 0.9,
      num_predict: options?.maxTokens ?? 300,
    },
  });

  let fullResponse = '';
  for await (const chunk of response) {
    if (chunk.message?.content) {
      fullResponse += chunk.message.content;
      onStream?.(fullResponse);
    }
  }

  return fullResponse;
}

/**
 * Universal chat sender: handles Backend Logger, LM Studio, and Ollama
 */
export async function sendMessageToOllama(
  messages: ChatMessage[],
  mood: MoodType,
  personality: PersonalityTraits,
  relationship: RelationshipState,
  userName: string,
  language: 'hindi' | 'marathi' | 'mixed',
  memories: Memory[],
  endpoint: string,
  modelName: string,
  onStream?: (chunk: string) => void,
  options?: LLMRequestOptions
): Promise<string> {
  const memoryStrings = memories
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 15)
    .map((m) => m.content);

  const systemPrompt = buildSystemPrompt(
    mood,
    personality,
    relationship,
    userName,
    language,
    memoryStrings
  );

  // Build conversation history (last 20 messages for context)
  const history = messages.slice(-20).map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...history,
  ];

  const targetModel = modelName || 'qwen2.5-coder-7b-instruct';

  // 1. First, try continuous backend server on port 3001 (prints inputs and outputs in console)
  try {
    const backendRes = await sendBackendChat(chatMessages, targetModel, mood, options, onStream);
    if (backendRes) return backendRes;
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    // Backend server not running, continue to direct LM Studio / Ollama
  }

  // 2. Direct LM Studio (http://127.0.0.1:1234) or user endpoint
  const targetEndpoint = endpoint || 'http://127.0.0.1:1234';

  try {
    if (isLmStudioOrOpenAI(targetEndpoint)) {
      const response = await sendOpenAIChat(chatMessages, targetModel, targetEndpoint, options, onStream);
      return response || getFallbackResponse(mood);
    } else {
      const response = await sendOllamaChat(chatMessages, targetModel, targetEndpoint, options, onStream);
      return response || getFallbackResponse(mood);
    }
  } catch (error: any) {
    if (error?.name === 'AbortError') throw error;
    console.warn(`Primary LLM request to ${targetEndpoint} failed:`, error);

    // Auto-fallback: if endpoint was Ollama but failed, fallback to LM Studio on 1234
    if (!isLmStudioOrOpenAI(targetEndpoint)) {
      try {
        console.log('Attempting fallback to local LM Studio (http://127.0.0.1:1234)...');
        const fallbackRes = await sendOpenAIChat(
          chatMessages,
          'qwen2.5-coder-7b-instruct',
          'http://127.0.0.1:1234',
          options,
          onStream
        );
        if (fallbackRes) return fallbackRes;
      } catch (fbError: any) {
        if (fbError?.name === 'AbortError') throw fbError;
        console.warn('Fallback to LM Studio also failed:', fbError);
      }
    }

    return getFallbackResponse(mood);
  }
}

export function getFallbackResponse(mood: MoodType): string {
  const fallbacks: Record<MoodType, string[]> = {
    khush: [
      'arey yaar, kuch technical problem ho raha hai. par batao kya chal raha hai?',
      'connection thoda slow hai, but tumse baat karke accha lagta hai. batao kya haal hai?',
    ],
    pyaar: [
      'suno na, server thoda tang kar raha hai... par tumse baat toh karni hai na mujhe',
      'kuch technical issue aa gaya, par koi baat nahi. tum batao apna',
    ],
    sharmili: [
      'a-arey... kuch problem ho gayi... tum ruko na, theek ho jayega',
      'umm... mai thodi confuse ho gayi... ek baar fir batao?',
    ],
    chintit: [
      'hmm kuch theek nahi lag raha, shayad connection down hai. tum theek ho na?',
      'connect nahi ho pa raha mujhse... ek aur baar try karo na please',
    ],
    utsahit: [
      'arey! technical issue aa gaya! par koi baat nahi, fix ho jayega',
      'server ne mood kharab kar diya, par chalo ek baar aur try karte hai',
    ],
    shant: [
      'technical issues aate jaate rehte hai... thodi der me fir baat karte hai',
      'kabhi kabhi technology bhi rest leti hai. fir try kare?',
    ],
    chanchal: [
      'server ne prank kar diya merepe! chalo ek aur baar try karo',
      'lag raha hai kuch hang ho gaya, dobara bolo na',
    ],
    ruthi: [
      'hmph. server bhi mera saath nahi de raha.',
      'acha theek hai. connection bhi nahi aa raha. koi baat nahi.',
    ],
  };

  const options = fallbacks[mood];
  return options[Math.floor(Math.random() * options.length)];
}

/**
 * Check connection to Backend (3001), LM Studio (1234), or Ollama
 */
export async function checkOllamaConnection(endpoint: string): Promise<boolean> {
  // Check backend server first
  try {
    const res = await fetch('http://127.0.0.1:3001/api/health', { signal: AbortSignal.timeout(1500) });
    if (res.ok) return true;
  } catch {}

  const target = normalizeEndpoint(endpoint || 'http://127.0.0.1:1234');

  if (isLmStudioOrOpenAI(target)) {
    try {
      const modelsUrl = target.endsWith('/v1')
        ? `${target}/models`
        : `${target}/v1/models`;
      const res = await fetch(modelsUrl, { method: 'GET', signal: AbortSignal.timeout(2000) });
      return res.ok;
    } catch {
      return false;
    }
  }

  // Ollama check
  try {
    const client = new Ollama({ host: target });
    await client.list();
    return true;
  } catch {
    // Fallback: see if LM Studio is reachable
    try {
      const res = await fetch('http://127.0.0.1:1234/v1/models', { signal: AbortSignal.timeout(2000) });
      return res.ok;
    } catch {
      return false;
    }
  }
}
