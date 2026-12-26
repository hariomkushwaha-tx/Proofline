import crypto from 'node:crypto';
import {
  ALLOWED_CHANNELS,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_LANGUAGES,
  FORENSIC_SCHEMA,
  MAX_BASE64_LENGTH,
  MAX_TEXT_LENGTH,
  MODEL_NAME,
  extractCitations,
  extractThoughtSummaries,
  formatGeminiError,
  getAiClient,
  parseRequestBody,
  stripCodeFence,
  withTimeout,
} from './_lib/proofline.js';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  writableEnded?: boolean;
  setHeader(name: string, value: string): void;
  flushHeaders?(): void;
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  write(chunk: string): void;
  end(): void;
  on(event: string, listener: () => void): void;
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

  const body = parseRequestBody(req.body);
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

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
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
  }, 10000);

  try {
    const ai = getAiClient();
    const reasoningSteps: string[] = [];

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
    } catch {
      reasoningSteps.push('Live web search was temporarily unavailable; completed forensic analysis from message evidence.');
    }

    const combinedEvidence = rawText
      ? `Submitted Text:\n${rawText}`
      : 'No separate text submitted; extract ALL visible text directly from the attached screenshot into "extractedImageText" and analyze it thoroughly.';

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
- Be calibrated and fair: if a message appears genuinely legitimate, classify it honestly as "appears_legitimate" or "needs_verification".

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
}
