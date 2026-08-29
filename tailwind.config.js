/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1rem',
      screens: { '2xl': '1400px' },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        border: 'hsl(var(--border))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        // ── Eco-Tech Design System ──
        eco: {
          bg: '#041E17',
          surface: '#06382C',
          'surface-light': '#0A4D3C',
          border: '#0B5A47',
          primary: '#06B6D4',
          'primary-muted': '#0891B2',
          coral: '#F97316',
          'coral-muted': '#EA580C',
          text: '#E2E8F0',
          muted: '#94A3B8',
        },
        // Keep legacy primary for gradual migration
        primary: {
          DEFAULT: '#06B6D4',
          light: '#22D3EE',
          soft: '#083344',
          foreground: '#FFFFFF',
        },
        risk: {
          safe: '#22C55E',
          moderate: '#FACC15',
          high: '#F97316',
          extreme: '#EF4444',
        },
        surface: '#06382C',
      },
      borderRadius: {
        xl: '16px',
        '2xl': '20px',
      },
      boxShadow: {
        soft: '0 8px 30px rgba(6, 182, 212, 0.08)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.24)',
        lift: '0 20px 40px rgba(6, 182, 212, 0.12)',
        'eco-glow': '0 0 20px rgba(6, 182, 212, 0.15)',
        'eco-coral-glow': '0 0 20px rgba(249, 115, 22, 0.15)',
      },
      backdropBlur: {
        xs: '2px',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-1000px 0' },
          '100%': { backgroundPosition: '1000px 0' },
        },
        fadeIn: {
          '0%': { opacity: 0, transform: 'translateY(12px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        wave: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        rainfall: {
          '0%': { transform: 'translateY(-10%)', opacity: 0 },
          '10%': { opacity: 1 },
          '100%': { transform: 'translateY(110%)', opacity: 0 },
        },
        pulseRing: {
          '0%': { transform: 'scale(0.9)', opacity: 0.8 },
          '100%': { transform: 'scale(1.8)', opacity: 0 },
        },
        glowPulse: {
          '0%, 100%': { boxShadow: '0 0 8px rgba(6, 182, 212, 0.3)' },
          '50%': { boxShadow: '0 0 24px rgba(6, 182, 212, 0.6)' },
        },
        slideUp: {
          '0%': { transform: 'translateY(100%)', opacity: 0 },
          '100%': { transform: 'translateY(0)', opacity: 1 },
        },
        slideRight: {
          '0%': { transform: 'translateX(100%)', opacity: 0 },
          '100%': { transform: 'translateX(0)', opacity: 1 },
        },
        'eco-shimmer': {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        shimmer: 'shimmer 2s infinite linear',
        fadeIn: 'fadeIn 0.6s ease-out forwards',
        wave: 'wave 12s linear infinite',
        rainfall: 'rainfall 1.2s linear infinite',
        pulseRing: 'pulseRing 1.8s ease-out infinite',
        'glow-pulse': 'glowPulse 2s ease-in-out infinite',
        'slide-up': 'slideUp 0.4s ease-out forwards',
        'slide-right': 'slideRight 0.3s ease-out forwards',
        'eco-shimmer': 'eco-shimmer 1.5s infinite linear',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}
