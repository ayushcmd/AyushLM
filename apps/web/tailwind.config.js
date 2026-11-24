/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        graphite: {
          950: '#0A0A0A',
          900: '#101010', // Dark background
          850: '#18181A',
          800: '#1C1C1E', // Dark surface
          750: '#242426',
          700: '#303030', // Dark glass panel
          600: '#52525B',
          500: '#71717A', // Light secondary text
          400: '#A1A1AA', // Dark secondary text
          300: '#D4D4D8',
          200: '#E5E5E5', // Light glass panel
          100: '#F5F5F5', // Dark primary text & Light surface
          50: '#FFFFFF',  // Light background
        },
      },
      fontFamily: {
        sans: ['Inter', 'Geist', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      borderRadius: {
        'composer': '24px',
        'card': '16px',
        'dialog': '20px',
      },
      backdropBlur: {
        'glass': '16px',
        'glass-lg': '24px',
      },
    },
  },
  plugins: [],
};
