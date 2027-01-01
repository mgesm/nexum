import React, { useId } from 'react';

interface NexumIconProps {
  className?: string;
}

/**
 * Isotipo Monolith Geometric de Nexum (N geométrica + punto azul #3B82F6),
 * idéntico al icono PWA / favicon (`public/icon.svg`).
 */
export const NexumIcon: React.FC<NexumIconProps> = ({ className = 'w-7 h-7 rounded-lg' }) => {
  const gradId = useId();
  return (
    <svg
      className={`shrink-0 ${className}`}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="512"
          y2="512"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#141418" />
          <stop offset="100%" stopColor="#09090B" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${gradId})`} />
      <rect
        x="18"
        y="18"
        width="476"
        height="476"
        rx="98"
        stroke="#27272A"
        strokeWidth="6"
      />
      <path
        d="M126 364V148H178L292 292V148H344V364H292L178 220V364H126Z"
        fill="#FAFAFA"
      />
      <circle cx="388" cy="342" r="24" fill="#3B82F6" />
    </svg>
  );
};

interface NexumWordmarkProps {
  className?: string;
}

/**
 * Logotipo vectorial Monolith Geometric ("NEXUM.") con las proporciones exactas
 * de la Propuesta 1 del mockup. Hereda `currentColor` para modo oscuro y claro.
 */
export const NexumWordmark: React.FC<NexumWordmarkProps> = ({ className = 'h-4 w-auto' }) => (
  <svg
    className={className}
    viewBox="0 0 432 76"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="NEXUM"
  >
    {/* N */}
    <path
      d="M4 70V6H21L56 50V6H73V70H56L21 26V70H4Z"
      fill="currentColor"
    />
    {/* E */}
    <path
      d="M96 70V6H148V20H113V31H143V44H113V56H149V70H96Z"
      fill="currentColor"
    />
    {/* X */}
    <path
      d="M164 70L190 37L166 6H186L201 26L216 6H236L212 37L238 70H218L201 48L184 70H164Z"
      fill="currentColor"
    />
    {/* U */}
    <path
      d="M254 6H271V45C271 53 276 57 285 57C294 57 299 53 299 45V6H316V46C316 62 304 71 285 71C266 71 254 62 254 46V6Z"
      fill="currentColor"
    />
    {/* M */}
    <path
      d="M337 70V6H356L373 41L390 6H409V70H393V28L378 59H368L353 28V70H337Z"
      fill="currentColor"
    />
    {/* Punto azul arquitectónico */}
    <circle cx="423" cy="61" r="8.5" fill="#3B82F6" />
  </svg>
);

interface NexumLogoProps {
  variant?: 'sidebar' | 'mobile' | 'auth' | 'icon';
}

export const NexumLogo: React.FC<NexumLogoProps> = ({ variant = 'sidebar' }) => {
  if (variant === 'icon') {
    return <NexumIcon className="w-7 h-7 rounded-lg" />;
  }

  if (variant === 'auth') {
    return (
      <div className="inline-flex flex-col items-center gap-3.5 select-none">
        <NexumIcon className="w-14 h-14 rounded-2xl shadow-lg" />
        <NexumWordmark className="h-[24px] w-auto text-[#09090B] dark:text-[#FAFAFA]" />
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <span className="inline-flex items-center gap-2 select-none">
        <NexumIcon className="w-6 h-6 rounded-md" />
        <NexumWordmark className="h-[15px] w-auto text-[#09090B] dark:text-[#FAFAFA]" />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <NexumIcon className="w-7 h-7 rounded-lg" />
      <NexumWordmark className="h-[16px] w-auto text-[#09090B] dark:text-[#FAFAFA]" />
    </span>
  );
};
