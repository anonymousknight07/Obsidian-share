/** @type {import('tailwindcss').Config} */
export default {
  content: ['./app/index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        violet: { DEFAULT: 'var(--violet)', dark: 'var(--violet-dark)' },
        plum: 'var(--plum)',
        lilac: { DEFAULT: 'var(--lilac)', text: 'var(--lilac-text)' },
        marker: 'var(--marker)',
        ground: 'var(--ground)',
        sheet: 'var(--sheet)',
        ink: 'var(--app-ink)',
        soft: 'var(--app-soft)',
        rule: 'var(--app-rule)',
      },
      fontFamily: { sans: 'var(--sans)', mono: 'var(--mono)' },
    },
  },
  plugins: [],
};
