export type VerdictLevel =
  | 'likely_scam'
  | 'suspicious'
  | 'needs_verification'
  | 'appears_legitimate';

export type SupportedLanguage =
  | 'English'
  | 'Hindi'
  | 'Hinglish'
  | 'Spanish'
  | 'French'
  | 'Arabic';

export type ThreatChannel =
  | 'sms'
  | 'email'
  | 'whatsapp'
  | 'job_offer'
  | 'invoice'
  | 'screenshot'
  | 'url';

export interface RedFlag {
  id: string;
  quote: string;
  tactic: string;
  severity: 'high' | 'medium' | 'low';
  explanation: string;
  lesson: string;
}

export interface TechnicalIndicator {
  type: 'url' | 'domain' | 'phone' | 'email' | 'payment_handle' | 'requested_action';
  value: string;
  note: string;
  risk: 'high' | 'medium' | 'low';
}

export interface GroundedSource {
  url: string;
  title: string;
}

export interface VerificationNote {
  claim: string;
  finding: string;
  status: 'contradicted' | 'unverified' | 'corroborated';
}

export interface ForensicDossier {
  id: string;
  createdAt: string;
  language: SupportedLanguage;
  channel: ThreatChannel;
  originalText: string;
  extractedImageText?: string;
  hasImage: boolean;
  title: string;
  verdict: VerdictLevel;
  verdictLabel: string;
  threatCategory: string;
  summary: string;
  senderImpersonated?: string;
  redFlags: RedFlag[];
  indicators: TechnicalIndicator[];
  verificationNotes: VerificationNote[];
  groundedSources: GroundedSource[];
  groundingSummary: string;
  safetyChecklist: string[];
  safeReplyScript: string;
  familyAlertMessage: string;
  incidentReportDraft: string;
  keyLesson: string;
  reasoningSteps: string[];
}

export interface DrillOption {
  id: string;
  label: string;
  isActualRedFlag: boolean;
}

export interface DrillScenario {
  id: string;
  difficulty: 'everyday' | 'workplace' | 'advanced';
  channelLabel: string;
  senderDisplay: string;
  subjectLine?: string;
  body: string;
  isScam: boolean;
  category: string;
  options: DrillOption[];
  explanation: string;
  takeaway: string;
}

export interface SampleCase {
  id: string;
  title: string;
  channel: ThreatChannel;
  subtitle: string;
  content: string;
}

export interface UrlAnatomyResult {
  raw: string;
  valid: boolean;
  error?: string;
  scheme: string;
  userinfo?: string;
  hostname: string;
  subdomain?: string;
  registeredDomain: string;
  tld: string;
  port?: string;
  pathname: string;
  searchParams: Array<{ key: string; value: string; suspicious: boolean; reason?: string }>;
  hash?: string;
  findings: Array<{ severity: 'high' | 'medium' | 'low' | 'info'; title: string; detail: string }>;
  overallRisk: 'high' | 'medium' | 'low';
}
