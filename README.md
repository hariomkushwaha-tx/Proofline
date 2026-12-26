# Proofline

**Verify before you click, pay, or reply.**

Proofline is a multimodal digital-threat forensics and safety-education web app built for **ForgeHacks December 2026**. It helps students, families, and professionals investigate suspicious SMS alerts, emails, WhatsApp forwards, job offers, invoices, URLs, and screenshots—turning manipulation tactics into plain-language proof, multilingual protection alerts, and interactive practice drills.

**Live Demo:** https://proofline-jade.vercel.app

---

## Hackathon Track Alignment

- **Cybersecurity** — Highlights exact manipulation tactics verbatim inside messages, dissects suspicious URLs without visiting them, extracts defanged indicators, and cross-checks brand/domain claims against live web sources.
- **Social Good** — Generates clear, shareable warnings in **6 languages** (English, Hindi, Hinglish, Spanish, French, Arabic) plus copy-ready safe replies and formal cybercrime report drafts.
- **Education** — Explains *why* every flagged phrase works psychologically and includes an interactive **Spot the Threat Drill** with fresh AI-generated scenarios and local streak tracking.
- **Open Innovation** — Combines multimodal screenshot inspection, structured forensic JSON synthesis, live search grounding, and zero-visit client-side URL anatomy in a single calm editorial workspace.

## Key Features

1. **Forensic Investigation Workbench**
   - Paste suspicious text or drag & drop a screenshot (PNG, JPEG, WebP, GIF).
   - Streams a two-stage server-side pipeline: **Live Web Verification** (Google Search grounding with clickable citations) followed by **Structured Forensic Synthesis**.
   - Interactive **Message X-Ray** links highlighted phrases bidirectionally with severity notes and learning takeaways.
2. **Actionable Response Kit**
   - Interactive immediate safety checklist.
   - Plain-language **Family Alert** ready to share on WhatsApp/SMS in the selected language.
   - Calm, non-committal **Safe Reply** script.
   - Formal **Official Report Draft** with `.txt` export and print-ready dossier layout.
3. **Zero-Visit URL Anatomy Inspector**
   - Breaks any link into protocol, decoy/userinfo prefix, subdomain, **actual owning domain**, path, and query parameters—entirely inside the browser without fetching the URL.
   - Flags homoglyph/punycode (`xn--`), raw IP hosts, unusual ports, brand names hidden in subdomains, and redirect query parameters.
4. **Spot the Threat Defense Drill**
   - Built-in realistic starter scenarios plus on-demand fresh scenarios across *Everyday*, *Workplace*, and *Advanced* difficulty levels.
   - Private progress tracking (`practiced`, `accuracy`, `streak`, `best streak`) saved in `localStorage`.
5. **Local Case Archive**
   - Searchable, verdict-filterable history of completed dossiers stored privately in the browser.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Typography:** Fraunces, Plus Jakarta Sans, IBM Plex Mono
- **Backend (Dual-target):**
  - Express full-stack server (`server.ts`) for local development and Node hosting
  - Vercel Serverless Functions (`api/health.ts`, `api/analyze.ts`, `api/drill/generate.ts`) with `vercel.json`
- **AI Integration:** Server-side `@google/genai` Interactions API with structured JSON schemas and Google Search grounding

## Security & Privacy Safeguards

- API keys (`GEMINI_API_KEY`) stay exclusively on the server and are never exposed to the browser.
- User-submitted URLs are dissected strictly as plain text and are never fetched by the server.
- External citation links are restricted to safe `http:` and `https:` schemes, and extracted indicators are rendered as non-clickable text.
- Inputs, image MIME types, and upload sizes are validated on the server before processing.
- Saved investigations and drill scores remain privately in your browser's `localStorage`.

## Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY inside .env
npm run dev
```

Open `http://localhost:3000`.

### Production Build & Lint

```bash
npm run lint
npm run build
```

## Deploying on Vercel

1. Import this repository on Vercel.
2. Add `GEMINI_API_KEY` under **Project Settings → Environment Variables**.
3. Deploy — `api/` functions and `vercel.json` handle serverless backend routes and SPA routing automatically.

## License

MIT License — see [LICENSE](./LICENSE).
