import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        positive: 'hsl(var(--positive) / <alpha-value>)',
        'positive-tint': 'hsl(var(--positive-tint) / <alpha-value>)',
        warning: 'hsl(var(--warning) / <alpha-value>)',
        'warning-tint': 'hsl(var(--warning-tint) / <alpha-value>)',
        negative: 'hsl(var(--negative) / <alpha-value>)',
        'negative-tint': 'hsl(var(--negative-tint) / <alpha-value>)',
        background: 'hsl(var(--background) / <alpha-value>)',
        foreground: 'hsl(var(--foreground))',
        card: 'hsl(var(--card) / <alpha-value>)',
        'card-foreground': 'hsl(var(--card-foreground))',
        popover: 'hsl(var(--popover))',
        'popover-foreground': 'hsl(var(--popover-foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary) / <alpha-value>)',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted) / <alpha-value>)',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent) / <alpha-value>)',
          foreground: 'hsl(var(--accent-foreground) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border) / <alpha-value>)',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        surface: {
          subtle: 'hsl(var(--surface-subtle) / <alpha-value>)',
          strong: 'hsl(var(--surface-strong) / <alpha-value>)',
        },
      },
      borderRadius: {
        '2xl': '1rem',
        xl: '.75rem',
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 4px)',
        sm: 'calc(var(--radius) - 8px)',
      },
      boxShadow: {
        soft: 'var(--shadow-card)',
        card: 'var(--shadow-card)',
        elevated: 'var(--shadow-elevated)',
        shell: 'var(--shadow-shell)',
        button: 'var(--shadow-button)',
        ring: '0 0 0 4px rgba(37, 99, 235, 0.12)',
      },
      fontFamily: {
        sans: [
          'Plus Jakarta Sans Variable',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'PingFang SC',
          'Hiragino Sans GB',
          'Microsoft YaHei',
          'Noto Sans',
          'sans-serif',
        ],
        mono: ['JetBrains Mono Variable', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-down': {
          '0%': { opacity: '0', transform: 'translateY(-6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 220ms ease-out',
        'slide-down': 'slide-down 180ms ease-out',
      },
    },
  },
  plugins: [],
};

export default config;
