#!/usr/bin/env node
/**
 * Offline, idempotent Cloud TTS audio pack builder for SpeakQuest Zero-AI mode.
 *
 * Usage:
 *   npm run speakquest:audio:dry-run   # Print unique clips, characters, skips, and cost estimate
 *   npm run speakquest:audio:build     # Synthesize missing MP3 clips into public/assets/speakquest/audio/
 *
 * Requirements for live generation:
 *   - Application Default Credentials (`gcloud auth application-default login` or GOOGLE_APPLICATION_CREDENTIALS)
 *   - Cloud Text-to-Speech API enabled on the GCP project (`texttospeech.googleapis.com`)
 *
 * Privacy / Zero-AI Guarantee:
 *   - Runs strictly offline during development/build. Student browsers ONLY fetch static local MP3s
 *     under `/assets/speakquest/audio/` with zero external API calls.
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { GoogleAuth } from 'google-auth-library';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(REPO_ROOT, 'public', 'assets', 'speakquest', 'audio');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');

const TTS_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const CONCURRENCY = 3;
const MAX_TOTAL_BYTES = 22 * 1024 * 1024; // 22 MB safety ceiling for Git + Cloud Build
const MAX_TOTAL_MB = MAX_TOTAL_BYTES / (1024 * 1024);
const DEFAULT_BILLING_PROJECT = 'classpulse-prod-1419';
const ESTIMATED_BYTES_PER_CHAR = 320; // Conservative ~32 kbps MP3 estimate at ~14 chars/sec
const CHIRP3_USD_PER_CHAR = 30 / 1_000_000; // $30 / 1M chars (Chirp 3: HD list price after free tier)
const NEURAL2_USD_PER_CHAR = 16 / 1_000_000; // $16 / 1M chars (Neural2 fallback list price)

const VOICE_MAP = {
  aoede: {
    languageCode: 'en-GB',
    primary: 'en-GB-Chirp3-HD-Aoede',
    fallback: 'en-GB-Neural2-A',
  },
  charon: {
    languageCode: 'en-GB',
    primary: 'en-GB-Chirp3-HD-Charon',
    fallback: 'en-GB-Neural2-B',
  },
};

// Default replies & model sentences from ZeroAiPeelHelper.tsx & ReadAloudStudio.tsx
const ZERO_AI_PEEL_REPLIES = [
  'Interesting point! Can you give one real-life example from school or home to make your reason stronger?',
  'Good contrast! Try using "However," or "Even though..." and explain what you would suggest instead.',
  'Balanced answer! Remember to end with a clear conclusion using "Therefore, I think..." so the examiner knows your final view.',
  'I strongly agree because working together builds confidence and helps everyone practise clear English. For example, during group reading at school, we listened carefully to final -s and -ed endings and paused naturally at every comma. Therefore, I think this activity is very helpful.',
];

/**
 * Exact deterministic hash formula matching `computeStaticAudioKeyHash` in
 * `src/utils/speech.ts`.
 */
export function computeStaticAudioKeyHash(voice, rate, text) {
  const normVoice = String(voice || 'Aoede').trim().toLowerCase();
  const normRate = typeof rate === 'number' ? rate.toFixed(2) : String(rate || '1.00').trim();
  const normText = String(text || '').replace(/\s+/g, ' ').trim();
  const input = `${normVoice}::${normRate}::${normText}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

function normalizeText(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => normalizeText(s))
    .filter(Boolean);
}

async function collectClips() {
  const [
    { PASSAGES },
    { TONGUE_TWISTERS },
    { PARTNER_DIALOGUES },
    { DEBATE_TOPICS },
    { DICTATION_SAMPLES },
    { ESCAPE_ROOMS },
  ] = await Promise.all([
    import('../src/data/passages.ts'),
    import('../src/data/tongueTwisters.ts'),
    import('../src/data/dialogues.ts'),
    import('../src/data/debates.ts'),
    import('../src/data/dictationSamples.ts'),
    import('../src/data/escapeRooms.ts'),
  ]);

  const clipMap = new Map();

  const addClip = (source, voice, rate, rawText) => {
    const text = normalizeText(rawText);
    if (!text) return;
    const normVoice = String(voice || 'Aoede').trim();
    const normRate = Number(rate);
    const hash = computeStaticAudioKeyHash(normVoice, normRate, text);
    if (!clipMap.has(hash)) {
      clipMap.set(hash, {
        hash,
        source,
        voice: normVoice,
        voiceKey: normVoice.toLowerCase(),
        rate: normRate,
        text,
        chars: text.length,
      });
    }
  };

  // 1. Read-Aloud Passages
  for (const p of PASSAGES) {
    addClip('passage', 'Aoede', 1.0, p.text);
  }

  // 2. Tongue Twisters (normal + slow)
  for (const t of TONGUE_TWISTERS) {
    addClip('tongue-twister', 'Aoede', 1.0, t.text);
    addClip('tongue-twister-slow', 'Aoede', 0.8, t.text);
  }

  // 3. Partner Dialogues (both Aoede & Charon so contrasting roles work regardless of student pick)
  for (const d of PARTNER_DIALOGUES) {
    for (const turn of d.turns) {
      addClip('dialogue-aoede', 'Aoede', 1.0, turn.text);
      addClip('dialogue-charon', 'Charon', 1.0, turn.text);
    }
  }

  // 4. Debate Topics (motions + model/example speeches)
  for (const topic of DEBATE_TOPICS) {
    addClip('debate-motion', 'Aoede', 1.0, topic.motion);
    for (const side of [topic.forSide, topic.againstSide]) {
      addClip('debate-easy', 'Aoede', 1.0, side.easy.modelSpeech);
      addClip('debate-easy-slow', 'Aoede', 0.8, side.easy.modelSpeech);
      addClip('debate-medium', 'Aoede', 1.0, side.medium.exampleSpeech);
      addClip('debate-hard', 'Aoede', 1.0, side.hard.exampleSpeech);
    }
  }

  // 5. Dictation Samples (full normal/slow + word-list items slow + passage sentences)
  for (const sample of DICTATION_SAMPLES) {
    addClip('dictation-full', 'Aoede', 1.0, sample.text);
    addClip('dictation-full-slow', 'Aoede', 0.8, sample.text);
    if (sample.mode === 'word-list') {
      const lines = sample.text
        .split(/\n+/)
        .map((line) => normalizeText(line))
        .filter(Boolean);
      for (const word of lines) {
        addClip('dictation-word-slow', 'Aoede', 0.8, word);
      }
    } else {
      for (const sentence of splitSentences(sample.text)) {
        addClip('dictation-sentence', 'Aoede', 1.0, sentence);
        addClip('dictation-sentence-slow', 'Aoede', 0.8, sentence);
      }
    }
  }

  // 6. Escape Rooms (Lock 1 passage + Lock 2/4 questions)
  for (const room of ESCAPE_ROOMS) {
    addClip('escape-passage', 'Aoede', 1.0, room.passageText);
    for (const q of room.questions) {
      addClip('escape-question', 'Aoede', 1.0, q.question);
    }
  }

  // 7. Zero-AI PEEL Helper default stance replies & Band 4 model example
  for (const reply of ZERO_AI_PEEL_REPLIES) {
    addClip('zero-ai-peel', 'Aoede', 1.0, reply);
  }

  return Array.from(clipMap.values());
}

async function readManifest() {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Manifest does not exist yet
  }
  return {};
}

async function writeManifest(manifest) {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)),
  );
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
}

async function fileSizeIfExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() ? stat.size : 0;
  } catch {
    return 0;
  }
}

async function getFolderSizeBytes(dir) {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    let total = 0;
    for (const entry of entries) {
      if (entry.isFile()) {
        const stat = await fs.stat(path.join(dir, entry.name));
        total += stat.size;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveAuthContext() {
  const envProject = process.env.GOOGLE_CLOUD_PROJECT || '';
  try {
    const auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });
    const client = await auth.getClient();
    const tokenRes = await client.getAccessToken();
    const accessToken = typeof tokenRes === 'string' ? tokenRes : tokenRes?.token;
    if (accessToken) {
      return { accessToken, billingProject: envProject, source: 'adc' };
    }
  } catch {
    // Fall back to runtime-only gcloud access token below
  }

  try {
    const { stdout } = await execFileAsync('gcloud', ['auth', 'print-access-token', '--quiet'], {
      timeout: 15_000,
    });
    const accessToken = stdout.trim();
    if (accessToken) {
      return {
        accessToken,
        billingProject: envProject || DEFAULT_BILLING_PROJECT,
        source: 'gcloud',
      };
    }
  } catch {
    // Handled by error below
  }

  throw new Error(
    'Unable to obtain Google Cloud access token. Configure ADC (`gcloud auth application-default login` or GOOGLE_APPLICATION_CREDENTIALS) or ensure `gcloud auth print-access-token` works.',
  );
}

async function synthesizeWithVoice(accessToken, billingProject, clip, voiceName, languageCode) {
  const body = {
    input: { text: clip.text },
    voice: {
      languageCode,
      name: voiceName,
    },
    audioConfig: {
      audioEncoding: 'MP3',
      speakingRate: clip.rate,
    },
  };

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  if (billingProject) {
    headers['x-goog-user-project'] = billingProject;
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(TTS_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const err = new Error(`Cloud TTS HTTP ${res.status}: ${errText.slice(0, 240)}`);
        // Retry only on transient rate-limit or 5xx responses
        if ((res.status === 429 || res.status >= 500) && attempt < 3) {
          lastErr = err;
          await sleep(500 * 2 ** (attempt - 1));
          continue;
        }
        throw err;
      }

      const json = await res.json();
      if (!json?.audioContent) {
        throw new Error('Cloud TTS response missing audioContent');
      }
      return Buffer.from(json.audioContent, 'base64');
    } catch (err) {
      lastErr = err;
      if (attempt < 3) {
        await sleep(500 * 2 ** (attempt - 1));
      }
    }
  }
  throw lastErr ?? new Error(`Failed synthesizing ${clip.hash} with ${voiceName}`);
}

async function synthesizeClip(accessToken, billingProject, clip) {
  const voiceConfig = VOICE_MAP[clip.voiceKey] ?? VOICE_MAP.aoede;
  try {
    const buffer = await synthesizeWithVoice(
      accessToken,
      billingProject,
      clip,
      voiceConfig.primary,
      voiceConfig.languageCode,
    );
    return { buffer, voiceUsed: voiceConfig.primary, usedFallback: false };
  } catch (primaryErr) {
    console.warn(
      `  [fallback] ${clip.hash} (${voiceConfig.primary} failed: ${primaryErr.message}) -> trying ${voiceConfig.fallback}`,
    );
    const buffer = await synthesizeWithVoice(
      accessToken,
      billingProject,
      clip,
      voiceConfig.fallback,
      voiceConfig.languageCode,
    );
    return { buffer, voiceUsed: voiceConfig.fallback, usedFallback: true };
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');

  const clips = await collectClips();
  const manifest = await readManifest();

  const cached = [];
  const manifestRepairs = [];
  const pending = [];

  for (const clip of clips) {
    const mp3Path = path.join(OUTPUT_DIR, `${clip.hash}.mp3`);
    const size = await fileSizeIfExists(mp3Path);
    const relUrl = `/assets/speakquest/audio/${clip.hash}.mp3`;
    if (size > 0 && manifest[clip.hash] === relUrl) {
      cached.push(clip);
    } else if (size > 0) {
      manifestRepairs.push({ clip, relUrl });
    } else {
      pending.push(clip);
    }
  }

  const totalChars = clips.reduce((sum, c) => sum + c.chars, 0);
  const pendingChars = pending.reduce((sum, c) => sum + c.chars, 0);
  const currentFolderBytes = await getFolderSizeBytes(OUTPUT_DIR);
  const estPendingBytes = pendingChars * ESTIMATED_BYTES_PER_CHAR;
  const estTotalMB = (currentFolderBytes + estPendingBytes) / (1024 * 1024);

  const bySource = {};
  for (const clip of clips) {
    bySource[clip.source] = (bySource[clip.source] ?? 0) + 1;
  }

  console.log('SpeakQuest Zero-AI Audio Pack Summary');
  console.log('=====================================');
  console.log(`Output dir        : ${path.relative(REPO_ROOT, OUTPUT_DIR)}`);
  console.log(`Unique clips      : ${clips.length}`);
  console.log(`Total characters  : ${totalChars.toLocaleString()}`);
  console.log(`Cached & indexed  : ${cached.length}`);
  console.log(`Manifest repairs  : ${manifestRepairs.length}`);
  console.log(`Pending synthesis : ${pending.length} (${pendingChars.toLocaleString()} chars)`);
  console.log(`Current size      : ${(currentFolderBytes / (1024 * 1024)).toFixed(2)} MB`);
  console.log(`Est. final size   : ~${estTotalMB.toFixed(2)} MB (ceiling: ${MAX_TOTAL_MB.toFixed(2)} MB)`);
  console.log(
    `Est. list cost    : $${(pendingChars * CHIRP3_USD_PER_CHAR).toFixed(2)} (Chirp 3: HD) / $${(pendingChars * NEURAL2_USD_PER_CHAR).toFixed(2)} (Neural2)`,
  );
  console.log('Clips by source   :');
  for (const [src, count] of Object.entries(bySource).sort(([a], [b]) => a.localeCompare(b))) {
    console.log(`  - ${src.padEnd(24)} ${count}`);
  }

  if (dryRun) {
    console.log('\n[dry-run] No files written and no external API calls made.');
    if (estTotalMB > MAX_TOTAL_MB) {
      console.warn(
        `[dry-run] WARNING: Estimated size exceeds the ${MAX_TOTAL_MB.toFixed(2)} MB safety ceiling.`,
      );
    }
    return;
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  // Repair manifest entries for already-downloaded MP3 files without hitting the API
  for (const { clip, relUrl } of manifestRepairs) {
    manifest[clip.hash] = relUrl;
  }
  if (manifestRepairs.length > 0) {
    await writeManifest(manifest);
    console.log(`\nRepaired ${manifestRepairs.length} manifest entr(ies) from existing MP3 files.`);
  }

  if (pending.length === 0) {
    console.log('\nAll audio clips are already cached and indexed. Nothing to synthesize.');
    return;
  }

  const { accessToken, billingProject, source: authSource } = await resolveAuthContext();
  console.log(
    `\nAuth mode         : ${authSource}${billingProject ? ` (quota project: ${billingProject})` : ''}`,
  );

  let runningBytes = currentFolderBytes;
  let generated = 0;
  let fallbackCount = 0;
  let failed = 0;
  let haltedForSize = false;
  let cursor = 0;
  let unsavedCount = 0;

  async function worker() {
    while (true) {
      if (haltedForSize) return;
      const idx = cursor;
      cursor += 1;
      if (idx >= pending.length) return;

      const clip = pending[idx];
      if (runningBytes >= MAX_TOTAL_BYTES) {
        console.warn(
          `\n[halt] Safety ceiling reached (${(runningBytes / (1024 * 1024)).toFixed(2)} MB >= ${MAX_TOTAL_MB.toFixed(2)} MB). Stopping cleanly.`,
        );
        haltedForSize = true;
        return;
      }

      try {
        const { buffer, usedFallback } = await synthesizeClip(accessToken, billingProject, clip);
        const mp3Path = path.join(OUTPUT_DIR, `${clip.hash}.mp3`);
        await fs.writeFile(mp3Path, buffer);
        manifest[clip.hash] = `/assets/speakquest/audio/${clip.hash}.mp3`;
        runningBytes += buffer.length;
        generated += 1;
        if (usedFallback) fallbackCount += 1;
        unsavedCount += 1;

        if (generated % 10 === 0 || generated === pending.length) {
          console.log(
            `  progress: ${generated}/${pending.length} generated (${(runningBytes / (1024 * 1024)).toFixed(2)} MB)`,
          );
        }
        if (unsavedCount >= 10) {
          unsavedCount = 0;
          await writeManifest(manifest);
        }
      } catch (err) {
        failed += 1;
        console.error(`  [error] ${clip.hash} (${clip.source}): ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  await writeManifest(manifest);

  const finalBytes = await getFolderSizeBytes(OUTPUT_DIR);
  console.log('\nBuild Complete');
  console.log('--------------');
  console.log(`Generated   : ${generated} (Neural2 fallbacks: ${fallbackCount})`);
  console.log(`Skipped     : ${cached.length + manifestRepairs.length}`);
  console.log(`Failed      : ${failed}`);
  console.log(`Final size  : ${(finalBytes / (1024 * 1024)).toFixed(2)} MB`);
  console.log(`Manifest    : ${path.relative(REPO_ROOT, MANIFEST_PATH)} (${Object.keys(manifest).length} entries)`);

  if (haltedForSize || failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`\n[fatal] ${err.message}`);
  process.exit(1);
});
