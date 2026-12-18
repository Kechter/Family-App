import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useApp } from '../context/AppContext';
import { EZ_MOCK_EXAMS, type MockExam } from '../data/ezMockExams';
import {
  calculateGermanGrade,
  computeDailyStudyPlan,
  computeDaysUntilExam,
} from '../lib/examReadiness';

interface QuestionGrading {
  questionId: string;
  earnedPoints: number;
  maxPoints: number;
  feedback: string;
}

interface ExamGradingResult {
  earnedPoints: number;
  maxPoints: number;
  percentage: number;
  germanGrade: string;
  overallFeedback: string;
  strengths: string[];
  weaknesses: string[];
  nextStudySteps: string[];
  questionResults: QuestionGrading[];
}

interface SavedExamAttempt {
  examId: string;
  submittedAt: string;
  answers: Record<string, string>;
  grading: ExamGradingResult;
}

const ATTEMPTS_STORAGE_KEY = 'flashnotes_exam_attempts_v1';
const DRAFTS_STORAGE_KEY = 'flashnotes_exam_drafts_v1';

function loadAttempts(): SavedExamAttempt[] {
  try {
    const raw = window.localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedExamAttempt[]) : [];
  } catch {
    return [];
  }
}

function saveAttempts(attempts: SavedExamAttempt[]): void {
  try {
    window.localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(attempts));
  } catch {
    // ignore
  }
}

function loadDrafts(): Record<string, Record<string, string>> {
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Record<string, string>>) : {};
  } catch {
    return {};
  }
}

function saveDrafts(drafts: Record<string, Record<string, string>>): void {
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // ignore
  }
}

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const ExamView: React.FC = () => {
  const { state, setActiveTab, startStudy } = useApp();
  const [attempts, setAttempts] = useState<SavedExamAttempt[]>(() => loadAttempts());
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>(() =>
    loadDrafts(),
  );

  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(90 * 60);
  const [gradingLoading, setGradingLoading] = useState(false);
  const [gradingError, setGradingError] = useState<string | null>(null);
  const [selfGradeMode, setSelfGradeMode] = useState(false);
  const [selfPoints, setSelfPoints] = useState<Record<string, number>>({});
  const [viewingAttempt, setViewingAttempt] = useState<SavedExamAttempt | null>(null);
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});

  // Countdown timer while inside an active mock exam
  useEffect(() => {
    if (!activeExamId) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeExamId]);

  // Compute live Klausur Readiness from FSRS cards of EZ Automobile (or active document)
  const readiness = useMemo(() => {
    const ezDoc =
      state.documents.find((d) =>
        d.title.toLowerCase().includes('echtzeitsysteme'),
      ) ?? state.documents[0];
    if (!ezDoc) {
      return {
        docId: null as string | null,
        examDate: '2027-01-07',
        docTitle: 'Echtzeitsysteme im Automobil',
        totalCards: 0,
        understoodCards: 0,
        masteredCards: 0,
        readinessPct: 0,
        dailyPlan: computeDailyStudyPlan([], state.reviewLogs, '2027-01-07'),
        chapters: [] as Array<{
          nodeId: string;
          name: string;
          total: number;
          due: number;
          mastered: number;
          pct: number;
        }>,
      };
    }

    const docNodes = state.nodes.filter((n) => n.documentId === ezDoc.id);
    const docCards = state.cards.filter(
      (c) => c.documentId === ezDoc.id && !c.suspended,
    );
    const cardByNode = new Map<string, typeof docCards>();
    for (const c of docCards) {
      const list = cardByNode.get(c.nodeId) ?? [];
      list.push(c);
      cardByNode.set(c.nodeId, list);
    }

    const totalCards = docCards.length;
    const understoodCards = docCards.filter((c) => c.reps >= 1).length;
    const masteredCards = docCards.filter((c) => c.reps >= 2).length;
    // Weighted readiness: 40% understood (MC done) + 60% mastered (free recall >= 2 reps)
    const readinessPct =
      totalCards === 0
        ? 0
        : Math.round(((understoodCards * 0.4 + masteredCards * 0.6) / totalCards) * 100);

    // Chapter breakdown (root nodes)
    const rootNodes = docNodes
      .filter((n) => n.parentId === null)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const childrenByParent = new Map<string, string[]>();
    for (const n of docNodes) {
      if (n.parentId) {
        const list = childrenByParent.get(n.parentId) ?? [];
        list.push(n.id);
        childrenByParent.set(n.parentId, list);
      }
    }

    const collectSubtreeIds = (rootId: string): string[] => {
      const ids: string[] = [rootId];
      const stack = [rootId];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        const kids = childrenByParent.get(cur) ?? [];
        for (const k of kids) {
          ids.push(k);
          stack.push(k);
        }
      }
      return ids;
    };

    const nowMs = Date.now();
    const chapters = rootNodes.map((root) => {
      const subIds = collectSubtreeIds(root.id);
      const chCards = subIds.flatMap((id) => cardByNode.get(id) ?? []);
      const chUnderstood = chCards.filter((c) => c.reps >= 1).length;
      const chMastered = chCards.filter((c) => c.reps >= 2).length;
      const chDue = chCards.filter((c) => new Date(c.dueAt).getTime() <= nowMs).length;
      const pct =
        chCards.length === 0
          ? 0
          : Math.round(((chUnderstood * 0.4 + chMastered * 0.6) / chCards.length) * 100);
      return {
        nodeId: root.id,
        name: root.content,
        total: chCards.length,
        due: chDue,
        mastered: chMastered,
        pct,
      };
    });

    const examDate = ezDoc.examDate || '2027-01-07';
    const dailyPlan = computeDailyStudyPlan(docCards, state.reviewLogs, examDate);

    return {
      docId: ezDoc.id,
      examDate,
      docTitle: ezDoc.title,
      totalCards,
      understoodCards,
      masteredCards,
      readinessPct,
      dailyPlan,
      chapters,
    };
  }, [state.documents, state.nodes, state.cards, state.reviewLogs]);

  const activeExam: MockExam | undefined = EZ_MOCK_EXAMS.find(
    (e) => e.id === activeExamId,
  );

  const updateAnswer = (examId: string, qId: string, val: string) => {
    setDrafts((prev) => {
      const next = {
        ...prev,
        [examId]: { ...(prev[examId] ?? {}), [qId]: val },
      };
      saveDrafts(next);
      return next;
    });
  };

  const handleStartExam = (exam: MockExam) => {
    setViewingAttempt(null);
    setGradingError(null);
    setSelfGradeMode(false);
    setSelfPoints({});
    setActiveExamId(exam.id);
    setSecondsLeft(exam.durationMinutes * 60);
  };

  const handleOpenSelfGrade = () => {
    if (!activeExam) return;
    const init: Record<string, number> = {};
    for (const q of activeExam.questions) {
      init[q.id] = selfPoints[q.id] ?? 0;
    }
    setSelfPoints(init);
    setSelfGradeMode(true);
  };

  const handleSaveSelfGrade = () => {
    if (!activeExam) return;
    const examAnswers = drafts[activeExam.id] ?? {};
    let earnedPoints = 0;
    let maxPoints = 0;
    const questionResults: QuestionGrading[] = activeExam.questions.map((q) => {
      const earned = Math.max(0, Math.min(q.points, Number(selfPoints[q.id] ?? 0)));
      earnedPoints += earned;
      maxPoints += q.points;
      const ratio = q.points > 0 ? earned / q.points : 0;
      return {
        questionId: q.id,
        earnedPoints: earned,
        maxPoints: q.points,
        feedback:
          ratio >= 0.8
            ? 'Selbstbewertung: Sicher gelöst.'
            : ratio >= 0.5
              ? 'Selbstbewertung: Teilweise korrekt – Details nochmal wiederholen.'
              : 'Selbstbewertung: Lücke erkannt – Kapitel gezielt nacharbeiten.',
      };
    });

    const percentage = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;
    const germanGrade = calculateGermanGrade(percentage);
    const strengths = activeExam.questions
      .filter((q) => (selfPoints[q.id] ?? 0) >= q.points * 0.75)
      .map((q) => `${q.chapter}: ${q.title}`);
    const weaknesses = activeExam.questions
      .filter((q) => (selfPoints[q.id] ?? 0) < q.points * 0.5)
      .map((q) => `${q.chapter}: ${q.title}`);

    const attempt: SavedExamAttempt = {
      examId: activeExam.id,
      submittedAt: new Date().toISOString(),
      answers: examAnswers,
      grading: {
        earnedPoints,
        maxPoints,
        percentage,
        germanGrade,
        overallFeedback:
          'Selbstbewertung anhand der Musterlösung & Bewertungskriterien gespeichert.',
        strengths: strengths.length > 0 ? strengths : ['Weiter üben – du baust Routine auf!'],
        weaknesses:
          weaknesses.length > 0 ? weaknesses : ['Keine groben Lücken bei dieser Klausur.'],
        nextStudySteps:
          weaknesses.length > 0
            ? weaknesses.slice(0, 3).map((w) => `Karten wiederholen zu: ${w}`)
            : ['Nächste Probeklausur unter Zeitdruck testen.'],
        questionResults,
      },
    };
    const updatedAttempts = [attempt, ...attempts];
    setAttempts(updatedAttempts);
    saveAttempts(updatedAttempts);
    setSelfGradeMode(false);
    setActiveExamId(null);
    setViewingAttempt(attempt);
  };

  const handleStudyChapter = (nodeId: string, dueCount: number) => {
    if (!readiness.docId) return;
    startStudy({
      documentId: readiness.docId,
      scopeNodeId: nodeId,
      mode: dueCount > 0 ? 'due_ordered' : 'all_ordered',
      updateFsrs: true,
      capToExamDate: true,
      excludeSuspended: true,
    });
  };

  const handleSubmitExam = async () => {
    if (!activeExam) return;
    setGradingLoading(true);
    setGradingError(null);

    const examAnswers = drafts[activeExam.id] ?? {};
    const items = activeExam.questions.map((q) => ({
      questionId: q.id,
      chapter: q.chapter,
      title: q.title,
      maxPoints: q.points,
      prompt: q.prompt,
      modelSolution: q.modelSolution,
      gradingCriteria: q.gradingCriteria,
      studentAnswer: examAnswers[q.id] ?? '',
    }));

    try {
      const client = getSupabaseClient();
      if (!client) {
        setGradingError('Supabase nicht verbunden (Demo-Modus).');
        setGradingLoading(false);
        return;
      }

      const { data, error: fnErr } = await client.functions.invoke('exam-grader', {
        body: {
          examTitle: activeExam.title,
          items,
        },
      });

      if (fnErr) {
        setGradingError(fnErr.message || 'Fehler bei der KI-Auswertung.');
        setGradingLoading(false);
        return;
      }
      if (data?.error) {
        setGradingError(String(data.error));
        setGradingLoading(false);
        return;
      }
      if (!data?.grading) {
        setGradingError('Keine Auswertung von der KI erhalten.');
        setGradingLoading(false);
        return;
      }

      const attempt: SavedExamAttempt = {
        examId: activeExam.id,
        submittedAt: new Date().toISOString(),
        answers: examAnswers,
        grading: data.grading as ExamGradingResult,
      };
      const updatedAttempts = [attempt, ...attempts];
      setAttempts(updatedAttempts);
      saveAttempts(updatedAttempts);
      setActiveExamId(null);
      setViewingAttempt(attempt);
    } catch (err) {
      setGradingError(err instanceof Error ? err.message : 'Unbekannter Fehler.');
    } finally {
      setGradingLoading(false);
    }
  };

  // ─── VIEW 1: GRADING REPORT ───────────────────────────────────────────────
  if (viewingAttempt) {
    const exam = EZ_MOCK_EXAMS.find((e) => e.id === viewingAttempt.examId);
    const { grading } = viewingAttempt;
    const passed = grading.percentage >= 50;

    return (
      <div className="space-y-4 pb-8">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            KI-Auswertung: {exam?.title ?? 'Probeklausur'}
          </h2>
          <button
            type="button"
            onClick={() => setViewingAttempt(null)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            Zur Übersicht
          </button>
        </div>

        {/* Grade Hero Card */}
        <div
          className={`rounded-2xl border p-5 shadow-xs ${
            passed
              ? 'border-emerald-500/30 bg-emerald-500/10'
              : 'border-rose-500/30 bg-rose-500/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Ergebnis ({passed ? 'Bestanden' : 'Noch nicht bestanden'})
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-3xl font-extrabold text-slate-900">
                  Note {grading.germanGrade}
                </span>
                <span className="text-sm font-bold text-slate-700">
                  {grading.earnedPoints} / {grading.maxPoints} P. ({grading.percentage} %)
                </span>
              </div>
            </div>
            <Award
              className={`h-10 w-10 ${passed ? 'text-emerald-600' : 'text-rose-600'}`}
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-700 sm:text-sm">
            {grading.overallFeedback}
          </p>
        </div>

        {/* Strengths & Weaknesses */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="text-xs font-bold text-emerald-700">
              Das sitzt schon richtig gut
            </h3>
            <ul className="mt-2 space-y-1 text-xs text-slate-700">
              {(grading.strengths ?? []).map((s, i) => (
                <li key={i}>• {s}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="text-xs font-bold text-rose-700">
              Woran du noch arbeiten solltest
            </h3>
            <ul className="mt-2 space-y-1 text-xs text-slate-700">
              {(grading.weaknesses ?? []).map((w, i) => (
                <li key={i}>• {w}</li>
              ))}
            </ul>
          </div>
        </div>

        {grading.nextStudySteps && grading.nextStudySteps.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
              <Sparkles className="h-3.5 w-3.5" />
              Konkrete nächste Lernschritte
            </h3>
            <ul className="mt-2 space-y-1 text-xs text-slate-700">
              {grading.nextStudySteps.map((step, i) => (
                <li key={i}>
                  {i + 1}. {step}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Per-Question Breakdown */}
        {exam && (
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Aufgaben im Detail
            </h3>
            {exam.questions.map((q) => {
              const res = grading.questionResults?.find(
                (r) => r.questionId === q.id,
              );
              const showSol = Boolean(expandedSolutions[q.id]);
              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Aufgabe {q.number} · {q.chapter}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">{q.title}</h4>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-600 shrink-0">
                      {res ? `${res.earnedPoints} / ${q.points} P.` : `0 / ${q.points} P.`}
                    </span>
                  </div>

                  {res?.feedback && (
                    <p className="rounded-xl bg-slate-100 p-2.5 text-xs text-slate-700 leading-relaxed">
                      <strong>KI-Feedback:</strong> {res.feedback}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSolutions((prev) => ({
                        ...prev,
                        [q.id]: !prev[q.id],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600"
                  >
                    {showSol ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" /> Musterlösung ausblenden
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" /> Musterlösung & eigene Antwort zeigen
                      </>
                    )}
                  </button>

                  {showSol && (
                    <div className="space-y-2 border-t border-slate-200 pt-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-600">Deine Antwort:</div>
                        <p className="mt-0.5 whitespace-pre-wrap text-slate-700">
                          {viewingAttempt.answers[q.id]?.trim() || '— (leer)'}
                        </p>
                      </div>
                      <div>
                        <div className="font-bold text-emerald-700">Musterlösung:</div>
                        <p className="mt-0.5 whitespace-pre-wrap text-slate-700 leading-relaxed">
                          {q.modelSolution}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ─── VIEW 2: ACTIVE EXAM RUNNER ───────────────────────────────────────────
  if (activeExam) {
    const examAnswers = drafts[activeExam.id] ?? {};
    const answeredCount = activeExam.questions.filter(
      (q) => (examAnswers[q.id] ?? '').trim().length > 0,
    ).length;

    return (
      <div className="space-y-4 pb-8">
        {/* Sticky Exam Status Header */}
        <div className="sticky top-0 z-10 -mx-2.5 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-md sm:mx-0 sm:rounded-2xl sm:border">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-slate-900">
                {activeExam.title}
              </div>
              <div className="text-[11px] text-slate-500">
                {answeredCount} / {activeExam.questions.length} beantwortet ·{' '}
                {activeExam.totalPoints} Punkte
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-700">
                <Clock className="h-3.5 w-3.5" />
                {formatClock(secondsLeft)}
              </span>
              <button
                type="button"
                onClick={() => setActiveExamId(null)}
                className="rounded-xl border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600"
              >
                Pause
              </button>
            </div>
          </div>
        </div>

        {/* Questions */}
        <div className="space-y-4">
          {activeExam.questions.map((q) => (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Aufgabe {q.number} · {q.chapter}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{q.title}</h3>
                </div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-600 shrink-0">
                  {q.points} P.
                </span>
              </div>

              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 sm:text-sm">
                {q.prompt}
              </p>

              <textarea
                rows={5}
                placeholder="Deine Lösung / Rechenweg hier eintragen (Stichpunkte & Formeln reichen völlig)..."
                value={examAnswers[q.id] ?? ''}
                onChange={(e) => updateAnswer(activeExam.id, q.id, e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />

              {selfGradeMode && (
                <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs">
                  <div className="font-bold text-indigo-800">Musterlösung</div>
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-700">
                    {q.modelSolution}
                  </p>
                  <div className="font-semibold text-slate-600">
                    Bewertung: {q.gradingCriteria}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/70 pt-2">
                    <label
                      htmlFor={`self-pts-${q.id}`}
                      className="font-bold text-slate-800"
                    >
                      Deine Punkte (0 – {q.points}):
                    </label>
                    <input
                      id={`self-pts-${q.id}`}
                      type="number"
                      min={0}
                      max={q.points}
                      step={0.5}
                      value={selfPoints[q.id] ?? 0}
                      onChange={(e) =>
                        setSelfPoints((prev) => ({
                          ...prev,
                          [q.id]: Math.max(
                            0,
                            Math.min(q.points, Number(e.target.value) || 0),
                          ),
                        }))
                      }
                      className="w-20 rounded-lg border border-indigo-300 bg-white px-2 py-1 text-right font-bold text-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {gradingError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
            {gradingError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Alle bisherigen Eingaben für diese Klausur leeren?')) {
                setDrafts((prev) => {
                  const next = { ...prev, [activeExam.id]: {} };
                  saveDrafts(next);
                  return next;
                });
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Zurücksetzen
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {!selfGradeMode ? (
              <button
                type="button"
                onClick={handleOpenSelfGrade}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
              >
                <CheckCircle2 className="h-4 w-4" />
                Musterlösung & Selbstbewertung
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSaveSelfGrade}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                Selbstbewertung abschließen
              </button>
            )}

            <button
              type="button"
              disabled={gradingLoading}
              onClick={() => void handleSubmitExam()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60"
            >
              {gradingLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  KI wertet aus...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Abgeben & KI-Auswertung starten
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── VIEW 3: READINESS OVERVIEW & MOCK EXAM LIST ──────────────────────────
  const readinessLabel =
    readiness.readinessPct >= 80
      ? 'Probeklausur-Ready!'
      : readiness.readinessPct >= 45
        ? 'Guter Fortschritt – schon testbar'
        : 'Erst Karten lernen, dann testen';

  return (
    <div className="space-y-5 pb-8">
      {/* Countdown + Readiness Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Klausur-Readiness: {readiness.docTitle}
              </h2>
              <p className="text-xs text-slate-500">{readinessLabel}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-indigo-600">
              Übungsklausur 07.01.: noch {computeDaysUntilExam('2027-01-07')} Tage
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
              Hauptklausur 21.01.: noch {computeDaysUntilExam('2027-01-21')} Tage
            </span>
          </div>
        </div>

        {/* Daily Pacing Banner */}
        {readiness.totalCards > 0 && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-indigo-900">
                Tagesplan bis {readiness.examDate.split('-').reverse().join('.')}:{' '}
                <span className="text-indigo-600">
                  {readiness.dailyPlan.recommendedNewPerDay > 0
                    ? `${readiness.dailyPlan.recommendedNewPerDay} neue Karten/Tag`
                    : 'Alle Karten gesehen!'}
                </span>{' '}
                (Ziel: {readiness.dailyPlan.recommendedTotalPerDay} Reviews/Tag)
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 border border-indigo-200">
                Heute: {readiness.dailyPlan.reviewsToday} /{' '}
                {readiness.dailyPlan.recommendedTotalPerDay} ({readiness.dailyPlan.dailyGoalProgressPct} %)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${readiness.dailyPlan.dailyGoalProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Main Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-700">Gesamt-Bereitschaft</span>
            <span className="text-indigo-600 font-bold">{readiness.readinessPct} %</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-500"
              style={{ width: `${readiness.readinessPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              {readiness.understoodCards} / {readiness.totalCards} verstanden (MC) ·{' '}
              {readiness.masteredCards} / {readiness.totalCards} frei auswendig
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('study')}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Weiter Karten lernen
            </button>
          </div>
        </div>

        {/* Chapter Breakdown (1-Click Study Launch) */}
        {readiness.chapters.length > 0 && (
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">
                Kapitel-Fortschritt (Klick zum direkten Lernen)
              </span>
              {(() => {
                const weakest = [...readiness.chapters].sort((a, b) => a.pct - b.pct)[0];
                if (!weakest || weakest.pct >= 100) return null;
                return (
                  <button
                    type="button"
                    onClick={() => handleStudyChapter(weakest.nodeId, weakest.due)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 font-bold text-amber-700 hover:bg-amber-100"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Schwächstes Kapitel üben
                  </button>
                );
              })()}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {readiness.chapters.map((ch) => (
                <button
                  key={ch.nodeId}
                  type="button"
                  onClick={() => handleStudyChapter(ch.nodeId, ch.due)}
                  className="group space-y-1 rounded-xl border border-transparent p-1.5 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
                  title={`${ch.name} direkt lernen (${ch.due} fällig)`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate font-medium text-slate-700 pr-2 group-hover:text-indigo-700">
                      {ch.name}
                    </span>
                    <span className="font-bold text-slate-600 shrink-0">
                      {ch.pct}%{' '}
                      <span className="font-normal text-slate-400">
                        ({ch.due > 0 ? `${ch.due} fällig` : `${ch.total}`})
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        ch.pct >= 80
                          ? 'bg-emerald-500'
                          : ch.pct >= 40
                            ? 'bg-amber-500'
                            : 'bg-indigo-500'
                      }`}
                      style={{ width: `${ch.pct}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Mock Exams List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileCheck2 className="h-4 w-4 text-indigo-600" />
            Probeklausuren mit KI-Korrektur
          </h3>
          <span className="text-[11px] text-slate-500">
            Jederzeit startbar · inkl. Note & Schwächen-Analyse
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {EZ_MOCK_EXAMS.map((exam) => {
            const examAttempts = attempts.filter((a) => a.examId === exam.id);
            const latest = examAttempts[0];
            return (
              <div
                key={exam.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                      {exam.difficulty} · Ziel {exam.targetDateLabel}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {exam.durationMinutes} Min · {exam.totalPoints} P.
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{exam.title}</h4>
                  <p className="text-xs text-slate-500 leading-snug">
                    {exam.subtitle}
                  </p>

                  {latest && (
                    <button
                      type="button"
                      onClick={() => setViewingAttempt(latest)}
                      className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Letztes Ergebnis: Note {latest.grading.germanGrade} (
                      {latest.grading.percentage} %) → ansehen
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleStartExam(exam)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {latest ? 'Nochmal schreiben' : 'Probeklausur starten'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
