import { GoogleGenAI } from '@google/genai';

export const MODEL_NAME = 'gemini-3.5-flash-lite';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_LANGUAGES = new Set([
  'English',
  'Hindi',
  'Hinglish',
  'Spanish',
  'French',
  'Arabic',
]);

export const ALLOWED_CHANNELS = new Set([
  'sms',
  'email',
  'whatsapp',
  'job_offer',
  'invoice',
  'screenshot',
  'url',
]);

export const ALLOWED_DIFFICULTIES = new Set(['everyday', 'workplace', 'advanced']);

export const MAX_TEXT_LENGTH = 12000;
export const MAX_BASE64_LENGTH = 11_000_000;

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error('Server API key is not configured. Add GEMINI_API_KEY in Environment Variables and redeploy.'),
      { status: 503 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function parseRequestBody(rawBody: unknown): Record<string, unknown> {
  if (!rawBody) return {};
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
}

export function sanitizeHttpUrl(rawUrl: unknown): string | null {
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

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err as {
    status?: number;
    statusCode?: number;
    message?: string;
    cause?: { statusCode?: number };
  } | undefined;
  const code = raw?.status ?? raw?.statusCode ?? raw?.cause?.statusCode;
  const msg = typeof raw?.message === 'string' ? raw.message : 'Analysis service error.';
  const lower = msg.toLowerCase();

  if (code === 503) {
    return { status: 503, message: msg };
  }
  if (code === 403 || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return {
      status: 403,
      message: 'API key validation failed. Please verify GEMINI_API_KEY in Environment Variables.',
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
      message: 'The Gemini API rate limit was reached momentarily. Please wait ~30 seconds and retry.',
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

export function extractCitations(interaction: {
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

export function extractThoughtSummaries(interaction: {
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

export function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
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
}

export const FORENSIC_SCHEMA = {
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

export const DRILL_SCHEMA = {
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
      description: 'Exactly 4 distinct clue checkboxes. If isScam is true, 2 or 3 should have isActualRedFlag=true. If isScam is false, all 4 should have isActualRedFlag=false.',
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
