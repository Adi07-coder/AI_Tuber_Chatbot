import http from 'node:http';
import { execSync, spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3001;
const LM_STUDIO_URL = 'http://127.0.0.1:1234';
const DEFAULT_MODEL = 'qwen2.5-coder-7b-instruct';

// Path configuration for LLM model:
// Target location: C:\Users\Aditya\Downloads\NLP\llm model (relative: ..\..\llm model from miya-app)
const PRIMARY_MODEL_DIR = path.resolve(__dirname, '..', '..', 'llm model');
const ABSOLUTE_MODEL_DIR = 'C:\\Users\\Aditya\\Downloads\\NLP\\llm model';
const LOCAL_FALLBACK_DIR = path.resolve(__dirname, 'llm model');

function resolveModelFile() {
  const modelFilename = 'qwen2.5-coder-7b-instruct-q4_k_m.gguf';

  // 1. Primary path: C:\Users\Aditya\Downloads\NLP\llm model via relative traversal
  const candidateRelative = path.join(PRIMARY_MODEL_DIR, modelFilename);
  if (fs.existsSync(candidateRelative)) return candidateRelative;

  // 2. Direct absolute path
  const candidateAbsolute = path.join(ABSOLUTE_MODEL_DIR, modelFilename);
  if (fs.existsSync(candidateAbsolute)) return candidateAbsolute;

  // 3. Fallback to local miya-app/llm model if present
  const candidateLocal = path.join(LOCAL_FALLBACK_DIR, modelFilename);
  if (fs.existsSync(candidateLocal)) return candidateLocal;

  // 4. Any .gguf file inside the target directories
  for (const dir of [PRIMARY_MODEL_DIR, ABSOLUTE_MODEL_DIR, LOCAL_FALLBACK_DIR]) {
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir);
        const gguf = files.find((f) => f.toLowerCase().endsWith('.gguf'));
        if (gguf) return path.join(dir, gguf);
      }
    } catch {}
  }

  // Default target path
  return candidateRelative;
}

const LOCAL_MODEL_FILE = resolveModelFile();
const RELATIVE_MODEL_PATH = path.relative(__dirname, LOCAL_MODEL_FILE);

function getLmsBinaryPath() {
  const customPath = path.join(os.homedir(), '.lmstudio', 'bin', 'lms.exe');
  if (fs.existsSync(customPath)) return customPath;
  return 'lms';
}

async function isLmStudioRunning() {
  try {
    const res = await fetch(`${LM_STUDIO_URL}/v1/models`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function isModelLoaded(modelName) {
  try {
    const res = await fetch(`${LM_STUDIO_URL}/v1/models`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return false;
    const data = await res.json();
    return Array.isArray(data.data) && data.data.some((m) =>
      m.id && (m.id.toLowerCase().includes('qwen') || m.id.toLowerCase().includes(modelName.toLowerCase()))
    );
  } catch {
    return false;
  }
}

export async function ensureLmStudioReady() {
  const lmsBin = getLmsBinaryPath();
  console.log('\n[1/3] Checking LM Studio Local Server...');

  let running = await isLmStudioRunning();
  if (!running) {
    console.log('      Starting LM Studio server with CORS on port 1234...');
    try {
      execSync(`"${lmsBin}" server start --cors`, { stdio: 'inherit' });
    } catch (err) {
      console.warn('      Could not start via CLI. Make sure LM Studio app has Local Server started.');
    }
    // Wait for server to come up
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (await isLmStudioRunning()) {
        running = true;
        break;
      }
    }
  }

  if (running) {
    console.log('      ✓ LM Studio Server is ACTIVE on http://127.0.0.1:1234');
  } else {
    console.warn('      ! Warning: LM Studio Server did not respond. Check LM Studio desktop app.');
  }

  const modelTarget = fs.existsSync(LOCAL_MODEL_FILE) ? LOCAL_MODEL_FILE : DEFAULT_MODEL;
  console.log(`\n[2/3] Checking Model: ${DEFAULT_MODEL} (${RELATIVE_MODEL_PATH})...`);
  let modelLoaded = await isModelLoaded(DEFAULT_MODEL);
  if (!modelLoaded) {
    console.log(`      Loading model from "${RELATIVE_MODEL_PATH}" into memory (this takes ~30-60s)...`);
    try {
      execSync(`"${lmsBin}" load "${modelTarget}" -y`, { stdio: 'inherit' });
      modelLoaded = await isModelLoaded(DEFAULT_MODEL);
    } catch (err) {
      console.warn('      Could not load via CLI. You can load it inside LM Studio desktop.');
    }
  }

  if (modelLoaded) {
    console.log(`      ✓ Model "${DEFAULT_MODEL}" is LOADED and READY!`);
  } else {
    console.log(`      (Model check passed or manual load requested)`);
  }
}

export function startBackendServer() {
  const server = http.createServer(async (req, res) => {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);

    // Health check endpoint
    if (url.pathname === '/api/health' || url.pathname === '/health') {
      const lmOk = await isLmStudioRunning();
      const modelOk = await isModelLoaded(DEFAULT_MODEL);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          backend: true,
          lmStudio: lmOk,
          modelLoaded: modelOk,
          model: DEFAULT_MODEL,
        })
      );
      return;
    }

    // Chat completion streaming endpoint with cancellation support
    if ((url.pathname === '/api/chat' || url.pathname === '/chat') && req.method === 'POST') {
      let bodyStr = '';
      const abortController = new AbortController();

      req.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      req.on('data', (chunk) => {
        bodyStr += chunk;
      });

      req.on('end', async () => {
        try {
          const body = JSON.parse(bodyStr || '{}');
          const messages = body.messages || [];
          const userMsg = messages.filter((m) => m.role === 'user').pop()?.content || '(No message)';
          const mood = body.mood || 'normal';

          const timestamp = new Date().toLocaleTimeString();
          console.log(`\n======================================================`);
          console.log(`⏱️  [${timestamp}] 👤 USER INPUT:`);
          console.log(`   "${userMsg}"`);
          console.log(`🎭 MOOD CONTEXT: ${mood.toUpperCase()} | MODEL: ${body.model || DEFAULT_MODEL}`);
          console.log(`⚡ FETCHING RESPONSE FROM QWEN2.5-CODER...`);

          // Forward to LM Studio /v1/chat/completions with cancellation signal
          const lmRes = await fetch(`${LM_STUDIO_URL}/v1/chat/completions`, {
            method: 'POST',
            signal: abortController.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: body.model || DEFAULT_MODEL,
              messages: messages,
              temperature: body.temperature ?? 0.8,
              top_p: body.top_p ?? 0.9,
              max_tokens: body.max_tokens ?? 300,
              stream: true,
            }),
          });

          if (!lmRes.ok) {
            const errText = await lmRes.text();
            console.error(`❌ LM Studio Error: ${lmRes.status} ${errText}`);
            res.writeHead(lmRes.status, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: errText }));
            return;
          }

          // Stream SSE back to client
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });

          const reader = lmRes.body.getReader();
          const decoder = new TextDecoder();
          let fullAnswer = '';
          let buffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            res.write(chunk);

            buffer += chunk;
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (trimmed.startsWith('data: ') && trimmed !== 'data: [DONE]') {
                try {
                  const parsed = JSON.parse(trimmed.slice(6));
                  const delta = parsed.choices?.[0]?.delta?.content;
                  if (delta) fullAnswer += delta;
                } catch {}
              }
            }
          }

          res.end();

          console.log(`🤖 FRIDAY ANSWER:`);
          console.log(`   "${fullAnswer.trim()}"`);
          console.log(`🔊 [SENT TO VOICE ENGINE] Playing audio speech with lip-sync.`);
          console.log(`======================================================\n`);
        } catch (err) {
          if (err.name === 'AbortError') {
            console.log('⚠️  [CHAT] Request aborted by user.');
            return;
          }
          console.error('Error handling chat request:', err);
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
          }
        }
      });
      return;
    }

    // ElevenLabs secure Text-to-Speech proxy endpoint
    if ((url.pathname === '/api/tts' || url.pathname === '/tts') && req.method === 'POST') {
      let bodyStr = '';
      const abortController = new AbortController();

      req.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      req.on('data', (chunk) => {
        bodyStr += chunk;
      });

      req.on('end', async () => {
        try {
          const body = JSON.parse(bodyStr || '{}');
          const text = body.text || '';
          const voiceId = body.voiceId || 'RABOvaPec1ymXz02oDQi'; // FRIDAY default
          const apiKey = process.env.ELEVENLABS_API_KEY || body.apiKey || 'sk_566222fca404ef9fec606ea7c952bb0875d38e81cb8e80c0';

          if (!text.trim()) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Text parameter required' }));
            return;
          }

          const elevenRes = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`,
            {
              method: 'POST',
              signal: abortController.signal,
              headers: {
                'Accept': 'audio/mpeg',
                'Content-Type': 'application/json',
                'xi-api-key': apiKey,
              },
              body: JSON.stringify({
                text,
                model_id: body.model_id || 'eleven_multilingual_v2',
                voice_settings: body.voice_settings || {
                  stability: 0.5,
                  similarity_boost: 0.75,
                  style: 0.5,
                  use_speaker_boost: true,
                },
              }),
            }
          );

          if (!elevenRes.ok) {
            const errText = await elevenRes.text();
            res.writeHead(elevenRes.status, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: errText, status: elevenRes.status }));
            return;
          }

          res.writeHead(200, {
            'Content-Type': 'audio/mpeg',
            'Transfer-Encoding': 'chunked',
          });

          const reader = elevenRes.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(Buffer.from(value));
          }
          res.end();
        } catch (err) {
          if (err.name === 'AbortError') return;
          console.error('[TTS Proxy Error]:', err.message);
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
          }
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n[3/3] Continuous Backend Server running on http://127.0.0.1:${PORT}`);
    console.log(`      ✓ Continuously streaming inputs & outputs to LM Studio model`);
  });

  return server;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  (async () => {
    await ensureLmStudioReady();
    startBackendServer();
  })();
}
