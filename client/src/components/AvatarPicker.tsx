import { AVATAR_OPTIONS } from '@bingo/shared';
import { cn } from '@/lib/utils';

export function AvatarBadge({
  avatarId,
  size = 'md',
  className,
}: {
  avatarId: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const option = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
  const sizeClass = {
    sm: 'h-8 w-8 text-base rounded-lg',
    md: 'h-10 w-10 text-xl rounded-xl',
    lg: 'h-14 w-14 text-2xl rounded-2xl',
    xl: 'h-20 w-20 text-4xl rounded-3xl',
  }[size];

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center bg-gradient-to-br shadow-md ring-1 ring-white/20',
        option.color,
        sizeClass,
        className
      )}
      title={option.label}
    >
      <span role="img" aria-label={option.label}>
        {option.emoji}
      </span>
    </div>
  );
}

export function AvatarPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-6 gap-2 sm:grid-cols-6">
      {AVATAR_OPTIONS.map((opt) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={cn(
              'group flex flex-col items-center gap-1 rounded-xl p-1.5 transition-all border',
              selected
                ? 'border-violet-400 bg-violet-600/25 ring-2 ring-violet-400/50 scale-105'
                : 'border-indigo-500/20 bg-[#0B0F25]/70 hover:border-indigo-400/50 hover:bg-indigo-950/40'
            )}
            title={opt.label}
          >
            <AvatarBadge avatarId={opt.id} size="sm" />
            <span className="text-[10px] font-medium text-slate-300 truncate w-full text-center">
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
