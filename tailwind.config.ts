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
        sans: ['var(--font-outfit)', 'system-ui', 'sans-serif'],
      },
      colors: {
        primary: {
          DEFAULT: '#F5A603',
          light: '#FBFAFA',
          medium: '#ECEBE9',
          dark: '#785821',
          darker: '#D2CECB',
          lightest: '#FFF9F0',
          'dark-light': '#d4a574', // Marrón claro para dark mode
        },
        dark: {
          bg: '#0f0d0a',        // Fondo principal muy oscuro (casi negro con tono cálido)
          card: '#1a1512',      // Fondo de tarjetas - negro cálido
          border: '#2d2419',    // Bordes - marrón muy oscuro
          hover: '#252018',     // Hover states - marrón oscuro
          text: '#ffffff',      // Texto principal - blanco puro
          'text-secondary': '#e0e0e0', // Texto secundario - gris muy claro
          accent: '#ffc04d',    // Naranja claro para acentos
        },
      },
      transitionDuration: {
        '400': '400ms',
      },
    },
  },
  plugins: [],
};
export default config;