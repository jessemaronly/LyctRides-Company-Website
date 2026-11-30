/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './*.html',
    './services/*.html',
    './partials/*.html',
    './assets/**/*.js',
  ],
  theme: {
    extend: {
      colors: {
        // Legacy tokens (preserved during W1 migration so existing pages render identically)
        primary: '#0A0A0A',
        surface: '#FAFAF7',
        secondary: '#50606f',
        // 2026 Brand tokens (DESIGN-TOKENS.md §3 & §13)
        navy: {
          DEFAULT: 'var(--lyct-navy, #0B1F3A)',
          hover: 'var(--lyct-navy-hover, #16305A)',
        },
        ink: 'var(--lyct-ink, #1B1F27)',
        muted: 'var(--lyct-muted, #5B6270)',
        paper: 'var(--lyct-paper, #F5F3EE)',
        night: 'var(--lyct-night, #000A1E)',
        mist: 'var(--lyct-mist, #AEB6C4)',
        gold: 'var(--lyct-gold, #C8A44A)',
        line: {
          DEFAULT: 'var(--lyct-line, #E4E0D6)',
          strong: 'var(--lyct-line-strong, #878377)',
        },
      },
      fontFamily: {
        // Legacy font families (preserved identically in Step 1)
        headline: ['Albert Sans'],
        body: ['Albert Sans'],
        mono: ['JetBrains Mono'],
        // 2026 Brand display font family
        display: ['Syne', 'Albert Sans', 'PingFang SC', 'Noto Sans SC', 'Source Han Sans SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'sans-serif'],
      },
      borderRadius: {
        pill: 'var(--r-pill, 999px)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/container-queries'),
  ],
};
