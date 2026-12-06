import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Image as ImageIcon, ShieldCheck, X } from 'lucide-react';
import type { Level } from '../types/readAloud';

export interface SummaryCardData {
  activityLabel: string;
  level: Level;
  title: string;
  scoreText: string;
  starsEarned: number;
  streakDays: number;
  correctionsStatus: string;
  highlightLine: string;
  isPersonalBest?: boolean;
}

interface SummaryCardModalProps {
  open: boolean;
  onClose: () => void;
  summary: SummaryCardData | null;
}

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 760;

function formatEnglishDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fillStyle: string | CanvasGradient,
): void {
  drawRoundedRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  strokeStyle: string,
  lineWidth = 2,
): void {
  drawRoundedRectPath(ctx, x, y, width, height, radius);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = word;
    } else {
      // Single long word fallback
      let slice = word;
      while (slice.length > 1 && ctx.measureText(`${slice}...`).width > maxWidth) {
        slice = slice.slice(0, -1);
      }
      lines.push(`${slice}...`);
      current = '';
    }

    if (lines.length >= maxLines) {
      break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const lastIdx = lines.length - 1;
    let trimmed = lines[lastIdx];
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1).trimEnd();
    }
    lines[lastIdx] = `${trimmed}...`;
  }

  return lines;
}

function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  fillStyle: string,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

function renderSummaryCardToCanvas(
  canvas: HTMLCanvasElement,
  summary: SummaryCardData,
  studentLabel: string,
  dateLabel: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;

  const fontStack =
    '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Soft outer backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bgGrad.addColorStop(0, '#E0F2FE');
  bgGrad.addColorStop(0.55, '#F0FDFA');
  bgGrad.addColorStop(1, '#FEF3C7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Decorative background circles
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(1080, 95, 130, 0, Math.PI * 2);
  ctx.fillStyle = '#FDE68A';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(110, 690, 150, 0, Math.PI * 2);
  ctx.fillStyle = '#BAE6FD';
  ctx.fill();
  ctx.restore();

  // Main white card surface
  const cardX = 48;
  const cardY = 44;
  const cardW = CARD_WIDTH - 96;
  const cardH = CARD_HEIGHT - 88;
  fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 32, '#FFFFFF');
  strokeRoundedRect(ctx, cardX, cardY, cardW, cardH, 32, '#CBD5E1', 2.5);

  // Top banner inside card
  const headerH = 128;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.clip();
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headerGrad.addColorStop(0, '#0284C7');
  headerGrad.addColorStop(0.55, '#0D9488');
  headerGrad.addColorStop(1, '#0F766E');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);
  ctx.restore();

  // Decorative stars on banner
  drawStarShape(ctx, cardX + cardW - 68, cardY + 46, 18, 8, 'rgba(253, 224, 71, 0.35)');
  drawStarShape(ctx, cardX + cardW - 112, cardY + 86, 11, 5, 'rgba(253, 224, 71, 0.25)');

  // Header left: App Name + Subtitle
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 36px ${fontStack}`;
  ctx.textBaseline = 'top';
  ctx.fillText('SpeakQuest HK', cardX + 40, cardY + 28);

  ctx.fillStyle = '#CCFBF1';
  ctx.font = `600 19px ${fontStack}`;
  ctx.fillText('Practice Summary Card · Google Classroom', cardX + 40, cardY + 76);

  // Header right: Date pill
  const dateBadgeText = dateLabel;
  ctx.font = `700 18px ${fontStack}`;
  const dateWidth = ctx.measureText(dateBadgeText).width + 36;
  const dateX = cardX + cardW - 40 - dateWidth;
  fillRoundedRect(ctx, dateX, cardY + 42, dateWidth, 42, 21, 'rgba(255, 255, 255, 0.18)');
  strokeRoundedRect(ctx, dateX, cardY + 42, dateWidth, 42, 21, 'rgba(255, 255, 255, 0.35)', 1.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateBadgeText, dateX + 18, cardY + 63);
  ctx.textBaseline = 'top';

  // Content area coordinates
  const innerX = cardX + 40;
  const innerW = cardW - 80;
  let cursorY = cardY + headerH + 30;

  // Activity + Level row + optional Student Name & Class badge on right
  const activityPillText = `${summary.activityLabel} — ${summary.level}`;
  ctx.font = `700 18px ${fontStack}`;
  const actPillW = Math.min(innerW, ctx.measureText(activityPillText).width + 32);
  fillRoundedRect(ctx, innerX, cursorY, actPillW, 38, 12, '#ECFEFF');
  strokeRoundedRect(ctx, innerX, cursorY, actPillW, 38, 12, '#99F6E4', 1.5);
  ctx.fillStyle = '#0F766E';
  ctx.textBaseline = 'middle';
  ctx.fillText(activityPillText, innerX + 16, cursorY + 19);

  const cleanStudent = studentLabel.trim().slice(0, 48);
  if (cleanStudent) {
    const studentBadge = `Student: ${cleanStudent}`;
    ctx.font = `700 18px ${fontStack}`;
    const maxBadgeW = innerW - actPillW - 16;
    const badgeW = Math.min(Math.max(180, ctx.measureText(studentBadge).width + 32), maxBadgeW);
    const badgeX = innerX + innerW - badgeW;
    fillRoundedRect(ctx, badgeX, cursorY, badgeW, 38, 12, '#EEF2FF');
    strokeRoundedRect(ctx, badgeX, cursorY, badgeW, 38, 12, '#C7D2FE', 1.5);
    ctx.fillStyle = '#3730A3';
    const fitted = wrapLines(ctx, studentBadge, badgeW - 28, 1)[0] ?? studentBadge;
    ctx.fillText(fitted, badgeX + 16, cursorY + 19);
  }
  ctx.textBaseline = 'top';

  cursorY += 54;

  // Title (Passage or Dictation List Title)
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 32px ${fontStack}`;
  const titleLines = wrapLines(ctx, summary.title, innerW - (summary.isPersonalBest ? 210 : 0), 2);
  for (const line of titleLines) {
    ctx.fillText(line, innerX, cursorY);
    cursorY += 40;
  }

  if (summary.isPersonalBest) {
    const pbText = 'Personal Best!';
    ctx.font = `800 16px ${fontStack}`;
    const pbW = ctx.measureText(pbText).width + 30;
    const pbX = innerX + innerW - pbW;
    const pbY = cardY + headerH + 84;
    fillRoundedRect(ctx, pbX, pbY, pbW, 34, 17, '#FEF3C7');
    strokeRoundedRect(ctx, pbX, pbY, pbW, 34, 17, '#F59E0B', 1.5);
    ctx.fillStyle = '#B45309';
    ctx.textBaseline = 'middle';
    ctx.fillText(pbText, pbX + 15, pbY + 17);
    ctx.textBaseline = 'top';
  }

  cursorY = Math.max(cursorY + 16, cardY + headerH + 164);

  // 3 Metric Tiles: Score / Result, Stars Earned, Practice Streak
  const tileGap = 20;
  const tileW = (innerW - tileGap * 2) / 3;
  const tileH = 114;

  // Tile 1: Score / Result
  fillRoundedRect(ctx, innerX, cursorY, tileW, tileH, 20, '#F0FDF4');
  strokeRoundedRect(ctx, innerX, cursorY, tileW, tileH, 20, '#BBF7D0', 2);
  ctx.fillStyle = '#166534';
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText('SCORE / RESULT', innerX + 22, cursorY + 20);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 24px ${fontStack}`;
  const scoreLines = wrapLines(ctx, summary.scoreText, tileW - 44, 2);
  scoreLines.forEach((line, idx) => {
    ctx.fillText(line, innerX + 22, cursorY + 50 + idx * 28);
  });

  // Tile 2: Stars Earned
  const tile2X = innerX + tileW + tileGap;
  fillRoundedRect(ctx, tile2X, cursorY, tileW, tileH, 20, '#FFFBEB');
  strokeRoundedRect(ctx, tile2X, cursorY, tileW, tileH, 20, '#FDE68A', 2);
  ctx.fillStyle = '#B45309';
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText('STARS EARNED', tile2X + 22, cursorY + 20);
  drawStarShape(ctx, tile2X + 38, cursorY + 72, 16, 7, '#F59E0B');
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 32px ${fontStack}`;
  ctx.fillText(`+${summary.starsEarned} Stars`, tile2X + 64, cursorY + 54);

  // Tile 3: Practice Streak
  const tile3X = tile2X + tileW + tileGap;
  fillRoundedRect(ctx, tile3X, cursorY, tileW, tileH, 20, '#FFF7ED');
  strokeRoundedRect(ctx, tile3X, cursorY, tileW, tileH, 20, '#FED7AA', 2);
  ctx.fillStyle = '#C2410C';
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText('PRACTICE STREAK', tile3X + 22, cursorY + 20);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 32px ${fontStack}`;
  const streakNum = Math.max(1, summary.streakDays);
  ctx.fillText(
    `${streakNum} ${streakNum === 1 ? 'Day' : 'Days'}`,
    tile3X + 22,
    cursorY + 54,
  );

  cursorY += tileH + 20;

  // Corrections / Practice Status Bar
  const statusH = 68;
  fillRoundedRect(ctx, innerX, cursorY, innerW, statusH, 18, '#F8FAFC');
  strokeRoundedRect(ctx, innerX, cursorY, innerW, statusH, 18, '#E2E8F0', 2);

  // Checkmark circle
  ctx.beginPath();
  ctx.arc(innerX + 34, cursorY + statusH / 2, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#0D9488';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(innerX + 27, cursorY + statusH / 2);
  ctx.lineTo(innerX + 32, cursorY + statusH / 2 + 5);
  ctx.lineTo(innerX + 41, cursorY + statusH / 2 - 5);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 20px ${fontStack}`;
  ctx.textBaseline = 'middle';
  const statusLine = wrapLines(ctx, summary.correctionsStatus, innerW - 90, 1)[0] ?? summary.correctionsStatus;
  ctx.fillText(statusLine, innerX + 64, cursorY + statusH / 2);
  ctx.textBaseline = 'top';

  cursorY += statusH + 18;

  // Encouraging 1-line highlight box
  const highlightH = 88;
  fillRoundedRect(ctx, innerX, cursorY, innerW, highlightH, 18, '#EFF6FF');
  strokeRoundedRect(ctx, innerX, cursorY, innerW, highlightH, 18, '#BFDBFE', 2);
  ctx.fillStyle = '#1D4ED8';
  ctx.font = `800 14px ${fontStack}`;
  ctx.fillText('HIGHLIGHT', innerX + 22, cursorY + 16);

  ctx.fillStyle = '#1E293B';
  ctx.font = `600 21px ${fontStack}`;
  const highlightLines = wrapLines(ctx, summary.highlightLine, innerW - 44, 2);
  highlightLines.forEach((line, idx) => {
    ctx.fillText(line, innerX + 22, cursorY + 38 + idx * 24);
  });

  // Subtle footer line inside card
  ctx.fillStyle = '#64748B';
  ctx.font = `600 14px ${fontStack}`;
  ctx.fillText(
    'Generated locally in SpeakQuest HK · Zero server student data stored',
    innerX,
    cardY + cardH - 34,
  );
}

export function SummaryCardModal({ open, onClose, summary }: SummaryCardModalProps) {
  // Ephemeral input: intentionally never persisted to localStorage or sent to the server
  const [studentNameClass, setStudentNameClass] = useState<string>('');
  const [downloaded, setDownloaded] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleClose = useCallback(() => {
    setStudentNameClass('');
    setDownloaded(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setStudentNameClass('');
      setDownloaded(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  useEffect(() => {
    if (!open || !summary || !canvasRef.current) return;
    const dateLabel = formatEnglishDate();
    renderSummaryCardToCanvas(canvasRef.current, summary, studentNameClass, dateLabel);
  }, [open, summary, studentNameClass]);

  if (!open || !summary) return null;

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Re-render right before export to ensure latest text is captured
    renderSummaryCardToCanvas(canvas, summary, studentNameClass, formatEnglishDate());

    const triggerDownload = (url: string, revokeAfter: boolean) => {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'SpeakQuest-Summary.png';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      if (revokeAfter) {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setDownloaded(true);
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          triggerDownload(url, true);
        } else {
          triggerDownload(canvas.toDataURL('image/png'), false);
        }
      }, 'image/png');
    } else {
      triggerDownload(canvas.toDataURL('image/png'), false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-card-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-teal-50/70 px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-200 bg-sky-100 text-sky-700 shrink-0">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="summary-card-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-slate-900"
              >
                Summary Card for Google Classroom
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Download this card and attach it to your Google Classroom assignment!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close summary card dialog"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <label className="block space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  First Name &amp; Class (Optional)
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Never saved or sent to any server
                </span>
              </div>
              <input
                type="text"
                value={studentNameClass}
                onChange={(e) => {
                  setStudentNameClass(e.target.value);
                  setDownloaded(false);
                }}
                maxLength={48}
                placeholder="e.g. Jayden 4A"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </label>
          </div>

          {/* Live Canvas Preview */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500">
              Card Preview (PNG Image):
            </p>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
              <canvas
                ref={canvasRef}
                width={CARD_WIDTH}
                height={CARD_HEIGHT}
                aria-label="SpeakQuest HK Google Classroom Summary Card preview"
                className="block w-full h-auto"
              />
            </div>
          </div>

          {downloaded && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                Saved SpeakQuest-Summary.png! Attach it to your Google Classroom assignment.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-slate-50/75 px-6 py-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-sky-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download PNG (SpeakQuest-Summary.png)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
