export interface MockExamQuestion {
  id: string;
  number: number;
  chapter: string;
  title: string;
  points: number;
  prompt: string;
  modelSolution: string;
  gradingCriteria: string;
}

export interface MockExam {
  id: string;
  title: string;
  subtitle: string;
  targetDateLabel: string;
  durationMinutes: number;
  totalPoints: number;
  difficulty: 'Übungsklausur' | 'Hauptklausur-Niveau';
  questions: MockExamQuestion[];
}

export const EZ_MOCK_EXAMS: MockExam[] = [
  {
    id: 'ez_mock_1',
    title: 'Probeklausur 1: Grundlagen & Klassiker',
    subtitle: 'Ideal als Generalprobe für die Übungsklausur am 07. Januar (Prof. Stappert Stil)',
    targetDateLabel: '07.01.2027',
    durationMinutes: 90,
    totalPoints: 90,
    difficulty: 'Übungsklausur',
    questions: [
      {
        id: 'e1_q1',
        number: 1,
        chapter: '1. Einführung',
        title: 'Echtzeitbegriff & Priority Inversion',
        points: 10,
        prompt:
          'a) Definieren Sie den Begriff „Echtzeitsystem“ nach Kopetz und grenzen Sie harte, feste (firm) und weiche Echtzeitsysteme voneinander ab (je 1 Beispiel). (5 P.)\n' +
          'b) Erklären Sie das Priority-Inversion-Problem (z. B. Mars Pathfinder) anhand von drei Tasks H (hoch), M (mittel) und L (niedrig) und nennen Sie zwei Protokolle, die es lösen. (5 P.)',
        modelSolution:
          'a) Nach Kopetz hängt die Korrektheit eines Echtzeitsystems nicht nur vom logischen Ergebnis, sondern auch vom physischen Zeitpunkt ab („rechtzeitig“ / Determinismus, nicht maximal schnell). Hart: Deadline-Verletzung fatal (Airbag, ABS). Fest (firm): verspätetes Ergebnis wertlos und verworfen, kein Schaden (alter Sensorframe). Weich: Verzögerung tolerierbar, nur Qualitätsverlust (Video-Streaming).\n' +
          'b) Task L sperrt eine gemeinsame Ressource R. Task H wird bereit, verdrängt L und blockiert beim Zugriff auf R. Nun wird Task M bereit und verdrängt L dauerhaft, sodass H indirekt unbegrenzt auf M warten muss (Watchdog-Reset). Lösung: Priority Inheritance Protocol (PIP), Original Priority Ceiling Protocol (PCP) oder Immediate Priority Ceiling Protocol (IPCP).',
        gradingCriteria:
          'a) Kopetz-Definition (2 P.), Unterscheidung hart/fest/weich inkl. Beispielen (3 P.). b) Korrekter Ablauf H/M/L + Ressource R (3 P.), zwei Lösungsprotokolle (2 P.).',
      },
      {
        id: 'e1_q2',
        number: 2,
        chapter: '2. Scheduling Basics',
        title: 'RMS, Liu-Layland & exakte Response-Time Analysis (RTA)',
        points: 14,
        prompt:
          'Gegeben sind drei periodische Tasks mit D_i = T_i (alle starten bei t = 0):\n' +
          '• Task A: T_A = 4, C_A = 1\n' +
          '• Task B: T_B = 6, C_B = 2\n' +
          '• Task C: T_C = 12, C_C = 3\n\n' +
          'a) Legen Sie die Prioritäten nach Rate-Monotonic Scheduling (RMS) fest und wenden Sie den Liu-Layland-Test an. Welche Aussage liefert der Test hier? (5 P.)\n' +
          'b) Führen Sie die exakte iterative Response-Time Analysis (RTA) für alle drei Tasks durch und entscheiden Sie, ob die Taskmenge unter RMS planbar ist. (9 P.)',
        modelSolution:
          'a) RMS (kürzere Periode = höhere Prio): Prio(A) > Prio(B) > Prio(C).\n' +
          'Auslastung U = 1/4 + 2/6 + 3/12 = 0,25 + 0,333 + 0,25 = 0,833 (83,3 %).\n' +
          'Liu-Layland-Schranke für n = 3: 3 * (2^(1/3) - 1) ≈ 0,779 (77,9 %).\n' +
          'Da U = 0,833 > 0,779, schlägt der Test fehl. Weil er nur hinreichend (nicht notwendig) ist, lässt sich daraus KEINE Unplanbarkeit folgern – exakte Prüfung (RTA) nötig.\n\n' +
          'b) Iterative RTA (R_i^(n+1) = C_i + Summe ⌈R_i^n / T_j⌉ * C_j):\n' +
          '• Task A: R_A = C_A = 1 ≤ 4 (OK).\n' +
          '• Task B: R_B^0 = 2 → R_B^1 = 2 + ⌈2/4⌉*1 = 3 → R_B^2 = 2 + ⌈3/4⌉*1 = 3 (Fixpunkt, 3 ≤ 6 OK).\n' +
          '• Task C: R_C^0 = 3 → R_C^1 = 3 + ⌈3/4⌉*1 + ⌈3/6⌉*2 = 3 + 1 + 2 = 6 → R_C^2 = 3 + ⌈6/4⌉*1 + ⌈6/6⌉*2 = 3 + 2 + 2 = 7 → R_C^3 = 3 + ⌈7/4⌉*1 + ⌈7/6⌉*2 = 3 + 2 + 4 = 9 → R_C^4 = 3 + ⌈9/4⌉*1 + ⌈9/6⌉*2 = 3 + 3 + 4 = 10 → R_C^5 = 3 + ⌈10/4⌉*1 + ⌈10/6⌉*2 = 3 + 3 + 4 = 10 (Fixpunkt, 10 ≤ 12 OK).\n' +
          'Ergebnis: Alle drei Tasks halten ihre Deadlines ein → die Taskmenge ist unter RMS planbar!',
        gradingCriteria:
          'a) RMS-Reihenfolge (1 P.), korrekte Auslastung U=0,833 (2 P.), LL-Schranke 0,779 + richtige Interpretation „nur hinreichend“ (2 P.). b) R_A=1 (1 P.), R_B=3 (2 P.), korrekte Iterationsschritte bis R_C=10 (5 P.), richtiges Gesamtfazit (1 P.).',
      },
      {
        id: 'e1_q3',
        number: 3,
        chapter: '2. Scheduling Basics',
        title: 'EDF vs. LLF & Vergleich zu statischem Scheduling',
        points: 12,
        prompt:
          'a) Erklären Sie die Prioritätsvergabe bei Earliest-Deadline First (EDF) und Least-Laxity First (LLF) inkl. Laxity-Formel. (4 P.)\n' +
          'b) Gegeben: Task 1 (T=4, C=2, D=4) und Task 2 (T=6, C=3, D=6). Prüfen Sie die Planbarkeit unter EDF und beschreiben Sie den Unterschied im Ablauf zwischen EDF und LLF im Intervall [0, 4]. (4 P.)\n' +
          'c) Nennen Sie jeweils 2 Vorteile und 2 Nachteile von EDF gegenüber RMS. (4 P.)',
        modelSolution:
          'a) EDF vergibt zur Laufzeit immer die höchste Priorität an die bereite Task mit der frühesten absoluten Deadline. LLF berechnet die Schlupfzeit L_i(t) = d_i - t - c_{i,rest} und wählt die Task mit kleinster Laxity.\n' +
          'b) U = 2/4 + 3/6 = 0,5 + 0,5 = 1,0 ≤ 1,0 → unter EDF (da D=T) garantiert planbar. Bei t=0 hat Task 1 d=4 (L=2) und Task 2 d=6 (L=3). Unter EDF rechnet Task 1 direkt [0,2] durch, danach Task 2 [2,4]. Unter LLF startet Task 1 [0,1] (L_1=2, L_2 sinkt auf 2); bei t=1 haben beide Laxity 2 → LLF kann hier bereits Kontextwechsel zu Task 2 auslösen (mehr Kontextwechsel als EDF).\n' +
          'c) Vorteile EDF: bis 100 % Auslastung (optimal), fairer bei leichter Last. Nachteile EDF: Domino-Effekt bei Überlast (unvorhersagbar), höherer/schwankender Laufzeit-Overhead, schwierige Integration von Ressourcenprotokollen.',
        gradingCriteria:
          'a) EDF + LLF + Laxity-Formel (4 P.). b) U=1,0 Test (2 P.), Ablaufunterschied / mehr Kontextwechsel bei LLF (2 P.). c) 2 Vorteile + 2 Nachteile (4 P.).',
      },
      {
        id: 'e1_q4',
        number: 4,
        chapter: '3. RTOS',
        title: 'OSEK/VDX & AUTOSAR-OS',
        points: 12,
        prompt:
          'a) Worin unterscheiden sich Basic Tasks und Extended Tasks in OSEK-OS, und wie sind die Conformance Classes BCC1, BCC2, ECC1 und ECC2 definiert? (5 P.)\n' +
          'b) Welche drei Mechanismen gehören zur Timing Protection in AUTOSAR-OS, und warum gibt es dort bewusst keine „Deadline Protection“? (4 P.)\n' +
          'c) Unterscheiden Sie OSEK ISR Kategorie 1 und Kategorie 2. (3 P.)',
        modelSolution:
          'a) Basic Tasks kennen nur Suspended/Ready/Running und dürfen nicht blockieren; Extended Tasks haben zusätzlich Waiting und können auf Events warten (WaitEvent). BCC1: nur Basic, max. 1 Aktivierung/Task, eindeutige Prios. BCC2: zusätzlich Mehrfachaktivierungen & gleiche Prios. ECC1/ECC2: analog mit Extended Tasks.\n' +
          'b) 1. Execution Time Protection (Rechenzeitbudget), 2. Locking Time Protection (max. Sperrzeit für Ressourcen/Interrupts), 3. Inter-Arrival Time Protection (Mindestabstand gegen Babbling Idiots). Keine Deadline Protection, weil beim Verpassen einer Deadline nicht eindeutig ermittelbar ist, welche Task/Störer die Ursache war.\n' +
          'c) ISR Kat. 1 darf keine OS-Dienste aufrufen und löst kein Rescheduling aus (minimaler Overhead). ISR Kat. 2 darf OS-Dienste aufrufen (z. B. ActivateTask/SetEvent) und stößt am Ende ein Rescheduling an.',
        gradingCriteria:
          'a) Basic vs. Extended (2 P.), BCC1/2 & ECC1/2 (3 P.). b) 3 Mechanismen (3 P.), Begründung fehlende Deadline Protection (1 P.). c) Kat. 1 vs. Kat. 2 korrekt (3 P.).',
      },
      {
        id: 'e1_q5',
        number: 5,
        chapter: '4. Erweitertes RTS',
        title: 'PIP vs. PCP vs. IPCP & Blockiert-Zeit B_i',
        points: 14,
        prompt:
          'Drei Tasks mit statischen Prioritäten Prio(A) > Prio(B) > Prio(C) teilen sich zwei Ressourcen R1 und R2:\n' +
          '• R1 wird von A (2 ms) und C (4 ms) genutzt.\n' +
          '• R2 wird von B (3 ms) und C (5 ms) genutzt.\n\n' +
          'a) Bestimmen Sie die Ceiling Priorities von R1 und R2. (2 P.)\n' +
          'b) Berechnen Sie die maximale Blockiert-Zeit B_A, B_B und B_C sowohl für PIP als auch für PCP/IPCP. (8 P.)\n' +
          'c) Nennen Sie zwei Vorteile von IPCP gegenüber PIP. (4 P.)',
        modelSolution:
          'a) Ceiling(R1) = max(Prio(A), Prio(C)) = Prio(A). Ceiling(R2) = max(Prio(B), Prio(C)) = Prio(B).\n' +
          'b) Kritische Abschnitte von niedriger prioren Tasks:\n' +
          '• Für Task A (niedriger: B, C): usage(R1, A) = 1 (C nutzt R1 für 4 ms), usage(R2, A) = 0 (nur B und C nutzen R2, beide < A). Also B_A(PIP) = 4 ms und B_A(PCP/IPCP) = 4 ms.\n' +
          '• Für Task B (niedriger: C): usage(R1, B) = 1 (C < B und A ≥ B → 4 ms), usage(R2, B) = 1 (C < B und B ≥ B → 5 ms).\n' +
          '  → Bei PIP (Summe): B_B(PIP) = 4 + 5 = 9 ms.\n' +
          '  → Bei PCP/IPCP (Maximum): B_B(PCP/IPCP) = max(4, 5) = 5 ms.\n' +
          '• Für Task C (keine niedriger prioren Tasks): B_C = 0 ms bei beiden.\n' +
          'c) Vorteile IPCP: 1. Max. einfache Blockierung (Maximum statt Summe in B_i), 2. Deadlock-Freiheit garantiert, 3. Einfacher zu implementieren als Original-PCP.',
        gradingCriteria:
          'a) Ceilings korrekt (2 P.). b) B_A=4 (2 P.), B_B PIP=9 & PCP/IPCP=5 (5 P.), B_C=0 (1 P.). c) 2 korrekte Vorteile (4 P.).',
      },
      {
        id: 'e1_q6',
        number: 6,
        chapter: '4. Erweitertes RTS',
        title: 'Multiprozessor-Scheduling: Dhall-Effekt & LLREF',
        points: 10,
        prompt:
          'a) Was unterscheidet partitioniertes von globalem Multiprozessor-Scheduling (je 1 Vor-/Nachteil)? (4 P.)\n' +
          'b) Erklären Sie den Dhall-Effekt und was er für die Optimalität von globalem EDF auf m Kernen bedeutet. (3 P.)\n' +
          'c) Wie arbeitet LLREF grundsätzlich und warum wird es in der Praxis kaum eingesetzt? (3 P.)',
        modelSolution:
          'a) Partitioniert: feste Zuteilung von Tasks auf Kerne vorab (Vorteil: normale Single-Core-Analyse/kein Migrations-Overhead; Nachteil: Allokation NP-schwer, verschenkte Restkapazität). Global: gemeinsame Queue, Tasks migrieren zwischen Kernen (Vorteil: theoretisch bessere Auslastung; Nachteil: Migrations-/Cache-Overhead, nicht optimal mit klassischem EDF).\n' +
          'b) Dhall-Effekt: m kurze Tasks mit kleiner Auslastung + 1 lange Task (U knapp über 1) können unter globalem EDF trotz riesiger freier Gesamtkapazität auf m Kernen Deadlines verpassen → globales EDF ist auf Multicore NICHT optimal.\n' +
          'c) LLREF teilt Zeit in TL-Planes (zwischen Deadlines) und wählt immer die m Tasks mit größter lokaler Restlaufzeit (optimal bis U ≤ m für D=T). Praxisproblem: extrem viele Kontextwechsel/winzige Zeitscheiben (hoher Overhead) und nicht work-conserving.',
        gradingCriteria:
          'a) Partitioniert vs. Global (4 P.). b) Dhall-Effekt + Konsequenz (3 P.). c) LLREF Prinzip + Praxisproblem (3 P.).',
      },
      {
        id: 'e1_q7',
        number: 7,
        chapter: '5. Verteilte Systeme',
        title: 'Uhrensynchronisation & Byzantinische Fehler',
        points: 10,
        prompt:
          'a) Zwei verteilte Steuergeräte haben jeweils eine maximale Uhrendrift von δ = 10^-5 (10 ppm). Die maximal erlaubte Abweichung beträgt Δ = 2 ms, die Restabweichung nach einer Synchronisation Δ_s = 0,2 ms. Berechnen Sie das maximale Synchronisationsintervall S. (4 P.)\n' +
          'b) Grenzen Sie den Cristian-Algorithmus vom Berkeley-Algorithmus ab (extern/intern, zentral/verteilt). (3 P.)\n' +
          'c) Wie viele Knoten n sind mindestens nötig, um f = 2 byzantinische Uhrenfehler zu tolerieren, und warum darf eine Uhr bei der Korrektur niemals zurückgestellt werden? (3 P.)',
        modelSolution:
          'a) S < (Δ - Δ_s) / (2 * δ) = (2 ms - 0,2 ms) / (2 * 10^-5) = (1,8 * 10^-3 s) / (2 * 10^-5) = 90 Sekunden.\n' +
          'b) Cristian: extern & verteilt (Client fragt externen Zeitserver ab, schätzt Laufzeit als (T2-T1)/2). Berkeley: intern & zentral (Master fragt Differenzen aller Knoten ab, bildet Durchschnitt und sendet individuelle Korrekturen; Single Point of Failure).\n' +
          'c) Bedingung n > 3f → für f = 2 gilt n > 6 → mindestens n = 7 Knoten. Uhren dürfen nie zurückgestellt werden, um Kausalität/Monotonie zu wahren (keine doppelten/rückwärts laufenden Zeitstempel oder übersprungene Timer).',
        gradingCriteria:
          'a) Formel (2 P.) + richtiges Ergebnis 90 s (2 P.). b) Cristian vs. Berkeley korrekt (3 P.). c) n=7 (1,5 P.) + Kausalität/Monotonie (1,5 P.).',
      },
      {
        id: 'e1_q8',
        number: 8,
        chapter: '5. Verteilte Systeme',
        title: 'CAN-Arbitrierung & FlexRay-Zyklus',
        points: 8,
        prompt:
          'a) Zwei CAN-Knoten senden gleichzeitig die 11-Bit-IDs 0x1A4 (001 1010 0100) und 0x1A2 (001 1010 0010). Welcher Knoten gewinnt die Arbitrierung und an welcher Bitposition bricht der Verlierer ab? (4 P.)\n' +
          'b) Nennen Sie die vier Segmente eines FlexRay-Kommunikationszyklus und erklären Sie kurz den Unterschied zwischen statischem und dynamischem Segment. (4 P.)',
        modelSolution:
          'a) Bei CAN ist 0 dominant und 1 rezessiv (kleinere ID gewinnt). Beide IDs sind in den ersten 8 Bits identisch (00110100). Am 9. Bit (MSB=1 gezählt, bzw. Bit-Wert 2^2) sendet 0x1A4 eine 1 (rezessiv) und 0x1A2 eine 0 (dominant). 0x1A2 gewinnt zerstörungsfrei, 0x1A4 bricht sofort ab und hört zu.\n' +
          'b) 4 Segmente: 1. Statisches Segment (TDMA, feste Slots mit Übertragungsgarantie), 2. Dynamisches Segment (FTDMA mit Minislots, flexibel/eventgesteuert ohne Garantie), 3. Symbol Window, 4. Network Idle Time (NIT für Uhrensynchronisation).',
        gradingCriteria:
          'a) Gewinner 0x1A2 + Begründung 0 dominant + richtige Bitposition (4 P.). b) Alle 4 Segmente (2 P.) + TDMA vs. FTDMA (2 P.).',
      },
    ],
  },
  {
    id: 'ez_mock_2',
    title: 'Probeklausur 2: Vertiefung & Hauptklausur-Niveau',
    subtitle: 'Anspruchsvolle Simulation für die Hauptklausur am 21. Januar (inkl. Audsley, Jitter, POSIX & Design)',
    targetDateLabel: '21.01.2027',
    durationMinutes: 90,
    totalPoints: 90,
    difficulty: 'Hauptklausur-Niveau',
    questions: [
      {
        id: 'e2_q1',
        number: 1,
        chapter: '2. Scheduling Basics',
        title: 'DMS, vereinfachte RTA & Audsley Assign_Pri',
        points: 14,
        prompt:
          'Gegeben sind drei Tasks mit D_i ≤ T_i:\n' +
          '• T1: T=10, C=2, D=5\n' +
          '• T2: T=8, C=2, D=7\n' +
          '• T3: T=20, C=5, D=15\n\n' +
          'a) Warum ist der Liu-Layland-Test hier nicht anwendbar? Welches statische Verfahren ist hier optimal? (3 P.)\n' +
          'b) Berechnen Sie für T3 sowohl die vereinfachte RTA (nach Audsley) als auch die exakte iterative RTA (unter DMS-Prioritäten) und vergleichen Sie beide Ergebnisse. (7 P.)\n' +
          'c) Erklären Sie die Grundidee des Algorithmus Assign_Pri (Audsley) und warum die Suche von der niedrigsten Priorität aus optimal ist. (4 P.)',
        modelSolution:
          'a) Liu-Layland setzt D_i = T_i voraus (hier gilt D_i < T_i). Optimal unter statischen Prioritäten für D_i ≤ T_i ist Deadline-Monotonic Scheduling (DMS: Prio(T1) > Prio(T2) > Prio(T3)).\n' +
          'b) Vereinfachte RTA für T3 (setzt D_3=15 ein): R_3 = 5 + ⌈15/10⌉*2 + ⌈15/8⌉*2 = 5 + 2*2 + 2*2 = 13 ≤ 15 (planbar).\n' +
          'Exakte iterative RTA für T3: R^0 = 5 → R^1 = 5 + ⌈5/10⌉*2 + ⌈5/8⌉*2 = 5 + 2 + 2 = 9 → R^2 = 5 + ⌈9/10⌉*2 + ⌈9/8⌉*2 = 5 + 2 + 4 = 11 → R^3 = 5 + ⌈11/10⌉*2 + ⌈11/8⌉*2 = 5 + 4 + 4 = 13 → R^4 = 13 (Fixpunkt, 13 ≤ 15). Beide zeigen Planbarkeit; allgemein kann die vereinfachte RTA die Interferenz aber überschätzen (nur hinreichend).\n' +
          'c) Assign_Pri weist von der niedrigsten Priorität K=1 nach oben jeweils eine Task zu, die an Stelle K per RTA ihre Deadline einhält. Das ist optimal, weil die Reihenfolge der höherprioren Tasks (K+1..N) für RTA(K) irrelevant ist.',
        gradingCriteria:
          'a) D<T + DMS (3 P.). b) Vereinfachte RTA=13 (2 P.), exakte Iteration bis 13 (4 P.), Vergleich hinreichend vs. exakt (1 P.). c) Assign_Pri Ablauf + Optimalitätsbegründung (4 P.).',
      },
      {
        id: 'e2_q2',
        number: 2,
        chapter: '3. RTOS',
        title: 'POSIX Scheduling, Lost Update & Local Drift',
        points: 12,
        prompt:
          'a) Vergleichen Sie die drei POSIX-Scheduling-Policies SCHED_FIFO, SCHED_RR und SCHED_OTHER. (4 P.)\n' +
          'b) Erklären Sie am Beispiel `count++`, wie ein Lost Update entsteht und wie ein binäres Semaphor (Mutex) dies verhindert. (4 P.)\n' +
          'c) Warum sollte man auf Zeitpunkte nicht per Busy Waiting oder relativem `sleep(T)` warten, und wie verhindert man Local Drift? (4 P.)',
        modelSolution:
          'a) SCHED_FIFO: höchste Prio läuft bis Blockieren/Terminieren/Verdrängen, FIFO bei gleicher Prio. SCHED_RR: wie FIFO, aber Zeitscheibenwechsel bei gleicher Prio. SCHED_OTHER: nicht-echtzeitfähiges Standard-Scheduling.\n' +
          'b) `count++` besteht aus read–modify–write. Wird Thread 1 zwischen Lesen und Schreiben von Thread 2 verdrängt, überschreibt der spätere Write die Erhöhung des anderen. Ein Mutex (DOWN/UP atomar) erzwingt wechselseitigen Ausschluss im kritischen Abschnitt.\n' +
          'c) Busy Waiting blockiert die CPU für andere Tasks. Relatives `sleep(T)` summiert Ausführungs- und Verzögerungszeiten zu einem Local Drift auf. Lösung: absolute Wartezeitpunkte (`delay_until` / `clock_nanosleep(..., TIMER_ABSTIME, ...)` / `SetAbsAlarm`).',
        gradingCriteria:
          'a) Alle 3 Policies (4 P.). b) Read-Modify-Write + Mutex (4 P.). c) Busy Waiting + Local Drift + absolute Timer (4 P.).',
      },
      {
        id: 'e2_q3',
        number: 3,
        chapter: '4. Erweitertes RTS',
        title: 'Release Jitter J_i, Offsets & OS-Overhead in der RTA',
        points: 14,
        prompt:
          'a) Definieren Sie Release Jitter J_i und geben Sie an, wie er in die erweiterte RTA-Formel einfließt (sowohl für höherpriore Tasks j als auch für Task i selbst). (5 P.)\n' +
          'b) Welche zwei Auswirkungen haben feste Offsets O_i auf die Echtzeitanalyse? (3 P.)\n' +
          'c) Wie werden Context-Switch-Zeit C_SW, Queue-Overhead C_queue und der periodische OS-Timer-Tick (C_CLK, T_CLK) in der erweiterten RTA berücksichtigt? (6 P.)',
        modelSolution:
          'a) J_i = t_latest - t_earliest (Schwankung des Aktivierungszeitpunkts). In der RTA wird zuerst w_i^(n+1) = B_i + C_i + ∑_{j ∈ hp(i)} ⌈(w_i^n + J_j) / T_j⌉ * C_j berechnet (Jitter J_j vergrößert Störfenster), und am Ende wird der eigene Jitter addiert: R_i = w_i + J_i.\n' +
          'b) Der Critical Instant (alle starten bei t=0) gilt nicht mehr; dadurch kann der Worst-Case besser sein, aber das Auffinden des exakten Worst-Case wird NP-schwer.\n' +
          'c) Pro Unterbrechung durch höherpriore Tasks: + 2*C_SW (Hin- und Rückwechsel); für Task-Aktivierungen: + C_queue; periodischer OS-Tick wird als hochpriore Task mit Ausführungszeit C_CLK und Periode T_CLK modelliert.',
        gradingCriteria:
          'a) Definition + korrekte Formel mit w_i + J_j und + J_i (5 P.). b) Kein Critical Instant + NP-schwer (3 P.). c) 2*C_SW, C_queue, OS-Tick (6 P.).',
      },
      {
        id: 'e2_q4',
        number: 4,
        chapter: '4. Erweitertes RTS',
        title: 'Multicore-Anomalien & Ressourcen-Sperren auf Multiprozessoren',
        points: 10,
        prompt:
          'a) Was versteht man unter Scheduling-Anomalien auf Multiprozessoren (nennen Sie 2 konkrete Beispiele, die paradoxerweise zu längerer Laufzeit führen)? (5 P.)\n' +
          'b) Warum funktionieren klassisches PIP und PCP auf Multiprozessoren nicht mehr zuverlässig, und wie synchronisiert man stattdessen? (5 P.)',
        modelSolution:
          'a) Bei statischen Prioritäten mit Präzedenzbeziehungen auf Multiprozessoren können: 1. mehr Prozessoren, 2. kürzere Ausführungszeiten einzelner Tasks oder 3. weniger Präzedenzbedingungen paradoxerweise zu einer längeren Gesamtlaufzeit bzw. Deadline-Verletzungen führen.\n' +
          'b) Auf Multiprozessoren läuft eine niedrigpriore Task ggf. parallel auf einem anderen Kern – eine Prioritätsanhebung auf Kern 1 beschleunigt sie auf Kern 2 nicht bzw. blockiert Remote-Kerne. Stattdessen nutzt man z. B. Spin Locks (Busy Waiting) und addiert die maximale Spin-Wartezeit direkt auf C_i (oder Multiprozessor-PCP/FMLP).',
        gradingCriteria:
          'a) Erklärung + 2 konkrete Anomalie-Beispiele (5 P.). b) Begründung Parallelität anderer Kern (3 P.) + Spin Locks/Wartezeit in C_i (2 P.).',
      },
      {
        id: 'e2_q5',
        number: 5,
        chapter: '5. Verteilte Systeme',
        title: 'Byzantinischer Uhren-Algorithmus (Rechenbeispiel)',
        points: 10,
        prompt:
          'In einem verteilten System mit 4 Knoten (K1–K4) gilt eine maximal erlaubte Abweichung Δ = 5 ms. Knoten K1 (eigene Uhr: 100 ms) liest folgende Uhrzeiten ein:\n' +
          '• K1: 100 ms, K2: 102 ms, K3: 98 ms, K4: 135 ms (byzantinisch defekt).\n\n' +
          'a) Berechnen Sie die neue korrigierte Uhrzeit von K1 nach dem byzantinischen Uhren-Algorithmus aus der Vorlesung. (5 P.)\n' +
          'b) Begründen Sie, warum 4 Knoten genau f = 1 byzantinischen Fehler tolerieren, und unterscheiden Sie Offset- vs. Steigungskorrektur. (5 P.)',
        modelSolution:
          'a) Abweichungen zu K1 (100 ms): |100-100|=0 ≤ 5 (behalten), |102-100|=2 ≤ 5 (behalten), |98-100|=2 ≤ 5 (behalten), |135-100|=35 > 5 → wird durch eigenen Wert 100 ms ersetzt!\n' +
          'Mittelwert: (100 + 102 + 98 + 100) / 4 = 400 / 4 = 100 ms.\n' +
          'b) Bedingung n > 3f: 4 > 3*1 = 3 ist erfüllt (für f=2 bräuchte man n ≥ 7). Offset-Korrektur stellt nur die aktuelle Uhrzeit nach (Symptom); Steigungskorrektur passt die Taktrate/Frequenz an (bekämpft die Ursache / Drift).',
        gradingCriteria:
          'a) Ausreißer 135 durch 100 ersetzt (3 P.), korrekter Mittelwert 100 ms (2 P.). b) n>3f Nachweis (2 P.) + Offset vs. Steigung (3 P.).',
      },
      {
        id: 'e2_q6',
        number: 6,
        chapter: '5. Verteilte Systeme',
        title: 'CAN vs. TTP vs. FlexRay für X-by-Wire',
        points: 10,
        prompt:
          'a) Warum ist der klassische CAN-Bus für sicherheitskritische X-by-Wire-Systeme (z. B. Steer-by-Wire) ungeeignet? (4 P.)\n' +
          'b) Wozu dient Bit-Stuffing bei CAN und wie verändert es die maximale Rahmenlänge? (3 P.)\n' +
          'c) Welchen Vorteil hat FlexRay gegenüber rein zeitgesteuertem TTP? (3 P.)',
        modelSolution:
          'a) Bei CAN (eventgesteuert) gibt es echte garantierte Antwortzeiten praktisch nur für die höchste Priorität; nicht-deterministische Reihenfolge, empfindlich gegen Jitter, fehlende Buswächter/Redundanz gegen Babbling Idiots.\n' +
          'b) Nach 5 gleichen Bits wird ein inverses Bit eingefügt, um genügend Signalflanken für die Taktsynchronisation sicherzustellen. Dadurch verlängert sich der Frame im Worst-Case (größere maximale Übertragungszeit / WCET).\n' +
          'c) TTP ist rein zeitgesteuert (TDMA) und unflexibel (ungenutzte Slots verfallen, kaum sporadische Daten). FlexRay kombiniert ein garantiertes statisches Segment (TDMA) mit einem flexiblen dynamischen Segment (FTDMA) und bietet 2 Kanäle + 10 Mbit/s.',
        gradingCriteria:
          'a) Mind. 2 fundierte Gründe gegen CAN bei X-by-Wire (4 P.). b) Flanken/Taktsync + Frameverlängerung (3 P.). c) Hybrid statisch+dynamisch vs. starres TTP (3 P.).',
      },
      {
        id: 'e2_q7',
        number: 7,
        chapter: '6. Design',
        title: 'WCET-Bestimmung & Hardware-Einflüsse',
        points: 10,
        prompt:
          'a) Warum reicht reines Messen (Testing) zur Bestimmung der Worst-Case Execution Time (WCET) bei harten Echtzeitsystemen nicht aus? (4 P.)\n' +
          'b) Welche Hardware-Features moderner Prozessoren erschweren eine statische WCET-Analyse massiv (nennen Sie 3) und wie geht man in der Praxis damit um? (6 P.)',
        modelSolution:
          'a) Messen erfasst nur tatsächlich getestete Eingaben und Hardware-Zustände – der echte Worst-Case-Pfad (inkl. ungünstigster Cache-/Pipeline-Zustände) wird leicht verpasst, sodass Messwerte die wahre WCET unterschätzen.\n' +
          'b) Erschwerende Hardware-Features: 1. Caches (Cache-Hit vs. Miss), 2. Pipelines & Out-of-Order-Execution, 3. Branch Prediction / Sprungvorhersage, 4. Spekulative Ausführung / gemeinsame Busse auf Multicore. Praxis: statische Code-/Pfadanalyse (z. B. aiT) + konservative obere Schranken (oder einfachere deterministische Echtzeit-MCUs / Scratchpad-RAM).',
        gradingCriteria:
          'a) Unterschätzung / nicht alle Pfade & Zustände messbar (4 P.). b) 3 Hardware-Features (3 P.) + statische Analyse / konservative Schranken (3 P.).',
      },
      {
        id: 'e2_q8',
        number: 8,
        chapter: '6. Design',
        title: 'Programmiersprachen & Real-Time Java (RTSJ)',
        points: 10,
        prompt:
          'a) Warum ist Standard-Java für harte Echtzeitsysteme ungeeignet (nennen Sie 3 Gründe)? (5 P.)\n' +
          'b) Welche zentralen Erweiterungen führt die Real-Time Specification for Java (RTSJ) ein, um Echtzeitfähigkeit zu erreichen? (5 P.)',
        modelSolution:
          'a) 1. Unvorhersagbare Pausen durch Garbage Collection (GC), 2. JIT-Kompilierung / dynamisches Nachladen von Klassen zur Laufzeit, 3. Unzureichende Thread-Prioritäten (nur 10 Stufen, kein striktes Priority Scheduling / kein PIP/PCP).\n' +
          'b) RTSJ ergänzt: NoHeapRealtimeThread + Immortal/Scoped Memory (umgeht GC), mindestens 28 strikte Echtzeit-Prioritäten, Priority Inheritance / Ceiling, hochauflösende Timer & asynchrone Ereignisbehandlung.',
        gradingCriteria:
          'a) 3 korrekte Gründe (5 P.). b) Speicherbereiche ohne GC + strikte Prioritäten/PIP/Timer (5 P.).',
      },
    ],
  },
  {
    id: 'ez_mock_3',
    title: 'Rechen-Sprint: Wdh-Fragen & Formeln (30 Min)',
    subtitle: 'Kompakter Rechenteil aus Wdh-Fragen.pdf: EDF-WCRT, FlexRay FTM, CAN Bit-Stuffing & Clock Sync',
    targetDateLabel: '07.01.2027',
    durationMinutes: 30,
    totalPoints: 40,
    difficulty: 'Übungsklausur',
    questions: [
      {
        id: 'e3_q1',
        number: 1,
        chapter: '2. Scheduling Basics',
        title: 'EDF-Planbarkeit & WCRT über die Hyperperiode',
        points: 10,
        prompt:
          'Gegeben sind drei periodische Tasks unter EDF mit D_i = T_i:\n' +
          '• T1: T = 4, C = 1\n' +
          '• T2: T = 6, C = 2\n' +
          '• T3: T = 12, C = 4\n\n' +
          'a) Prüfen Sie die Planbarkeit unter EDF und bestimmen Sie die Hyperperiode H. (4 P.)\n' +
          'b) Erklären Sie, warum die klassische statische RTA bei EDF nicht direkt anwendbar ist, und wie stattdessen die Worst-Case Response Time (WCRT) einer Task ermittelt wird. (6 P.)',
        modelSolution:
          'a) Auslastung U = 1/4 + 2/6 + 4/12 = 0,25 + 0,333 + 0,333 = 0,917 ≤ 1,0. Da D_i = T_i gilt, ist die Taskmenge unter EDF garantiert planbar. Hyperperiode H = kgV(4, 6, 12) = 12.\n' +
          'b) Bei EDF ändern sich die Prioritäten dynamisch zur Laufzeit abhängig von der aktuellen absoluten Deadline – es gibt keine feste Menge höherpriorer Tasks hp(i). Daher ermittelt man die WCRT über eine Simulation bzw. ein Gantt-Diagramm über die gesamte Hyperperiode H = kgV(T_i) und liest die maximale Antwortzeit aller Instanzen der Task ab.',
        gradingCriteria:
          'a) U = 0,917 ≤ 1,0 (2 P.), H = 12 (2 P.). b) Dynamische Prioritäten / kein festes hp(i) (3 P.), Simulation/Gantt über Hyperperiode (3 P.).',
      },
      {
        id: 'e3_q2',
        number: 2,
        chapter: '5. Verteilte Systeme',
        title: 'FlexRay Fault-Tolerant Midpoint (FTM) mit 10 Sync-Frames',
        points: 10,
        prompt:
          'Ein FlexRay-Knoten empfängt in einem Zyklus 10 Sync-Frames und misst folgende lokale Abweichungen (in Microticks):\n' +
          '6, 3, -1, 0, -4, 5, 1, 3, -2, 5\n\n' +
          'a) Berechnen Sie Schritt für Schritt den FTM-Korrekturwert (Sortieren, Streichen der Extremwerte, Midpoint). (6 P.)\n' +
          'b) In welchem Segment und in welchen Zyklen (gerade/ungerade) wird die Offset-Korrektur angewendet, und wie wird die Steigungskorrektur (Rate Correction) verteilt? (4 P.)',
        modelSolution:
          'a) Sortierte Werte: -4, -2, -1, 0, 1, 3, 3, 5, 5, 6.\n' +
          'Da ≥ 8 Sync-Frames vorliegen (hier 10), werden die 2 kleinsten (-4, -2) und die 2 größten (5, 6) Werte gestrichen.\n' +
          'Verbleibende Werte: -1, 0, 1, 3, 3, 5.\n' +
          'FTM-Midpoint = (min + max) / 2 = (-1 + 5) / 2 = +2 Microticks.\n' +
          'b) Die Offset-Korrektur erfolgt in der Network Idle Time (NIT) ungerader Zyklen; die Steigungskorrektur wird gleichmäßig über den nächsten geraden und ungeraden Zyklus verteilt.',
        gradingCriteria:
          'a) Korrekt sortiert (1 P.), richtige Regel k=2 ab 8 Frames (2 P.), Restwerte -1..5 (1 P.), Midpoint = +2 (2 P.). b) NIT in ungeraden Zyklen (2 P.), Rate Correction über geraden + ungeraden Zyklus (2 P.).',
      },
      {
        id: 'e3_q3',
        number: 3,
        chapter: '5. Verteilte Systeme',
        title: 'CAN 11-Bit Worst-Case-Übertragungsdauer & Bit-Stuffing',
        points: 10,
        prompt:
          'Ein Standard-CAN-Datenframe (11-Bit-ID) trägt DF = 8 Byte Nutzdaten auf einem 500 kbit/s Bus.\n\n' +
          'a) Berechnen Sie mit der Vorlesungsformel die maximale Anzahl Stuff-Bits, die maximale Gesamtlänge in Bit sowie die Worst-Case-Übertragungsdauer C_i in Millisekunden. (6 P.)\n' +
          'b) Warum führt eine sehr kleine ID wie `00000110011` direkt nach dem Start-of-Frame-Bit (SOF = `0`) zu einem Stuff-Bit? (4 P.)',
        modelSolution:
          'a) Formel: C_i = (⌊(34 + 8 · DF) / 5⌋ + 47 + 8 · DF) · t_bit.\n' +
          'Für DF = 8 Byte: 8 · 8 = 64 Bit Nutzdaten.\n' +
          'Max. Stuff-Bits = ⌊(34 + 64) / 5⌋ = ⌊98 / 5⌋ = 19 Bit.\n' +
          'Gesamtlänge = 19 + 47 + 64 = 130 Bit.\n' +
          'Bei 500 kbit/s gilt t_bit = 2 µs → C_i = 130 · 2 µs = 260 µs = 0,26 ms.\n' +
          'b) Beim CAN-Bit-Stuffing wird nach 5 gleichen Bits in Folge automatisch ein inverses Bit eingefügt, um genügend Signalflanken für die Taktsynchronisation sicherzustellen. Da SOF = `0` und die ersten 5 ID-Bits `00000` zusammen sechs Nullen ergeben, wird nach dem 5. Null-Bit ein `1`-Stuff-Bit eingeschoben.',
        gradingCriteria:
          'a) Korrekte Formel (2 P.), 19 Stuff-Bits & 130 Bit gesamt (2 P.), 0,26 ms bei 500 kbit/s (2 P.). b) 5-gleiche-Bits-Regel + SOF=0 + Flanken/Sync (4 P.).',
      },
      {
        id: 'e3_q4',
        number: 4,
        chapter: '5. Verteilte Systeme',
        title: 'Maximales Synchronisationsintervall & Monotonie-Gebot',
        points: 10,
        prompt:
          'In einem verteilten Steuergeräteverbund darf die maximale Abweichung zwischen zwei lokalen Uhren Δ = 2 ms nicht überschreiten. Die Quarze haben eine maximale Driftrate δ = 5 · 10^-5 s/s; nach einer Synchronisation verbleibt eine Restabweichung von Δ_s = 0,2 ms.\n\n' +
          'a) Berechnen Sie das maximale Synchronisationsintervall S in Sekunden und begründen Sie den Faktor 2 im Nenner. (6 P.)\n' +
          'b) Ein Knoten stellt fest, dass seine lokale Uhr 8 ms vorgeht. Warum darf er die Uhr nicht einfach um 8 ms zurückstellen, und wie korrigiert man stattdessen korrekt? (4 P.)',
        modelSolution:
          'a) Formel: S < (Δ - Δ_s) / (2 · δ) = (2 · 10^-3 - 0,2 · 10^-3) / (2 · 5 · 10^-5) = 1,8 · 10^-3 / 10^-4 = 18 Sekunden.\n' +
          'Der Faktor 2·δ entsteht im Worst-Case, wenn zwei Uhren in entgegengesetzte Richtungen auseinanderdriften (+δ und -δ).\n' +
          'b) Ein Zurückstellen verletzt das Monotonie-/Kausalitätsgebot (Zeitstempel könnten rückwärts laufen, negative Zeitdifferenzen, doppelte Timer-Auslösungen). Stattdessen wird die Uhr graduell verlangsamt (Frequenzteiler / Rate Adjustment), bis der Vorsprung ohne Zeitsprung abgebaut ist.',
        gradingCriteria:
          'a) Korrekte Formel & Wert S < 18 s (4 P.), Begründung 2·δ (2 P.). b) Monotonie/Kausalität (2 P.), graduelles Verlangsamen statt Sprung (2 P.).',
      },
    ],
  },
];
