/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'rgb(8 12 20)',
        surface: {
          1: 'rgb(13 17 23)',
          2: 'rgb(17 24 39)',
          3: 'rgb(28 35 51)',
        },
        border: {
          DEFAULT: 'rgb(30 45 64)',
          glow: 'rgb(42 74 107)',
        },
        foreground: 'rgb(226 232 240)',
        muted: {
          DEFAULT: 'rgb(17 24 39)',
          foreground: 'rgb(100 116 139)',
        },
        primary: {
          DEFAULT: 'rgb(59 130 246)',
          foreground: 'rgb(255 255 255)',
        },
        accent: {
          DEFAULT: 'rgb(28 35 51)',
          cyan: 'rgb(6 182 212)',
          foreground: 'rgb(226 232 240)',
        },
        bull: 'rgb(34 197 94)',
        bear: 'rgb(239 68 68)',
        warn: 'rgb(245 158 11)',
        card: {
          DEFAULT: 'rgb(13 17 23)',
          foreground: 'rgb(226 232 240)',
        },
        popover: {
          DEFAULT: 'rgb(17 24 39)',
          foreground: 'rgb(226 232 240)',
        },
        secondary: {
          DEFAULT: 'rgb(28 35 51)',
          foreground: 'rgb(226 232 240)',
        },
        destructive: {
          DEFAULT: 'rgb(239 68 68)',
          foreground: 'rgb(255 255 255)',
        },
        input: 'rgb(30 45 64)',
        ring: 'rgb(59 130 246)',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 12px rgba(59,130,246,0.25)',
        'glow-sm': '0 0 6px rgba(59,130,246,0.2)',
        'glow-lg': '0 0 24px rgba(59,130,246,0.3)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'slide-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        shimmer: 'shimmer 2s linear infinite',
        'slide-in': 'slide-in 0.15s ease-out',
      },
      borderRadius: {
        lg: '0.5rem',
        md: '0.375rem',
        sm: '0.25rem',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}
