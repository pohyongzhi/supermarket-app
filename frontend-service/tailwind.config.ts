import type { Config } from 'tailwindcss';

const config: Config = {
	content: [
		'./app/**/*.{js,ts,jsx,tsx}',
		'./components/**/*.{js,ts,jsx,tsx}'
	],
	theme: {
		extend: {}
	},
	plugins: [require('daisyui')],
	daisyui: {
		themes: [
			{
				supermarket: {
					primary: '#3b82f6',
					secondary: '#93c5fd',
					accent: '#2563eb',
					neutral: '#1f2937',
					'base-100': '#ffffff',
					info: '#38bdf8',
					success: '#22c55e',
					warning: '#f59e0b',
					error: '#ef4444'
				}
			},
			'dark'
		]
	}
};

export default config;

