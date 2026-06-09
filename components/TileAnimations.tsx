'use client';

import type { ReactNode } from 'react';

// ── Keyframes ─────────────────────────────────────────────────────────────────

export function TileAnimationStyles(): ReactNode {
  return (
    <style dangerouslySetInnerHTML={{
      __html: `
        .ta { transform-box: fill-box; transform-origin: center; }
        @keyframes ta-steam {
          0%,100%{ opacity:.7; transform:translateY(0) }
          50%    { opacity:0;  transform:translateY(-6px) }
        }
        @keyframes ta-spin { to{ transform:rotate(360deg) } }
        @keyframes ta-bx   { 0%,100%{ transform:translateX(0) } 50%{ transform:translateX(3px) } }
        @keyframes ta-bob  { 0%,100%{ transform:translateY(0) } 50%{ transform:translateY(-3px) } }
        @keyframes ta-coin { 0%,100%{ transform:scaleX(1) } 40%,60%{ transform:scaleX(.06) } }
        @keyframes ta-draw { from{ stroke-dashoffset:30; opacity:0 } 8%{ opacity:1 } to{ stroke-dashoffset:0 } }
        @keyframes ta-up   { 0%,100%{ transform:translateY(0) } 50%{ transform:translateY(-3px) } }
        @keyframes ta-down { 0%,100%{ transform:translateY(0) } 50%{ transform:translateY(3px) } }
        @keyframes ta-sway { 0%,100%{ transform:rotate(-7deg) } 50%{ transform:rotate(7deg) } }
        @keyframes ta-blink{ 0%,100%{ opacity:1 } 50%{ opacity:.15 } }
        @keyframes ta-pop  { 0%{ transform:scale(.7);opacity:0 } 70%{ transform:scale(1.15) } 100%{ transform:scale(1);opacity:1 } }
        @keyframes ta-ping { 0%,100%{ transform:scale(1);opacity:.8 } 50%{ transform:scale(1.5);opacity:0 } }
      `,
    }} />
  );
}

// ── Wrapper helper ────────────────────────────────────────────────────────────

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width={28} height={28} viewBox="0 0 28 28"
      fill="none" stroke="currentColor" strokeWidth={1.5}
      strokeLinecap="round" strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

// ── Individual icons ──────────────────────────────────────────────────────────

function PanIcon() {
  return (
    <Icon>
      <path className="ta" style={{ animation: 'ta-steam 1.3s ease-in-out infinite' }} d="M9 11 Q10 8 9 6" />
      <path className="ta" style={{ animation: 'ta-steam 1.3s ease-in-out infinite .4s' }} d="M14 11 Q15 8 14 6" />
      <path className="ta" style={{ animation: 'ta-steam 1.3s ease-in-out infinite .8s' }} d="M19 11 Q20 8 19 6" />
      <path d="M6 14 Q6 22 14 22 Q22 22 22 14 L22 13 Q22 12 14 12 Q6 12 6 13 Z" />
      <line x1="22" y1="17" x2="27" y2="17" />
    </Icon>
  );
}

function ClockIcon() {
  return (
    <Icon>
      <circle cx="14" cy="14" r="9" />
      <line
        x1="14" y1="14" x2="14" y2="7"
        style={{ transformOrigin: '14px 14px', animation: 'ta-spin 2s linear infinite' }}
      />
      <line
        x1="14" y1="14" x2="19" y2="14"
        style={{ transformOrigin: '14px 14px', animation: 'ta-spin 16s linear infinite' }}
      />
      <circle cx="14" cy="14" r="1" fill="currentColor" />
    </Icon>
  );
}

function MotoIcon() {
  return (
    <Icon>
      <g className="ta" style={{ animation: 'ta-bx .5s ease-in-out infinite' }}>
        <circle cx="7" cy="20" r="4" />
        <circle cx="21" cy="20" r="4" />
        <path d="M7 20 L11 13 L17 13 L21 20" />
        <path d="M13 13 L15 9 L21 9 L22 13" />
        <circle cx="16" cy="7.5" r="2" fill="currentColor" stroke="none" />
      </g>
    </Icon>
  );
}

function BagIcon() {
  return (
    <Icon>
      <g className="ta" style={{ animation: 'ta-bob 1s ease-in-out infinite' }}>
        <path d="M8 11 L6 24 L22 24 L20 11 Z" />
        <path d="M10 11 Q10 6 14 6 Q18 6 18 11" />
        <line x1="10" y1="16" x2="18" y2="16" />
      </g>
    </Icon>
  );
}

function CoinIcon() {
  return (
    <Icon>
      <g className="ta" style={{ animation: 'ta-coin 1.5s ease-in-out infinite' }}>
        <circle cx="14" cy="14" r="9" fillOpacity={0.12} fill="currentColor" />
        <circle cx="14" cy="14" r="9" />
        <text
          x="14" y="19" textAnchor="middle" fontSize="11"
          strokeWidth="0" fill="currentColor" fontFamily="sans-serif" fontWeight="bold"
        >
          $
        </text>
      </g>
    </Icon>
  );
}

function CheckIcon() {
  return (
    <Icon>
      <circle cx="14" cy="14" r="9" />
      <path
        className="ta"
        d="M9 14 L12 18 L19 10"
        strokeDasharray="28"
        style={{ animation: 'ta-draw 1.2s ease-out infinite .2s' }}
      />
    </Icon>
  );
}

function UpArrowIcon() {
  return (
    <Icon>
      <line x1="8" y1="24" x2="20" y2="24" />
      <g className="ta" style={{ animation: 'ta-up .9s ease-in-out infinite' }}>
        <line x1="14" y1="22" x2="14" y2="8" />
        <polyline points="8,14 14,8 20,14" />
      </g>
    </Icon>
  );
}

function DownArrowIcon() {
  return (
    <Icon>
      <line x1="8" y1="4" x2="20" y2="4" />
      <g className="ta" style={{ animation: 'ta-down .9s ease-in-out infinite' }}>
        <line x1="14" y1="6" x2="14" y2="20" />
        <polyline points="8,14 14,20 20,14" />
      </g>
    </Icon>
  );
}

function PersonXIcon() {
  return (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 24 Q4 17 12 17 Q20 17 20 24" />
      <line
        x1="19" y1="3" x2="25" y2="9"
        strokeWidth={2} stroke="#ef4444"
        className="ta" style={{ animation: 'ta-blink 1s ease-in-out infinite' }}
      />
      <line
        x1="25" y1="3" x2="19" y2="9"
        strokeWidth={2} stroke="#ef4444"
        className="ta" style={{ animation: 'ta-blink 1s ease-in-out infinite' }}
      />
    </Icon>
  );
}

function ScaleIcon() {
  return (
    <Icon>
      <line x1="14" y1="4" x2="14" y2="24" />
      <line x1="10" y1="24" x2="18" y2="24" />
      <g style={{ transformOrigin: '14px 10px', animation: 'ta-sway 1.6s ease-in-out infinite' }}>
        <line x1="4" y1="10" x2="24" y2="10" />
        <path d="M2 13 Q4 18 8 18 Q12 18 10 13" />
        <path d="M18 13 Q20 18 24 18 Q28 18 26 13" />
      </g>
    </Icon>
  );
}

function SandwichIcon() {
  return (
    <Icon>
      <g className="ta" style={{ animation: 'ta-bob .9s ease-in-out infinite' }}>
        <path d="M5 13 Q5 7 14 7 Q23 7 23 13 Z" />
        <line x1="5" y1="15" x2="23" y2="15" />
        <line x1="5" y1="18" x2="23" y2="18" />
        <path d="M5 20 L23 20 Q23 24 14 24 Q5 24 5 20 Z" />
      </g>
    </Icon>
  );
}

function ClipboardIcon() {
  return (
    <Icon>
      <rect x="6" y="5" width="16" height="20" rx="2" />
      <path d="M10 5 Q10 3 14 3 Q18 3 18 5" />
      <path
        className="ta"
        d="M9 16 L12 20 L19 12"
        strokeDasharray="22"
        style={{ animation: 'ta-draw 1.3s ease-out infinite .3s' }}
      />
    </Icon>
  );
}

function PlusIcon() {
  return (
    <Icon>
      <g className="ta" style={{ animation: 'ta-pop 1.3s ease-out infinite' }}>
        <circle cx="14" cy="14" r="9" />
        <line x1="14" y1="9" x2="14" y2="19" />
        <line x1="9" y1="14" x2="19" y2="14" />
      </g>
    </Icon>
  );
}

function EnvelopeIcon() {
  return (
    <Icon>
      <rect x="3" y="8" width="22" height="16" rx="2" />
      <polyline points="3,8 14,17 25,8" />
      <circle
        cx="22" cy="7" r="3.5"
        fill="#f59e0b" stroke="none"
        className="ta" style={{ animation: 'ta-ping 1s ease-in-out infinite' }}
      />
    </Icon>
  );
}

function DocumentIcon() {
  return (
    <Icon>
      <path d="M6 3 L18 3 L22 7 L22 25 L6 25 Z" />
      <path d="M18 3 L18 7 L22 7" />
      <line x1="9" y1="12" x2="19" y2="12" />
      <line x1="9" y1="16" x2="19" y2="16" />
      <line x1="9" y1="20" x2="14" y2="20" />
    </Icon>
  );
}

function TruckIcon() {
  return (
    <Icon>
      <g className="ta" style={{ animation: 'ta-bx .6s ease-in-out infinite' }}>
        <rect x="2" y="10" width="14" height="10" rx="1" />
        <path d="M16 12 L22 12 L25 16 L25 20 L16 20 Z" />
        <circle cx="6" cy="22" r="2.5" />
        <circle cx="20" cy="22" r="2.5" />
        <line x1="2" y1="17" x2="16" y2="17" />
      </g>
    </Icon>
  );
}

// ── Accent map: icon + solid color per label ─────────────────────────────────

type Accent = { Icon: () => ReactNode; color: string; shadow: string };

const ACCENT_MAP: Record<string, Accent> = {
  'en cocina':            { Icon: PanIcon,       color: '#ea580c', shadow: '0 14px 32px rgba(234,88,12,.4)' },
  'pend. de cocinar':     { Icon: ClockIcon,     color: '#d97706', shadow: '0 14px 32px rgba(217,119,6,.4)' },
  'con envío':            { Icon: MotoIcon,      color: '#0284c7', shadow: '0 14px 32px rgba(2,132,199,.4)' },
  'con envio':            { Icon: MotoIcon,      color: '#0284c7', shadow: '0 14px 32px rgba(2,132,199,.4)' },
  'retiro en local':      { Icon: BagIcon,       color: '#16a34a', shadow: '0 14px 32px rgba(22,163,74,.4)' },
  'clientes con deuda':   { Icon: CoinIcon,      color: '#dc2626', shadow: '0 14px 32px rgba(220,38,38,.4)' },
  'entregados hoy':       { Icon: CheckIcon,     color: '#16a34a', shadow: '0 14px 32px rgba(22,163,74,.4)' },
  'ingresos de hoy':      { Icon: DownArrowIcon, color: '#16a34a', shadow: '0 14px 32px rgba(22,163,74,.4)' },
  'egresos de hoy':       { Icon: UpArrowIcon,   color: '#dc2626', shadow: '0 14px 32px rgba(220,38,38,.4)' },
  'ausentes hoy':         { Icon: PersonXIcon,   color: '#dc2626', shadow: '0 14px 32px rgba(220,38,38,.4)' },
  'balance de hoy':       { Icon: ScaleIcon,     color: '#0d9488', shadow: '0 14px 32px rgba(13,148,136,.4)' },
  'a entregar hoy':       { Icon: SandwichIcon,  color: '#c77a1f', shadow: '0 14px 32px rgba(199,122,31,.4)' },
  'prearmados de hoy':    { Icon: ClipboardIcon, color: '#4f46e5', shadow: '0 14px 32px rgba(79,70,229,.4)' },
  'creados hoy':          { Icon: PlusIcon,      color: '#0284c7', shadow: '0 14px 32px rgba(2,132,199,.4)' },
  'pend. de confirmar':   { Icon: EnvelopeIcon,  color: '#d97706', shadow: '0 14px 32px rgba(217,119,6,.4)' },
  'notas de crédito hoy': { Icon: DocumentIcon,  color: '#9333ea', shadow: '0 14px 32px rgba(147,51,234,.4)' },
  'notas de credito hoy': { Icon: DocumentIcon,  color: '#9333ea', shadow: '0 14px 32px rgba(147,51,234,.4)' },
};

export function getTileStyle(label: string): React.CSSProperties {
  const accent = ACCENT_MAP[label.toLowerCase().trim()];
  if (!accent) return {};
  return {
    '--tc-bg': accent.color,
    '--tc-shadow': accent.shadow,
    '--tc-text-d': '#ffffff',
  } as React.CSSProperties;
}

export function TileIcon({ label }: { label: string }) {
  const key = label.toLowerCase().trim();
  const accent = ACCENT_MAP[key];
  if (!accent) return null;
  return (
    <span className="pointer-events-none absolute right-2.5 top-2.5 opacity-0 transition-opacity duration-200 group-hover:opacity-40">
      <accent.Icon />
    </span>
  );
}
