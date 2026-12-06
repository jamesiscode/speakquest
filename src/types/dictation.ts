import type { Level } from './readAloud';

export type DictationMode = 'passage' | 'word-list';

export type DictationSubmissionType = 'typed' | 'photo';

export type DictationErrorTag =
  | 'missing-ed-s'
  | 'silent-letter'
  | 'vowel-swap'
  | 'consonant-swap'
  | 'capital-punctuation'
  | 'missing-or-extra-word'
  | 'spelling';

export interface DictationSample {
  id: string;
  level: Level;
  mode: DictationMode;
  title: string;
  topic: string;
  text: string;
}

export interface DictationMistake {
  id: string;
  targetWord: string;
  studentAttempt: string;
  tag: DictationErrorTag;
  tagLabel: string;
  explanation: string;
  tip: string;
}

export interface DictationWordDiff {
  target: string;
  heardOrTyped: string;
  status: 'correct' | 'wrong' | 'missing' | 'extra';
}

export interface DictationGradeResult {
  accuracyPercent: number;
  overallScore: number;
  overallStars: number;
  rubricLabel: string;
  transcribedStudentText: string;
  summaryPraise: string;
  shortTip: string;
  mistakes: DictationMistake[];
  wordDiffs: DictationWordDiff[];
  superWins: Array<{ label: string; detail: string }>;
  modelUsed: string;
}
