const defaultTheme = require("tailwindcss/defaultTheme");

/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    // The earlier design has a stylesheet of its own (tailwind.earlier.config.js).
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}", "!./src/earlier/**"],
    // `land-3` and its like are written with the hill's number put in (src/index.css).
    safelist: ["xs:hidden", "land-0", "land-1", "land-2", "land-3", "land-4", "land-5"],
  theme: {
  	extend: {
      screens: {
        'xs': '420px',
      },
      fontFamily: {
        // Brand typeface (self-hosted; @font-face in src/styles/zephyrly.css).
        // Preflight applies fontFamily.sans to <html>, so this restyles the app.
        sans: ['"Jost"', '"Futura"', '"Century Gothic"', ...defaultTheme.fontFamily.sans],
      },
      fontSize: {
        // Zephyrly micro sizes — named forms of the text-[10px]/text-[11px]
        // already used for date chips and counts.
        '2xs': ['10px', { lineHeight: '1.25' }],
        'xs2': ['11px', { lineHeight: '1.3' }],
      },
      boxShadow: {
        pop: 'var(--shadow-pop)',   // popovers, menus, dialogs
        hero: 'var(--shadow-hero)', // auth card
      },
      backgroundImage: {
        'sun-gradient': 'var(--sun-gradient)',
      },
  		borderRadius: {
  			// Round, like everything on a hill. A control 36px tall is a pill at `lg`.
  			'2xl': 'var(--radius-2xl)',
  			xl: 'var(--radius-xl)',
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 8px)',
  			sm: 'calc(var(--radius) - 12px)'
  		},
  		colors: {
  			// The Zephyrly palette (src/styles/zephyrly.css). `ink` is the deep
  			// green of words and lines, `sun` the yellow of done and now, `night`
  			// the dark-mode surfaces. Variables, so any part of a page can be
  			// dark; three numbers each, so opacity works (bg-ink-900/5).
  			ink: {
  				50: 'rgb(var(--ink-50-c) / <alpha-value>)', 100: 'rgb(var(--ink-100-c) / <alpha-value>)', 200: 'rgb(var(--ink-200-c) / <alpha-value>)', 300: 'rgb(var(--ink-300-c) / <alpha-value>)', 400: 'rgb(var(--ink-400-c) / <alpha-value>)', 500: 'rgb(var(--ink-500-c) / <alpha-value>)', 600: 'rgb(var(--ink-600-c) / <alpha-value>)', 700: 'rgb(var(--ink-700-c) / <alpha-value>)', 800: 'rgb(var(--ink-800-c) / <alpha-value>)', 900: 'rgb(var(--ink-900-c) / <alpha-value>)', 950: 'rgb(var(--ink-950-c) / <alpha-value>)',
  			},
  			sun: {
  				50: 'rgb(var(--sun-50-c) / <alpha-value>)', 100: 'rgb(var(--sun-100-c) / <alpha-value>)', 200: 'rgb(var(--sun-200-c) / <alpha-value>)', 300: 'rgb(var(--sun-300-c) / <alpha-value>)', 400: 'rgb(var(--sun-400-c) / <alpha-value>)', 500: 'rgb(var(--sun-500-c) / <alpha-value>)', 600: 'rgb(var(--sun-600-c) / <alpha-value>)', 700: 'rgb(var(--sun-700-c) / <alpha-value>)', 800: 'rgb(var(--sun-800-c) / <alpha-value>)', 900: 'rgb(var(--sun-900-c) / <alpha-value>)', 950: 'rgb(var(--sun-950-c) / <alpha-value>)',
  			},
  			night: {
  				base: 'rgb(var(--night-base-c) / <alpha-value>)', sunken: 'rgb(var(--night-sunken-c) / <alpha-value>)', card: 'rgb(var(--night-card-c) / <alpha-value>)', raised: 'rgb(var(--night-raised-c) / <alpha-value>)', high: 'rgb(var(--night-high-c) / <alpha-value>)', line: 'rgb(var(--night-line-c) / <alpha-value>)', 'line-strong': 'rgb(var(--night-line-strong-c) / <alpha-value>)', 'line-bold': 'rgb(var(--night-line-bold-c) / <alpha-value>)', danger: 'rgb(var(--night-danger-c) / <alpha-value>)', info: 'rgb(var(--night-info-c) / <alpha-value>)', warn: 'rgb(var(--night-warn-c) / <alpha-value>)', 'warn-line': 'rgb(var(--night-warn-line-c) / <alpha-value>)', good: 'rgb(var(--night-good-c) / <alpha-value>)',
  			},
  			// Surfaces and borders that swap with the theme by themselves.
  			'surface-page': 'var(--surface-page)',
  			'surface-card': 'var(--surface-card)',
  			'surface-muted': 'var(--surface-muted)',
  			'border-strong': 'var(--border-strong)',
  			'border-hairline': 'var(--border-hairline)',
  			selected: 'var(--selected)',
  			chosen: { DEFAULT: 'var(--chosen)', foreground: 'var(--chosen-text)' },
  			flag: { DEFAULT: 'var(--flag)', pale: 'var(--flag-pale)' },
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}