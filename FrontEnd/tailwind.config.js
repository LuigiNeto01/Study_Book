/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: '#0e1322',
          low:     '#161b2b',
          container: '#1a1f2f',
          high:    '#25293a',
          highest: '#2f3445',
          deep:    '#090e1c',
        },
        primary: {
          DEFAULT: '#7c3aed',
          light:   '#d2bbff',
        },
        secondary: {
          DEFAULT: '#06b6d4',
          light:   '#4cd7f6',
        },
        textPrimary: '#dee1f7',
        textMuted:   '#8b93b3',
        textSubtle:  '#565d7a',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        body:    ['"Inter"', 'sans-serif'],
        sans:    ['"Inter"', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '0.75rem',
        lg:      '1rem',
        xl:      '1.5rem',
        full:    '9999px',
      },
      backdropBlur: {
        glass: '20px',
      },
    },
  },
  plugins: [],
};
