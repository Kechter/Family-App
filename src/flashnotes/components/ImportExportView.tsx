import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  FolderPlus,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DECK_GROUP_LABELS, STARTER_DECKS } from '../data/starterDecks';
import {
  exportDocumentToRemNoteMarkdown,
  groupNodesByParent,
  parseNodeCards,
  parseRemNoteMarkdown,
} from '../lib/remnoteParser';
import type { OutlineNode } from '../types/models';

export const ImportExportView: React.FC = () => {
  const {
    state,
    activeDocument,
    importMarkdownAsNewDoc,
    mergeMarkdownIntoDoc,
    installStarterDeck,
    importJsonBackup,
    setActiveTab,
    setActiveDocumentId,
  } = useApp();

  const [markdownInput, setMarkdownInput] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [importMode, setImportMode] = useState<'new' | 'merge'>('new');
  const [mergeTargetId, setMergeTargetId] = useState<string>(
    activeDocument?.id ?? state.documents[0]?.id ?? '',
  );
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const preview = useMemo(() => {
    if (!markdownInput.trim()) return null;
    const parsed = parseRemNoteMarkdown(
      markdownInput,
      customTitle.trim() || 'Importiertes Fach',
    );
    const fakeNodes: OutlineNode[] = parsed.nodes.map((n) => ({
      id: n.tempId,
      documentId: 'preview',
      parentId: n.parentTempId,
      sortOrder: n.sortOrder,
      content: n.content,
      isCollapsed: false,
      createdAt: '',
      updatedAt: '',
    }));
    const byParent = groupNodesByParent(fakeNodes);
    let cardCount = 0;
    const chapters = fakeNodes.filter((n) => n.parentId === null).length;
    for (const node of fakeNodes) {
      cardCount += parseNodeCards(node, byParent.get(node.id) ?? [], byParent).length;
    }
    return {
      title: parsed.title,
      nodeCount: fakeNodes.length,
      chapterCount: chapters,
      cardCount,
    };
  }, [markdownInput, customTitle]);

  const handleMdFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMarkdownInput(text);
    if (!customTitle.trim()) {
      setCustomTitle(file.name.replace(/\.(md|markdown|txt)$/i, ''));
    }
    setFeedback(null);
    e.target.value = '';
  };

  const handleImportSubmit = () => {
    if (!markdownInput.trim()) {
      setFeedback({
        type: 'error',
        text: 'Bitte erst Markdown einfügen oder eine .md-Datei hochladen.',
      });
      return;
    }
    try {
      if (importMode === 'new') {
        const doc = importMarkdownAsNewDoc(
          markdownInput,
          customTitle.trim() || undefined,
        );
        setFeedback({
          type: 'success',
          text: `Fach „${doc.title}“ mit ${preview?.cardCount ?? 0} Karten importiert!`,
        });
        setMarkdownInput('');
        setCustomTitle('');
        setActiveTab('notes');
      } else {
        const targetId = mergeTargetId || activeDocument?.id;
        if (!targetId) {
          setFeedback({
            type: 'error',
            text: 'Kein Zieldokument zum Aktualisieren vorhanden.',
          });
          return;
        }
        const res = mergeMarkdownIntoDoc(targetId, markdownInput);
        setActiveDocumentId(targetId);
        setFeedback({
          type: 'success',
          text: `Aktualisiert: ${res.matchedCount} bestehende Zeilen beibehalten (FSRS-Fortschritt gerettet!), ${res.addedCount} neue Zeilen ergänzt.`,
        });
        setMarkdownInput('');
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Import fehlgeschlagen.',
      });
    }
  };

  const handleExportMd = (docId: string) => {
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc) return;
    const docNodes = state.nodes.filter((n) => n.documentId === docId);
    const md = exportDocumentToRemNoteMarkdown(doc, docNodes, true);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '_')}_RemNote.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportNotebookLm = (docId: string) => {
    const doc = state.documents.find((d) => d.id === docId);
    if (!doc) return;
    const rawMd = exportDocumentToRemNoteMarkdown(doc, state.nodes);
    const cleaned = rawMd
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed.includes('>>')) {
          const [q, a] = trimmed.replace(/^-\s*/, '').split('>>');
          return `Frage: ${q.trim()}\nAntwort: ${(a ?? '').trim()}\n`;
        }
        return line;
      })
      .join('\n');
    const blob = new Blob([cleaned], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '_')}_NotebookLM.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flashnotes_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importJsonBackup(text);
      setFeedback({
        type: 'success',
        text: 'Vollständiges JSON-Backup erfolgreich wiederhergestellt.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ungültige JSON-Datei.',
      });
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-24">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          RemNote Import & Export
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Importiere RemNote-Markdown-Dateien (<code className="rounded bg-slate-200 px-1 dark:bg-slate-800">&gt;&gt;</code>,{' '}
          <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">&lt;&gt;</code>,{' '}
          <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">{'{{Cloze}}'}</code>,{' '}
          <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">&gt;&gt;&gt;</code>) oder aktualisiere ein bestehendes Fach, ohne Lernfortschritt zu verlieren.
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Markdown Import Box */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <FileUp className="h-4 w-4 text-indigo-500" />
            Markdown importieren
          </h2>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-300">
            <Upload className="h-3.5 w-3.5" />
            .md Datei wählen
            <input
              type="file"
              accept=".md,.markdown,.txt"
              className="hidden"
              onChange={handleMdFileUpload}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setImportMode('new')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              importMode === 'new'
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <FolderPlus className="h-4 w-4" />
            Neues Fach erstellen
          </button>
          <button
            type="button"
            onClick={() => setImportMode('merge')}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              importMode === 'merge'
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <RefreshCw className="h-4 w-4" />
            Bestehendes updaten
          </button>
        </div>

        {importMode === 'new' ? (
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Fach-Titel (optional — wird sonst aus Markdown erkannt)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        ) : (
          <select
            value={mergeTargetId}
            onChange={(e) => setMergeTargetId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {state.documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.icon} {doc.title}
              </option>
            ))}
          </select>
        )}

        <textarea
          rows={8}
          value={markdownInput}
          onChange={(e) => setMarkdownInput(e.target.value)}
          placeholder={`- Kapitel 1\n  - Frage >> Antwort\n  - Begriff <> Definition\n  - Ein {{Lückentext}} Beispiel`}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        {preview && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              Vorschau:
            </span>
            <span>Titel: {preview.title}</span>
            <span>• {preview.chapterCount} Kapitel</span>
            <span>• {preview.nodeCount} Zeilen</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              • {preview.cardCount} Karteikarten erkannt
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleImportSubmit}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 active:scale-[0.99]"
          >
            <FileText className="h-4 w-4" />
            {importMode === 'new' ? 'Jetzt importieren' : 'Fach aktualisieren'}
          </button>
        </div>
      </section>

      {/* Starter Decks Catalog */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <RotateCcw className="h-4 w-4 text-indigo-500" />
              Integrierte Lern-Decks (1-Klick laden / updaten)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Dein FSRS-Lernfortschritt bleibt beim Aktualisieren bestehender Decks erhalten.
            </p>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {STARTER_DECKS.map((def) => {
            const existing = state.documents.find((d) =>
              d.title.toLowerCase().includes(def.matchKeyword),
            );
            const existingCount = existing
              ? state.cards.filter((c) => c.documentId === existing.id).length
              : 0;
            return (
              <div
                key={def.id}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
                      <span>{def.icon}</span>
                      <span>{def.title}</span>
                    </div>
                    <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {DECK_GROUP_LABELS[def.group]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {def.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-medium text-slate-500">
                    {existing ? `Geladen (${existingCount} Karten)` : 'Noch nicht geladen'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const doc = installStarterDeck(def.id);
                      setFeedback({
                        type: 'success',
                        text: `Deck „${doc.title}“ ${existing ? 'aktualisiert' : 'geladen'}.`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {existing ? 'Updaten' : 'Laden'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Export Section */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
          <Download className="h-4 w-4 text-sky-500" />
          Fächer exportieren & Backup
        </h2>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {state.documents.map((doc) => {
            const count = state.cards.filter((c) => c.documentId === doc.id).length;
            return (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {doc.icon} {doc.title}
                  </div>
                  <div className="text-xs text-slate-500">{count} Karten</div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportNotebookLm(doc.id)}
                    title="Als saubere Text-Quelle für Google NotebookLM Audio-Overviews exportieren"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300"
                  >
                    <Download className="h-3.5 w-3.5" />
                    NotebookLM
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportMd(doc.id)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .md
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Komplett-Backup (.json)
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            <Upload className="h-4 w-4" />
            Backup einspielen (.json)
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleRestoreJson}
            />
          </label>
        </div>
      </section>
    </div>
  );
};
