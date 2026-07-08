/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-mode="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        surface: '#ffffff',
        border:  '#e5e7eb',
        muted:   '#6b7280',
        subtle:  '#f9fafb',
        ink:     '#111827',
        // Outcome colors
        confirm:    '#16a34a',
        cancel:     '#dc2626',
        reschedule: '#d97706',
        voicemail:  '#6b7280',
        no_answer:  '#9ca3af',
        no_response:'#9ca3af',
        wrong_number:'#7c3aed',
        transferred: '#2563eb',
        hung_up:    '#f59e0b',
        failed:     '#dc2626',
      },
    },
  },
  plugins: [],
}
