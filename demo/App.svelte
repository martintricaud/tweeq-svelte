<script lang="ts">
	import {
		buildTheme,
		DEFAULT_ACCENT_COLOR,
		DEFAULT_GRAY_COLOR,
		defaultBackgroundColor,
		seedsOfSettings,
		Theme,
		themeVariables,
	} from '../src/lib'

	let accentColor = $state(DEFAULT_ACCENT_COLOR)
	let grayColor = $state(DEFAULT_GRAY_COLOR)

	// The color variables are the same in both modes; only their values differ.
	const colorNames = Object.keys(
		themeVariables(
			buildTheme(
				seedsOfSettings({
					colorMode: 'light',
					accentColor: DEFAULT_ACCENT_COLOR,
					grayColor: DEFAULT_GRAY_COLOR,
					backgroundColor: defaultBackgroundColor('light'),
				})
			)
		)
	).filter(name => name.startsWith('--tq-color-'))
</script>

<main>
	<section class="props">
		<h1>Theme</h1>
		<label>
			<code>accentColor</code>
			<input type="color" bind:value={accentColor} />
			<code>{accentColor}</code>
		</label>
		<label>
			<code>grayColor</code>
			<input type="color" bind:value={grayColor} />
			<code>{grayColor}</code>
		</label>
	</section>

	<div class="modes">
		{#each ['light', 'dark'] as const as colorMode (colorMode)}
			<Theme {colorMode} {accentColor} {grayColor}>
				<section class="mode">
					<h2><code>colorMode="{colorMode}"</code></h2>
					<ul>
						{#each colorNames as name (name)}
							<li>
								<span class="swatch" style:background="var({name})"></span>
								<code>{name}</code>
							</li>
						{/each}
					</ul>
				</section>
			</Theme>
		{/each}
	</div>
</main>

<style>
	:global(body) {
		margin: 0;
		font-family: system-ui, sans-serif;
	}

	main {
		padding: 16px;
	}

	.props {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: center;
		margin-block-end: 16px;
	}

	.props h1 {
		margin: 0;
		font-size: 18px;
	}

	.props label {
		display: flex;
		gap: 6px;
		align-items: center;
	}

	.modes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		gap: 16px;
	}

	.mode {
		padding: var(--tq-pane-padding);
		border-radius: var(--tq-radius-pane);
		background: var(--tq-color-background);
		color: var(--tq-color-text);
		font-family: var(--tq-font-ui);
		box-shadow: var(--tq-shadow-pane);
	}

	.mode h2 {
		margin: 0 0 var(--tq-gap-control);
		font-size: 14px;
	}

	ul {
		display: grid;
		gap: var(--tq-gap-group);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: var(--tq-gap-related);
		align-items: center;
		font-size: 12px;
	}

	.swatch {
		inline-size: var(--tq-input-height);
		block-size: var(--tq-input-height);
		border: 1px solid var(--tq-color-border);
		border-radius: var(--tq-radius-input);
		flex: none;
	}
</style>
