<script lang="ts">
	import type {Snippet} from 'svelte'

	import type {ColorMode} from './theme/types'
	import {
		buildTheme,
		DEFAULT_ACCENT_COLOR,
		DEFAULT_GRAY_COLOR,
		defaultBackgroundColor,
		seedsOfSettings,
		themeVariables,
	} from './theme/variables'

	interface Props {
		colorMode?: ColorMode
		accentColor?: string
		grayColor?: string
		/** The background; without it, the default one of the color mode. */
		backgroundColor?: string
		children?: Snippet
	}

	let {
		colorMode = 'light',
		accentColor = DEFAULT_ACCENT_COLOR,
		grayColor = DEFAULT_GRAY_COLOR,
		backgroundColor,
		children,
	}: Props = $props()

	const variables = $derived(
		themeVariables(
			buildTheme(
				seedsOfSettings({
					colorMode,
					accentColor,
					grayColor,
					backgroundColor: backgroundColor ?? defaultBackgroundColor(colorMode),
				})
			)
		)
	)

	const style = $derived(
		Object.entries(variables)
			.map(([name, value]) => `${name}: ${value}`)
			.join('; ')
	)
</script>

<div {style} data-color-mode={colorMode}>
	{@render children?.()}
</div>
