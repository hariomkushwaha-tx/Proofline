import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { SAMPLE_SUSPICIOUS_URLS } from '../data/samples';
import { inspectUrlSafely } from '../utils/urlAnatomy';

interface UrlAnatomyViewProps {
  initialUrl?: string;
  onEscalateToInvestigation: (url: string) => void;
}

export default function UrlAnatomyView({
  initialUrl = '',
  onEscalateToInvestigation,
}: UrlAnatomyViewProps) {
  const [input, setInput] = useState(
    initialUrl || SAMPLE_SUSPICIOUS_URLS[0]
  );

  useEffect(() => {
    if (initialUrl) {
      setInput(initialUrl);
    }
  }, [initialUrl]);

  const result = inspectUrlSafely(input);

  return (
    <div className="space-y-8 animate-settle">
      <div className="max-w-3xl space-y-2">
        <p className="text-xs font-medium text-slate-500 tracking-wide">
          Zero-Visit Structural Dissector
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900">
          URL Anatomy Inspector
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Paste any suspicious link to expose its true owning domain, lookalike subdomains, hidden redirects, and punycode tricks. Analysis runs entirely in your browser without connecting to the link.
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-2">
          <label htmlFor="url-inspector-input" className="text-xs font-semibold text-slate-700">
            Link to inspect safely
          </label>
          <input
            id="url-inspector-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="https://example.com/path"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 focus:bg-white px-4 py-3 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
          <span>Try examples:</span>
          {SAMPLE_SUSPICIOUS_URLS.map((url, idx) => (
            <button
              key={url}
              type="button"
              onClick={() => setInput(url)}
              className="text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
            >
              Example {idx + 1}
            </button>
          ))}
        </div>
      </section>

      {!result.valid ? (
        <div className="p-6 bg-white border border-slate-200 rounded-lg text-sm text-slate-600">
          {result.error}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Anatomical Diagram */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {result.overallRisk === 'high' ? (
                  <>
                    <ShieldAlert className="w-5 h-5 text-red-700" />
                    <span className="text-red-800">High structural risk</span>
                  </>
                ) : result.overallRisk === 'medium' ? (
                  <>
                    <AlertTriangle className="w-5 h-5 text-amber-700" />
                    <span className="text-amber-800">Caution advised</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5 text-emerald-700" />
                    <span className="text-emerald-800">Clean structural layout</span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => onEscalateToInvestigation(input)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Run Full Web Check
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs text-slate-500">Protocol</p>
                <p className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {result.scheme}://
                </p>
                <p className="text-xs text-slate-600">
                  {result.scheme === 'https'
                    ? 'Encrypted transport'
                    : result.scheme === 'http'
                      ? 'Unencrypted transport'
                      : 'Non-standard scheme'}
                </p>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs text-slate-500">Decoy / Subdomain</p>
                <p className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {result.userinfo
                    ? `${result.userinfo}@`
                    : result.subdomain || 'None'}
                </p>
                <p className="text-xs text-slate-600">
                  {result.userinfo
                    ? 'Ignored login prefix before @'
                    : result.subdomain
                      ? 'Prefix controlled by the real owner'
                      : 'No extra subdomain layer'}
                </p>
              </div>

              <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 space-y-1">
                <p className="text-xs font-medium text-blue-800">
                  Actual Owning Domain
                </p>
                <p className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {result.registeredDomain}
                </p>
                <p className="text-xs text-blue-900">
                  TLD: {result.tld}
                  {result.port ? ` · Port ${result.port}` : ''}
                </p>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs text-slate-500">Page Path</p>
                <p className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {result.pathname}
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  {result.searchParams.length} query param
                  {result.searchParams.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            {result.searchParams.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <h3 className="font-sans text-xs font-semibold text-slate-600">
                  Query Parameters
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4 font-medium">Key</th>
                        <th className="py-2 pr-4 font-medium">Value</th>
                        <th className="py-2 font-medium">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.searchParams.map((param, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-4 font-mono text-slate-900 whitespace-nowrap">
                            {param.key}
                          </td>
                          <td className="py-2 pr-4 font-mono text-slate-700 break-all">
                            {param.value}
                          </td>
                          <td
                            className={`py-2 whitespace-nowrap ${
                              param.suspicious ? 'text-amber-700 font-medium' : 'text-slate-500'
                            }`}
                          >
                            {param.reason || 'Standard parameter'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Diagnostic Findings */}
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Structural Findings
            </h2>
            <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl">
              {result.findings.map((finding, idx) => (
                <div key={idx} className="p-5 flex items-start gap-3">
                  {finding.severity === 'high' ? (
                    <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  ) : finding.severity === 'medium' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {finding.title}
                    </p>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {finding.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
