<script lang="ts">
	import {
		DEFAULT_ACCENT_COLOR,
		DEFAULT_GRAY_COLOR,
		InputAngle,
		InputColorPad,
		InputNumber,
		SelectionMarks,
		Theme,
	} from '../src/lib'

	let colorMode = $state<'light' | 'dark'>('light')
	let accentColor = $state(DEFAULT_ACCENT_COLOR)

	let ranged = $state(50)
	let open = $state(0)
	let stepped = $state(5)
	let vector = $state([0, 10, 20, 30])
	let wrapped = $state(30)
	let turned = $state(10)
	let translucent = $state('#3b82f6a0')
	let opaque = $state('#e5252a')
	let grayColor = $state(DEFAULT_GRAY_COLOR)

</script>

<main>
	<section class="props">
		<h1>Theme</h1>
		<label>
			<code>colorMode</code>
			<select bind:value={colorMode}>
				<option value="light">light</option>
				<option value="dark">dark</option>
			</select>
		</label>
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

	<Theme {colorMode} {accentColor} {grayColor}>
		<section class="numbers">
			<h2>InputNumber</h2>
			<div class="row" data-demo="ranged">
				<code>min=0 max=100</code>
				<InputNumber bind:value={ranged} min={0} max={100} />
				<output>{ranged}</output>
			</div>
			<div class="row" data-demo="open">
				<code>no bounds</code>
				<InputNumber bind:value={open} />
				<output>{open}</output>
			</div>
			<div class="row" data-demo="stepped">
				<code>min=0 max=10 step=0.5 snap=2</code>
				<InputNumber bind:value={stepped} min={0} max={10} step={0.5} snap={2} />
				<output>{stepped}</output>
			</div>
			<div class="row" data-demo="vector">
				<code>four fields, no bounds</code>
				<div class="fields">
					{#each vector as _, i (i)}
						<InputNumber bind:value={vector[i]} />
					{/each}
				</div>
				<output>{vector.join(', ')}</output>
			</div>
			<h2>InputAngle</h2>
			<div class="row" data-demo="angle-wrap">
				<code>wrap</code>
				<InputAngle bind:value={wrapped} wrap />
				<output>{wrapped}</output>
			</div>
			<div class="row" data-demo="angle-turns">
				<code>keeps its turns</code>
				<InputAngle bind:value={turned} />
				<output>{turned}</output>
			</div>
			<p class="hint">
				A drag on the field turns the angle by the horizontal movement. A drag on the dial turns it as the
				pointer turns around the dial's centre; a press on the half of the dial on the side of its tip first
				points the angle at the pointer. During a drag on the dial, Q or Shift, or the pointer in the ring of
				meters, snaps the angle to a multiple of 45. With Shift held, the step follows the pointer's distance
				from the centre: the ring gives 45, and each band outside it a finer step, 15, 5 and 1.
			</p>
			<h2>InputColorPad</h2>
			<div class="row" data-demo="color-alpha">
				<code>alpha</code>
				<InputColorPad bind:value={translucent} />
				<output>{translucent}</output>
			</div>
			<div class="row" data-demo="color-opaque">
				<code>alpha=false</code>
				<InputColorPad bind:value={opaque} alpha={false} />
				<output>{opaque}</output>
			</div>
			<p class="hint">
				A drag on the swatch moves the saturation along x and the value along y; while Shift is down, even during
				the drag, x turns the hue, and while Alt is down, x changes the alpha. A click opens the picker. In the
				picker, a drag on the pad moves the saturation along x and the value along y, and a drag on the hue slider
				goes on past either end.
				Escape during any drag puts the color back.
			</p>
			<p class="hint">
				Shift+press selects the fields from the one selected last; Cmd or Ctrl+press adds or removes one. A
				drag on a selected field moves every selected field. A press on the background, Escape or Tab clears the
				selection.
			</p>
			<SelectionMarks />
		</section>
	</Theme>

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

	.numbers {
		margin-block-end: 16px;
		padding: var(--tq-pane-padding);
		background: var(--tq-color-background);
		color: var(--tq-color-text);
		font-family: var(--tq-font-ui);
	}

	.numbers h2 {
		margin: 0 0 var(--tq-gap-control);
		font-size: 14px;
	}

	.numbers .row + h2,
	.numbers .hint + h2 {
		margin-block-start: var(--tq-gap-section);
	}

	.row {
		display: grid;
		grid-template-columns: 220px 200px 80px;
		gap: var(--tq-gap-control);
		align-items: center;
		margin-block-end: var(--tq-gap-control);
		font-size: 12px;
	}

	.row[data-demo='vector'] {
		grid-template-columns: 220px 420px 120px;
	}

	.fields {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: var(--tq-gap-related);
	}

	.hint {
		max-inline-size: 640px;
		margin: 0;
		font-size: 12px;
		color: var(--tq-color-text-mute);
	}

</style>
