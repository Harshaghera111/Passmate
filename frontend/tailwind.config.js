/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sora: ['Sora', 'sans-serif'],
        dm: ['Manrope', 'DM Sans', 'sans-serif'],
        sans: ['Manrope', 'DM Sans', 'sans-serif'],
        display: ['Sora', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        bg: {
          base: '#F5F4FB',
          surface: '#FFFFFF',
          muted: '#EFEDFA',
        },
        border: {
          DEFAULT: '#E7E3F6',
          strong: '#D9D3F0',
        },
        text: {
          primary: '#14112B',
          secondary: '#5B5773',
          muted: '#9691B0',
        },
        accent: {
          primary: '#5B5BF6',
          secondary: '#10B981',
          danger: '#F43F5E',
          warning: '#F59E0B',
          purple: '#8B5CF6',
          cyan: '#06B6D4',
          pink: '#EC4899',
        },
        ink: {
          DEFAULT: '#14112B',
          900: '#0D0A20',
          800: '#15102F',
          700: '#1E1745',
        },
        brand: {
          50: '#EEF0FF',
          100: '#E0E3FF',
          200: '#C7CBFF',
          300: '#A5A8FC',
          400: '#8384F9',
          500: '#6366F1',
          600: '#5B5BF6',
          700: '#4A48E8',
          800: '#3B37C4',
          900: '#2E2B98',
        },
      },
      boxShadow: {
        sm: '0 1px 2px rgba(20,17,43,0.04), 0 4px 12px -4px rgba(76,29,149,0.08)',
        md: '0 10px 30px -12px rgba(76,29,149,0.18), 0 2px 8px rgba(20,17,43,0.04)',
        xl: '0 28px 60px -20px rgba(76,29,149,0.28), 0 8px 24px -8px rgba(20,17,43,0.08)',
        card: '0 1px 2px rgba(20,17,43,0.04), 0 8px 24px -10px rgba(76,29,149,0.14)',
        glow: '0 12px 32px -10px rgba(91,91,246,0.55)',
        'glow-lg': '0 24px 60px -16px rgba(99,102,241,0.55)',
        'glow-rose': '0 24px 60px -18px rgba(236,72,153,0.45)',
      },
      borderRadius: {
        card: '20px',
        btn: '12px',
        badge: '999px',
        input: '12px',
      },
      animation: {
        shimmer: 'shimmer 2s linear infinite',
        'pulse-badge': 'pulse-badge 2s ease-in-out infinite',
        'fade-up': 'fade-up 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-in-right': 'slide-in-right 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        float: 'float 5s ease-in-out infinite',
        scan: 'scan 2.2s linear infinite',
        aurora: 'aurora-drift 16s ease-in-out infinite alternate',
      },
      keyframes: {
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-badge': {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.6 },
        },
        'fade-up': {
          '0%': { opacity: 0, transform: 'translateY(10px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { transform: 'translateX(100%)', opacity: 0 },
          '100%': { transform: 'translateX(0)', opacity: 1 },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        scan: {
          '0%': { top: '0%' },
          '100%': { top: '100%' },
        },
        'aurora-drift': {
          '0%': { transform: 'translate3d(0,0,0) scale(1)' },
          '100%': { transform: 'translate3d(18px,-16px,0) scale(1.06)' },
        },
      },
      backgroundImage: {
        'gradient-hero': 'linear-gradient(135deg, #4338CA 0%, #6D28D9 48%, #BE185D 100%)',
        'gradient-card': 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 52%, #EC4899 100%)',
        'gradient-brand': 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 52%, #EC4899 100%)',
        'gradient-ink': 'linear-gradient(160deg, #0D0A20 0%, #17103A 55%, #1E1745 100%)',
      },
    },
  },
  plugins: [],
}
