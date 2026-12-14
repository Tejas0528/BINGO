/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
      },
      gridTemplateColumns: {
        15: 'repeat(15, minmax(0, 1fr))',
      },
      colors: {
        arena: {
          bg: '#080B1A',
          surface: '#111631',
          card: '#161D3D',
          border: '#273163',
        },
      },
      keyframes: {
        'ball-pop': {
          '0%': { transform: 'scale(0.45) rotate(-12deg)', opacity: '0' },
          '65%': { transform: 'scale(1.1) rotate(3deg)', opacity: '1' },
          '100%': { transform: 'scale(1) rotate(0deg)', opacity: '1' },
        },
        'tile-daub': {
          '0%': { transform: 'scale(0.88)' },
          '50%': { transform: 'scale(1.06)' },
          '100%': { transform: 'scale(1)' },
        },
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 18px rgba(139, 92, 246, 0.35)' },
          '50%': { boxShadow: '0 0 34px rgba(236, 72, 153, 0.65)' },
        },
      },
      animation: {
        'ball-pop': 'ball-pop 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
        'tile-daub': 'tile-daub 0.22s ease-out',
        'pulse-glow': 'pulse-glow 2.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
