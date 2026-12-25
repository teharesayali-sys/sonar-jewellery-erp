import React, { useState } from 'react';

export const SONAR_BRAND = {
  name: 'SONAR',
  tagline: 'Smart Jewellery Business. Powered by AI.',
  positioning: 'Digitize • Manage • Grow',
  logoUrl: '/assets/aistudio/file_00000000f2c4821180fc9c36610ca420_0e1aca11.png',
  markUrl: '/assets/sonar-mark.png',
} as const;

interface SonarLogoProps {
  variant?: 'full' | 'mark' | 'lockup';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  subtitle?: string;
  showPositioning?: boolean;
  tone?: 'dark' | 'light';
  className?: string;
}

export const SonarLogo: React.FC<SonarLogoProps> = ({
  variant = 'lockup',
  size = 'md',
  subtitle,
  showPositioning = false,
  tone = 'dark',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (variant === 'full') {
    const sizeClasses = {
      xs: 'w-28',
      sm: 'w-40',
      md: 'w-56',
      lg: 'w-72',
      xl: 'w-80 sm:w-96',
    }[size];

    return (
      <div
        className={`inline-flex items-center justify-center bg-[#000000] rounded-xl overflow-hidden select-none ${sizeClasses} aspect-[3/2] ${className}`}
      >
        {!imgFailed ? (
          <img
            src={SONAR_BRAND.logoUrl}
            alt={`${SONAR_BRAND.name} — ${SONAR_BRAND.tagline}`}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="px-4 py-3 text-center">
            <div className="font-display text-2xl font-bold tracking-[0.2em] text-[#FAF7F0]">SONAR</div>
            <div className="text-[10px] tracking-[0.18em] text-[#D4AF37] mt-0.5">{SONAR_BRAND.positioning}</div>
          </div>
        )}
      </div>
    );
  }

  const markSizes = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
    xl: 'w-14 h-14',
  }[size];

  const markElement = (
    <div
      className={`${markSizes} rounded-lg bg-[#050506] border border-[#D4AF37]/35 overflow-hidden shrink-0 flex items-center justify-center p-0.5`}
    >
      {!imgFailed ? (
        <img
          src={SONAR_BRAND.markUrl}
          alt={SONAR_BRAND.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <span className="font-display font-bold text-[#D4AF37] text-sm">S</span>
      )}
    </div>
  );

  if (variant === 'mark') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{markElement}</div>;
  }

  const wordmarkColor = tone === 'dark' ? 'text-[#FAF7F0]' : 'text-stone-950';
  const subColor = tone === 'dark' ? 'text-[#C8C2B8]' : 'text-stone-600';

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      {markElement}
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <span className={`font-display font-bold tracking-[0.16em] whitespace-nowrap ${size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-sm' : 'text-base'} ${wordmarkColor}`}>
            {SONAR_BRAND.name}
          </span>
          {showPositioning && (
            <span className="hidden sm:inline text-[10px] tracking-[0.14em] text-[#D4AF37] whitespace-nowrap">
              {SONAR_BRAND.positioning}
            </span>
          )}
        </div>
        {subtitle && (
          <div className={`text-[11px] truncate ${subColor}`}>{subtitle}</div>
        )}
      </div>
    </div>
  );
};

export const SonarLoadingScreen: React.FC<{ message?: string }> = ({
  message = 'Preparing your jewellery workspace...',
}) => {
  return (
    <div className="min-h-screen bg-[#050506] text-[#FAF7F0] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md flex flex-col items-center text-center space-y-6">
        <SonarLogo variant="full" size="lg" className="border border-[#D4AF37]/20 shadow-2xl" />
        <div className="w-48 h-0.5 bg-[#1C1C21] rounded-full overflow-hidden">
          <div className="h-full w-1/2 bg-gradient-to-r from-[#9A7B3E] via-[#E6C667] to-[#D4AF37] animate-[pulse_1.4s_ease-in-out_infinite]" />
        </div>
        <p className="text-xs tracking-wide text-[#C8C2B8]">{message}</p>
      </div>
    </div>
  );
};

export const SonarPoweredBadge: React.FC<{
  tone?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
}> = ({ tone = 'light', compact = false, className = '' }) => {
  const textClass = tone === 'dark' ? 'text-[#C8C2B8]' : 'text-stone-600';
  const strongClass = tone === 'dark' ? 'text-[#FAF7F0]' : 'text-stone-900';
  const accentClass = tone === 'dark' ? 'text-[#D4AF37]' : 'text-[#9A7B3E]';

  return (
    <div className={`inline-flex items-center gap-2 text-[11px] ${textClass} ${className}`}>
      <SonarLogo variant="mark" size="xs" />
      <span>
        Powered by <strong className={`font-display tracking-wider ${strongClass}`}>{SONAR_BRAND.name}</strong>
        {!compact && (
          <>
            <span className="mx-1.5 opacity-50">·</span>
            <span className={accentClass}>{SONAR_BRAND.positioning}</span>
          </>
        )}
      </span>
    </div>
  );
};
