import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: 'class',
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        primary: {
          DEFAULT: '#C77A1F', // Brand Orange
          light: '#FFF8F0',   // Lighter background variation
          medium: '#FAEBD7',  // Subtle warmth
          dark: '#9A5B13',    // Darker shade for hover/active
          darker: '#5E380C',  // Deep contrast
          'dark-light': '#D4A46C',
        },
        neutral: {
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E293B',
          900: '#0F172A',
        },
        dark: {
          bg: '#1F1812',
          card: '#2A211A',
          border: '#4F3E31',
          hover: '#3A2D23',
          text: '#F6EFE3',
          'text-secondary': '#CAB8A6',
          accent: '#D9A452',
        },
      },
      borderRadius: {
        'lg': '0.5rem',
        'xl': '0.75rem',
        '2xl': '1rem', // Reduced from usually larger values
      },
      transitionDuration: {
        '400': '400ms',
      },
    },
  },
  plugins: [],
};
export default config;
