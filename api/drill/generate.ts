import crypto from 'node:crypto';
import {
  ALLOWED_DIFFICULTIES,
  ALLOWED_LANGUAGES,
  DRILL_SCHEMA,
  MODEL_NAME,
  formatGeminiError,
  getAiClient,
  parseRequestBody,
  stripCodeFence,
} from '../_lib/proofline.js';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export const config = {
  maxDuration: 60,
};

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const body = parseRequestBody(req.body);
    const rawDifficulty = typeof body.difficulty === 'string' ? body.difficulty : 'everyday';
    const rawLanguage = typeof body.language === 'string' ? body.language : 'English';
    const recentCategories = Array.isArray(body.recentCategories)
      ? body.recentCategories.filter((c: unknown): c is string => typeof c === 'string').slice(0, 8)
      : [];

    const difficulty = ALLOWED_DIFFICULTIES.has(rawDifficulty) ? rawDifficulty : 'everyday';
    const language = ALLOWED_LANGUAGES.has(rawLanguage) ? rawLanguage : 'English';
    const shouldBeScam = Math.random() > 0.3;

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are a cybersecurity educator creating realistic "Spot the Threat" practice exercises. Make scenarios authentic, varied across countries and everyday life, and subtle enough at higher difficulties to genuinely teach critical inspection skills.',
      input: `Create ONE realistic practice message for a user learning to identify digital scams.
- Difficulty: ${difficulty}
- Output language: ${language}
- Target ground truth: ${shouldBeScam ? 'SCAM / PHISHING (isScam: true)' : 'LEGITIMATE NOTICE (isScam: false)'}
- Avoid repeating these recent categories: ${recentCategories.join(', ') || 'none'}
- Include exactly 4 clue options in "options":
  ${
    shouldBeScam
      ? '2 or 3 must be TRUE red flags actually present in the message (isActualRedFlag: true), and the remaining 1 or 2 must be plausible-sounding distractions that are NOT actually present or problematic (isActualRedFlag: false).'
      : 'ALL 4 options must have isActualRedFlag: false (realistic things people sometimes worry about that are actually safe or absent here).'
  }
- For scam domains, use safe fake placeholder domains ending in .example or clearly fictional lookalikes that do not belong to real innocent third parties.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DRILL_SCHEMA,
      },
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const rawJson = stripCodeFence(interaction.output_text ?? '');
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const optionsRaw = Array.isArray(parsed.options) ? parsed.options : [];

    const scenario = {
      id: `drill-${crypto.randomUUID().slice(0, 8)}`,
      difficulty,
      channelLabel: String(parsed.channelLabel ?? 'Message'),
      senderDisplay: String(parsed.senderDisplay ?? 'Unknown sender'),
      subjectLine: String(parsed.subjectLine ?? '').trim() || undefined,
      body: String(parsed.body ?? ''),
      isScam: Boolean(parsed.isScam),
      category: String(parsed.category ?? 'Digital Hygiene'),
      options: optionsRaw.slice(0, 4).map((opt, idx) => ({
        id: `opt-${idx + 1}`,
        label: String((opt as Record<string, unknown>).label ?? ''),
        isActualRedFlag: Boolean((opt as Record<string, unknown>).isActualRedFlag),
      })),
      explanation: String(parsed.explanation ?? ''),
      takeaway: String(parsed.takeaway ?? ''),
    };

    res.status(200).json({ scenario });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
}
