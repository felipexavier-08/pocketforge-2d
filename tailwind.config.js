/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        engine: {
          bg: '#0E0E10',
          panel: '#161619',
          card: '#1E1E22',
          hover: '#25252A',
          border: '#2A2A2F',
          accent: '#3B82F6',
          accentHover: '#2563EB',
          play: '#10B981',
          playHover: '#059669',
        },
      },
    },
  },
  plugins: [],
};
