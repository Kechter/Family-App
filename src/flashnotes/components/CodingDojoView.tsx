import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Code2,
  Eye,
  Flame,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  Wand2,
  Zap,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useApp } from '../context/AppContext';
import {
  CODING_SKILLS,
  type CodingChallenge,
  type CodingDifficulty,
  type CodingLanguage,
  type CodingSkillId,
} from '../data/codingChallenges';
import {
  getAllChallenges,
  getSkillMasteryPct,
  getTopWeaknesses,
  isChallengeDue,
  loadDojoState,
  mergeDojoStates,
  pickNextRecommendedChallenge,
  pullCodingDojoFromCloud,
  pushCodingDojoToCloud,
  recordCodingAttempt,
  saveDojoState,
  type CodingDojoState,
  type CodingReviewResult,
} from '../lib/codingDojoStore';
import { createId } from '../lib/id';
import { isSpeechSupported, speakText, stopSpeech } from '../lib/speech';

const LANG_LABELS: Record<CodingLanguage, string> = {
  typescript: 'TypeScript',
  python: 'Python',
  csharp: 'C# (.NET)',
};

const SKILL_IDS = new Set<CodingSkillId>([
  'arrays',
  'hashmap',
  'strings_stack',
  'two_pointers',
  'async',
  'debugging',
]);

export const CodingDojoView: React.FC = () => {
  const { authUser } = useApp();
  const [dojo, setDojo] = useState<CodingDojoState>(() => loadDojoState());
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [expandedSkillId, setExpandedSkillId] = useState<CodingSkillId | null>('arrays');
  const [cloudSyncState, setCloudSyncState] = useState<'local' | 'syncing' | 'synced' | 'error'>(
    authUser ? 'syncing' : 'local',
  );
  const skipNextPushRef = useRef(false);
  const syncedUserRef = useRef<string | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const speechSupported = useMemo(() => isSpeechSupported(), []);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Editor state
  const [code, setCode] = useState<string>('');
  const [hintsShown, setHintsShown] = useState<number>(0);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [reviewLoading, setReviewLoading] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewResult, setReviewResult] = useState<CodingReviewResult | null>(null);

  // Inline Tutor Q&A state (no-spoiler syntax helper)
  const [tutorQuestion, setTutorQuestion] = useState<string>('');
  const [tutorLoading, setTutorLoading] = useState<boolean>(false);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [tutorReply, setTutorReply] = useState<{
    question: string;
    answer: string;
    neutralExample: string;
  } | null>(null);

  // AI Challenge Generator state
  const [genDifficulty, setGenDifficulty] = useState<CodingDifficulty>('easy');
  const [genFocus, setGenFocus] = useState<string>('auto');
  const [genLoading, setGenLoading] = useState<boolean>(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    saveDojoState(dojo);
  }, [dojo]);

  useEffect(() => () => stopSpeech(), []);

  // Cloud Sync: pull & merge on auth
  useEffect(() => {
    if (!authUser) {
      syncedUserRef.current = null;
      setCloudSyncState('local');
      return;
    }
    if (syncedUserRef.current === authUser.id) return;
    syncedUserRef.current = authUser.id;
    let cancelled = false;
    setCloudSyncState('syncing');

    pullCodingDojoFromCloud(authUser.id)
      .then((remote) => {
        if (cancelled) return;
        if (remote) {
          skipNextPushRef.current = true;
          setDojo((local) => mergeDojoStates(local, remote));
        } else {
          void pushCodingDojoToCloud(authUser.id, loadDojoState()).catch(() => {});
        }
        setCloudSyncState('synced');
      })
      .catch(() => {
        if (!cancelled) setCloudSyncState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [authUser]);

  // Cloud Sync: debounced push on dojo changes
  useEffect(() => {
    if (!authUser || syncedUserRef.current !== authUser.id) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setCloudSyncState('syncing');
      pushCodingDojoToCloud(authUser.id, dojo)
        .then(() => setCloudSyncState('synced'))
        .catch(() => setCloudSyncState('error'));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [dojo, authUser]);

  const insertSnippetAtCursor = (snippet: string) => {
    const el = editorRef.current;
    if (!el) {
      setCode((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? code.length;
    const end = el.selectionEnd ?? code.length;
    const next = `${code.slice(0, start)}${snippet}${code.slice(end)}`;
    setCode(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos =
        snippet === '{}' || snippet === '()' || snippet === '[]'
          ? start + 1
          : start + snippet.length;
      el.selectionStart = el.selectionEnd = cursorPos;
    });
  };

  const allChallenges = useMemo(() => getAllChallenges(dojo), [dojo]);
  const activeChallenge = useMemo(
    () => allChallenges.find((c) => c.id === activeChallengeId) ?? null,
    [allChallenges, activeChallengeId],
  );

  const recommended = useMemo(() => pickNextRecommendedChallenge(dojo), [dojo]);
  const topWeaknesses = useMemo(() => getTopWeaknesses(dojo, 6), [dojo]);

  const totalDueCount = useMemo(
    () => allChallenges.filter((c) => isChallengeDue(dojo.progress[c.id])).length,
    [allChallenges, dojo.progress],
  );

  const totalMasteredCount = useMemo(
    () =>
      allChallenges.filter((c) => (dojo.progress[c.id]?.bestScore ?? 0) >= 75)
        .length,
    [allChallenges, dojo.progress],
  );

  const openChallenge = (challenge: CodingChallenge, lang = dojo.language) => {
    const savedCode = dojo.progress[challenge.id]?.lastCodeByLang?.[lang];
    setActiveChallengeId(challenge.id);
    setCode(savedCode || challenge.starterCode[lang]);
    setHintsShown(0);
    setShowSolution(false);
    setReviewError(null);
    setReviewResult(null);
    setTutorQuestion('');
    setTutorError(null);
    setTutorReply(null);
  };

  const handleLanguageChange = (nextLang: CodingLanguage) => {
    setDojo((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      language: nextLang,
    }));
    if (activeChallenge) {
      const savedCode = dojo.progress[activeChallenge.id]?.lastCodeByLang?.[nextLang];
      setCode(savedCode || activeChallenge.starterCode[nextLang]);
      setReviewResult(null);
      setReviewError(null);
    }
  };

  const handleAskTutor = async (overrideQuestion?: string) => {
    if (!activeChallenge || tutorLoading) return;
    const q = (overrideQuestion ?? tutorQuestion).trim();
    if (!q) return;

    const client = getSupabaseClient();
    if (!client) {
      setTutorError('Supabase ist nicht verbunden – bitte zuerst anmelden.');
      return;
    }

    setTutorLoading(true);
    setTutorError(null);
    if (overrideQuestion) setTutorQuestion(overrideQuestion);
    try {
      const { data, error: fnErr } = await client.functions.invoke('exam-grader', {
        body: {
          mode: 'coding_tutor',
          language: LANG_LABELS[dojo.language],
          title: activeChallenge.title,
          question: q,
        },
      });
      if (fnErr) {
        throw new Error(fnErr.message || 'Tutor konnte nicht erreicht werden.');
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      const raw = data?.tutorReply as { answer?: string; neutralExample?: string } | undefined;
      if (!raw || typeof raw.answer !== 'string') {
        throw new Error('Ungültige Antwort vom Tutor.');
      }
      setTutorReply({
        question: q,
        answer: raw.answer,
        neutralExample: String(raw.neutralExample || ''),
      });
    } catch (err) {
      setTutorError(
        err instanceof Error ? err.message : 'Fehler bei der Tutor-Anfrage.',
      );
    } finally {
      setTutorLoading(false);
    }
  };

  const handleReviewCode = async () => {
    if (!activeChallenge || reviewLoading) return;
    const trimmed = code.trim();
    if (!trimmed) {
      setReviewError('Bitte schreibe zuerst deinen Lösungsansatz in den Editor.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setReviewError('Supabase ist nicht verbunden – bitte zuerst anmelden.');
      return;
    }

    setReviewLoading(true);
    setReviewError(null);
    try {
      const { data, error: fnErr } = await client.functions.invoke('exam-grader', {
        body: {
          mode: 'coding_review',
          language: LANG_LABELS[dojo.language],
          title: activeChallenge.title,
          concept: activeChallenge.concept,
          description: `${activeChallenge.description}\nBeispiele: ${activeChallenge.examples.join(' | ')}`,
          referenceSolution: activeChallenge.referenceSolution[dojo.language],
          userCode: trimmed,
        },
      });
      if (fnErr) {
        throw new Error(fnErr.message || 'Gemini-Bewertung fehlgeschlagen.');
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      const raw = data?.codingReview as Partial<CodingReviewResult> | undefined;
      if (!raw || typeof raw.summary !== 'string') {
        throw new Error('Unerwartete Antwort vom Coding-Coach.');
      }
      const normalized: CodingReviewResult = {
        passed: Boolean(raw.passed),
        scorePct: Math.max(0, Math.min(100, Math.round(Number(raw.scorePct) || 0))),
        verdict: String(raw.verdict || (raw.passed ? 'Gelöst' : 'Noch Baustellen')),
        timeComplexity: String(raw.timeComplexity || '—'),
        spaceComplexity: String(raw.spaceComplexity || '—'),
        summary: raw.summary,
        strengths: Array.isArray(raw.strengths) ? raw.strengths.map(String) : [],
        bugsOrIssues: Array.isArray(raw.bugsOrIssues)
          ? raw.bugsOrIssues.map(String)
          : [],
        guidedSteps: Array.isArray(raw.guidedSteps)
          ? raw.guidedSteps.map(String).filter(Boolean)
          : [],
        weaknessTags: Array.isArray(raw.weaknessTags)
          ? raw.weaknessTags.map(String).filter(Boolean)
          : [],
        improvedSnippet: raw.passed ? String(raw.improvedSnippet || '') : '',
        solutionWalkthrough: raw.passed ? String(raw.solutionWalkthrough || '') : '',
        nextConceptTip: String(raw.nextConceptTip || ''),
      };

      setReviewResult(normalized);
      setDojo((prev) =>
        recordCodingAttempt(
          prev,
          activeChallenge.id,
          prev.language,
          trimmed,
          normalized,
        ),
      );
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Fehler bei der Gemini-Bewertung.',
      );
    } finally {
      setReviewLoading(false);
    }
  };

  const handleGenerateChallenge = async () => {
    if (genLoading) return;
    const client = getSupabaseClient();
    if (!client) {
      setGenError('Supabase ist nicht verbunden – bitte zuerst anmelden.');
      return;
    }

    setGenLoading(true);
    setGenError(null);
    try {
      const masteredTopics = allChallenges
        .filter((c) => (dojo.progress[c.id]?.bestScore ?? 0) >= 80)
        .map((c) => `${c.title} (${c.concept})`);

      const focusLabel =
        genFocus === 'auto'
          ? topWeaknesses.length > 0
            ? `Schwächen gezielt trainieren: ${topWeaknesses.map((w) => w.tag).join(', ')}`
            : 'Nächstes praxisnahes Interview-Konzept'
          : CODING_SKILLS.find((s) => s.id === genFocus)?.title ?? genFocus;

      const { data, error: fnErr } = await client.functions.invoke('exam-grader', {
        body: {
          mode: 'coding_generate',
          language: LANG_LABELS[dojo.language],
          difficulty: genDifficulty,
          focusTopic: focusLabel,
          masteredTopics,
          weaknessTags: topWeaknesses.map((w) => w.tag),
          existingTitles: allChallenges.map((c) => c.title),
        },
      });
      if (fnErr) {
        throw new Error(fnErr.message || 'Aufgaben-Generator fehlgeschlagen.');
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      const raw = data?.generatedChallenge as Partial<CodingChallenge> | undefined;
      if (!raw || !raw.title || !raw.description) {
        throw new Error('Gemini hat keine gültige Aufgabe geliefert.');
      }

      const safeSkillId: CodingSkillId =
        raw.skillId && SKILL_IDS.has(raw.skillId) ? raw.skillId : 'hashmap';

      const newChallenge: CodingChallenge = {
        id: `ai_${createId()}`,
        skillId: safeSkillId,
        title: String(raw.title),
        difficulty: raw.difficulty === 'medium' ? 'medium' : 'easy',
        concept: String(raw.concept || 'KI-Übung'),
        description: String(raw.description),
        examples: Array.isArray(raw.examples) ? raw.examples.map(String) : [],
        starterCode: {
          typescript: String(
            raw.starterCode?.typescript ||
              'export function solve(input: unknown) {\n  // Dein Code hier\n}',
          ),
          python: String(
            raw.starterCode?.python || 'def solve(data):\n    # Dein Code hier\n    pass',
          ),
          csharp: String(
            raw.starterCode?.csharp || 'public object Solve(object input)\n{\n    return null;\n}',
          ),
        },
        hints: Array.isArray(raw.hints) ? raw.hints.map(String) : [],
        referenceSolution: {
          typescript: String(raw.referenceSolution?.typescript || ''),
          python: String(raw.referenceSolution?.python || ''),
          csharp: String(raw.referenceSolution?.csharp || ''),
        },
        targetComplexity: String(raw.targetComplexity || 'Zeit O(n)'),
        isAiGenerated: true,
      };

      setDojo((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        customChallenges: [newChallenge, ...prev.customChallenges],
      }));
      setExpandedSkillId(safeSkillId);
      openChallenge(newChallenge, dojo.language);
    } catch (err) {
      setGenError(
        err instanceof Error ? err.message : 'Fehler beim Generieren der Aufgabe.',
      );
    } finally {
      setGenLoading(false);
    }
  };

  // =========================================================================
  // ACTIVE CHALLENGE WORKSPACE
  // =========================================================================
  if (activeChallenge) {
    const progress = dojo.progress[activeChallenge.id];
    const skillMeta = CODING_SKILLS.find((s) => s.id === activeChallenge.skillId);

    return (
      <div className="space-y-4 pb-8">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveChallengeId(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Zurück zum Lernpfad
          </button>

          <div className="flex items-center gap-1.5">
            {(['typescript', 'python', 'csharp'] as CodingLanguage[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageChange(lang)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  dojo.language === lang
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {LANG_LABELS[lang]}
              </button>
            ))}
          </div>
        </div>

        {/* Challenge Prompt Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {skillMeta?.icon} {skillMeta?.title}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                activeChallenge.difficulty === 'easy'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {activeChallenge.difficulty}
            </span>
            {activeChallenge.isAiGenerated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                <Sparkles className="h-3 w-3" /> KI-Übung
              </span>
            )}
            {progress && progress.attempts > 0 && (
              <span className="ml-auto text-xs font-medium text-slate-500">
                Bestwert: {progress.bestScore}% · Versuche: {progress.attempts}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex items-start justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {activeChallenge.title}
            </h2>
            {speechSupported && (
              <button
                type="button"
                onClick={() => {
                  if (isSpeaking) {
                    stopSpeech();
                    setIsSpeaking(false);
                  } else {
                    setIsSpeaking(true);
                    const ok = speakText(
                      `${activeChallenge.title}. ${activeChallenge.description}`,
                      { onEnd: () => setIsSpeaking(false) },
                    );
                    if (!ok) setIsSpeaking(false);
                  }
                }}
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                  isSpeaking
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-sky-100 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{isSpeaking ? 'Stopp' : 'Vorlesen'}</span>
              </button>
            )}
          </div>
          <p className="mt-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Konzept: {activeChallenge.concept} · Ziel: {activeChallenge.targetComplexity}
          </p>
          <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {activeChallenge.description}
          </p>

          {activeChallenge.examples.length > 0 && (
            <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
              {activeChallenge.examples.map((ex, i) => (
                <div key={i}>{ex}</div>
              ))}
            </div>
          )}

          {/* Hints & Solution */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {activeChallenge.hints.length > 0 && hintsShown < activeChallenge.hints.length && (
              <button
                type="button"
                onClick={() => setHintsShown((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                Hinweis {hintsShown + 1} anzeigen
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSolution((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Eye className="h-3.5 w-3.5" />
              {showSolution ? 'Musterlösung ausblenden' : 'Musterlösung zeigen'}
            </button>
          </div>

          {hintsShown > 0 && (
            <div className="mt-2.5 space-y-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              {activeChallenge.hints.slice(0, hintsShown).map((hint, idx) => (
                <div key={idx}>
                  <strong>Hinweis {idx + 1}:</strong> {hint}
                </div>
              ))}
            </div>
          )}

          {showSolution && (
            <pre className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-emerald-300 dark:border-slate-800">
              {activeChallenge.referenceSolution[dojo.language] || '// Keine Musterlösung hinterlegt'}
            </pre>
          )}
        </section>

        {/* Code Editor */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Code2 className="h-4 w-4 text-indigo-500" />
              Dein Code ({LANG_LABELS[dojo.language]}) – ohne Copilot!
            </span>
            <button
              type="button"
              onClick={() => setCode(activeChallenge.starterCode[dojo.language])}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          {/* Mobile quick-symbol helper bar for thumb coding */}
          <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:hidden">
            {['  ', '()', '{}', '[]', '=> ', ';', 'const ', 'return '].map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => insertSnippetAtCursor(sym)}
                className="shrink-0 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-800 active:bg-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {sym === '  ' ? 'Tab' : sym.trim()}
              </button>
            ))}
          </div>

          <textarea
            ref={editorRef}
            rows={11}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                insertSnippetAtCursor('  ');
              } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleReviewCode();
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-[16px] leading-relaxed text-slate-100 focus:border-emerald-500 focus:outline-none dark:border-slate-700 sm:p-3.5 sm:text-sm"
          />

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="hidden text-[11px] text-slate-500 sm:inline">
              Tab = 2 Leerzeichen · Strg+Enter = Gemini-Korrektur starten
            </span>
            <button
              type="button"
              disabled={reviewLoading}
              onClick={() => void handleReviewCode()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50 sm:w-auto sm:py-2.5"
            >
              {reviewLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{reviewLoading ? 'Gemini prüft Code …' : 'Code mit Gemini prüfen'}</span>
            </button>
          </div>

          {reviewError && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              {reviewError}
            </div>
          )}
        </section>

        {/* No-Spoiler Inline Syntax Tutor */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
            <MessageCircleQuestion className="h-4 w-4 text-sky-500" />
            <span>Syntax-Tutor fragen (neutrales Beispiel, ohne Spoiler)</span>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              'Wie deklariere ich ein Array und füge Elemente hinzu?',
              'Wie funktioniert for ... of?',
              'Wie sortiere ich ein Objekt-Array?',
              'Wie nutze ich Map oder Set?',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={tutorLoading}
                onClick={() => void handleAskTutor(chip)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-sky-600 dark:hover:text-sky-300"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={tutorQuestion}
              onChange={(e) => setTutorQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAskTutor();
                }
              }}
              placeholder={`z. B. Wie geht .filter() oder .map() in ${LANG_LABELS[dojo.language]}?`}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-xs"
            />
            <button
              type="button"
              disabled={tutorLoading || !tutorQuestion.trim()}
              onClick={() => void handleAskTutor()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              {tutorLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageCircleQuestion className="h-3.5 w-3.5" />
              )}
              <span>{tutorLoading ? 'Erkläre …' : 'Fragen'}</span>
            </button>
          </div>

          {tutorError && (
            <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              {tutorError}
            </div>
          )}

          {tutorReply && (
            <div className="mt-3 space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs dark:border-sky-900/60 dark:bg-sky-950/30">
              <div className="font-semibold text-sky-900 dark:text-sky-200">
                Frage: {tutorReply.question}
              </div>
              <p className="leading-relaxed text-slate-700 dark:text-slate-200">
                {tutorReply.answer}
              </p>
              {tutorReply.neutralExample && (
                <pre className="overflow-x-auto rounded-lg bg-slate-950 p-2.5 font-mono text-xs text-sky-300">
                  {tutorReply.neutralExample}
                </pre>
              )}
            </div>
          )}
        </section>

        {/* Gemini Feedback Panel */}
        {reviewResult && (
          <section
            className={`space-y-3 rounded-2xl border p-4 shadow-sm sm:p-5 ${
              reviewResult.passed
                ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/25'
                : 'border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/25'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  {reviewResult.scorePct}% · {reviewResult.verdict}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs font-mono">
                <span className="rounded-lg bg-white/90 px-2 py-0.5 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  Zeit: {reviewResult.timeComplexity}
                </span>
                <span className="rounded-lg bg-white/90 px-2 py-0.5 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  Speicher: {reviewResult.spaceComplexity}
                </span>
              </div>
            </div>

            <p className="text-sm text-slate-800 dark:text-slate-100">
              {reviewResult.summary}
            </p>

            {reviewResult.strengths.length > 0 && (
              <div className="rounded-xl bg-white/80 p-3 text-xs text-emerald-800 dark:bg-slate-900/80 dark:text-emerald-300">
                <strong>✅ Stark:</strong>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {reviewResult.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {reviewResult.bugsOrIssues.length > 0 && (
              <div className="rounded-xl bg-white/80 p-3 text-xs text-rose-800 dark:bg-slate-900/80 dark:text-rose-300">
                <strong>🐛 Fehler / Edge-Cases:</strong>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {reviewResult.bugsOrIssues.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            {reviewResult.weaknessTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Im Schwächen-Radar gemerkt:
                </span>
                {reviewResult.weaknessTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {!reviewResult.passed && reviewResult.guidedSteps.length > 0 && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-3 text-xs text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-100">
                <strong>🧭 So kommst du mit deinem Ansatz zur Lösung (ohne Spoiler):</strong>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                  {reviewResult.guidedSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

            {reviewResult.passed && (reviewResult.solutionWalkthrough || reviewResult.improvedSnippet) && (
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-white/90 p-3 dark:border-emerald-900/60 dark:bg-slate-900/90">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  ✨ Musterlösung &amp; Vergleich (freigeschaltet!)
                </div>
                {reviewResult.solutionWalkthrough && (
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {reviewResult.solutionWalkthrough}
                  </p>
                )}
                {reviewResult.improvedSnippet && (
                  <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-sky-300">
                    {reviewResult.improvedSnippet}
                  </pre>
                )}
              </div>
            )}

            {reviewResult.nextConceptTip && (
              <div className="text-xs text-slate-700 dark:text-slate-300">
                <strong>💡 Tipp:</strong> {reviewResult.nextConceptTip}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {!reviewResult.passed ? (
                <>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Bessere deinen Code oben Schritt für Schritt nach – die Musterlösung schaltet sich frei, sobald er sitzt!
                  </span>
                  <button
                    type="button"
                    onClick={() => editorRef.current?.focus()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <span>Code nachbessern</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs text-slate-500">
                    Nächste Wiederholung automatisch eingeplant (Spaced Repetition).
                  </span>
                  {recommended && recommended.challenge.id !== activeChallenge.id && (
                    <button
                      type="button"
                      onClick={() => openChallenge(recommended.challenge)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <span>Nächste Aufgabe</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // DUOLINGO-STYLE SKILL PATH & DASHBOARD
  // =========================================================================
  return (
    <div className="space-y-5 pb-10">
      {/* Header Stats */}
      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-sky-700 p-5 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                <Code2 className="h-3.5 w-3.5" />
                Code Dojo · Duolingo × LeetCode
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
                {cloudSyncState === 'synced' ? (
                  <>
                    <Cloud className="h-3 w-3 text-emerald-300" /> Cloud Sync
                  </>
                ) : cloudSyncState === 'syncing' ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" /> Sync …
                  </>
                ) : (
                  <>
                    <CloudOff className="h-3 w-3 text-indigo-200" /> Lokal
                  </>
                )}
              </span>
            </div>
            <h1 className="mt-2 text-lg font-bold tracking-tight sm:text-2xl">
              Coden ohne AI-Krücke trainieren
            </h1>
            <p className="mt-1 text-xs text-indigo-100 sm:text-sm">
              Schreibe kurzen Code selbst, lass Gemini deine Fehler &amp; Edge-Cases finden und wiederhole Schwächen automatisch.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="rounded-2xl bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
              <div className="flex items-center justify-center gap-1 text-sm font-bold">
                <Flame className="h-4 w-4 text-amber-300" /> {dojo.streakDays}
              </div>
              <div className="text-[10px] text-indigo-100">Streak</div>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
              <div className="flex items-center justify-center gap-1 text-sm font-bold">
                <Zap className="h-4 w-4 text-yellow-300" /> {dojo.xp}
              </div>
              <div className="text-[10px] text-indigo-100">XP</div>
            </div>
            <div className="rounded-2xl bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
              <div className="flex items-center justify-center gap-1 text-sm font-bold">
                <Trophy className="h-4 w-4 text-emerald-300" /> {totalMasteredCount}/{allChallenges.length}
              </div>
              <div className="text-[10px] text-indigo-100">Gemeistert</div>
            </div>
          </div>
        </div>

        {/* Language picker + Main Duolingo CTA */}
        <div className="mt-4 flex flex-col gap-3 border-t border-white/15 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5">
            {(['typescript', 'python', 'csharp'] as CodingLanguage[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageChange(lang)}
                className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition sm:flex-none sm:py-1.5 ${
                  dojo.language === lang
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {LANG_LABELS[lang]}
              </button>
            ))}
          </div>

          {recommended && (
            <button
              type="button"
              onClick={() => openChallenge(recommended.challenge)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-md transition hover:bg-emerald-300 active:scale-[0.99] sm:w-auto sm:py-2.5"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Nächste Übung starten</span>
            </button>
          )}
        </div>

        {recommended && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-indigo-100">
            <Target className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span>
              Empfohlen: <strong>{recommended.challenge.title}</strong> — {recommended.reason}
            </span>
            {totalDueCount > 0 && (
              <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[11px] font-semibold text-amber-100">
                {totalDueCount} fällig
              </span>
            )}
          </div>
        )}
      </section>

      {/* Weakness Radar + AI Challenge Generator */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Weakness Radar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Dein Schwächen-Radar
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Gemini merkt sich wiederkehrende Fehler aus deinem Code und baut darauf neue Übungen auf.
          </p>

          {topWeaknesses.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
              Noch keine Schwächen erkannt – starte deine erste Übung und lass Gemini deinen Code prüfen!
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {topWeaknesses.map((w) => (
                <span
                  key={w.tag}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <span>{w.tag}</span>
                  <span className="rounded-full bg-rose-200/80 px-1.5 text-[10px] dark:bg-rose-900">
                    {w.count}×
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* AI Challenge Generator */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Wand2 className="h-4 w-4 text-violet-500" />
            Neue KI-Aufgabe generieren
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Erstellt eine maßgeschneiderte Übung basierend auf deinen Schwächen &amp; gemeisterten Themen.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              value={genFocus}
              onChange={(e) => setGenFocus(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[16px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:w-auto sm:py-1.5 sm:text-xs"
            >
              <option value="auto">Automatisch (nach Schwächen)</option>
              {CODING_SKILLS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.title}
                </option>
              ))}
            </select>

            <select
              value={genDifficulty}
              onChange={(e) => setGenDifficulty(e.target.value as CodingDifficulty)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[16px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:w-auto sm:py-1.5 sm:text-xs"
            >
              <option value="easy">Easy (5–8 Min)</option>
              <option value="medium">Medium (10–15 Min)</option>
            </select>

            <button
              type="button"
              disabled={genLoading}
              onClick={() => void handleGenerateChallenge()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-500 disabled:opacity-50 sm:ml-auto sm:w-auto sm:py-1.5"
            >
              {genLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{genLoading ? 'Generiere …' : 'Neue Übung erstellen'}</span>
            </button>
          </div>

          {genError && (
            <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              {genError}
            </div>
          )}
        </section>
      </div>

      {/* Duolingo-style Skill Path */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Lernpfad nach Konzepten (Stufe 1 → 6)
        </h2>

        <div className="space-y-3">
          {CODING_SKILLS.map((skill) => {
            const mastery = getSkillMasteryPct(dojo, skill.id);
            const skillChallenges = allChallenges.filter((c) => c.skillId === skill.id);
            const isExpanded = expandedSkillId === skill.id;

            return (
              <div
                key={skill.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSkillId(isExpanded ? null : skill.id)
                  }
                  className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${skill.accentClass} text-xl text-white shadow-sm`}
                  >
                    {skill.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {skill.order}. {skill.title}
                      </span>
                      {mastery.dueCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <Clock className="h-3 w-3" /> {mastery.dueCount} fällig
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {skill.subtitle}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${skill.accentClass} transition-all duration-300`}
                          style={{ width: `${mastery.pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                        {mastery.mastered}/{mastery.total}
                      </span>
                    </div>
                  </div>
                </button>

                {isExpanded && (
                  <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                    {skillChallenges.map((ch) => {
                      const p = dojo.progress[ch.id];
                      const due = isChallengeDue(p);
                      const mastered = (p?.bestScore ?? 0) >= 75;

                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => openChallenge(ch)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {mastered ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                            ) : p && p.attempts > 0 ? (
                              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                            ) : (
                              <Code2 className="h-4 w-4 shrink-0 text-slate-400" />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {ch.title}
                                </span>
                                {ch.isAiGenerated && (
                                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                                    KI
                                  </span>
                                )}
                                {due && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    Wiederholen
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500">
                                {ch.concept} · {ch.difficulty.toUpperCase()}
                                {p && p.attempts > 0 ? ` · Letzter Score: ${p.lastScore}%` : ''}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
