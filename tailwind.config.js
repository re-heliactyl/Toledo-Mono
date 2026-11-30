/** @type {import('tailwindcss').Config} */
export default {
	darkMode: ["class"],
	content: [
		"./index.html",
		"./src/**/*.{js,ts,jsx,tsx}",
	],
	theme: {
		extend: {
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			colors: {
				// Skyport shell tokens (src/styles/themes.css)
				sp: {
					'bg': 'rgb(var(--sp-bg) / <alpha-value>)',
					'fg': 'rgb(var(--sp-fg) / <alpha-value>)',
					'sidebar': 'rgb(var(--sp-sidebar) / <alpha-value>)',
					'sidebar-fg': 'rgb(var(--sp-sidebar-fg) / <alpha-value>)',
					'sidebar-accent': 'rgb(var(--sp-sidebar-accent) / <alpha-value>)',
					'sidebar-border': 'rgb(var(--sp-sidebar-border) / <alpha-value>)',
					'muted': 'rgb(var(--sp-muted) / <alpha-value>)',
					'muted-fg': 'rgb(var(--sp-muted-fg) / <alpha-value>)',
					'accent': 'rgb(var(--sp-accent) / <alpha-value>)',
					'border': 'rgb(var(--sp-border) / <alpha-value>)',
					'popover': 'rgb(var(--sp-popover) / <alpha-value>)',
					'ring': 'rgb(var(--sp-ring) / <alpha-value>)',
					'brand': 'rgb(var(--sp-brand) / <alpha-value>)',
				},
				// Theme palette tokens (src/styles/themes.css)
				th: {
					'canvas': 'rgb(var(--th-canvas) / <alpha-value>)',
					'muted': 'rgb(var(--th-muted) / <alpha-value>)',
					'line': 'rgb(var(--th-line) / <alpha-value>)',
					'raised': 'rgb(var(--th-raised) / <alpha-value>)',
					'line-strong': 'rgb(var(--th-line-strong) / <alpha-value>)',
					'panel': 'rgb(var(--th-panel) / <alpha-value>)',
					'panel-2': 'rgb(var(--th-panel-2) / <alpha-value>)',
					'panel-3': 'rgb(var(--th-panel-3) / <alpha-value>)',
					'deep': 'rgb(var(--th-deep) / <alpha-value>)',
					'surface': 'rgb(var(--th-surface) / <alpha-value>)',
					'surface-2': 'rgb(var(--th-surface-2) / <alpha-value>)',
					'active': 'rgb(var(--th-active) / <alpha-value>)',
					'line-soft': 'rgb(var(--th-line-soft) / <alpha-value>)',
					'deep-2': 'rgb(var(--th-deep-2) / <alpha-value>)',
					'deep-3': 'rgb(var(--th-deep-3) / <alpha-value>)',
					'abyss': 'rgb(var(--th-abyss) / <alpha-value>)',
					'card': 'rgb(var(--th-card) / <alpha-value>)',
					'line-faint': 'rgb(var(--th-line-faint) / <alpha-value>)',
					'surface-3': 'rgb(var(--th-surface-3) / <alpha-value>)',
					'surface-4': 'rgb(var(--th-surface-4) / <alpha-value>)',
					'deep-4': 'rgb(var(--th-deep-4) / <alpha-value>)',
					'deep-5': 'rgb(var(--th-deep-5) / <alpha-value>)',
				},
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
				chart: {
					'1': 'hsl(var(--chart-1))',
					'2': 'hsl(var(--chart-2))',
					'3': 'hsl(var(--chart-3))',
					'4': 'hsl(var(--chart-4))',
					'5': 'hsl(var(--chart-5))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				}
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