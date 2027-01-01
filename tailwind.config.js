/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          dark: '#09090B',
          panelDark: '#18181B',
          borderDark: '#27272A',
          light: '#FAFAFA',
          panelLight: '#FFFFFF',
          borderLight: '#E4E4E7',
        },
      },
    },
  },
  plugins: [],
};
