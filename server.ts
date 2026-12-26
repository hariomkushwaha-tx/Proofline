import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const MODEL_NAME = 'gemini-3.5-flash-lite';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_LANGUAGES = new Set([
  'English',
  'Hindi',
  'Hinglish',
  'Spanish',
  'French',
  'Arabic',
]);

const ALLOWED_CHANNELS = new Set([
  'sms',
  'email',
  'whatsapp',
  'job_offer',
  'invoice',
  'screenshot',
  'url',
]);

const ALLOWED_DIFFICULTIES = new Set(['everyday', 'workplace', 'advanced']);

const MAX_TEXT_LENGTH = 12000;
const MAX_BASE64_LENGTH = 11_000_000; // ~8 MB decoded

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error('Server API key is not configured. Check Settings > Secrets.'),
      { status: 503 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err as { status?: number; statusCode?: number; code?: number; message?: string; cause?: { statusCode?: number } } | undefined;
  const code = raw?.status ?? raw?.statusCode ?? raw?.cause?.statusCode;
  const msg = typeof raw?.message === 'string' ? raw.message : 'Analysis service error.';
  const lower = msg.toLowerCase();

  if (code === 503) {
    return { status: 503, message: msg };
  }
  if (code === 403 || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return {
      status: 403,
      message: 'API key validation failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (
    code === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('too_many_requests') ||
    lower.includes('exceeded your current quota')
  ) {
    return {
      status: 429,
      message: 'The Gemini API rate limit was reached momentarily. Please wait ~30 seconds and retry, or upgrade the API key in Settings > Secrets.',
    };
  }
  if (code === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      message: `Requested model (${MODEL_NAME}) was not found by the API endpoint.`,
    };
  }
  return {
    status: 500,
    message: msg.length > 260 ? msg.slice(0, 260) : msg,
  };
}

function extractCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title: string }> = [];

  for (const step of interaction.steps ?? []) {
    if (step.type !== 'model_output') continue;
    for (const block of step.content ?? []) {
      if (block.type !== 'text') continue;
      for (const ann of block.annotations ?? []) {
        if (ann.type === 'url_citation' && ann.url) {
          const safeUrl = sanitizeHttpUrl(ann.url);
          if (safeUrl && !seen.has(safeUrl)) {
            seen.add(safeUrl);
            let fallbackTitle = safeUrl;
            try {
              fallbackTitle = new URL(safeUrl).hostname.replace(/^www\./, '');
            } catch {
              fallbackTitle = safeUrl;
            }
            sources.push({
              url: safeUrl,
              title: typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : fallbackTitle,
            });
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

function extractThoughtSummaries(interaction: {
  steps?: Array<{
    type?: string;
    summary?: Array<{ type?: string; text?: string }>;
  }>;
}): string[] {
  const notes: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type !== 'thought' || !Array.isArray(step.summary)) continue;
    const text = step.summary
      .filter((c) => c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join(' ')
      .trim();
    if (text) {
      notes.push(text.slice(0, 280));
    }
  }
  return notes.slice(0, 4);
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

const FORENSIC_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Concise 4-8 word editorial headline summarizing the investigated case.',
    },
    extractedImageText: {
      type: 'string',
      description: 'Full visible text transcribed from an attached image, or empty string if no image was provided.',
    },
    verdict: {
      type: 'string',
      enum: ['likely_scam', 'suspicious', 'needs_verification', 'appears_legitimate'],
    },
    verdictLabel: {
      type: 'string',
      description: 'Short plain-language verdict label translated into the requested output language.',
    },
    threatCategory: {
      type: 'string',
      description: 'Category such as Credential Harvesting, Advance-Fee Job Fraud, Brand Impersonation, Payment Redirect, Account Takeover, or Legitimate Notice.',
    },
    summary: {
      type: 'string',
      description: 'Clear 2-3 sentence executive summary explaining the verdict and core risk in the requested output language.',
    },
    senderImpersonated: {
      type: 'string',
      description: 'Organization or person being impersonated if applicable, otherwise empty string.',
    },
    redFlags: {
      type: 'array',
      description: 'Up to 6 concrete red flags found verbatim in the message or image text.',
      items: {
        type: 'object',
        properties: {
          quote: {
            type: 'string',
            description: 'Short verbatim phrase copied directly from the analyzed text or image transcript.',
          },
          tactic: {
            type: 'string',
            description: 'Named manipulation tactic (e.g., Artificial Urgency, Authority Pressure, Lookalike Domain, Upfront Fee, Secrecy Request).',
          },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          explanation: {
            type: 'string',
            description: 'Why this exact phrase is risky, in the requested output language.',
          },
          lesson: {
            type: 'string',
            description: 'One-sentence tip teaching the user how to spot this tactic in future messages.',
          },
        },
        required: ['quote', 'tactic', 'severity', 'explanation', 'lesson'],
      },
    },
    indicators: {
      type: 'array',
      description: 'Extracted URLs, domains, phone numbers, email addresses, payment handles, or requested sensitive actions.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['url', 'domain', 'phone', 'email', 'payment_handle', 'requested_action'],
          },
          value: { type: 'string' },
          note: { type: 'string' },
          risk: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['type', 'value', 'note', 'risk'],
      },
    },
    verificationNotes: {
      type: 'array',
      description: 'Key claims cross-checked against the web verification findings.',
      items: {
        type: 'object',
        properties: {
          claim: { type: 'string' },
          finding: { type: 'string' },
          status: { type: 'string', enum: ['contradicted', 'unverified', 'corroborated'] },
        },
        required: ['claim', 'finding', 'status'],
      },
    },
    safetyChecklist: {
      type: 'array',
      description: '4 to 6 concrete immediate actions the user should take right now, in the requested output language.',
      items: { type: 'string' },
    },
    safeReplyScript: {
      type: 'string',
      description: 'A calm, non-committal reply the user can send if they must respond without revealing information, in the requested output language.',
    },
    familyAlertMessage: {
      type: 'string',
      description: 'A short, warm, plain-language warning ready to share on WhatsApp/SMS with parents or colleagues, in the requested output language.',
    },
    incidentReportDraft: {
      type: 'string',
      description: 'A structured formal cybercrime / abuse report draft referencing the extracted indicators, ready to submit to a bank, platform, or official reporting portal.',
    },
    keyLesson: {
      type: 'string',
      description: 'One memorable defensive takeaway in the requested output language.',
    },
  },
  required: [
    'title',
    'verdict',
    'verdictLabel',
    'threatCategory',
    'summary',
    'redFlags',
    'indicators',
    'verificationNotes',
    'safetyChecklist',
    'safeReplyScript',
    'familyAlertMessage',
    'incidentReportDraft',
    'keyLesson',
  ],
};

const DRILL_SCHEMA = {
  type: 'object',
  properties: {
    channelLabel: {
      type: 'string',
      description: 'e.g. SMS Alert, Work Email, Direct Message, Delivery Notice, or Payment Request.',
    },
    senderDisplay: {
      type: 'string',
      description: 'Realistic sender header such as a spoofed domain email, short code, or display name.',
    },
    subjectLine: {
      type: 'string',
      description: 'Email subject line if applicable, otherwise empty string.',
    },
    body: {
      type: 'string',
      description: 'Realistic message content (45-120 words) that looks believable on first glance.',
    },
    isScam: { type: 'boolean' },
    category: { type: 'string' },
    options: {
      type: 'array',
      description: 'Exactly 4 distinct clue checkboxes. If isScam is true, 2 or 3 should have isActualRedFlag=true. If isScam is false, all 4 should have isActualRedFlag=false (representing suspicious-looking traits that are actually normal here, or clearly safe cues).',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          isActualRedFlag: { type: 'boolean' },
        },
        required: ['label', 'isActualRedFlag'],
      },
    },
    explanation: {
      type: 'string',
      description: 'Clear 2-3 sentence breakdown of why the message is a scam or legitimate.',
    },
    takeaway: {
      type: 'string',
      description: 'One concise practical rule for spotting similar messages.',
    },
  },
  required: [
    'channelLabel',
    'senderDisplay',
    'body',
    'isScam',
    'category',
    'options',
    'explanation',
    'takeaway',
  ],
};

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '14mb' }));

// Security headers suitable for embedded preview iframe
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'proofline' });
});

app.post('/api/analyze', async (req: Request, res: Response) => {
  const body = req.body ?? {};
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  const rawLanguage = typeof body.language === 'string' ? body.language : 'English';
  const rawChannel = typeof body.channel === 'string' ? body.channel : 'sms';
  const rawImageData = typeof body.imageData === 'string' ? body.imageData.trim() : '';
  const rawImageMime = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim().toLowerCase() : '';

  const language = ALLOWED_LANGUAGES.has(rawLanguage) ? rawLanguage : 'English';
  const channel = ALLOWED_CHANNELS.has(rawChannel) ? rawChannel : 'sms';

  if (!rawText && !rawImageData) {
    res.status(400).json({ error: 'Please paste a message, link, or upload a screenshot to analyze.' });
    return;
  }

  if (rawText.length > MAX_TEXT_LENGTH) {
    res.status(400).json({ error: `Text exceeds the ${MAX_TEXT_LENGTH.toLocaleString()} character limit.` });
    return;
  }

  let validatedImage: { data: string; mime_type: string } | null = null;
  if (rawImageData) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(rawImageMime)) {
      res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPEG, WebP, or GIF.' });
      return;
    }
    const cleanBase64 = rawImageData.includes(',') ? rawImageData.split(',')[1] ?? '' : rawImageData;
    if (!cleanBase64 || cleanBase64.length > MAX_BASE64_LENGTH || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      res.status(400).json({ error: 'Image upload is invalid or exceeds the 8 MB limit.' });
      return;
    }
    validatedImage = { data: cleanBase64, mime_type: rawImageMime };
  }

  // Prepare streaming NDJSON response
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const emit = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`${JSON.stringify(payload)}\n`);
  };

  const heartbeat = setInterval(() => {
    emit({ type: 'ping' });
  }, 12000);

  const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      promise.then(
        (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });

  try {
    const ai = getAiClient();
    const reasoningSteps: string[] = [];

    // Stage 1: Live Web Verification via Google Search grounding (multimodal if screenshot attached — avoids extra OCR round-trip)
    emit({
      type: 'status',
      step: 'grounding',
      message: validatedImage
        ? 'Reading screenshot and cross-checking claims on the live web...'
        : 'Cross-checking domains, organizations, and scam patterns on the live web...',
    });

    let groundingSummary = '';
    let groundedSources: Array<{ url: string; title: string }> = [];

    const groundingInput: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (validatedImage) {
      groundingInput.push({
        type: 'image',
        mime_type: validatedImage.mime_type,
        data: validatedImage.data,
      });
    }

    groundingInput.push({
      type: 'text',
      text: `You are a digital forensics researcher. Analyze the submitted message/screenshot and use Google Search to verify:
1. Official domain(s) and legitimate customer-support contact methods of any brand, bank, courier, government agency, or employer mentioned.
2. Whether any listed URLs, phone formats, or wording match known phishing, KYC, delivery-fee, or job-scam patterns.
3. Official cybercrime or fraud reporting portals relevant to the country/context (if evident).

Keep your notes factual, concise (under 150 words), and strictly grounded in search results. Do NOT visit untrusted links directly; only search about them.

Channel: ${channel}
${rawText ? `Evidence:\n${rawText}` : 'Evidence is shown in the attached screenshot.'}`,
    });

    try {
      const groundingInteraction = await withTimeout(
        ai.interactions.create({
          model: MODEL_NAME,
          input: groundingInput,
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'minimal' },
          store: false,
        }),
        20000,
        'Live web verification'
      );

      groundingSummary = (groundingInteraction.output_text ?? '').trim();
      groundedSources = extractCitations(groundingInteraction as never);
      reasoningSteps.push(
        groundedSources.length > 0
          ? `Verified mentioned entities against ${groundedSources.length} live web source${groundedSources.length === 1 ? '' : 's'}.`
          : 'Completed live web verification check for known fraud patterns and official domains.'
      );
      emit({
        type: 'grounding',
        sourceCount: groundedSources.length,
        sources: groundedSources,
      });
    } catch (groundingErr) {
      console.warn('Grounding step skipped due to error:', (groundingErr as Error)?.message);
      reasoningSteps.push('Live web search was temporarily unavailable; completed forensic analysis from message evidence.');
    }

    const combinedEvidence = rawText
      ? `Submitted Text:\n${rawText}`
      : 'No separate text submitted; extract ALL visible text directly from the attached screenshot into "extractedImageText" and analyze it thoroughly.';

    // Stage 2: Structured Forensic Synthesis (includes OCR directly when an image is attached)
    emit({
      type: 'status',
      step: 'synthesis',
      message: `Building forensic dossier and ${language} protection kit...`,
    });

    const synthesisContent: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (validatedImage) {
      synthesisContent.push({
        type: 'image',
        mime_type: validatedImage.mime_type,
        data: validatedImage.data,
      });
    }

    synthesisContent.push({
      type: 'text',
      text: `Produce a complete, authoritative forensic dossier for the submitted evidence.

Output Language Requirement:
Write ALL human-facing prose fields (title, verdictLabel, summary, redFlags.explanation, redFlags.lesson, indicators.note, verificationNotes.finding, safetyChecklist, safeReplyScript, familyAlertMessage, keyLesson) in **${language}**.
For "redFlags.quote", ALWAYS preserve the exact verbatim phrase copied from the original submitted text or screenshot transcript so the UI can highlight it accurately.
For "incidentReportDraft", write a crisp, official-ready report draft in ${language} (keeping exact raw URLs/emails/phone numbers unmodified).

IMPORTANT SAFETY RULES:
- Never instruct the user to click, call, or reply to a suspicious link or number.
- Do not fabricate URLs, phone numbers, or case numbers that were not in the input or live web verification notes.
- Be calibrated and fair: if a message appears genuinely legitimate (e.g. a real transactional notice with official domain and no suspicious pressure), classify it honestly as "appears_legitimate" or "needs_verification" rather than falsely crying scam.

Channel: ${channel}

Evidence to examine:
${combinedEvidence}

Live Web Verification Notes:
${groundingSummary || 'No external web notes returned; rely strictly on evidence cues and mark external claims as unverified.'}

Verified Source URLs Found:
${groundedSources.map((s) => `- ${s.title}: ${s.url}`).join('\n') || 'None'}`,
    });

    const synthesisInteraction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are Proofline, a senior cybersecurity analyst and consumer-protection educator. Deliver clear, calm, evidence-based forensic assessments free of hype or panic. Every red flag must reference an actual phrase or visible cue from the evidence.',
      input: synthesisContent,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FORENSIC_SCHEMA,
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const thoughtNotes = extractThoughtSummaries(synthesisInteraction as never);
    if (thoughtNotes.length > 0) {
      reasoningSteps.push(...thoughtNotes);
    }

    const rawJson = stripCodeFence(synthesisInteraction.output_text ?? '');
    if (!rawJson) {
      throw new Error('Empty response received from forensic synthesis model.');
    }

    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const redFlagsRaw = Array.isArray(parsed.redFlags) ? parsed.redFlags : [];
    const redFlags = redFlagsRaw.map((rf, idx) => ({
      id: `rf-${idx + 1}`,
      quote: String((rf as Record<string, unknown>).quote ?? ''),
      tactic: String((rf as Record<string, unknown>).tactic ?? 'Manipulation Cue'),
      severity:
        (rf as Record<string, unknown>).severity === 'high' ||
        (rf as Record<string, unknown>).severity === 'low'
          ? ((rf as Record<string, unknown>).severity as 'high' | 'medium' | 'low')
          : 'medium',
      explanation: String((rf as Record<string, unknown>).explanation ?? ''),
      lesson: String((rf as Record<string, unknown>).lesson ?? ''),
    }));

    const verdictRaw = String(parsed.verdict ?? 'needs_verification');
    const verdict =
      verdictRaw === 'likely_scam' ||
      verdictRaw === 'suspicious' ||
      verdictRaw === 'appears_legitimate'
        ? verdictRaw
        : 'needs_verification';

    const dossier = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      language,
      channel,
      originalText: rawText,
      extractedImageText: String(parsed.extractedImageText || '').trim() || undefined,
      hasImage: Boolean(validatedImage),
      title: String(parsed.title ?? 'Forensic Analysis Report'),
      verdict,
      verdictLabel: String(parsed.verdictLabel ?? verdict.replace('_', ' ')),
      threatCategory: String(parsed.threatCategory ?? 'General Verification'),
      summary: String(parsed.summary ?? ''),
      senderImpersonated: String(parsed.senderImpersonated ?? '').trim() || undefined,
      redFlags,
      indicators: Array.isArray(parsed.indicators) ? parsed.indicators : [],
      verificationNotes: Array.isArray(parsed.verificationNotes) ? parsed.verificationNotes : [],
      groundedSources,
      groundingSummary,
      safetyChecklist: Array.isArray(parsed.safetyChecklist) ? parsed.safetyChecklist.map(String) : [],
      safeReplyScript: String(parsed.safeReplyScript ?? ''),
      familyAlertMessage: String(parsed.familyAlertMessage ?? ''),
      incidentReportDraft: String(parsed.incidentReportDraft ?? ''),
      keyLesson: String(parsed.keyLesson ?? ''),
      reasoningSteps,
    };

    emit({ type: 'complete', dossier });
    res.end();
  } catch (err) {
    const formatted = formatGeminiError(err);
    emit({ type: 'error', status: formatted.status, error: formatted.message });
    res.end();
  } finally {
    clearInterval(heartbeat);
  }
});

app.post('/api/drill/generate', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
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

    res.json({ scenario });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Proofline server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Proofline server:', err);
  process.exit(1);
});
