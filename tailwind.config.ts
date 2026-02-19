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
          DEFAULT: '#c77a1f',   // Brand Orange (logo)
          light: '#fef7ed',     // Very light warm bg
          medium: '#fde8cd',    // Subtle warm bg
          dark: '#a0620f',      // Darker for hover
          darker: '#7a4a0b',    // Deep contrast
          'dark-light': '#e0a85c', // Light variant for dark mode
        },
        dark: {
          bg: '#0f172a',
          card: '#1e293b',
          border: '#334155',
          hover: '#334155',
          text: '#f1f5f9',
          'text-secondary': '#94a3b8',
          accent: '#e0a85c',    // Warm accent for dark mode
        },
      },
      borderRadius: {
        'lg': '8px',
        'xl': '8px',
        '2xl': '8px',
      },
    },
  },
  plugins: [],
};
export default config;
