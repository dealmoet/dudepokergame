/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(14px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.84)' },
          '70%': { transform: 'scale(1.04)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'float-emoji': {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.7)' },
          '20%': { opacity: '1', transform: 'translateY(-4px) scale(1.15)' },
          '80%': { opacity: '1', transform: 'translateY(-14px) scale(1)' },
          '100%': { opacity: '0', transform: 'translateY(-24px) scale(0.85)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.22s ease-out forwards',
        'slide-up': 'slide-up 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'pop-in': 'pop-in 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'float-emoji': 'float-emoji 2.2s ease-out forwards',
      },
    },
  },
  plugins: [],
};
