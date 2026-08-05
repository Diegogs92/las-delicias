// Config legacy v3 cargada vía `@config` desde app/globals.css.
// Sin el tipo `Config` de tailwindcss: en v4 sus tipos son ESM-only y no
// resuelven con `moduleResolution: node`. Se borra cuando migre la última sección.
const config = {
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
        // `primary` vive ahora en app/globals.css como token semántico de
        // shadcn (near-black). El naranja de marca es `brand-*`, también
        // definido allá. No reintroducir la paleta acá.
        dark: {
          bg: '#0a0a0a',
          card: '#141414',
          border: '#262626',
          hover: '#262626',
          text: '#ededed',
          'text-secondary': '#a1a1aa',
          accent: '#e0a85c',    // Warm accent for dark mode
        },
      },
      // borderRadius sale de --radius en globals.css (escala shadcn).
    },
  },
  plugins: [],
};
export default config;
