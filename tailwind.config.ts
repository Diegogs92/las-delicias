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
        sans: ['var(--font-manrope)', 'system-ui', 'sans-serif'],
      },
      colors: {
        primary: {
          DEFAULT: '#C77A1F',
          light: '#F7F5F1',
          medium: '#EEE7DE',
          dark: '#3E2F25',
          darker: '#D9D1C7',
          lightest: '#FBF9F6',
          'dark-light': '#D4A46C',
        },
        dark: {
          bg: '#12100D',
          card: '#191613',
          border: '#2A241F',
          hover: '#221E1A',
          text: '#F7F3EE',
          'text-secondary': '#D6CFC6',
          accent: '#D9A452',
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
