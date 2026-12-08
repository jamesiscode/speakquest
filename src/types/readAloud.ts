export type Level = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';

export type PracticePhase =
  | 'idle'
  | 'preparing'
  | 'ready'
  | 'recording'
  | 'review'
  | 'grading'
  | 'results';

export interface Passage {
  id: string;
  level: Level;
  number: number;
  title: string;
  topic: string;
  text: string;
  focusSkill: string;
  isCustom?: boolean;
}

export interface WordToPractice {
  word: string;
  reason: string;
}

export interface RushedPunctuation {
  mark: string;
  context: string;
  tip: string;
}

export type WordIssueCategory = 'pronunciation' | 'punctuation' | 'intonation' | 'skipped';

export interface WordIssue {
  wordIndex: number;
  word: string;
  category: WordIssueCategory;
  whatWasHeard: string;
  howToFix: string;
}

export interface SuperWinWord {
  wordIndex: number;
  word: string;
  skill: string;
  praise: string;
}

export interface EvaluationResult {
  completionPercent: number;
  overallScore: number;
  overallFeedback: string;
  pronunciationScore: number;
  pronunciationFeedback: string;
  intonationScore: number;
  intonationFeedback: string;
  punctuationScore: number;
  punctuationFeedback: string;
  overallStars: number;
  summaryPraise: string;
  indexedTokens: string[];
  wordIssues: WordIssue[];
  superWins?: SuperWinWord[];
  rubricLabel?: string;
  wordsToPractice: WordToPractice[];
  skippedWords: string[];
  rushedPunctuation: RushedPunctuation[];
  encouragingTips: string[];
  modelUsed?: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  shortLabel: string;
  accent: string;
  gender: string;
  voiceKind: 'prebuilt' | 'library';
}
