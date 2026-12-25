import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          50: "#E1EFEA",
          100: "#CBE4DC",
          500: "#1A8A74",
          600: "#0E6B5B",
          700: "#0B5A4C",
        },
        paper: "#F5F4EF",
        ink: "#1C2321",
        muted: "#5E6A65",
        line: "#E4E2DA",
      },
    },
  },
  plugins: [],
};
export default config;
