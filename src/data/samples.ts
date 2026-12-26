import type { DrillScenario, SampleCase } from '../types';

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'bank-kyc',
    title: 'Bank KYC Suspension',
    channel: 'sms',
    subtitle: 'Urgent SMS · Lookalike URL',
    content:
      'URGENT: Dear Customer, your Meridian Bank account will be suspended within 2 hours due to incomplete KYC verification. Update your PAN & OTP immediately at http://meridian-kyc-update.top/verify or contact support at +1-555-019-4821. Do not ignore this final warning.',
  },
  {
    id: 'fake-internship',
    title: 'Remote Internship Fee',
    channel: 'job_offer',
    subtitle: 'Offer Letter · Advance Deposit',
    content:
      'Congratulations! You have been selected for our Global Data Analyst Remote Internship ($48/hr, no interview required). Your MacBook Pro kit is reserved. To confirm onboarding before 5:00 PM today, please send a refundable $85 courier security deposit via gift card or UPI handle hr.onboarding.desk@okfakeaxis and reply on WhatsApp only.',
  },
  {
    id: 'cloud-invoice',
    title: 'Spoofed Renewal Invoice',
    channel: 'email',
    subtitle: 'Email · Authority Pressure',
    content:
      'From: billing@secure-clouddocs-alerts.example\nSubject: Overdue Annual Security License — Auto-Debit $649.00 Scheduled\n\nNotice: Invoice #INV-90842 for your Enterprise Backup Shield will auto-debit $649.00 from your saved card in 3 hours. If you did not authorize this renewal, cancel immediately by installing our remote support helper at https://helpdesk-refund-portal.xyz/cancel?ref=90842 and share the 6-digit confirmation code.',
  },
  {
    id: 'legit-receipt',
    title: 'Routine Order Dispatch',
    channel: 'email',
    subtitle: 'Email · Benign Comparison',
    content:
      'From: orders@northwindbooks.example\nSubject: Your order #48219 has shipped\n\nHi Maya, your paperback order left our warehouse today and is expected to arrive Thursday, Dec 31. You can track it anytime by opening your account directly on northwindbooks.example under Order History. No action or payment is required. Reply to this thread only if your shipping address changed.',
  },
];

export const STARTER_DRILLS: DrillScenario[] = [
  {
    id: 'starter-1',
    difficulty: 'everyday',
    channelLabel: 'SMS Alert',
    senderDisplay: '+44 7700 900412',
    body: 'Postal Hub: We could not deliver parcel #GB8291 because the street label is damaged. Confirm your address and pay the $1.45 redelivery fee within 12 hours or your package will be returned: https://parcel-rebook-confirm.example/pay',
    isScam: true,
    category: 'Parcel Redelivery Smishing',
    options: [
      { id: 's1-1', label: 'Sent from an unrelated mobile number instead of an official postal short code', isActualRedFlag: true },
      { id: 's1-2', label: 'Tiny upfront fee ($1.45) paired with a 12-hour deadline to push quick card entry', isActualRedFlag: true },
      { id: 's1-3', label: 'Mentions a tracking code number', isActualRedFlag: false },
      { id: 's1-4', label: 'Third-party link domain unrelated to any national postal carrier', isActualRedFlag: true },
    ],
    explanation:
      'Smishing campaigns use tiny fake fees ($1–$2) so victims hesitate less before typing their card details into a phishing page. Real postal carriers do not text from personal mobile numbers demanding immediate payment via lookalike domains.',
    takeaway: 'Never pay redelivery fees from a text link; open the carrier’s official app or website directly.',
  },
  {
    id: 'starter-2',
    difficulty: 'workplace',
    channelLabel: 'Internal Email',
    senderDisplay: 'IT Service Desk <security-updates@company-portal-auth.example>',
    subjectLine: 'Action Required: MFA Token Resync before Midnight',
    body: 'Hi team, as part of tonight’s SSO migration, everyone must re-verify their authenticator app before 11:59 PM. Please sign in with your corporate password and approve the two push prompts after visiting our temporary mirror portal: https://login.company-portal-auth.example/mfa. Keep this confidential until maintenance concludes.',
    isScam: true,
    category: 'MFA Fatigue & Credential Phishing',
    options: [
      { id: 's2-1', label: 'Requests approving multiple MFA push prompts on a temporary mirror domain', isActualRedFlag: true },
      { id: 's2-2', label: 'Instructs the recipient to keep the migration confidential', isActualRedFlag: true },
      { id: 's2-3', label: 'Uses the greeting "Hi team"', isActualRedFlag: false },
      { id: 's2-4', label: 'Sender domain adds extra words instead of using the real corporate domain', isActualRedFlag: true },
    ],
    explanation:
      'Legitimate IT departments never instruct staff to approve unexpected MFA prompts or enter passwords on secret "temporary mirror" domains. Secrecy discourages employees from checking with colleagues.',
    takeaway: 'When IT emails ask for passwords or push approvals, verify in a separate known internal channel.',
  },
  {
    id: 'starter-3',
    difficulty: 'everyday',
    channelLabel: 'Order Email',
    senderDisplay: 'Receipt Notice <receipts@citylibrary.example>',
    subjectLine: 'Hold ready for pickup at Central Branch',
    body: 'Hello Jordan, the book you reserved ("Designing Everyday Systems") is ready at the Central Branch hold shelf until January 3. Bring your library card or check the pickup desk hours inside your regular account on citylibrary.example. No fees are due. Have a great week!',
    isScam: false,
    category: 'Legitimate Service Notification',
    options: [
      { id: 's3-1', label: 'Creates artificial panic about account termination', isActualRedFlag: false },
      { id: 's3-2', label: 'Pressures the reader into paying via gift cards or instant transfer', isActualRedFlag: false },
      { id: 's3-3', label: 'Contains an embedded shortened link asking for a password', isActualRedFlag: false },
      { id: 's3-4', label: 'Demands immediate secrecy or callback to an unlisted mobile number', isActualRedFlag: false },
    ],
    explanation:
      'This is a legitimate informational notice. It asks for no payment, credentials, or urgent link clicks, refers to an item the recipient already requested, and points them to navigate directly to the known domain.',
    takeaway: 'Not every unexpected alert is a scam—check whether it asks for urgent money, credentials, or risky links.',
  },
  {
    id: 'starter-4',
    difficulty: 'advanced',
    channelLabel: 'Direct Message',
    senderDisplay: 'Elena Vance (Verified Partner?)',
    body: 'Hey, sorry to ping on WhatsApp—my work laptop is updating during the conference. Could you check if our vendor invoice wire for $18,400 went through? Actually they just sent a revised routing number due to an audit freeze. I can email the PDF from my personal address right now; please process it before the 4 PM cutoff so we do not lose the keynote slot.',
    isScam: true,
    category: 'Business Email Compromise (BEC)',
    options: [
      { id: 's4-1', label: 'Moves a high-value financial approval off official channels onto personal messaging/email', isActualRedFlag: true },
      { id: 's4-2', label: 'Last-minute bank routing change justified by an "audit freeze"', isActualRedFlag: true },
      { id: 's4-3', label: 'Mentions attending a conference', isActualRedFlag: false },
      { id: 's4-4', label: '4 PM cutoff pressure designed to bypass dual-approval verification', isActualRedFlag: true },
    ],
    explanation:
      'Vendor payment redirection relies on social context rather than malicious links. Switching to WhatsApp plus personal email removes domain authentication checks, while the urgent deadline rushes finance staff past callback verification.',
    takeaway: 'Always verify bank routing changes by calling a previously saved phone number—never the one in the new request.',
  },
];

export const SAMPLE_SUSPICIOUS_URLS = [
  'https://paypal.com.account-verify-security.top/login?redirect=https://evil-mirror.example/steal',
  'https://secure-update@198.51.100.42:8443/kyc/otp?user=verify',
  'https://xn--pple-43d.com/support/billing-check',
  'https://www.wikipedia.org/wiki/Phishing',
];
