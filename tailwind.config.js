/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './index.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        pitti: {
          navy: '#0F172A',
          slate: '#1E293B',
          red: '#DC2626',
          redDark: '#B91C1C',
          surface: '#F8FAFC',
          border: '#E2E8F0',
        },
      },
    },
  },
  plugins: [],
};
