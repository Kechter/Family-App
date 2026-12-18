import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cloud,
  CloudOff,
  Code2,
  ExternalLink,
  FileCheck2,
  FileUp,
  GraduationCap,
  Menu,
  Play,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  classifyDocumentGroup,
  DECK_GROUP_LABELS,
  STARTER_DECKS,
  type DeckGroupId,
} from '../data/starterDecks';
import { isCardDue } from '../lib/fsrsEngine';
import type { AppTab } from '../types/models';

export interface AppShellProps {
  children: React.ReactNode;
  onBackToFamily?: () => void;
  standalone?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  onBackToFamily,
  standalone = false,
}) => {
  const {
    state,
    activeTab,
    setActiveTab,
    activeDocument,
    setActiveDocumentId,
    createDocument,
    deleteDocument,
    installStarterDeck,
    activeStudyConfig,
    startStudy,
    authUser,
    syncStatus,
  } = useApp();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const isDark = state.settings.theme === 'dark';

  // Fullscreen distraction-free mode while inside an active study session
  if (activeTab === 'study' && activeStudyConfig) {
    return (
      <div className={`flashnotes-themed ${isDark ? 'dark' : ''} h-full`}>
        <div className="h-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
          {children}
        </div>
      </div>
    );
  }

  // Keep badge focused on the active document (avoids 600+ trivia cards drowning out exam decks)
  const activeDocDue = activeDocument
    ? state.cards.filter(
        (c) => c.documentId === activeDocument.id && !c.suspended && isCardDue(c),
      ).length
    : state.cards.filter((c) => !c.suspended && isCardDue(c)).length;

  const groupedDocuments: Array<{ group: DeckGroupId; docs: typeof state.documents }> = (
    ['uni', 'career', 'general'] as DeckGroupId[]
  )
    .map((group) => ({
      group,
      docs: state.documents.filter((doc) => classifyDocumentGroup(doc.title) === group),
    }))
    .filter((entry) => entry.docs.length > 0);

  const missingStarterDecks = STARTER_DECKS.filter(
    (def) =>
      !state.documents.some((d) =>
        d.title.toLowerCase().includes(def.matchKeyword),
      ),
  );

  const handleNewDoc = () => {
    const title = window.prompt('Name des neuen Fachs / Dokuments:');
    if (title && title.trim()) {
      createDocument(title.trim());
      setMobileDrawerOpen(false);
    }
  };

  const handleQuickStudy = () => {
    if (activeDocument) {
      const docCards = state.cards.filter(
        (c) => c.documentId === activeDocument.id && !c.suspended,
      );
      if (docCards.length > 0) {
        const docDue = docCards.filter((c) => isCardDue(c)).length;
        startStudy({
          documentId: activeDocument.id,
          scopeNodeId: null,
          mode: docDue > 0 ? 'due_ordered' : 'all_ordered',
          updateFsrs: true,
          capToExamDate: true,
          excludeSuspended: true,
        });
        return;
      }
    }
    setActiveTab('study');
  };

  const navItems: Array<{
    tab: AppTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      tab: 'notes',
      label: 'Notizen',
      shortLabel: 'Notizen',
      icon: <BookOpen className="h-5 w-5" />,
    },
    {
      tab: 'study',
      label: 'Lernen',
      shortLabel: 'Lernen',
      icon: <GraduationCap className="h-5 w-5" />,
      badge: activeDocDue > 0 ? activeDocDue : undefined,
    },
    {
      tab: 'coding',
      label: 'Coding',
      shortLabel: 'Coding',
      icon: <Code2 className="h-5 w-5" />,
    },
    {
      tab: 'exam',
      label: 'Klausur',
      shortLabel: 'Klausur',
      icon: <FileCheck2 className="h-5 w-5" />,
    },
    {
      tab: 'import',
      label: 'Import',
      shortLabel: 'Import',
      icon: <FileUp className="h-5 w-5" />,
    },
    {
      tab: 'settings',
      label: 'Sync & Setup',
      shortLabel: 'Sync',
      icon: <Settings className="h-5 w-5" />,
    },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-sm font-bold text-white shadow-sm">
            FN
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              FlashNotes
            </div>
            <div className="text-[11px] text-slate-500">
              RemNote-Workflow · Unbegrenzt
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          aria-label="Menü schließen"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {onBackToFamily && (
        <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <button
            type="button"
            onClick={onBackToFamily}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Zurück zur Family-App
          </button>
        </div>
      )}

      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Fächer & Decks
        </span>
        <button
          type="button"
          onClick={handleNewDoc}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Neu
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-2.5 pb-3">
        {groupedDocuments.map(({ group, docs }) => (
          <div key={group} className="space-y-1">
            <div className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {DECK_GROUP_LABELS[group]}
            </div>
            {docs.map((doc) => {
              const docCards = state.cards.filter((c) => c.documentId === doc.id);
              const dueCount = docCards.filter((c) => !c.suspended && isCardDue(c)).length;
              const isActive = activeDocument?.id === doc.id;

              return (
                <div
                  key={doc.id}
                  className={`group flex items-center justify-between rounded-xl px-2.5 py-2 transition ${
                    isActive
                      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDocumentId(doc.id);
                      setActiveTab('notes');
                      setMobileDrawerOpen(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="text-base leading-none">{doc.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{doc.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {docCards.length} Karten
                        {dueCount > 0 ? ` · ${dueCount} fällig` : ''}
                      </div>
                    </div>
                  </button>

                  {state.documents.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(`Fach „${doc.title}“ wirklich löschen?`)
                        ) {
                          deleteDocument(doc.id);
                        }
                      }}
                      className="rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-rose-500/10 hover:text-rose-500 group-hover:opacity-100"
                      title="Fach löschen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}

        {missingStarterDecks.length > 0 && (
          <div className="space-y-1 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Weitere Lern-Decks (1-Klick)
            </div>
            {missingStarterDecks.map((def) => (
              <button
                key={def.id}
                type="button"
                onClick={() => {
                  installStarterDeck(def.id);
                  setActiveTab('study');
                  setMobileDrawerOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-200 px-2.5 py-1.5 text-left text-xs text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700 dark:border-slate-800 dark:text-slate-400 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
              >
                <span className="text-sm leading-none">{def.icon}</span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  + {def.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop Nav & Sync status */}
      <div className="border-t border-slate-200 p-2.5 dark:border-slate-800">
        <div className="mb-2 hidden space-y-1 lg:block">
          {navItems.map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => setActiveTab(item.tab)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
                activeTab === item.tab
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    activeTab === item.tab
                      ? 'bg-white/20 text-white'
                      : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setMobileDrawerOpen(false);
            }}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-400"
          >
            {authUser ? (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span className="truncate">
              {authUser
                ? syncStatus === 'synced'
                  ? 'Cloud synchronisiert'
                  : syncStatus === 'syncing'
                    ? 'Synchronisiere...'
                    : 'Cloud aktiv'
                : 'Lokal gespeichert'}
            </span>
          </button>

          {!standalone && (
            <a
              href="./flashnotes.html"
              target="_blank"
              rel="noopener noreferrer"
              title="Als eigene App / Vollbild öffnen"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className={`flashnotes-themed ${isDark ? 'dark' : ''} h-full`}>
      <div className="flex h-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {/* Desktop Sidebar */}
        <aside className="hidden h-full w-72 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60 lg:flex">
          {SidebarContent}
        </aside>

        {/* Mobile Drawer Overlay */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="relative z-10 h-full w-72 max-w-[82vw] bg-white shadow-2xl dark:bg-slate-900">
              {SidebarContent}
            </aside>
          </div>
        )}

        {/* Main Column */}
        <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
          {/* Compact Mobile Top Bar */}
          <header className="pt-safe shrink-0 flex items-center justify-between gap-1.5 border-b border-slate-200 bg-white/95 px-2.5 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95 lg:hidden">
            <div className="flex min-w-0 items-center gap-1">
              {onBackToFamily && (
                <button
                  type="button"
                  onClick={onBackToFamily}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  aria-label="Zurück zur Family-App"
                  title="Zurück zur Family-App"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Family</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="inline-flex min-w-0 items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Menu className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {activeDocument
                    ? `${activeDocument.icon} ${activeDocument.title}`
                    : 'FlashNotes'}
                </span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {!standalone && (
                <a
                  href="./flashnotes.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Als eigene App öffnen (PWA)"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  App
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}

              <button
                type="button"
                onClick={handleQuickStudy}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm active:scale-95"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{activeDocDue > 0 ? activeDocDue : 'Start'}</span>
              </button>
            </div>
          </header>

          {/* Scrollable Body (StudyLauncher manages its own inner scroll + pinned CTA) */}
          <main
            className={
              activeTab === 'study'
                ? 'min-h-0 flex-1 overflow-hidden'
                : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'
            }
          >
            {activeTab === 'study' ? (
              children
            ) : (
              <div className="mx-auto w-full max-w-5xl px-2.5 py-2.5 sm:px-6 sm:py-6">
                {children}
              </div>
            )}
          </main>

          {/* Mobile Bottom Navigation (always pinned inside fixed viewport) */}
          <nav className="pb-safe shrink-0 grid grid-cols-6 border-t border-slate-200 bg-white/95 px-1 pt-1 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95 lg:hidden">
            {navItems.map((item) => {
              const active = activeTab === item.tab;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[10px] font-semibold leading-tight transition ${
                    active
                      ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <div className="relative">
                    {item.icon}
                    {item.badge !== undefined && (
                      <span className="absolute -right-2.5 -top-1 rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold leading-4 text-white">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </div>
                  <span className="max-w-full truncate">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
};
