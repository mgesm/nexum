import React, { useId } from 'react';

interface NexumIconProps {
  className?: string;
}

/**
 * Isotipo geométrico ancho de Nexum (N extendida + nodo azul #3B82F6),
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
        strokeWidth="8"
      />
      <path
        d="M94 356V156H148L306 296V156H354V356H300L142 216V356H94Z"
        fill="#FAFAFA"
      />
      <circle cx="398" cy="332" r="24" fill="#3B82F6" />
    </svg>
  );
};

interface NexumWordmarkProps {
  className?: string;
}

/**
 * Logotipo vectorial extendido ("NEXUM.") construido con la misma arquitectura
 * geométrica ancha de la N del icono. Hereda `currentColor` para adaptarse a modo oscuro y claro.
 */
export const NexumWordmark: React.FC<NexumWordmarkProps> = ({ className = 'h-3.5 w-auto' }) => (
  <svg
    className={className}
    viewBox="0 0 572 76"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="NEXUM"
  >
    {/* N extendida */}
    <path
      d="M4 70V6H22L77 52V6H92V70H74L19 24V70H4Z"
      fill="currentColor"
    />
    {/* E extendida */}
    <path
      d="M116 70V6H196V18.5H131V32H188V44H131V57.5H196V70H116Z"
      fill="currentColor"
    />
    {/* X extendida */}
    <path d="M216 6H238L306 70H284L216 6Z" fill="currentColor" />
    <path d="M284 6H306L238 70H216L284 6Z" fill="currentColor" />
    {/* U extendida con base geométrica squircle */}
    <path
      d="M326 6H341V43C341 52.5 347.5 57.5 358 57.5H382C392.5 57.5 399 52.5 399 43V6H414V44C414 61 402 70 383 70H357C338 70 326 61 326 44V6Z"
      fill="currentColor"
    />
    {/* M extendida */}
    <path
      d="M436 70V6H454L487 44L520 6H538V70H523V24L493 58.5H481L451 24V70H436Z"
      fill="currentColor"
    />
    {/* Punto arquitectónico azul */}
    <circle cx="556" cy="61" r="9" fill="#3B82F6" />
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
        <NexumWordmark className="h-[22px] w-auto text-[#09090B] dark:text-[#FAFAFA]" />
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <span className="inline-flex items-center gap-2 select-none">
        <NexumIcon className="w-6 h-6 rounded-md" />
        <NexumWordmark className="h-[13px] w-auto text-[#09090B] dark:text-[#FAFAFA]" />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <NexumIcon className="w-7 h-7 rounded-lg" />
      <NexumWordmark className="h-[14px] w-auto text-[#09090B] dark:text-[#FAFAFA]" />
    </span>
  );
};
