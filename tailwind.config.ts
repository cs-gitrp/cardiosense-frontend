import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    // the site's one type scale (globals.css): note, small, text, lead, item, sub, section
    fontSize: {
      xs: ["13px", "1.45"], sm: ["15px", "1.5"], base: ["17px", "1.55"], lg: ["20px", "1.4"], xl: ["23px", "1.25"], "2xl": ["27px", "1.2"], "3xl": ["34px", "1.08"],
    },
    extend: {
      colors: {
        ink: { DEFAULT: "var(--ink)", 2: "var(--ink-2)", 3: "var(--ink-3)" },
        heart: { DEFAULT: "var(--heart)", hover: "var(--heart-hover)", soft: "var(--heart-soft)", line: "var(--heart-line)" },
        line: { DEFAULT: "var(--line)", strong: "var(--line-strong)" },
        paper: "var(--paper)",
        trace: "var(--trace)",
        likely: { DEFAULT: "var(--likely)", mark: "var(--likely-mark)", soft: "var(--likely-soft)" },
        unsure: { DEFAULT: "var(--unsure)", mark: "var(--unsure-mark)", soft: "var(--unsure-soft)" },
        unlikely: { DEFAULT: "var(--unlikely)", mark: "var(--unlikely-mark)", soft: "var(--unlikely-soft)" },
        ok: { DEFAULT: "var(--ok)", soft: "var(--ok-soft)" },
        warn: { DEFAULT: "var(--warn)", soft: "var(--warn-soft)" },
        danger: { DEFAULT: "var(--danger)", soft: "var(--danger-soft)" },
        bg: "var(--theme-bg)",
        surface: "var(--theme-surface)",
        "surface-2": "var(--theme-surface-2)",
        "surface-3": "var(--theme-surface-3)",
        text: {
          DEFAULT: "var(--theme-text)",
          muted: "var(--theme-text-muted)",
          subtle: "var(--theme-text-subtle)",
        },
        "accent-soft": "var(--theme-accent-soft)",
        "accent-glow": "var(--theme-accent-glow)",
        border: "var(--theme-border)",
        "border-dark": "var(--theme-border-dark)",

        // Shadcn UI base colors (mapped to HSL CSS variables)
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "var(--theme-bg)",
        foreground: "var(--theme-text)",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "var(--theme-accent)",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },

      },
      fontFamily: {
        sans: ["var(--font-ht)", "system-ui", "sans-serif"],
        display: ["var(--font-hd)", "system-ui", "sans-serif"],
        serif: ["var(--font-hd)", "system-ui", "sans-serif"],
        mono: ["var(--font-hm)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        xs: "var(--r-xs)",
        sm: "var(--r-sm)",
        DEFAULT: "var(--r)",
        lg: "var(--r-lg)",
      },
      boxShadow: {
        1: "var(--shadow-1)",
        2: "var(--shadow-2)",
        3: "var(--shadow-3)",
      },
      transitionTimingFunction: {
        spring: "var(--ease-spring)",
        out: "var(--ease-out)",
      },
    },
  },
  plugins: [],
};

export default config;
