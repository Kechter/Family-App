import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const geminiApiKey = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase Server-Konfiguration fehlt." }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return jsonResponse({ error: "Authorization-Token fehlt." }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerData, error: callerErr } = await supabaseAdmin.auth.getUser(token);
    if (callerErr || !callerData?.user) {
      return jsonResponse({ error: "Ungültige oder abgelaufene Sitzung." }, 401);
    }

    const { data: callerProfile, error: profErr } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .eq("id", callerData.user.id)
      .single();

    if (profErr || !callerProfile || callerProfile.role !== "admin") {
      return jsonResponse({ error: "Nur Admins dürfen die KI-Klausurauswertung nutzen." }, 403);
    }

    if (!geminiApiKey) {
      return jsonResponse({ error: "GEMINI_API_KEY ist in Supabase nicht gesetzt." }, 200);
    }

    const body = await req.json();
    const mode = String(body?.mode ?? "exam");

    const modelsToTry = [
      "gemini-3.6-flash",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
    ];

    let prompt = "";
    let responseKey: "grading" | "coach" | "codingReview" | "generatedChallenge" = "grading";

    if (mode === "coding_review") {
      const language = String(body?.language ?? "TypeScript");
      const title = String(body?.title ?? "Coding-Aufgabe");
      const concept = String(body?.concept ?? "");
      const description = String(body?.description ?? "").trim();
      const userCode = String(body?.userCode ?? "").trim();
      const referenceSolution = String(body?.referenceSolution ?? "").trim();

      if (!description || !userCode) {
        return jsonResponse({ error: "Aufgabe und eigener Code werden benötigt." }, 200);
      }

      responseKey = "codingReview";
      prompt = [
        `Du bist ein praxisnaher Senior Software Engineer & Coding-Coach (Duolingo/LeetCode-Stil, Sprache: ${language}).`,
        "Analysiere den Code des Nutzers wie in einem fairen, hilfreichen Tech-Interview.",
        "Prüfe: 1) Logische Korrektheit, 2) Edge-Cases (leere Inputs, Duplikate, negative Zahlen, null/undefined), 3) Zeit- & Speicherkomplexität (Big-O), 4) Lesbarkeit & Sprach-Idiomatik.",
        "Sei fair bei kleinen Tippfehlern/fehlenden Imports, aber benenne echte Logik-Bugs klar.",
        "Vergib 1-3 prägnante Schwächen-Tags (auf Deutsch, z. B. 'Edge-Cases', 'Big-O Optimierung', 'HashMap-Pattern', 'Async/Promises', 'Immutability', 'Off-by-One', 'Syntax-Basics') NUR wenn es echte Schwächen gibt (sonst leeres Array).",
        "Antworte AUSSCHLIESSLICH mit gültigem JSON exakt in diesem Schema:",
        JSON.stringify({
          passed: true,
          scorePct: 85,
          verdict: "Gelöst",
          timeComplexity: "O(n)",
          spaceComplexity: "O(n)",
          summary: "2 prägnante Sätze als direktes Feedback auf Deutsch.",
          strengths: ["Was gut gelöst wurde"],
          bugsOrIssues: ["Konkreter Bug oder fehlender Edge-Case (leer falls perfekt)"],
          weaknessTags: ["Edge-Cases"],
          improvedSnippet: "// Optionale saubere Kurz-Verbesserung oder Best-Practice-Version",
          nextConceptTip: "1 kurzer Satz, worauf du bei der nächsten Übung achten solltest.",
        }),
        "",
        `Aufgabe: ${title} (Konzept: ${concept})`,
        `Beschreibung: ${description}`,
        `Referenzlösung (nur zur Orientierung, andere korrekte Lösungen sind genauso gültig):\n${referenceSolution}`,
        `Code des Nutzers (${language}):\n${userCode}`,
      ].join("\n");
    } else if (mode === "coding_generate") {
      const language = String(body?.language ?? "TypeScript");
      const difficulty = String(body?.difficulty ?? "easy");
      const focusTopic = String(body?.focusTopic ?? "gemischt");
      const masteredTopics = Array.isArray(body?.masteredTopics) ? body.masteredTopics : [];
      const weaknessTags = Array.isArray(body?.weaknessTags) ? body.weaknessTags : [];
      const existingTitles = Array.isArray(body?.existingTitles) ? body.existingTitles : [];

      responseKey = "generatedChallenge";
      prompt = [
        `Du bist ein didaktischer Coding-Coach (wie Duolingo + LeetCode) für ${language}.`,
        "Erstelle EINE brandneue, praxisnahe Coding-Übung (auf Deutsch formuliert, Code auf Englisch), die gezielt auf die Schwächen des Nutzers eingeht und noch nicht in existingTitles vorkommt.",
        "Die Aufgabe soll in 5–12 Minuten ohne KI lösbar sein und ein klares Konzept trainieren.",
        "Wähle als skillId genau eine von: 'arrays', 'hashmap', 'strings_stack', 'two_pointers', 'async', 'debugging'.",
        "Wähle als difficulty genau eine von: 'easy' oder 'medium'.",
        "Antworte AUSSCHLIESSLICH mit gültigem JSON exakt in diesem Schema:",
        JSON.stringify({
          title: "Kurzer prägnanter Titel",
          skillId: "hashmap",
          difficulty: "easy",
          concept: "z. B. Frequency Counter & Edge-Cases",
          description: "Klare Aufgabenstellung inkl. Eingabe, Rückgabewert und Edge-Cases.",
          examples: ["Input: [1, 2, 2, 3] -> Output: 2", "Input: [] -> Output: null"],
          starterCode: {
            typescript: "export function solve(nums: number[]): number | null {\n  // Dein Code hier\n  return null;\n}",
            python: "def solve(nums: list[int]) -> int | None:\n    # Dein Code hier\n    pass",
            csharp: "public int? Solve(int[] nums)\n{\n    // Dein Code hier\n    return null;\n}",
          },
          hints: ["Hinweis 1 (Denkanstoß)", "Hinweis 2 (Datenstruktur/Komplexität)"],
          referenceSolution: {
            typescript: "export function solve(nums: number[]): number | null {\n  // Musterlösung\n  return null;\n}",
            python: "def solve(nums: list[int]) -> int | None:\n    return None",
            csharp: "public int? Solve(int[] nums) => null;",
          },
          targetComplexity: "Zeit O(n), Speicher O(n)",
        }),
        "",
        `Gewünschte Sprache: ${language}`,
        `Schwierigkeit: ${difficulty}`,
        `Gewünschter Fokus: ${focusTopic}`,
        `Bekannte Schwächen des Nutzers: ${JSON.stringify(weaknessTags)}`,
        `Bereits gemeisterte Themen: ${JSON.stringify(masteredTopics)}`,
        `Bereits vorhandene Aufgaben (NICHT wiederholen): ${JSON.stringify(existingTitles.slice(-25))}`,
      ].join("\n");
    } else if (mode === "card_coach") {
      const deckTitle = String(body?.deckTitle ?? "Lernkarte");
      const chapter = String(body?.chapter ?? "");
      const question = String(body?.question ?? "").trim();
      const expectedAnswer = String(body?.expectedAnswer ?? "").trim();
      const userAnswer = String(body?.userAnswer ?? "").trim();

      if (!question || !userAnswer) {
        return jsonResponse({ error: "Frage und eigene Antwort werden benötigt." }, 200);
      }

      responseKey = "coach";
      prompt = [
        "Du bist ein praxisnaher Senior Software Engineer, Tech-Interviewer und Lern-Coach.",
        "Bewerte die Antwort des Nutzers fair, direkt und hilfreich anhand der Musterantwort.",
        "Akzeptiere sinnvolle Synonyme, eigene Formulierungen, Pseudocode oder alternative korrekte Lösungswege.",
        "Wenn es eine Coding-Aufgabe ist, prüfe Korrektheit, Edge-Cases und Komplexität (Big-O) – ohne kleinlich wegen fehlender Semikolons zu sein.",
        "Ordne außerdem eine passende FSRS-Wertung zu: 1 = Nochmal (falsch/zu lückenhaft), 2 = Schwer (Kernidee da, aber wichtige Fehler/Lücken), 3 = Gut (solide & korrekt), 4 = Einfach (präzise & vollständig).",
        "Antworte AUSSCHLIESSLICH mit gültigem JSON exakt in diesem Schema:",
        JSON.stringify({
          scorePct: 80,
          verdict: "Solide",
          summary: "1-2 prägnante Sätze als direktes Feedback auf Deutsch.",
          whatWasGood: ["Konkreter Pluspunkt 1"],
          missingOrWrong: ["Konkrete Lücke oder Bug (leer lassen falls alles stimmt)"],
          tip: "1 kurzer, konkreter Tipp fürs nächste Mal oder fürs Interview.",
          suggestedRating: 3,
        }),
        "",
        `Deck: ${deckTitle}${chapter ? ` (${chapter})` : ""}`,
        `Frage: ${question}`,
        `Musterantwort: ${expectedAnswer}`,
        `Antwort des Nutzers:\n${userAnswer}`,
      ].join("\n");
    } else {
      const examTitle = String(body?.examTitle ?? "Probeklausur");
      const items = Array.isArray(body?.items) ? body.items : [];
      if (items.length === 0) {
        return jsonResponse({ error: "Keine Klausuraufgaben übergeben." }, 200);
      }

      prompt = [
        "Du bist ein fairer, präziser Universitäts-Prüfer (TH Nürnberg, Fach: Echtzeitsysteme im Automobil).",
        "Bewerte die studentischen Antworten der Probeklausur anhand der Musterlösung und Bewertungskriterien.",
        "Vergib faire, realistische Teilpunkte (auch halbe Punkte wie 4.5 erlaubt, niemals negativ, niemals über maxPoints).",
        "Wenn eine Antwort leer ist, vergib 0 Punkte und sage kurz, was gefehlt hat.",
        "Berechne die Gesamtpunktzahl, Prozentzahl und eine realistische deutsche Hochschulnote (1.0, 1.3, 1.7, 2.0, 2.3, 2.7, 3.0, 3.3, 3.7, 4.0, 5.0; bestanden ab 50%).",
        "Antworte AUSSCHLIESSLICH mit gültigem JSON exakt in diesem Schema:",
        JSON.stringify({
          earnedPoints: 68.5,
          maxPoints: 90,
          percentage: 76,
          germanGrade: "2.3",
          overallFeedback: "2-3 motivierende, ehrliche Sätze zur Gesamtleistung.",
          strengths: ["Stärke 1", "Stärke 2"],
          weaknesses: ["Konkrete Schwäche / Kapitel 1", "Konkrete Schwäche / Kapitel 2"],
          nextStudySteps: ["Konkreter Lern-Tipp 1", "Konkreter Lern-Tipp 2"],
          questionResults: [
            {
              questionId: "e1_q1",
              earnedPoints: 8,
              maxPoints: 10,
              feedback: "Kurz & konkret: was richtig war und was für volle Punktzahl gefehlt hat.",
            },
          ],
        }),
        "",
        `Klausur: ${examTitle}`,
        `Aufgaben & Antworten:\n${JSON.stringify(items)}`,
      ].join("\n");
    }

    let lastError = "Unbekannter Gemini-Fehler";
    for (const model of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
        });
        if (res.ok) {
          const json = await res.json();
          const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          if (rawText) {
            const parsed = JSON.parse(rawText);
            return jsonResponse({ [responseKey]: parsed });
          }
        } else {
          const errBody = await res.text();
          console.error(`[exam-grader] ${model} failed (${res.status}): ${errBody.slice(0, 500)}`);
          lastError = `Gemini (${model}, HTTP ${res.status}): ${errBody.slice(0, 500)}`;
          if (res.status !== 404 && res.status !== 429 && res.status !== 503) {
            break;
          }
        }
      } catch (fetchErr) {
        console.error(`[exam-grader] ${model} timeout/error:`, fetchErr);
        lastError = `Gemini (${model}): Zeitüberschreitung.`;
      }
    }

    return jsonResponse({ error: lastError }, 200);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unbekannter Fehler bei der Auswertung." },
      200,
    );
  }
});
