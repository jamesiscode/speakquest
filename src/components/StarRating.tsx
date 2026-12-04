import { Star } from 'lucide-react';

interface StarRatingProps {
  stars: number; // 0 to 5
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

export function StarRating({ stars, size = 'md', showLabel = false }: StarRatingProps) {
  const clamped = Math.max(0, Math.min(5, stars));
  const iconSize = size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <div className="inline-flex items-center gap-2">
      <div className="flex items-center gap-0.5" aria-label={`${clamped} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((index) => {
          const fillRatio = Math.max(0, Math.min(1, clamped - (index - 1)));
          return (
            <span key={index} className={`relative inline-flex ${iconSize}`}>
              <Star className={`${iconSize} text-slate-200 fill-slate-200`} aria-hidden="true" />
              {fillRatio > 0 && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${Math.round(fillRatio * 100)}%` }}
                >
                  <Star className={`${iconSize} text-amber-400 fill-amber-400`} aria-hidden="true" />
                </span>
              )}
            </span>
          );
        })}
      </div>
      {showLabel && (
        <span className="text-sm font-semibold text-slate-700 tabular-nums">
          {clamped.toFixed(1)} / 5
        </span>
      )}
    </div>
  );
}
