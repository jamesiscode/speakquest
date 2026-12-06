import type { Level } from './readAloud';

export type AppView = 'home' | 'practice' | 'escape-rooms' | 'dictation';

export type EscapeRoomLockNumber = 1 | 2 | 3 | 4;

export interface EscapeRoomQuestion {
  id: string;
  order: 1 | 2 | 3;
  bridgeType: 'passage' | 'reasoning' | 'personal';
  question: string;
  hint: string;
}

export type TsaPresentationFormat = 'mind-map' | 'story-sequence' | 'picture-card';

export interface TsaMindMapBranch {
  label: string;
  keywords: string[];
}

export interface TsaMindMapData {
  centerTitle: string;
  branches: TsaMindMapBranch[];
}

export type TsaPictureSceneKey =
  | 'p1-teddy-room'
  | 'p1-family-picnic'
  | 'p1-classroom-pets';

export interface TsaPictureCardData {
  sceneKey: TsaPictureSceneKey;
  title: string;
  caption: string;
  visualDescription: string;
}

export type TsaStorySceneKey =
  | 'p2-park-1'
  | 'p2-park-2'
  | 'p2-park-3'
  | 'p2-park-4'
  | 'p2-chef-1'
  | 'p2-chef-2'
  | 'p2-chef-3'
  | 'p2-chef-4'
  | 'p2-toyshop-1'
  | 'p2-toyshop-2'
  | 'p2-toyshop-3'
  | 'p2-toyshop-4'
  | 'bag-desk'
  | 'bag-missing'
  | 'bag-search'
  | 'bag-cupboard'
  | 'park-sunny'
  | 'park-clouds'
  | 'park-rain'
  | 'park-pavilion'
  | 'zoo-gate'
  | 'zoo-pandas'
  | 'zoo-otters'
  | 'zoo-closing'
  | 'camp-trail'
  | 'camp-climb'
  | 'camp-tent'
  | 'camp-team'
  | 'p6-service-1'
  | 'p6-service-2'
  | 'p6-service-3'
  | 'p6-service-4'
  | 'question-ending';

export interface TsaStoryPanel {
  panelNumber: 1 | 2 | 3 | 4 | 5;
  sceneKey: TsaStorySceneKey;
  caption: string;
  isQuestionEnd?: boolean;
}

export interface EscapeRoomPresentationTopic {
  title: string;
  prompt: string;
  tsaFormat: TsaPresentationFormat;
  bullets: string[];
  mindMap?: TsaMindMapData;
  storyPanels?: TsaStoryPanel[];
  pictureCard?: TsaPictureCardData;
  targetMinSeconds: number;
  targetMaxSeconds: number;
  targetTimeLabel: string;
  maxSeconds?: number;
  defaultPrepSeconds?: number;
  followUpCount?: number;
}

export interface EscapeRoom {
  id: string;
  level: Level;
  number: 1 | 2 | 3;
  title: string;
  theme: string;
  locationLabel: string;
  accentTone: 'sky' | 'amber' | 'emerald';
  storyIntro: string;
  escapeGoal: string;
  focusSkill: string;
  badgeTitle: string;
  badgeSubtitle: string;
  passageText: string;
  questions: EscapeRoomQuestion[];
  presentationTopic: EscapeRoomPresentationTopic;
}

export interface SentenceStructureIssue {
  heard: string;
  better: string;
  rule: string;
}

export interface SpokenSuperWin {
  label: string;
  detail: string;
}

export interface QaEvaluationResult {
  relevanceScore: number;
  relevanceNote: string;
  grammarScore: number;
  grammarNote: string;
  elaborationScore: number;
  elaborationNote: string;
  overallScore: number;
  transcriptSummary: string;
  feedback: string;
  tip: string;
  intonationFeedback?: string;
  sentenceStructureIssues?: SentenceStructureIssue[];
  superWins?: SpokenSuperWin[];
  rubricLabel?: string;
  modelUsed?: string;
}

export interface QaTurnRecord {
  questionId: string;
  question: string;
  audioUrl: string | null;
  result: QaEvaluationResult;
}

export interface PresentationBulletCheck {
  bullet: string;
  covered: boolean;
  note: string;
}

export interface PresentationFollowUpQuestion {
  id: string;
  order: number;
  question: string;
  hint: string;
}

export interface PresentationEvaluationResult {
  contentScore: number;
  contentNote: string;
  structureScore: number;
  structureNote: string;
  grammarScore: number;
  grammarNote: string;
  fluencyScore: number;
  fluencyNote: string;
  overallScore: number;
  overallStars: number;
  feedback: string;
  shortTip: string;
  intonationFeedback?: string;
  sentenceStructureIssues?: SentenceStructureIssue[];
  superWins?: SpokenSuperWin[];
  rubricLabel?: string;
  bulletChecklist: PresentationBulletCheck[];
  spokenSummary: string;
  followUpQuestions: PresentationFollowUpQuestion[];
  modelUsed?: string;
}

export interface EscapeRoomProgress {
  lock1Passed: boolean;
  lock1BestScore: number | null;
  lock1TeacherOverride: boolean;
  lock2Unlocked: boolean;
  lock2Passed: boolean;
  lock2BestScore: number | null;
  lock2Turns: QaTurnRecord[];
  lock3Unlocked: boolean;
  lock3Passed: boolean;
  lock3BestScore: number | null;
  lock3TeacherOverride: boolean;
  lock3LastResult: PresentationEvaluationResult | null;
  lock4Unlocked: boolean;
  lock4Passed: boolean;
  lock4BestScore: number | null;
  lock4Turns: QaTurnRecord[];
  escaped: boolean;
  escapedAt: string | null;
}

export type EscapeRoomProgressMap = Record<string, EscapeRoomProgress>;
