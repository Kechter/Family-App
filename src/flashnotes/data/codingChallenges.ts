export type CodingLanguage = 'typescript' | 'python' | 'csharp';

export type CodingSkillId =
  | 'arrays'
  | 'hashmap'
  | 'strings_stack'
  | 'two_pointers'
  | 'async'
  | 'debugging';

export type CodingDifficulty = 'easy' | 'medium';

export interface CodingSkillMeta {
  id: CodingSkillId;
  order: number;
  title: string;
  subtitle: string;
  icon: string;
  accentClass: string;
}

export interface CodingChallenge {
  id: string;
  skillId: CodingSkillId;
  title: string;
  difficulty: CodingDifficulty;
  concept: string;
  description: string;
  examples: string[];
  starterCode: Record<CodingLanguage, string>;
  hints: string[];
  referenceSolution: Record<CodingLanguage, string>;
  targetComplexity: string;
  isAiGenerated?: boolean;
}

export const CODING_SKILLS: CodingSkillMeta[] = [
  {
    id: 'arrays',
    order: 1,
    title: 'Arrays & Transformation',
    subtitle: 'map, filter, reduce, Sortieren & Immutability',
    icon: '🧱',
    accentClass: 'from-sky-500 to-indigo-500',
  },
  {
    id: 'hashmap',
    order: 2,
    title: 'HashMap & Set Patterns',
    subtitle: 'O(1)-Lookup, Two Sum, Frequency Counter, Gruppieren',
    icon: '🗺️',
    accentClass: 'from-emerald-500 to-teal-500',
  },
  {
    id: 'strings_stack',
    order: 3,
    title: 'Strings & Stack',
    subtitle: 'Klammern prüfen, Zeichen zählen, Text bereinigen',
    icon: '📚',
    accentClass: 'from-violet-500 to-purple-500',
  },
  {
    id: 'two_pointers',
    order: 4,
    title: 'Two Pointers & Sliding Window',
    subtitle: 'Palindrom, Teilfenster, sortierte Arrays in O(n)',
    icon: '🎯',
    accentClass: 'from-amber-500 to-orange-500',
  },
  {
    id: 'async',
    order: 5,
    title: 'Async & Praxis-Logik',
    subtitle: 'Promise.all, Retry, Debounce & API-Daten',
    icon: '⚡',
    accentClass: 'from-cyan-500 to-blue-600',
  },
  {
    id: 'debugging',
    order: 6,
    title: 'Bug-Hunting & Code-Review',
    subtitle: 'Kaputten Code lesen, Bugs finden & sauber fixen',
    icon: '🐛',
    accentClass: 'from-rose-500 to-pink-600',
  },
];

export const STARTER_CODING_CHALLENGES: CodingChallenge[] = [
  // 1. Arrays & Transformation
  {
    id: 'arr_active_names',
    skillId: 'arrays',
    title: 'Aktive Nutzer filtern & sortieren',
    difficulty: 'easy',
    concept: 'filter, map, immutable sort',
    description:
      'Gegeben ist ein Array von Nutzern `{ name: string; active: boolean; score: number }`. Gib ein neues Array mit den Namen aller aktiven Nutzer zurück – absteigend sortiert nach `score`. Das Eingabe-Array darf NICHT mutiert werden!',
    examples: [
      'Input: [{name:"Max", active:true, score:10}, {name:"Lea", active:false, score:50}, {name:"Tom", active:true, score:30}] → Output: ["Tom", "Max"]',
    ],
    starterCode: {
      typescript: `type User = { name: string; active: boolean; score: number };\n\nexport function getActiveLeaderboard(users: User[]): string[] {\n  // Dein Code ohne Mutation von users:\n  return [];\n}`,
      python: `def get_active_leaderboard(users: list[dict]) -> list[str]:\n    # Dein Code ohne Mutation von users:\n    return []`,
      csharp: `public List<string> GetActiveLeaderboard(List<User> users)\n{\n    // Dein Code mit LINQ:\n    return new List<string>();\n}`,
    },
    hints: [
      'Erst filtern (active === true), dann sortieren (Achtung: sort mutiert in JS/TS das Array, filter erzeugt aber bereits eine Kopie).',
      'Absteigend nach score sortieren: (a, b) => b.score - a.score, danach .map(u => u.name).',
    ],
    referenceSolution: {
      typescript: `export function getActiveLeaderboard(users: User[]): string[] {\n  return users\n    .filter((u) => u.active)\n    .sort((a, b) => b.score - a.score)\n    .map((u) => u.name);\n}`,
      python: `def get_active_leaderboard(users: list[dict]) -> list[str]:\n    active = [u for u in users if u.get("active")]\n    active.sort(key=lambda u: u["score"], reverse=True)\n    return [u["name"] for u in active]`,
      csharp: `public List<string> GetActiveLeaderboard(List<User> users) =>\n    users.Where(u => u.Active)\n         .OrderByDescending(u => u.Score)\n         .Select(u => u.Name)\n         .ToList();`,
    },
    targetComplexity: 'Zeit O(n log n), Speicher O(n)',
  },
  {
    id: 'arr_chunk',
    skillId: 'arrays',
    title: 'Array in Chunks aufteilen',
    difficulty: 'easy',
    concept: 'Schleifen, Slicing & Edge-Cases',
    description:
      'Schreibe eine Funktion `chunkArray(items, size)`, die ein Array in gleich große Teil-Arrays der Länge `size` aufteilt. Der letzte Chunk darf kürzer sein. Was soll bei `size <= 0` oder leerem Array passieren?',
    examples: [
      'Input: [1, 2, 3, 4, 5], size = 2 → Output: [[1, 2], [3, 4], [5]]',
      'Input: [], size = 3 → Output: []',
    ],
    starterCode: {
      typescript: `export function chunkArray<T>(items: T[], size: number): T[][] {\n  // Dein Code hier:\n  return [];\n}`,
      python: `def chunk_array(items: list, size: int) -> list[list]:\n    # Dein Code hier:\n    return []`,
      csharp: `public List<List<T>> ChunkArray<T>(List<T> items, int size)\n{\n    // Dein Code hier:\n    return new List<List<T>>();\n}`,
    },
    hints: [
      'Prüfe zuerst den Edge-Case: if (size <= 0) return [] (oder Error werfen).',
      'In einer for-Schleife i += size hochzählen und items.slice(i, i + size) pushen.',
    ],
    referenceSolution: {
      typescript: `export function chunkArray<T>(items: T[], size: number): T[][] {\n  if (size <= 0) return [];\n  const result: T[][] = [];\n  for (let i = 0; i < items.length; i += size) {\n    result.push(items.slice(i, i + size));\n  }\n  return result;\n}`,
      python: `def chunk_array(items: list, size: int) -> list[list]:\n    if size <= 0:\n        return []\n    return [items[i:i + size] for i in range(0, len(items), size)]`,
      csharp: `public List<List<T>> ChunkArray<T>(List<T> items, int size)\n{\n    var result = new List<List<T>>();\n    if (size <= 0) return result;\n    for (int i = 0; i < items.Count; i += size)\n        result.Add(items.GetRange(i, Math.Min(size, items.Count - i)));\n    return result;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(n)',
  },

  // 2. HashMap & Set Patterns
  {
    id: 'hm_two_sum',
    skillId: 'hashmap',
    title: 'Two Sum (Der Klassiker)',
    difficulty: 'easy',
    concept: 'HashMap Complement Lookup',
    description:
      'Gegeben ein Zahlen-Array `nums` und ein Zielwert `target`. Finde die Indizes `[i, j]` zweier unterschiedlicher Elemente, deren Summe `target` ergibt. Löse es in O(n) statt mit zwei verschachtelten Schleifen!',
    examples: [
      'Input: nums = [2, 7, 11, 15], target = 9 → Output: [0, 1]',
      'Input: nums = [3, 2, 4], target = 6 → Output: [1, 2]',
    ],
    starterCode: {
      typescript: `export function twoSum(nums: number[], target: number): [number, number] | null {\n  // Nutze eine Map für O(n):\n  return null;\n}`,
      python: `def two_sum(nums: list[int], target: int) -> list[int] | None:\n    # Nutze ein dict für O(n):\n    return None`,
      csharp: `public int[]? TwoSum(int[] nums, int target)\n{\n    // Nutze ein Dictionary<int, int> für O(n):\n    return null;\n}`,
    },
    hints: [
      'Speichere bereits gesehene Zahlen als Wert → Index in einer Map.',
      'Für jedes nums[i]: berechne need = target - nums[i]. Prüfe erst map.has(need), bevor du nums[i] einträgst (sonst nutzt du dasselbe Element doppelt!).',
    ],
    referenceSolution: {
      typescript: `export function twoSum(nums: number[], target: number): [number, number] | null {\n  const seen = new Map<number, number>();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) return [seen.get(need)!, i];\n    seen.set(nums[i], i);\n  }\n  return null;\n}`,
      python: `def two_sum(nums: list[int], target: int) -> list[int] | None:\n    seen: dict[int, int] = {}\n    for i, num in enumerate(nums):\n        need = target - num\n        if need in seen:\n            return [seen[need], i]\n        seen[num] = i\n    return None`,
      csharp: `public int[]? TwoSum(int[] nums, int target)\n{\n    var seen = new Dictionary<int, int>();\n    for (int i = 0; i < nums.Length; i++)\n    {\n        int need = target - nums[i];\n        if (seen.TryGetValue(need, out int idx)) return new[] { idx, i };\n        seen[nums[i]] = i;\n    }\n    return null;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(n)',
  },
  {
    id: 'hm_valid_anagram',
    skillId: 'hashmap',
    title: 'Valid Anagram',
    difficulty: 'easy',
    concept: 'Frequency Counter (Map)',
    description:
      'Prüfe, ob zwei Strings `s` und `t` Anagramme voneinander sind (exakt gleiche Zeichen in gleicher Häufigkeit). Löse es in O(n) ohne Sortieren.',
    examples: [
      'Input: s = "anagram", t = "nagaram" → Output: true',
      'Input: s = "rat", t = "car" → Output: false',
    ],
    starterCode: {
      typescript: `export function isAnagram(s: string, t: string): boolean {\n  // Dein Code hier:\n  return false;\n}`,
      python: `def is_anagram(s: str, t: str) -> bool:\n    # Dein Code hier:\n    return False`,
      csharp: `public bool IsAnagram(string s, string t)\n{\n    // Dein Code hier:\n    return false;\n}`,
    },
    hints: [
      'Wenn s.length !== t.length, kannst du sofort false zurückgeben.',
      'Zähle jedes Zeichen aus s in einer Map hoch und ziehe für jedes Zeichen aus t wieder 1 ab.',
    ],
    referenceSolution: {
      typescript: `export function isAnagram(s: string, t: string): boolean {\n  if (s.length !== t.length) return false;\n  const counts = new Map<string, number>();\n  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);\n  for (const ch of t) {\n    const next = (counts.get(ch) ?? 0) - 1;\n    if (next < 0) return false;\n    counts.set(ch, next);\n  }\n  return true;\n}`,
      python: `def is_anagram(s: str, t: str) -> bool:\n    if len(s) != len(t):\n        return False\n    counts: dict[str, int] = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for ch in t:\n        if counts.get(ch, 0) == 0:\n            return False\n        counts[ch] -= 1\n    return True`,
      csharp: `public bool IsAnagram(string s, string t)\n{\n    if (s.Length != t.Length) return false;\n    var counts = new Dictionary<char, int>();\n    foreach (var ch in s) counts[ch] = counts.GetValueOrDefault(ch) + 1;\n    foreach (var ch in t)\n    {\n        if (!counts.TryGetValue(ch, out int c) || c == 0) return false;\n        counts[ch] = c - 1;\n    }\n    return true;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(k)',
  },
  {
    id: 'hm_group_anagrams',
    skillId: 'hashmap',
    title: 'Group Anagrams',
    difficulty: 'medium',
    concept: 'Kanonischer Map-Key & Gruppierung',
    description:
      'Gegeben ein Array aus Wörtern `words`. Gruppiere alle Wörter, die Anagramme voneinander sind, in Unter-Arrays. Die Reihenfolge der Gruppen ist egal.',
    examples: [
      'Input: ["eat", "tea", "tan", "ate", "nat", "bat"] → Output: [["eat","tea","ate"], ["tan","nat"], ["bat"]]',
    ],
    starterCode: {
      typescript: `export function groupAnagrams(words: string[]): string[][] {\n  // Dein Code hier:\n  return [];\n}`,
      python: `def group_anagrams(words: list[str]) -> list[list[str]]:\n    # Dein Code hier:\n    return []`,
      csharp: `public List<List<string>> GroupAnagrams(string[] words)\n{\n    // Dein Code hier:\n    return new List<List<string>>();\n}`,
    },
    hints: [
      'Alle Anagramme ergeben sortiert denselben Schlüssel (z. B. "eat" und "tea" → "aet").',
      'Nutze eine Map<string, string[]>, um Wörter unter ihrem sortierten Schlüssel zu sammeln.',
    ],
    referenceSolution: {
      typescript: `export function groupAnagrams(words: string[]): string[][] {\n  const groups = new Map<string, string[]>();\n  for (const w of words) {\n    const key = w.split('').sort().join('');\n    const list = groups.get(key) ?? [];\n    list.push(w);\n    groups.set(key, list);\n  }\n  return Array.from(groups.values());\n}`,
      python: `def group_anagrams(words: list[str]) -> list[list[str]]:\n    groups: dict[str, list[str]] = {}\n    for w in words:\n        key = "".join(sorted(w))\n        groups.setdefault(key, []).append(w)\n    return list(groups.values())`,
      csharp: `public List<List<string>> GroupAnagrams(string[] words)\n{\n    var groups = new Dictionary<string, List<string>>();\n    foreach (var w in words)\n    {\n        var key = new string(w.OrderBy(c => c).ToArray());\n        if (!groups.ContainsKey(key)) groups[key] = new List<string>();\n        groups[key].Add(w);\n    }\n    return groups.Values.ToList();\n}`,
    },
    targetComplexity: 'Zeit O(n · k log k), Speicher O(n · k)',
  },

  // 3. Strings & Stack
  {
    id: 'str_valid_parens',
    skillId: 'strings_stack',
    title: 'Valid Parentheses',
    difficulty: 'easy',
    concept: 'Stack & Klammer-Matching',
    description:
      'Prüfe, ob ein String `s`, der nur aus `(`, `)`, `{`, `}`, `[`, `]` besteht, gültig geklammert ist (jede öffnende Klammer muss in korrekter Reihenfolge wieder geschlossen werden).',
    examples: [
      'Input: "({[]})" → Output: true',
      'Input: "([)]" → Output: false',
      'Input: "(" → Output: false',
    ],
    starterCode: {
      typescript: `export function isValidParentheses(s: string): boolean {\n  // Nutze einen Stack (Array mit push/pop):\n  return false;\n}`,
      python: `def is_valid_parentheses(s: str) -> bool:\n    # Nutze einen Stack (list mit append/pop):\n    return False`,
      csharp: `public bool IsValidParentheses(string s)\n{\n    // Nutze Stack<char>:\n    return false;\n}`,
    },
    hints: [
      'Lege öffnende Klammern auf den Stack. Bei einer schließenden Klammer muss das oberste Stack-Element die passende öffnende Klammer sein.',
      'Am Ende nicht vergessen: Der Stack muss leer sein (sonst gab es ungeschlossene Klammern wie "(").',
    ],
    referenceSolution: {
      typescript: `export function isValidParentheses(s: string): boolean {\n  const pairs: Record<string, string> = { ')': '(', '}': '{', ']': '[' };\n  const stack: string[] = [];\n  for (const ch of s) {\n    if (ch === '(' || ch === '{' || ch === '[') {\n      stack.push(ch);\n    } else if (stack.pop() !== pairs[ch]) {\n      return false;\n    }\n  }\n  return stack.length === 0;\n}`,
      python: `def is_valid_parentheses(s: str) -> bool:\n    pairs = {')': '(', '}': '{', ']': '['}\n    stack: list[str] = []\n    for ch in s:\n        if ch in '({[':\n            stack.append(ch)\n        elif not stack or stack.pop() != pairs.get(ch):\n            return False\n    return len(stack) == 0`,
      csharp: `public bool IsValidParentheses(string s)\n{\n    var pairs = new Dictionary<char, char> { [')'] = '(', ['}'] = '{', [']'] = '[' };\n    var stack = new Stack<char>();\n    foreach (var ch in s)\n    {\n        if (ch is '(' or '{' or '[') stack.Push(ch);\n        else if (stack.Count == 0 || stack.Pop() != pairs.GetValueOrDefault(ch)) return false;\n    }\n    return stack.Count == 0;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(n)',
  },
  {
    id: 'str_first_unique',
    skillId: 'strings_stack',
    title: 'Erstes eindeutiges Zeichen',
    difficulty: 'easy',
    concept: 'Zwei Durchläufe + Frequency Map',
    description:
      'Finde den Index des ersten Zeichens im String `s`, das genau EINMAL vorkommt. Wenn kein solches Zeichen existiert, gib `-1` zurück.',
    examples: [
      'Input: "colonist" → Output: 0 ("c")',
      'Input: "aabb" → Output: -1',
    ],
    starterCode: {
      typescript: `export function firstUniqueChar(s: string): number {\n  // Dein Code hier:\n  return -1;\n}`,
      python: `def first_unique_char(s: str) -> int:\n    # Dein Code hier:\n    return -1`,
      csharp: `public int FirstUniqueChar(string s)\n{\n    // Dein Code hier:\n    return -1;\n}`,
    },
    hints: [
      'Durchlauf 1: Häufigkeit jedes Zeichens in einer Map zählen.',
      'Durchlauf 2: Von links nach rechts durch s laufen und den ersten Index zurückgeben, bei dem count === 1 ist.',
    ],
    referenceSolution: {
      typescript: `export function firstUniqueChar(s: string): number {\n  const counts = new Map<string, number>();\n  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);\n  for (let i = 0; i < s.length; i++) {\n    if (counts.get(s[i]) === 1) return i;\n  }\n  return -1;\n}`,
      python: `def first_unique_char(s: str) -> int:\n    counts: dict[str, int] = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for i, ch in enumerate(s):\n        if counts[ch] == 1:\n            return i\n    return -1`,
      csharp: `public int FirstUniqueChar(string s)\n{\n    var counts = new Dictionary<char, int>();\n    foreach (var ch in s) counts[ch] = counts.GetValueOrDefault(ch) + 1;\n    for (int i = 0; i < s.Length; i++)\n        if (counts[s[i]] == 1) return i;\n    return -1;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(k)',
  },

  // 4. Two Pointers & Sliding Window
  {
    id: 'tp_palindrome',
    skillId: 'two_pointers',
    title: 'Valid Palindrome (Two Pointers)',
    difficulty: 'easy',
    concept: 'Two Pointers & String-Normalisierung',
    description:
      'Prüfe, ob ein String `s` ein Palindrom ist. Ignoriere dabei Groß-/Kleinschreibung sowie alle Nicht-Alphanumerischen Zeichen (Leerzeichen, Satzzeichen).',
    examples: [
      'Input: "A man, a plan, a canal: Panama" → Output: true',
      'Input: "race a car" → Output: false',
    ],
    starterCode: {
      typescript: `export function isPalindrome(s: string): boolean {\n  // Dein Code mit left & right Zeigern:\n  return false;\n}`,
      python: `def is_palindrome(s: str) -> bool:\n    # Dein Code mit left & right Zeigern:\n    return False`,
      csharp: `public bool IsPalindrome(string s)\n{\n    // Dein Code mit left & right Zeigern:\n    return false;\n}`,
    },
    hints: [
      'Entweder zuerst bereinigen (toLowerCase + Regex /[^a-z0-9]/g) und dann mit left=0, right=len-1 prüfen – oder Nicht-Alphanumerische Zeichen in-place überspringen.',
      'Solange left < right: wenn cleaned[left] !== cleaned[right] → false.',
    ],
    referenceSolution: {
      typescript: `export function isPalindrome(s: string): boolean {\n  const clean = s.toLowerCase().replace(/[^a-z0-9]/g, '');\n  let left = 0;\n  let right = clean.length - 1;\n  while (left < right) {\n    if (clean[left] !== clean[right]) return false;\n    left++;\n    right--;\n  }\n  return true;\n}`,
      python: `def is_palindrome(s: str) -> bool:\n    clean = [ch.lower() for ch in s if ch.isalnum()]\n    left, right = 0, len(clean) - 1\n    while left < right:\n        if clean[left] != clean[right]:\n            return False\n        left += 1\n        right -= 1\n    return True`,
      csharp: `public bool IsPalindrome(string s)\n{\n    int left = 0, right = s.Length - 1;\n    while (left < right)\n    {\n        while (left < right && !char.IsLetterOrDigit(s[left])) left++;\n        while (left < right && !char.IsLetterOrDigit(s[right])) right--;\n        if (char.ToLowerInvariant(s[left]) != char.ToLowerInvariant(s[right])) return false;\n        left++; right--;\n    }\n    return true;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(1) bzw. O(n)',
  },
  {
    id: 'tp_longest_unique',
    skillId: 'two_pointers',
    title: 'Längster Substring ohne Duplikate',
    difficulty: 'medium',
    concept: 'Sliding Window + Set',
    description:
      'Gegeben ein String `s`. Finde die Länge des längsten zusammenhängenden Substrings, in dem kein Zeichen doppelt vorkommt.',
    examples: [
      'Input: "abcabcbb" → Output: 3 ("abc")',
      'Input: "bbbbb" → Output: 1 ("b")',
      'Input: "pwwkew" → Output: 3 ("wke")',
    ],
    starterCode: {
      typescript: `export function lengthOfLongestSubstring(s: string): number {\n  // Nutze Sliding Window (left, right) + Set:\n  return 0;\n}`,
      python: `def length_of_longest_substring(s: str) -> int:\n    # Nutze Sliding Window (left, right) + set:\n    return 0`,
      csharp: `public int LengthOfLongestSubstring(string s)\n{\n    // Nutze Sliding Window + HashSet<char>:\n    return 0;\n}`,
    },
    hints: [
      'Merke die aktuellen Zeichen im Fenster in einem Set.',
      'Solange s[right] schon im Set ist: lösche s[left] aus dem Set und schiebe left++. Danach s[right] hinzufügen und maxLen aktualisieren.',
    ],
    referenceSolution: {
      typescript: `export function lengthOfLongestSubstring(s: string): number {\n  const window = new Set<string>();\n  let left = 0;\n  let best = 0;\n  for (let right = 0; right < s.length; right++) {\n    while (window.has(s[right])) {\n      window.delete(s[left]);\n      left++;\n    }\n    window.add(s[right]);\n    best = Math.max(best, right - left + 1);\n  }\n  return best;\n}`,
      python: `def length_of_longest_substring(s: str) -> int:\n    window: set[str] = set()\n    left = 0\n    best = 0\n    for right, ch in enumerate(s):\n        while ch in window:\n            window.remove(s[left])\n            left += 1\n        window.add(ch)\n        best = max(best, right - left + 1)\n    return best`,
      csharp: `public int LengthOfLongestSubstring(string s)\n{\n    var window = new HashSet<char>();\n    int left = 0, best = 0;\n    for (int right = 0; right < s.Length; right++)\n    {\n        while (window.Contains(s[right])) window.Remove(s[left++]);\n        window.Add(s[right]);\n        best = Math.Max(best, right - left + 1);\n    }\n    return best;\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(k)',
  },

  // 5. Async & Praxis-Logik
  {
    id: 'async_retry',
    skillId: 'async',
    title: 'Async Retry-Wrapper schreiben',
    difficulty: 'medium',
    concept: 'Async/Await, Fehlerbehandlung & Schleife',
    description:
      'Schreibe eine Funktion `retryAsync(fn, retries)`, die eine asynchrone Funktion `fn` ausführt. Wenn `fn` einen Fehler wirft, soll bis zu `retries`-mal erneut versucht werden. Schlägt auch der letzte Versuch fehl, wirf den letzten Fehler weiter.',
    examples: [
      'retryAsync(() => fetch("/api"), 3) → probiert max. 4× (1 Initial + 3 Retries) und gibt das Ergebnis zurück oder wirft den letzten Fehler.',
    ],
    starterCode: {
      typescript: `export async function retryAsync<T>(fn: () => Promise<T>, retries: number): Promise<T> {\n  // Dein Code hier:\n  throw new Error('Not implemented');\n}`,
      python: `async def retry_async(fn, retries: int):\n    # Dein Code hier:\n    raise NotImplementedError()`,
      csharp: `public async Task<T> RetryAsync<T>(Func<Task<T>> fn, int retries)\n{\n    // Dein Code hier:\n    throw new NotImplementedException();\n}`,
    },
    hints: [
      'Nutze eine Schleife von attempt = 0 bis <= retries mit try/catch.',
      'Im catch: wenn attempt === retries, wirf den Fehler weiter (throw err).',
    ],
    referenceSolution: {
      typescript: `export async function retryAsync<T>(fn: () => Promise<T>, retries: number): Promise<T> {\n  let lastErr: unknown;\n  for (let attempt = 0; attempt <= retries; attempt++) {\n    try {\n      return await fn();\n    } catch (err) {\n      lastErr = err;\n    }\n  }\n  throw lastErr;\n}`,
      python: `async def retry_async(fn, retries: int):\n    last_err = None\n    for _ in range(retries + 1):\n        try:\n            return await fn()\n        except Exception as err:\n            last_err = err\n    raise last_err`,
      csharp: `public async Task<T> RetryAsync<T>(Func<Task<T>> fn, int retries)\n{\n    Exception? last = null;\n    for (int i = 0; i <= retries; i++)\n    {\n        try { return await fn(); }\n        catch (Exception ex) { last = ex; }\n    }\n    throw last!;\n}`,
    },
    targetComplexity: 'Zeit O(retries), Speicher O(1)',
  },
  {
    id: 'async_debounce',
    skillId: 'async',
    title: 'Debounce für Suchfeld bauen',
    difficulty: 'medium',
    concept: 'Closures, Timer & Frontend-Performance',
    description:
      'Implementiere `debounce(fn, delayMs)`: Gibt eine neue Funktion zurück, die `fn` erst nach `delayMs` Millisekunden Ruhe ausführt. Wird sie vorher erneut aufgerufen, wird der alte Timer abgebrochen und neu gestartet.',
    examples: [
      'const search = debounce((q: string) => fetchSearch(q), 300);',
    ],
    starterCode: {
      typescript: `export function debounce<T extends (...args: any[]) => void>(\n  fn: T,\n  delayMs: number,\n): (...args: Parameters<T>) => void {\n  // Dein Code mit Closure + setTimeout/clearTimeout:\n  return (...args) => {};\n}`,
      python: `import threading\n\ndef debounce(fn, delay_sec: float):\n    # Dein Code mit Timer:\n    pass`,
      csharp: `// Beschreibe oder implementiere Debounce mit CancellationTokenSource + Task.Delay:\npublic Action Debounce(Action fn, int delayMs)\n{\n    return () => {};\n}`,
    },
    hints: [
      'Speichere die timerId in einer Closure-Variable außerhalb der zurückgegebenen Funktion.',
      'Bei jedem Aufruf zuerst clearTimeout(timerId), dann timerId = setTimeout(() => fn(...args), delayMs).',
    ],
    referenceSolution: {
      typescript: `export function debounce<T extends (...args: any[]) => void>(\n  fn: T,\n  delayMs: number,\n): (...args: Parameters<T>) => void {\n  let timerId: ReturnType<typeof setTimeout> | undefined;\n  return (...args) => {\n    if (timerId !== undefined) clearTimeout(timerId);\n    timerId = setTimeout(() => fn(...args), delayMs);\n  };\n}`,
      python: `import threading\n\ndef debounce(fn, delay_sec: float):\n    timer = None\n    def wrapper(*args, **kwargs):\n        nonlocal timer\n        if timer:\n            timer.cancel()\n        timer = threading.Timer(delay_sec, fn, args=args, kwargs=kwargs)\n        timer.start()\n    return wrapper`,
      csharp: `public Action Debounce(Action fn, int delayMs)\n{\n    CancellationTokenSource? cts = null;\n    return () => {\n        cts?.Cancel();\n        cts = new CancellationTokenSource();\n        var token = cts.Token;\n        Task.Delay(delayMs, token).ContinueWith(t => { if (!t.IsCanceled) fn(); });\n    };\n}`,
    },
    targetComplexity: 'Zeit O(1) pro Aufruf, Speicher O(1)',
  },

  // 6. Bug-Hunting & Code-Review
  {
    id: 'dbg_async_foreach',
    skillId: 'debugging',
    title: 'Bug-Hunt: Async-Ergebnisse bleiben leer',
    difficulty: 'easy',
    concept: 'forEach + async Falle & Promise.all',
    description:
      'Der Code unten soll alle User-Daten zu einer Liste von IDs laden, gibt aber IMMER ein leeres Array `[]` zurück! Finde den Bug und schreibe die Funktion sauber um (am besten parallel mit `Promise.all`).',
    examples: [
      'Fehlerhafter Code: ids.forEach(async (id) => { results.push(await fetchUser(id)); }); return results;',
    ],
    starterCode: {
      typescript: `// BUGGY CODE – bitte reparieren!\nexport async function loadUsers(\n  ids: string[],\n  fetchUser: (id: string) => Promise<{ id: string; name: string }>,\n) {\n  const results: { id: string; name: string }[] = [];\n  ids.forEach(async (id) => {\n    const user = await fetchUser(id);\n    results.push(user);\n  });\n  return results;\n}`,
      python: `# BUGGY CODE – hier fehlt Parallelität & sauberes await:\nimport asyncio\n\nasync def load_users(ids, fetch_user):\n    results = []\n    for uid in ids:\n        results.append(fetch_user(uid))  # Bug!\n    return results`,
      csharp: `// BUGGY CODE – blockiert synchron (.Result) statt async/await + Task.WhenAll:\npublic List<User> LoadUsers(List<string> ids, Func<string, Task<User>> fetchUser)\n{\n    var results = new List<User>();\n    foreach (var id in ids) results.Add(fetchUser(id).Result);\n    return results;\n}`,
    },
    hints: [
      'forEach wartet nicht auf async-Callbacks! Die Funktion kehrt sofort zurück, bevor ein einziger fetchUser fertig ist.',
      'Nutze Promise.all(ids.map((id) => fetchUser(id))) (in Python: asyncio.gather, in C#: Task.WhenAll).',
    ],
    referenceSolution: {
      typescript: `export async function loadUsers(\n  ids: string[],\n  fetchUser: (id: string) => Promise<{ id: string; name: string }>,\n) {\n  return Promise.all(ids.map((id) => fetchUser(id)));\n}`,
      python: `import asyncio\n\nasync def load_users(ids, fetch_user):\n    return await asyncio.gather(*(fetch_user(uid) for uid in ids))`,
      csharp: `public async Task<User[]> LoadUsers(List<string> ids, Func<string, Task<User>> fetchUser)\n{\n    return await Task.WhenAll(ids.Select(fetchUser));\n}`,
    },
    targetComplexity: 'Parallel statt sequenziell (Latenz = langsamster Request)',
  },
  {
    id: 'dbg_mutation_nullish',
    skillId: 'debugging',
    title: 'Bug-Hunt: Preis-Rabatt & Mutation',
    difficulty: 'easy',
    concept: 'Immutability & Nullish Coalescing (?? vs ||)',
    description:
      'Im Code unten stecken ZWEI klassische Bugs: 1) Wenn `discount` explizit `0` ist, wird fälschlicherweise `10` % Rabatt angewendet. 2) Das Original-Cart-Objekt wird direkt mutiert. Repariere beide Bugs!',
    examples: [
      'applyDiscount({ items: [{ price: 100 }], discount: 0 }) → soll 100 ergeben (nicht 90) und das Original nicht ändern.',
    ],
    starterCode: {
      typescript: `type Cart = { items: { price: number }[]; discount?: number };\n\n// BUGGY CODE – 2 Bugs fixen!\nexport function applyDiscount(cart: Cart): Cart {\n  const rate = cart.discount || 10;\n  for (const item of cart.items) {\n    item.price = item.price * (1 - rate / 100);\n  }\n  return cart;\n}`,
      python: `# BUGGY CODE – 2 Bugs fixen (0 vs None + Mutation)!\ndef apply_discount(cart: dict) -> dict:\n    rate = cart.get("discount") or 10\n    for item in cart["items"]:\n        item["price"] = item["price"] * (1 - rate / 100)\n    return cart`,
      csharp: `// Repariere: Original-Liste nicht mutieren & 0 als gültigen Rabatt behandeln!\npublic List<decimal> ApplyDiscount(List<decimal> prices, decimal? discount)\n{\n    var rate = (discount == null || discount == 0) ? 10m : discount.Value;\n    for (int i = 0; i < prices.Count; i++) prices[i] *= (1 - rate / 100m);\n    return prices;\n}`,
    },
    hints: [
      'Nutze ?? (Nullish Coalescing) statt ||, damit 0 nicht als falsy überschrieben wird.',
      'Erzeuge ein neues Objekt und mappe die items auf neue Objekte: items: cart.items.map(item => ({ ...item, price: ... })).',
    ],
    referenceSolution: {
      typescript: `export function applyDiscount(cart: Cart): Cart {\n  const rate = cart.discount ?? 10;\n  return {\n    ...cart,\n    items: cart.items.map((item) => ({\n      ...item,\n      price: item.price * (1 - rate / 100),\n    })),\n  };\n}`,
      python: `def apply_discount(cart: dict) -> dict:\n    rate = 10 if cart.get("discount") is None else cart["discount"]\n    return {\n        **cart,\n        "items": [\n            {**item, "price": item["price"] * (1 - rate / 100)}\n            for item in cart["items"]\n        ],\n    }`,
      csharp: `public List<decimal> ApplyDiscount(List<decimal> prices, decimal? discount)\n{\n    var rate = discount ?? 10m;\n    return prices.Select(p => p * (1 - rate / 100m)).ToList();\n}`,
    },
    targetComplexity: 'Zeit O(n), Speicher O(n)',
  },
];
