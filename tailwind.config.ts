import type { Config } from 'tailwindcss';

/**
 * Two palettes on purpose.
 *   staff — light. The admin is used in daylight and a GCash receipt
 *           reads better on a pale background.
 *   shop  — dark. Every product photo Base 0 has is shot low-lit on
 *           dark wood, and those photos look wrong on cream.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        staff: {
          page: '#EFEDE7',
          card: '#FFFFFF',
          nav: '#16403F',
          ink: '#1A1A18',
          muted: '#6B6B63',
          line: '#E2DFD6',
          good: '#2E7D4F',
          danger: '#B23B2C',
          gcash: '#1F6FA8',
        },
        shop: {
          page: '#14100D',
          card: '#1F1814',
          green: '#1B3A3C',
          ink: '#F4EDE1',
          muted: '#A89A88',
          line: '#2E2822',
          danger: '#E07A6A',
        },
        gold: { DEFAULT: '#C8A04A', on: '#14110D', deep: '#8A6D22' },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
