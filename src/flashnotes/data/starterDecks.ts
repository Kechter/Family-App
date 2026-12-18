import ezAutomobileRaw from './ez_automobile.md?raw';
import projekteInterviewRaw from './projekte_interview.md?raw';
import codingInterviewRaw from './coding_interview.md?raw';
import systemDesignRaw from './system_design.md?raw';
import sqlDatenbankenRaw from './sql_datenbanken.md?raw';
import gitDockerDevopsRaw from './git_docker_devops.md?raw';
import allgemeinwissenRaw from './allgemeinwissen.md?raw';

export type StarterDeckId =
  | 'ez_automobile'
  | 'projekte_interview'
  | 'coding_interview'
  | 'system_design'
  | 'sql_datenbanken'
  | 'git_docker_devops'
  | 'allgemeinwissen';

export type DeckGroupId = 'uni' | 'career' | 'general';

export interface StarterDeckDefinition {
  id: StarterDeckId;
  title: string;
  matchKeyword: string;
  icon: string;
  color: string;
  group: DeckGroupId;
  description: string;
  examDate: string | null;
  markdown: string;
}

export const DECK_GROUP_LABELS: Record<DeckGroupId, string> = {
  uni: 'Uni & Klausur',
  career: 'Karriere & Coding',
  general: 'Wissen & Sonstiges',
};

export const STARTER_DECKS: StarterDeckDefinition[] = [
  {
    id: 'ez_automobile',
    title: 'Echtzeitsysteme im Automobil',
    matchKeyword: 'echtzeitsysteme',
    icon: '🚗',
    color: '#9E2A2B',
    group: 'uni',
    description: 'Master-Klausur (07.01.2027) – Scheduling, RTOS, verteilte Systeme',
    examDate: '2027-01-07',
    markdown: ezAutomobileRaw,
  },
  {
    id: 'projekte_interview',
    title: 'Projekte & Tech-Interview',
    matchKeyword: 'projekte & tech-interview',
    icon: '💼',
    color: '#2563EB',
    group: 'career',
    description: 'RAG-Pipeline, FitVoice, Night Protocol, Angular/.NET Core & STAR',
    examDate: null,
    markdown: projekteInterviewRaw,
  },
  {
    id: 'coding_interview',
    title: 'Coding-Basics & Patterns',
    matchKeyword: 'coding-basics',
    icon: '💻',
    color: '#0D9488',
    group: 'career',
    description: 'AI-Detox: TypeScript, HashMap, Two Pointers, Async & Bug-Hunting',
    examDate: null,
    markdown: codingInterviewRaw,
  },
  {
    id: 'system_design',
    title: 'System Design & Architektur',
    matchKeyword: 'system design',
    icon: '🏗️',
    color: '#EA580C',
    group: 'career',
    description: 'REST/GraphQL/WebSockets, Caching, Queues, JWT, CORS & CAP',
    examDate: null,
    markdown: systemDesignRaw,
  },
  {
    id: 'sql_datenbanken',
    title: 'SQL & Datenbanken',
    matchKeyword: 'sql & datenbanken',
    icon: '🗄️',
    color: '#0284C7',
    group: 'career',
    description: 'JOINs, Indizes, EXPLAIN, ACID, Postgres & Supabase RLS',
    examDate: null,
    markdown: sqlDatenbankenRaw,
  },
  {
    id: 'git_docker_devops',
    title: 'Git, Docker & DevOps',
    matchKeyword: 'git, docker',
    icon: '🛠️',
    color: '#4F46E5',
    group: 'career',
    description: 'Rebase vs. Merge, Multi-Stage Dockerfiles, CI/CD & Secrets',
    examDate: null,
    markdown: gitDockerDevopsRaw,
  },
  {
    id: 'allgemeinwissen',
    title: 'Allgemeinwissen',
    matchKeyword: 'allgemeinwissen',
    icon: '🌍',
    color: '#7C3AED',
    group: 'general',
    description: '670 Quiz- & Faktenkarten (Biologie, Geschichte, Geografie, Technik …)',
    examDate: null,
    markdown: allgemeinwissenRaw,
  },
];

export function classifyDocumentGroup(title: string): DeckGroupId {
  const lower = title.toLowerCase();
  if (
    lower.includes('echtzeitsysteme') ||
    lower.includes('klausur') ||
    lower.includes('uni') ||
    lower.includes('master') ||
    lower.includes('neuro') ||
    lower.includes('hci') ||
    lower.includes('pervasive')
  ) {
    return 'uni';
  }
  if (
    lower.includes('interview') ||
    lower.includes('coding') ||
    lower.includes('projekt') ||
    lower.includes('leetcode') ||
    lower.includes('angular') ||
    lower.includes('typescript') ||
    lower.includes('system design') ||
    lower.includes('sql') ||
    lower.includes('docker') ||
    lower.includes('git')
  ) {
    return 'career';
  }
  return 'general';
}
