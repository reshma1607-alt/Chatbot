import express from 'express';
import { GoogleGenAI } from '@google/genai';
import 'dotenv/config';
import path from 'node:path';
const app = express();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
const sessions = new Map();
const page = path.resolve(process.env.NODE_ENV === 'production' ? 'dist/index.html' : 'index.html');
app.use(express.json({ limit: '1mb' }));
app.get('/', (_, res) => res.sendFile(page));
app.post('/api/chat', async (req, res) => {
  const { message, sessionId, reset } = req.body || {};
  const id = typeof sessionId === 'string' && sessionId.trim() ? sessionId.slice(0, 64) : 'default';
  if (reset) { sessions.delete(id); res.json({ ok: true }); return; }
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text) { res.status(400).json({ error: 'Please enter a message before sending.' }); return; }
  if (!process.env.GEMINI_API_KEY) { res.status(500).json({ error: 'Gemini API key is not configured on the server.' }); return; }
  try {
    const turns = sessions.get(id) || [];
    const userStep = { type: 'user_input', content: [{ type: 'text', text }] };
    const result = await ai.interactions.create({ model: 'gemini-helium', input: [...turns.flat(), userStep], system_instruction: 'You are Nova AI, a helpful, concise, and intelligent assistant.', store: false });
    if (sessions.size >= 200 && !sessions.has(id)) sessions.delete(sessions.keys().next().value);
    sessions.set(id, [...turns.slice(-11), [userStep, ...(result.steps || [])]]);
    res.json({ reply: result.output_text || 'Sorry, I could not generate a response. Please try again.' });
  } catch (err: any) {
    const status = err?.status >= 400 && err?.status < 600 ? err.status : 500;
    res.status(status).json({ error: status === 429 ? 'Rate limit reached. Please wait a moment and try again.' : status === 401 || status === 403 ? 'API key is invalid or unauthorized. Please check Settings > Secrets.' : 'Unable to reach Nova AI right now. Please try again.' });
  }
});
app.use(express.static('dist'));

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Nova AI running on port ${PORT}`);
});