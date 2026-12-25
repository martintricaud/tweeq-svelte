import {svelte} from '@sveltejs/vite-plugin-svelte'
import {defineConfig} from 'vitest/config'

// `pnpm dev` serves the demo page in demo/; the package itself is built by svelte-package.
export default defineConfig({
	root: 'demo',
	// The Svelte config sits at the repository root, which is above the demo root.
	plugins: [svelte({configFile: '../svelte.config.js'})],
	test: {
		root: '.',
		include: ['src/**/*.test.ts'],
	},
})
