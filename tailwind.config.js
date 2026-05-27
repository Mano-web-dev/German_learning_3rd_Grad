/** @type {import('tailwindcss').Config} */
const runtimeColors = {
  'bg-color': '#0f172a',
  'card-bg': '#1e293b',
  'text-main': '#f8fafc',
  'text-muted': '#94a3b8',
  'primary': '#38bdf8',
  'secondary': '#818cf8',
  'success': '#4ade80',
  'error': '#f43f5e',
  'accent': '#facc15',
  'border-color': '#334155',
};

const escapeForRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const colorNames = Object.keys(runtimeColors).map(escapeForRegex);

/** @type {import('tailwindcss').Config} */
module.exports = {
  // include index and everything under src so Tailwind sees classes used in JS
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx,html}", "./*.html"],

  // keep utility classes for these runtime color names (and common variants)
  safelist: [
  "font-bold",
    {
      pattern: new RegExp('^(?:bg|text|border|ring)-(?:' + colorNames.join('|') + ')(?:/\\d+)?$'),
      variants: ['hover', 'focus', 'active', 'group-hover', 'md', 'lg', 'xl']
    }
  ],

  theme: {
    extend: {
      colors: runtimeColors
    },
  },
  plugins: [],
}
