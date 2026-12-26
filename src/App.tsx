import { useState } from 'react';
import ArchiveView from './components/ArchiveView';
import DossierView from './components/DossierView';
import DrillView from './components/DrillView';
import Header, { type ActiveTab } from './components/Header';
import InvestigateView from './components/InvestigateView';
import UrlAnatomyView from './components/UrlAnatomyView';
import type { ForensicDossier, ThreatChannel } from './types';
import {
  clearArchive,
  loadArchive,
  removeDossierFromArchive,
  saveDossierToArchive,
} from './utils/storage';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('investigate');
  const [archive, setArchive] = useState<ForensicDossier[]>(() => loadArchive());
  const [activeDossier, setActiveDossier] = useState<ForensicDossier | null>(null);
  const [inspectUrlSeed, setInspectUrlSeed] = useState<string>('');
  const [workbenchSeedText, setWorkbenchSeedText] = useState<string>('');
  const [workbenchSeedChannel, setWorkbenchSeedChannel] = useState<ThreatChannel>('sms');
  const [workbenchKey, setWorkbenchKey] = useState(0);

  const handleDossierReady = (dossier: ForensicDossier) => {
    const updated = saveDossierToArchive(dossier);
    setArchive(updated);
    setActiveDossier(dossier);
    setActiveTab('investigate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNewAnalysis = () => {
    setActiveDossier(null);
    setWorkbenchSeedText('');
    setWorkbenchSeedChannel('sms');
    setWorkbenchKey((k) => k + 1);
    setActiveTab('investigate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab !== 'investigate') {
      setActiveDossier(null);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInspectUrl = (url: string) => {
    setInspectUrlSeed(url);
    setActiveDossier(null);
    setActiveTab('url');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEscalateUrl = (url: string) => {
    setWorkbenchSeedText(`Please investigate this link for safety and legitimacy:\n${url}`);
    setWorkbenchSeedChannel('url');
    setWorkbenchKey((k) => k + 1);
    setActiveDossier(null);
    setActiveTab('investigate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenArchivedDossier = (dossier: ForensicDossier) => {
    setActiveDossier(dossier);
    setActiveTab('investigate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteArchived = (id: string) => {
    setArchive(removeDossierFromArchive(id));
  };

  const handleClearArchive = () => {
    clearArchive();
    setArchive([]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onNewAnalysis={handleNewAnalysis}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
        {activeTab === 'investigate' &&
          (activeDossier ? (
            <DossierView
              dossier={activeDossier}
              onBack={() => setActiveDossier(null)}
              onInspectUrl={handleInspectUrl}
            />
          ) : (
            <InvestigateView
              key={workbenchKey}
              onDossierReady={handleDossierReady}
              recentCount={archive.length}
              onOpenArchive={() => handleSelectTab('archive')}
              initialText={workbenchSeedText}
              initialChannel={workbenchSeedChannel}
            />
          ))}

        {activeTab === 'url' && (
          <UrlAnatomyView
            initialUrl={inspectUrlSeed}
            onEscalateToInvestigation={handleEscalateUrl}
          />
        )}

        {activeTab === 'drill' && <DrillView />}

        {activeTab === 'archive' && (
          <ArchiveView
            items={archive}
            onOpenDossier={handleOpenArchivedDossier}
            onDelete={handleDeleteArchived}
            onClearAll={handleClearArchive}
            onStartNew={handleNewAnalysis}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display font-semibold text-slate-800 text-sm">
              Proofline
            </span>
            <span aria-hidden="true">·</span>
            <span>Verify before you click, pay, or reply</span>
          </div>
          <p>
            Independent guidance only; always confirm financial or legal notices directly with the official organization.
          </p>
        </div>
      </footer>
    </div>
  );
}
