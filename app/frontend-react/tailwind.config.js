/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'SF Pro Text', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        gray: {
          50: '#f5f5f7', 100: '#ededf0', 200: '#e3e3e8', 300: '#d1d1d6',
          400: '#98989f', 500: '#74747c', 600: '#57575f', 700: '#36363b',
          800: '#1c1c1e', 900: '#101012', 950: '#09090b',
        },
        primary: {
          50: '#eef6ff', 100: '#deedff', 200: '#bbdbff', 300: '#8cc3ff',
          400: '#52a5ff', 500: '#0a84ff', 600: '#007aff', 700: '#0062cc',
          800: '#004eaa', 900: '#12365f', 950: '#0b203b',
        },
      },
    },
  },
  plugins: [],
}

