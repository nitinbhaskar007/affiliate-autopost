import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#f6f0e8",
        ink: "#17110e",
        ember: "#cc5c2c",
        moss: "#38543e",
        sand: "#ddc3a5",
      },
      boxShadow: {
        card: "0 24px 60px rgba(23, 17, 14, 0.12)",
      },
      fontFamily: {
        display: ["Aptos Display", "Trebuchet MS", "sans-serif"],
        body: ["Aptos", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;

