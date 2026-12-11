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
      return jsonResponse({ error: "Nur Admins dürfen den KI-Coach nutzen." }, 403);
    }

    if (!geminiApiKey) {
      return jsonResponse(
        {
          error:
            "GEMINI_API_KEY ist in Supabase noch nicht hinterlegt. Erstelle einen kostenlosen Key auf aistudio.google.com/apikey und speichere ihn als Supabase Edge Function Secret 'GEMINI_API_KEY'.",
        },
        503,
      );
    }

    const body = await req.json();
    const mode = String(body?.mode ?? "workout");
    const goal = String(body?.goal ?? "Sprungkraft & Ganzkörper");
    const durationMinutes = Number(body?.durationMinutes ?? (mode === "daily_stretch" ? 10 : 45));
    const location = String(body?.location ?? "gym");
    const equipment = String(body?.equipment ?? "Gym (Langhantel, Kurzhanteln, Kabelzug, Maschinen)");
    const userFeeling = String(body?.userFeeling ?? "normal");
    const userNotes = String(body?.notes ?? "");
    const readiness = body?.readiness ?? null;
    const recentGarminActivities = Array.isArray(body?.recentGarminActivities)
      ? body.recentGarminActivities.slice(0, 10)
      : [];
    const garminStrengthHistory = Array.isArray(body?.garminStrengthHistory)
      ? body.garminStrengthHistory.slice(0, 8)
      : [];
    const exerciseHistory = Array.isArray(body?.exerciseHistory)
      ? body.exerciseHistory
      : [];
    const stapleExerciseIds = Array.isArray(body?.stapleExerciseIds)
      ? body.stapleExerciseIds
      : [];
    const likedStretches = Array.isArray(body?.likedStretches)
      ? body.likedStretches
      : [];
    const recentSessions = Array.isArray(body?.recentSessions)
      ? body.recentSessions.slice(0, 5)
      : [];
    const availableExercises = Array.isArray(body?.availableExercises)
      ? body.availableExercises
      : [];
    const todayIso = new Date().toISOString().slice(0, 10);

    const modelsToTry = [
      "gemini-3.6-flash",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
    ];

    async function callGemini(promptText: string, temperature: number): Promise<{ text?: string; error?: string }> {
      let lastError = "Unbekannter Gemini-Fehler";

      for (const model of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(18000),
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: promptText }] }],
              generationConfig: {
                temperature,
                responseMimeType: "application/json",
              },
            }),
          });
          if (res.ok) {
            const json = await res.json();
            const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
            if (txt) return { text: txt };
            lastError = `Leere Antwort von ${model}`;
            continue;
          }
          const errBody = await res.text();
          console.error(`[gym-ai-coach] ${model} failed (${res.status}): ${errBody.slice(0, 400)}`);
          lastError = `Gemini (${model}, HTTP ${res.status}): ${errBody.slice(0, 600)}`;
          if (res.status !== 404 && res.status !== 429 && res.status !== 503) {
            break;
          }
        } catch (fetchErr) {
          console.error(`[gym-ai-coach] ${model} timeout/error:`, fetchErr);
          lastError = `Gemini (${model}): Zeitüberschreitung – nächstes Modell wird probiert.`;
        }
      }
      return { error: lastError };
    }

    if (mode === "daily_stretch") {
      const stretchPrompt = [
        "Du bist ein freundlicher Athletik- und Mobility-Coach für einen Volleyballspieler, der sich jeden Tag einfach & gesund dehnen möchte.",
        "Erstelle eine FRISCHE, abwechslungsreiche tägliche Dehn-Routine (einfach ohne Geräte auf der Matte machbar) als striktes JSON.",
        "Berücksichtige unbedingt:",
        "- Das heutige Datum (variiere 30–40 % der Übungen täglich für Abwechslung).",
        "- FAVORITEN BEVORZUGEN: Wenn `likedStretches` nicht leer ist, baue bevorzugt 2 bis 4 dieser Lieblings-Dehnungen des Athleten ein (60–70 % feste, effektive Basis) und ergänze 2–3 frische, passende Dehnungen!",
        "- Garmin-Energielevel (Training Readiness & userFeeling als Hauptwerte; Body Battery nur leicht berücksichtigen) – bei Müdigkeit sanfter & entspannender.",
        "- Kürzliche Garmin-Aktivitäten (z. B. nach Volleyball besonders Schulter/BWS, Hüftbeuger, Knie/Quads, Waden/Achillessehne & unterer Rücken).",
        "- Einfache, gesunde Alltags-Dehnungen mit sehr kurzen, klaren deutschen Anleitungen (1–2 Sätze).",
        "- Erstelle 5 bis 7 Übungen passend zur gewünschten Dauer.",
        "Antworte AUSSCHLIESSLICH mit gültigem JSON exakt in diesem Schema:",
        JSON.stringify({
          title: "Kurzer Titel für heute (z. B. 'Frische Volleyball- & Alltags-Mobility')",
          coachNote: "1–2 kurze Sätze auf Deutsch: warum diese Dehnungen heute perfekt passen (inkl. Bezug auf Garmin/Volleyball).",
          totalMinutes: 10,
          items: [
            {
              id: "stretch_1",
              name: "Name der Dehnung (einfach & verständlich)",
              focusArea: "z. B. Schulter & BWS",
              durationSeconds: 45,
              perSide: true,
              howTo: "1–2 klare Sätze, wie die Dehnung ausgeführt wird.",
            },
          ],
        }),
      ].join("\n");

      const stretchContext = JSON.stringify({
        today: todayIso,
        focus: goal,
        durationMinutes,
        userFeeling,
        userNotes,
        likedStretches,
        garminReadiness: readiness,
        recentGarminActivities,
        recentGymSessions: recentSessions,
      });

      const { text: rawText, error: geminiErr } = await callGemini(
        `${stretchPrompt}\n\nKontext:\n${stretchContext}`,
        0.75,
      );
      if (geminiErr || !rawText) {
        return jsonResponse({ error: geminiErr ?? "Leere Antwort von Gemini erhalten." }, 200);
      }

      const parsed = JSON.parse(rawText);
      return jsonResponse({
        dailyStretch: {
          date: todayIso,
          title: parsed.title ?? "Tägliche Dehn-Routine",
          coachNote: parsed.coachNote ?? "Locker durchbewegen & tief atmen.",
          totalMinutes: Number(parsed.totalMinutes) || durationMinutes,
          items: Array.isArray(parsed.items) ? parsed.items : [],
          completedIds: [],
        },
      });
    }

    const systemPrompt = [
      "Du bist ein erfahrener Athletik- und Krafttrainer für einen Volleyballspieler.",
      "Erstelle einen perfekt auf den heutigen Tag abgestimmten Trainingsplan als striktes JSON.",
      "Berücksichtige unbedingt diese 5 Regeln:",
      "1. READINESS > BODY BATTERY: Der primäre Leitwert ist `garminReadiness.score` (Training Readiness 0–100) zusammen mit `userFeeling` (fit / normal / tired / exhausted). `bodyBattery` ist abends ganz normal niedrig (z. B. 25–40) und darf ALLEIN NIEMALS zu einem schwachen/reduzierten Workout führen, wenn Training Readiness (z. B. >= 60) und userFeeling ('fit'/'normal') gut sind!",
      "2. STAMMÜBUNGEN BEIBEHALTEN & ORT BEACHTEN: Wähle AUSSCHLIESSLICH exerciseId-Werte aus `availableExercises` (diese sind bereits exakt auf den Trainingsort `location` / `equipment` gefiltert – z. B. Zuhause nur Kurzhanteln + Bettkante/Boden, KEINE Hantelbank!). Bleibe nach Möglichkeit bei bewährten Stammübungen (`stapleExerciseIds`, `exerciseHistory`, `garminStrengthHistory`).",
      "3. PROGRESSION AUS HISTORIE (LETZTES MAL → HEUTE): Prüfe für jede gewählte Übung `exerciseHistory` (und `garminStrengthHistory`). Gib in `lastPerformance` kurz an, was der Athlet beim letzten Mal gemacht hat (z. B. '3 Sätze (8/8/7 Wdh.) @ 60 kg' oder 'Noch nicht geloggt – Startwert'). Gib in `progressionNote` eine konkrete, auf Tagesform & Readiness abgestimmte Empfehlung für heute (z. B. 'Heute 3×8 @ 60 kg versuchen (+1 Rep im 3. Satz)' oder bei Müdigkeit 'Heute gleiches Gewicht, 2 statt 3 Sätze').",
      "4. BELASTUNG & GEWICHTE STEUERN: Wenn `userFeeling` = 'exhausted' oder 'tired' oder Training Readiness < 50 ist, reduziere Sätze oder leicht das Gewicht, statt das ganze Programm umzuwerfen. Bei Eigengewichtsübungen setze `startingWeightKg` auf 0.",
      "5. Verwende AUSSCHLIESSLICH exerciseId-Werte aus `availableExercises`!",
      "Antworte AUSSCHLIESSLICH mit gültigem JSON exakt in diesem Schema:",
      JSON.stringify({
        coachSummary: "2-3 kurze Sätze auf Deutsch: warum der Plan heute genau so aufgebaut ist (inkl. Bezug auf Ort/Equipment, Garmin-Energie & Belastung).",
        template: {
          name: "Kurzer prägnanter Titel (z. B. 'KI-Plan Home: Ganzkörper & Sprungkraft')",
          description: "1 Satz Fokus-Beschreibung auf Deutsch",
          focusArea: "fullbody",
          warmUpMobilityIds: ["ankle_dorsiflexion", "90_90_hip_stretch"],
          cooldownMobilityIds: ["t_spine_rotation"],
          exercises: [
            {
              exerciseId: "barbell_squat",
              targetSets: 3,
              targetRepsMin: 6,
              targetRepsMax: 8,
              startingWeightKg: 60,
              tempoCode: "2-0-1-0",
              lastPerformance: "3 Sätze (8/8/7 Wdh.) @ 60 kg (08.12.)",
              progressionNote: "Readiness gut – heute 3×8 voll machen oder +2,5 kg testen",
            },
          ],
        },
      }),
    ].join("\n");

    const userContext = JSON.stringify({
      goal,
      durationMinutes,
      location,
      equipment,
      userFeeling,
      userNotes,
      garminReadiness: readiness,
      recentGarminActivities,
      garminStrengthHistory,
      exerciseHistory,
      stapleExerciseIds,
      recentGymSessions: recentSessions,
      availableExercises,
    });

    const { text: rawText, error: geminiErr } = await callGemini(
      `${systemPrompt}\n\nAthleten-Kontext:\n${userContext}`,
      0.4,
    );
    if (geminiErr || !rawText) {
      return jsonResponse({ error: geminiErr ?? "Leere Antwort von Gemini erhalten." }, 200);
    }

    const parsed = JSON.parse(rawText);
    return jsonResponse({
      coachSummary: parsed.coachSummary ?? "Plan erstellt.",
      template: parsed.template,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unbekannter Fehler im KI-Coach." },
      500,
    );
  }
});
