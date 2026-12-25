export type DictationDiffKind =
  | 'match'
  | 'missed'
  | 'extra'
  | 'misspelled'
  | 'ending'
  | 'case_or_punct';

export interface DictationDiffItem {
  id: string;
  kind: DictationDiffKind;
  expected: string;
  actual: string;
  hint: string;
}

export interface DictationCoachSummary {
  items: DictationDiffItem[];
  missedTargets: string[];
  correctCount: number;
  totalExpected: number;
  accuracyPercent: number;
}

const SILENT_LETTER_PATTERNS: Array<{ pattern: RegExp; hint: string }> = [
  { pattern: /^kn/i, hint: 'Watch for the silent "k" in "kn-" words (like know, knee, knife).' },
  { pattern: /^wr/i, hint: 'Watch for the silent "w" in "wr-" words (like write, wrong, wrap).' },
  { pattern: /mb$/i, hint: 'Watch for the silent "b" at the end (like climb, comb, lamb).' },
  { pattern: /gh/i, hint: 'Check the silent "gh" letters in the middle or end of this word.' },
  { pattern: /tch/i, hint: 'Listen carefully—this word uses the "-tch" spelling pattern.' },
  { pattern: /dge/i, hint: 'This word ends with the "-dge" sound spelling.' },
  { pattern: /ph/i, hint: 'The "f" sound here is spelled with "ph".' },
  { pattern: /tion$|sion$/i, hint: 'Check the "-tion" or "-sion" ending sound.' },
  { pattern: /ought$|aught$/i, hint: 'Check the tricky "-ought" / "-aught" vowel pattern.' },
];

function stripOuterPunct(word: string): string {
  return word.replace(/^["'“”‘’()[\]]+|["'“”‘’()[\].,!?;:]+$/g, '');
}

function tokenize(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function hasDoubleConsonant(word: string): boolean {
  return /([bcdfghjklmnpqrstvwxyz])\1/i.test(word);
}

function generateDeterministicHint(
  expected: string,
  actual: string,
  kind: DictationDiffKind,
  preAuthoredHint?: string,
): string {
  if (preAuthoredHint && preAuthoredHint.trim()) {
    return preAuthoredHint.trim();
  }
  const expCore = stripOuterPunct(expected);
  const actCore = stripOuterPunct(actual);
  const expLow = expCore.toLowerCase();
  const actLow = actCore.toLowerCase();

  if (kind === 'missed') {
    return `You skipped "${expCore}". Say the sentence slowly and listen for each beat.`;
  }
  if (kind === 'extra') {
    return `"${actual}" was not in the target dictation. Re-listen to check extra words.`;
  }
  if (kind === 'case_or_punct') {
    const caseDiff = expCore !== actCore && expLow === actLow;
    const punctDiff = expected !== actual && expCore === actCore;
    if (caseDiff && punctDiff) {
      return `Check both the capital letter and punctuation mark in "${expected}".`;
    }
    if (caseDiff) {
      return `Check capitalization: "${expCore}" should match "${expected}".`;
    }
    return `Check the punctuation mark: listen for comma/full stop/question mark in "${expected}".`;
  }
  if (kind === 'ending') {
    if (expLow.endsWith('ed') && !actLow.endsWith('ed')) {
      return `Remember the "-ed" past-tense ending on "${expCore}".`;
    }
    if (expLow.endsWith('ing') && !actLow.endsWith('ing')) {
      return `Remember the "-ing" continuous ending on "${expCore}".`;
    }
    if (expLow.endsWith('es') && !actLow.endsWith('es')) {
      return `Remember the "-es" ending on "${expCore}".`;
    }
    if (expLow.endsWith('s') && !actLow.endsWith('s')) {
      return `Watch for the final "-s" plural or third-person ending on "${expCore}".`;
    }
    return `Double-check the word ending in "${expCore}".`;
  }

  // Misspelled — apply smart deterministic phonics rules
  if (expCore.includes("'") || expCore.includes('’')) {
    return `Watch for the apostrophe in "${expCore}".`;
  }
  for (const rule of SILENT_LETTER_PATTERNS) {
    if (rule.pattern.test(expCore)) {
      return rule.hint;
    }
  }
  if (hasDoubleConsonant(expCore) && !hasDoubleConsonant(actCore)) {
    return `Look closely—"${expCore}" has a double consonant letter.`;
  }
  if (expLow.length >= 4 && actLow.length >= 4 && expLow[0] === actLow[0]) {
    return `Good start with "${expCore[0]}"! Sound out the middle and ending syllables of "${expCore}".`;
  }
  return `Compare letter-by-letter with "${expCore}" and tap "Hear Word" to lock in the sound.`;
}

function isEndingOnlyMismatch(expLow: string, actLow: string): boolean {
  if (!expLow || !actLow || expLow === actLow) return false;
  const suffixes = ['ing', 'ed', 'es', 's'];
  for (const suffix of suffixes) {
    if (expLow.endsWith(suffix) && expLow.slice(0, -suffix.length) === actLow) {
      return true;
    }
    if (actLow.endsWith(suffix) && actLow.slice(0, -suffix.length) === expLow) {
      return true;
    }
  }
  return false;
}

/**
 * Pure TypeScript deterministic word-by-word Dictation Error Coach (Zero AI).
 * Uses LCS alignment so skipped/extra words do not cascade false errors across the whole sentence.
 */
export function analyzeDictationAttempt(
  targetText: string,
  studentText: string,
  preAuthoredHints?: Record<string, string>,
): DictationCoachSummary {
  const expectedTokens = tokenize(targetText);
  const actualTokens = tokenize(studentText);
  const m = expectedTokens.length;
  const n = actualTokens.length;

  const lookupHint = (word: string): string | undefined => {
    if (!preAuthoredHints) return undefined;
    const key = stripOuterPunct(word).toLowerCase();
    return preAuthoredHints[key] ?? preAuthoredHints[word.toLowerCase()];
  };

  // Build LCS table on lowercased stripped cores
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    const expLow = stripOuterPunct(expectedTokens[i]).toLowerCase();
    for (let j = n - 1; j >= 0; j -= 1) {
      const actLow = stripOuterPunct(actualTokens[j]).toLowerCase();
      if (expLow && expLow === actLow) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawItems: Array<{ kind: DictationDiffKind; expected: string; actual: string }> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    const exp = expectedTokens[i];
    const act = actualTokens[j];
    const expLow = stripOuterPunct(exp).toLowerCase();
    const actLow = stripOuterPunct(act).toLowerCase();
    if (exp === act) {
      rawItems.push({ kind: 'match', expected: exp, actual: act });
      i += 1;
      j += 1;
    } else if (expLow && expLow === actLow) {
      rawItems.push({ kind: 'case_or_punct', expected: exp, actual: act });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1] && dp[i + 1][j] > dp[i + 1][j + 1]) {
      rawItems.push({ kind: 'missed', expected: exp, actual: '' });
      i += 1;
    } else if (dp[i][j + 1] > dp[i + 1][j] && dp[i][j + 1] > dp[i + 1][j + 1]) {
      rawItems.push({ kind: 'extra', expected: '', actual: act });
      j += 1;
    } else if (isEndingOnlyMismatch(expLow, actLow)) {
      rawItems.push({ kind: 'ending', expected: exp, actual: act });
      i += 1;
      j += 1;
    } else {
      rawItems.push({ kind: 'misspelled', expected: exp, actual: act });
      i += 1;
      j += 1;
    }
  }

  while (i < m) {
    rawItems.push({ kind: 'missed', expected: expectedTokens[i], actual: '' });
    i += 1;
  }
  while (j < n) {
    rawItems.push({ kind: 'extra', expected: '', actual: actualTokens[j] });
    j += 1;
  }

  const items: DictationDiffItem[] = rawItems.map((entry, idx) => ({
    id: `diff-${idx}-${entry.kind}`,
    kind: entry.kind,
    expected: entry.expected,
    actual: entry.actual,
    hint:
      entry.kind === 'match'
        ? ''
        : generateDeterministicHint(
            entry.expected,
            entry.actual,
            entry.kind,
            lookupHint(entry.expected),
          ),
  }));

  const missedSet = new Set<string>();
  let correctCount = 0;
  for (const item of items) {
    if (item.kind === 'match') {
      correctCount += 1;
    } else if (item.kind === 'case_or_punct') {
      correctCount += 0.5;
      if (item.expected) missedSet.add(stripOuterPunct(item.expected) || item.expected);
    } else if (item.expected) {
      missedSet.add(stripOuterPunct(item.expected) || item.expected);
    }
  }

  const totalExpected = Math.max(1, expectedTokens.length);
  const accuracyPercent = Math.round((correctCount / totalExpected) * 100);

  return {
    items,
    missedTargets: Array.from(missedSet).filter(Boolean),
    correctCount: Math.floor(correctCount),
    totalExpected: expectedTokens.length,
    accuracyPercent: Math.max(0, Math.min(100, accuracyPercent)),
  };
}
