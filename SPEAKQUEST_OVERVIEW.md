# SpeakQuest HK — Codebase Overview for ClassPulse Merge

## 1. Tech Stack & Project Layout
- **Frontend**: React `^19.0.1`, React DOM `^19.0.1`, TypeScript `^7.0.2`, Vite `^8.3.0` (`@vitejs/plugin-react ^6.1.1`), Tailwind CSS `^4.3.3` (`@tailwindcss/vite`, `autoprefixer ^10.4.21`), `lucide-react ^0.546.0`, `motion ^12.23.24` (unused).
- **Routing & Visuals**: No router (`src/App.tsx` swaps `AppView = 'home' | 'practice' | 'escape-rooms'` and `activeEscapeRoomId` in state). No Canvas/Phaser; visuals use DOM, inline SVGs (`TsaVisualStimulus`, `LandingHome`), and one JPEG (`dist/src/assets` copy plugin in `vite.config.ts`).
- **Backend & APIs**: Express `^4.21.2` (`server.ts`, `tsx ^4.21.0` dev / `node` prod) + `@google/genai ^2.4.0`. Endpoints: `GET /api/health`, `GET /api/voices`, `POST /api/tts`, `POST /api/evaluate`, `POST /api/evaluate-qa`, `POST /api/evaluate-presentation`, `GET /api/test-ai`, `GET /robots.txt`. Gate uses `CLASS_ACCESS_CODE` (`x-access-code` header, SHA-256 `timingSafeEqual`). Zero server DB or audio retention.
- **File Tree**: `public/robots.txt`; `src/` (`App.tsx`, `main.tsx`, `index.css`, `assets/images/hk_harbour_storybook_1795946862541.jpg`); `data/` (`passages.ts`, `escapeRooms.ts`); `types/` (`readAloud.ts`, `escapeRoom.ts`); `utils/` (`accessCode.ts`, `escapeProgress.ts`, `speech.ts`); `components/` (`ClassCodeGate`, `LandingHome`, `ReadAloudStudio`, `ResultsView`, `ModelReadingPlayer`, `LiveSoundBar`, `SpeechAnalysisMeter`, `StarRating`, `SpokenFeedbackExtras`, `EscapeRoomHub`, `EscapeRoomMission`, `Lock2ExaminerChat`, `Lock3Presentation`, `Lock4ExaminerFollowUp`, `TsaVisualStimulus`, `EscapeVictoryCertificate`, `PracticeGuideModal`, `DataPrivacyModal`, `ResetDataModal`).

## 2. Game Catalog & Gameplay Loops
Both modes target HK Primary (`P1`–`P6`) oral skills in **solo / 1-on-1 device + mic** mode (no team, 1v1, Smartboard, or planned games).

- **Read Aloud Studio (`practice`)**: Phonics, `-ed`/`-s`/consonant endings, intonation, punctuation pausing. Pick level (`P1`–`P6`) + 1 of 2 passages -> optional model TTS -> prep timer (`0s`–`2m`) -> `MediaRecorder` (`120s` max) -> review -> `POST /api/evaluate` grades Pronunciation, Intonation, Punctuation (`0–10`, `0–5` stars, `<90%` completion cap, word/punctuation feedback). Standalone scores are **not persisted**.
- **Oral Escape Rooms (`escape-rooms`; 18 rooms, 3/level, 4 sequential locks)**:
  - *Lock 1 (Read Aloud)*: Same loop; unlocks Lock 2 at `overallScore >= 6 && completionPercent >= 80` (or Teacher Override).
  - *Lock 2 (Examiner Q&A)*: Comprehension, grammar, elaboration across 3 scripted questions (auto-TTS, optional hint/passage), `45s` max/turn -> `POST /api/evaluate-qa` (`0–10` Relevance, Grammar, Elaboration). Finishing 3 turns saves average score and unlocks Lock 3.
  - *Lock 3 (Presentation / Show-and-Tell / 4-Panel Story)*: TSA stimulus (`picture-card`, `story-sequence`, `mind-map`) + bullets. Prep (`0s–2m` KS1 / `0s–3m` default) -> record (`60s–120s` max) -> `POST /api/evaluate-presentation` scores Content, Structure, Grammar, Fluency (`0–10`), checks bullets, generates 2–3 follow-up questions. Unlocks Lock 4 at `overallScore >= 6` (or Teacher Override).
  - *Lock 4 (Follow-Up Q&A)*: Answers Lock 3's follow-up questions (`45s` max/turn via `POST /api/evaluate-qa`), setting `escaped = true` and opening the victory certificate/badge.

## 3. Data Schemas & Storage
- **Curriculum Types**: `Level` (`'P1'..'P6'`), `Passage` (`id`, `level`, `number`, `title`, `topic`, `text`, `focusSkill`), `VoiceOption`, `EscapeRoom` (`passageText`, 3 `EscapeRoomQuestion`, `EscapeRoomPresentationTopic` with `TsaMindMapData` / `TsaStoryPanel[]` / `TsaPictureCardData`).
- **Score & Progress Types**: `EvaluationResult` (scores, `overallStars`, `indexedTokens`, `wordIssues`, `superWins`, `wordsToPractice`, `skippedWords`, `rushedPunctuation`), `QaEvaluationResult`, `QaTurnRecord` (`audioUrl: null` saved), `PresentationEvaluationResult` (`bulletChecklist`, `spokenSummary`, `followUpQuestions`), `EscapeRoomProgress` (`lock1..4Passed`, `lock1..4BestScore`, `lock1/3TeacherOverride`, `lock2/3/4Unlocked`, `lock2Turns`, `lock3LastResult`, `lock4Turns`, `escaped`, `escapedAt`), `EscapeRoomProgressMap` (`Record<string, EscapeRoomProgress>`).
- **`localStorage` Keys (No DB)**: `speakquest_class_access_code_v1`, `harbourread_escape_rooms_v1`, `harbourread_selected_level` (default `'P3'`), `harbourread_selected_voice` (default `'Aoede'`). Portable backup (`HarbourReadPortableBackup`): `schema: 'harbourread.portable-backup.v1'`, `settings`, `escapeProgress`.

## 4. Content & Curriculum Input
- **Customization**: Hardcoded TS arrays only (`PASSAGES` [12] + `LEVEL_INFO` in `src/data/passages.ts`; `ESCAPE_ROOMS` [18] in `src/data/escapeRooms.ts`; `LEVEL_RUBRICS` in `server.ts`). No teacher editor or curriculum JSON import (JSON import only restores progress backups).
- **Audio/Speech**: `getUserMedia` + `MediaRecorder` (`webm/ogg/mp4`, `48kbps`); Web Audio `AudioContext` + `AnalyserNode` (`fftSize=64`) for soundbar/chime; Gemini `/api/tts` (`HTMLAudioElement`, 80-clip cache) falling back to `window.speechSynthesis` (`en-GB`/`en-US`, ~`0.86–0.88` rate).

## 5. Styling, Themes & Viewport Assumptions
- **CSS & Fonts**: Tailwind v4 (`@import "tailwindcss";` in `src/index.css`, no `tailwind.config.*`), Google Fonts `Fredoka` + `Nunito`, `index.html` body gradient, `prefers-reduced-motion` reset.
- **Viewport & Hardware**: Responsive `max-w-6xl` laptop/iPad UI (`text-sm`–`text-2xl`), not Smartboard-sized. Requires mic access, Chrome-compatible `MediaRecorder`, mouse/touch controls, and `Escape` modal shortcut. **No offline support** for AI grading/TTS (only `localStorage` and browser TTS work offline).

## 6. Integration Hooks & Potential Conflicts
- **Callbacks (`src/App.tsx`)**: `ReadAloudStudio.onEvaluationComplete(result)` (Lock 1 only; unused in standalone Practice); `EscapeRoomMission` callbacks `onLock1Evaluate`, `onTeacherOverrideLock2`, `onLock2Complete`, `onLock3Evaluate`, `onTeacherOverrideLock4`, `onLock4Complete`.
- **Conflicts**: `index.html` body styles/title, `src/index.css` `@layer base` font rules and global `*` reduced-motion rule, `window` `keydown` listeners in 3 modals, module-level singletons (`activeAudio`, `speechSynthesis.cancel()`, `activeAccessCode`), and state-based views instead of React Router.
- **ClassPulse / Firebase Needs**: Replace or pair `ClassCodeGate` (`x-access-code`) with Firebase Auth tokens, persist `EscapeRoomProgressMap` + Practice results to Firestore per `classId`/`studentId`, mount modes inside ClassPulse routes without `App`'s outer chrome, and wire `on*Evaluate`/`on*Complete` callbacks to ClassPulse's XP/points store.
