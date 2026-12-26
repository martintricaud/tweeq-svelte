<script lang="ts">
	/**
	 * A number field, ported from Tweeq's InputNumber. The widget draws the value, its bar and its text,
	 * and declares itself to the host as a number element. It handles no drag, key or press itself:
	 * Scrub, Jump and Step act on it through the host. Its text input is its own control, which takes
	 * the pointer only once the field has the focus.
	 */
	import {displacementGain} from 'olduvai'
	import type {Domain} from 'olduvai'
	import {flushSync} from 'svelte'

	import {dialPress, NUMBER_CONTAINER, numberTarget, registerNumber, scrubbing} from './host'
	import InputNumberScales from './InputNumberScales.svelte'
	import InputTextBase from './InputTextBase.svelte'
	import {displayedRange, fieldPrecision, printNumber} from './number/display'
	import type {NumberDisplay} from './number/display'
	import {numberDomain, showsBar} from './number/domain'
	import {scaleLines, scrub} from './number/scrub'
	import {keyIncrement} from './number/step'
	import TweakOverlay from './TweakOverlay.svelte'

	interface Props {
		value: number
		/** The name of the field's number element; a widget that shows the same value elsewhere gives it. */
		id?: string
		/**
		 * The set the value belongs to, in the terms the field shows, in place of the one `min`, `max`,
		 * `clampMin`, `clampMax` and `step` give. Its chart is the drag's; the field shows no bar.
		 */
		domain?: Domain
		/** How it is shown, if not as what it is. `min`, `max` and `step` stay in terms of the value. */
		display?: NumberDisplay
		min?: number
		max?: number
		step?: number
		/** The multiple Q snaps to during a drag, and the factor of Shift. */
		snap?: number
		/** False hides the bar; a number is the value the bar grows from. */
		bar?: number | boolean
		clampMin?: boolean
		clampMax?: boolean
		/** The most decimals shown while nothing asks for more. */
		precision?: number
		prefix?: string
		suffix?: string
		disabled?: boolean
		invalid?: boolean
	}

	let {
		value = $bindable(),
		id: givenId,
		domain: givenDomain,
		display,
		min,
		max,
		step,
		snap = 10,
		bar = 0,
		clampMin = true,
		clampMax = true,
		precision = 4,
		prefix = '',
		suffix = '',
		disabled = false,
		invalid = false,
	}: Props = $props()

	const ownId = $props.id()
	const id = $derived(givenId ?? ownId)

	let root: HTMLDivElement | undefined = $state()
	let textBox: InputTextBase | undefined = $state()
	let width = $state(0)
	let focused = $state(false)
	let text = $state('')

	/** The range in the terms the field shows. */
	const range = $derived(display === undefined ? {min, max, step} : displayedRange({min, max, step}, display))
	const numberRange = $derived({...range, clampMin, clampMax})
	const shown = $derived(display === undefined ? value : display.to(value))
	const fromShown = (v: number): number => (display === undefined ? v : display.from(v))

	const barVisible = $derived(givenDomain === undefined && showsBar(range, bar, width))
	const tweaking = $derived($scrubbing.held?.to === numberTarget(id))
	const gain = $derived(tweaking ? displacementGain(scrub, $scrubbing) : null)

	const bounded = $derived(range.min !== undefined && range.max !== undefined)
	const lowest = $derived(range.min ?? 0)
	const highest = $derived(range.max ?? 1)
	const perPixel = $derived(barVisible ? (highest - lowest) / width : null)

	const digits = $derived(
		fieldPrecision({shown: text, value: shown, step: range.step, precision, perPixel, gain, bounded})
	)

	// While the text has the focus, what is typed stays, unless a drag is changing the value or has just ended.
	let wasTweaking = false
	$effect(() => {
		const printed = printNumber(shown, digits, tweaking)
		if (!focused || tweaking || wasTweaking) text = printed
		wasTweaking = tweaking
	})

	const domain = (): Domain => {
		if (givenDomain !== undefined) return givenDomain
		const rect = root?.getBoundingClientRect()
		return numberDomain(numberRange, barVisible && rect ? {left: rect.left, width: rect.width} : null)
	}

	/** Sets the value from the text, when the text is a number, and prints the value back. */
	function commitText(): void {
		const typed = text.trim()
		const parsed = Number(typed)
		if (typed !== '' && Number.isFinite(parsed)) value = fromShown(domain().into(parsed))
		text = printNumber(shown, digits, false)
		if (focused) textBox?.select()
	}

	$effect(() =>
		registerNumber(id, {
			root: () => root,
			domain,
			read: () => shown,
			write: next => {
				value = fromShown(next)
				// A value set while the text has the focus, by an arrow key, is shown at once.
				if (focused && !tweaking) text = printNumber(shown, digits, false)
			},
			bar: () => barVisible,
			jumps: () => barVisible && insideRange,
			focused: () => focused,
			disabled: () => disabled,
			snap: () => snap,
			increment: () => keyIncrement(numberRange),
			focusText: () => {
				// The text may still show a value a press changed and took back: it shows the value before it is selected.
				text = printNumber(shown, digits, false)
				flushSync()
				textBox?.select()
			},
			commitText,
		})
	)

	const position = (v: number): number => (v - lowest) / (highest - lowest)
	const insideRange = $derived(!bounded || (lowest <= shown && shown <= highest))
	const atEdge = $derived(insideRange && (shown <= lowest || shown >= highest))
	const rangeSide = $derived(shown < lowest ? 'below' : 'above')

	const barStyle = $derived.by(() => {
		if (!barVisible || bar === false) return 'visibility: hidden'
		const origin = position(typeof bar === 'number' ? bar : 0)
		const at = position(shown)
		return `left: ${Math.min(origin, at) * 100}%; right: ${(1 - Math.max(origin, at)) * 100}%`
	})
	const handleStyle = $derived(barVisible ? `left: calc((100% - 1px) * ${position(shown)})` : 'visibility: hidden')
	const zoneStyle = $derived(
		`left: clamp(0px, calc((100% - 1px) * ${Math.min(1, Math.max(0, position(shown)))} - var(--tq-input-height) / 2), calc(100% - var(--tq-input-height)))`
	)

	// The scale dots show the gain of a drag; a stepped and clamped value only moves between fixed stops.
	const showTweakScale = $derived(!(range.step !== undefined && clampMin && clampMax && bounded))

	const overlayCenter = $derived.by((): readonly [number, number] | null => {
		// A drag that starts on a dial shows the dial's overlay instead.
		if (!tweaking || root === undefined || $dialPress?.id === id) return null
		const rect = root.getBoundingClientRect()
		return [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2]
	})

	const lines = $derived.by(() => {
		if (gain === null || gain <= 0) return []
		const along = barVisible ? position(shown) * width : width / 2 - shown / gain
		return scaleLines(gain, along)
	})
	const weight = $derived($scrubbing.attrs.weight)
</script>

<!-- One element of the number container: the whole field until the text has the focus, then its grab zones. -->
<div
	bind:this={root}
	bind:clientWidth={width}
	class={[
		'TqInputNumber',
		{tweaking, 'below-range': barVisible && shown < lowest, 'above-range': barVisible && shown > highest},
	]}
	data-container={NUMBER_CONTAINER}
	data-element={focused ? undefined : id}
>
	<InputTextBase
		bind:this={textBox}
		bind:value={text}
		bind:focused
		ignoreInput={!focused}
		font="numeric"
		align="center"
		{disabled}
		{invalid}
		onblur={commitText}
		onkeydown={event => {
			// The arrows change the value through Step; the caret stays where it is.
			if (event.key === 'ArrowUp' || event.key === 'ArrowDown') event.preventDefault()
		}}
	>
		{#snippet back()}
			<div class="bar" style={barStyle}></div>
			<InputNumberScales min={range.min} max={range.max} step={range.step} />
			<div class="handle" style={handleStyle}></div>
		{/snippet}
		{#snippet inactiveContent()}
			<div class="display-at-inactive">
				{#if prefix}<span class="prefix">{prefix}</span>{/if}{text}{#if suffix}<span class="suffix"
						>{suffix}</span
					>{/if}
			</div>
		{/snippet}
		{#snippet front()}
			{#if barVisible}
				{#if insideRange}
					{#if atEdge}
						<div class="scrub-zone edge" style={zoneStyle} data-element={id}></div>
					{:else}
						<div class="scrub-zone top" style={zoneStyle} data-element={id}></div>
						<div class="scrub-zone bottom" style={zoneStyle} data-element={id}></div>
					{/if}
				{:else}
					<div class="scrub-zone wide top {rangeSide}" data-element={id}></div>
					<div class="scrub-zone wide bottom {rangeSide}" data-element={id}></div>
				{/if}
			{:else}
				<div class="grip" data-element={id}></div>
			{/if}
		{/snippet}
	</InputTextBase>

	{#if overlayCenter && showTweakScale}
		<TweakOverlay keepInView={{center: overlayCenter, reach: width / 2}}>
			<svg class="overlay" style:left="{overlayCenter[0]}px" style:top="{overlayCenter[1]}px">
				{#each lines as line, index (index)}
					<line
						class="scale"
						x1={-width / 2}
						x2={width / 2}
						style:--offset-weight={weight}
						style:stroke-dasharray="0 {10 ** line.precision}"
						style:stroke-dashoffset={line.dashoffset}
						style:opacity={line.opacity}
					></line>
				{/each}
			</svg>
		</TweakOverlay>
	{/if}
</div>

<style>
	.TqInputNumber {
		position: relative;
		touch-action: none;
	}

	/* The arrow at the side the value has gone past. */
	.TqInputNumber::before {
		content: '';
		position: absolute;
		display: block;
		inline-size: 0;
		block-size: 0;
		border-block: 4px solid transparent;
		inset-block-start: 50%;
		margin-block-start: -4px;
		pointer-events: none;
		z-index: 100;
		opacity: 0;
	}

	.TqInputNumber.below-range::before {
		left: 0;
		border-right: 4px solid var(--tq-color-accent);
		opacity: 0.3;
	}

	.TqInputNumber.above-range::before {
		right: 0;
		border-left: 4px solid var(--tq-color-accent);
		opacity: 0.3;
	}

	.TqInputNumber.tweaking.below-range::before,
	.TqInputNumber.tweaking.above-range::before {
		opacity: 1;
	}

	.TqInputNumber:has(:disabled) .bar {
		background: var(--tq-color-input);
	}

	/* The host gives the field itself the focus at a press, so that the keys reach the page. That focus
	 * is not shown: only the text input's is, as in Tweeq. */
	.TqInputNumber:focus {
		outline: none;
	}

	/* Until it has the focus, the whole field is there to drag. */
	.TqInputNumber:not(:focus-within):not(:has(:disabled)) {
		cursor: ew-resize;
		user-select: none;
	}

	/* In the middle while there is room; a number too long for its field is cut at its end. */
	.display-at-inactive {
		pointer-events: none;
		position: absolute;
		inset: 0;
		display: block;
		line-height: var(--tq-input-height);
		text-align: center;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.prefix,
	.suffix {
		color: var(--tq-color-text-mute);
	}

	.prefix {
		margin-right: 0.1em;
	}

	.suffix {
		margin-left: 0.1em;
	}

	.bar,
	.handle {
		position: absolute;
		block-size: 100%;
	}

	.bar {
		pointer-events: none;
		background: var(--tq-color-accent-soft);
		transition: background var(--tq-hover-transition-duration) cubic-bezier(0.4, 0, 0.2, 1);
	}

	.TqInputNumber:hover:not(:has(:disabled)) .bar {
		background: var(--tq-color-accent-soft-hover);
	}

	.handle {
		inline-size: 1px;
		background: var(--tq-color-accent);
		opacity: 0.3;
		pointer-events: none;
	}

	.TqInputNumber:hover .handle,
	.TqInputNumber.tweaking .handle {
		opacity: 1;
	}

	.TqInputNumber.tweaking .handle,
	.TqInputNumber:focus-within:has(.scrub-zone:not(.wide):hover) .handle {
		inline-size: 3px;
		margin-left: -1px;
	}

	/*
	 * Grab zones above the input, pinned to the handle (or across the width when the value is out of
	 * range), split into a top and a bottom strip so that the centre stays text. They take the pointer
	 * only while the field has the focus; before that, the whole field does.
	 */
	.scrub-zone {
		position: absolute;
		inline-size: var(--tq-input-height);
		pointer-events: none;
	}

	.scrub-zone.top {
		top: 0;
	}

	.scrub-zone.bottom {
		bottom: 0;
	}

	.scrub-zone.top,
	.scrub-zone.bottom {
		block-size: max((var(--tq-input-height) - 1em) / 2, 4px);
	}

	.scrub-zone.edge {
		top: 0;
		bottom: 0;
	}

	.scrub-zone.wide {
		left: 0;
		right: 0;
		inline-size: auto;
	}

	.TqInputNumber:focus-within .scrub-zone,
	.TqInputNumber:focus-within .grip {
		pointer-events: auto;
		cursor: ew-resize;
	}

	/* Without a bar, a horizontal grip at the left takes the pointer while the text has the focus. */
	.grip {
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		inline-size: var(--tq-input-height);
		pointer-events: none;
	}

	.overlay {
		position: fixed;
		overflow: visible;
		pointer-events: none;
		inline-size: 1px;
		block-size: 1px;
	}

	.scale {
		--offset-weight: 1;
		fill: none;
		stroke: color-mix(
			in srgb,
			var(--tq-color-accent),
			var(--tq-color-text-subtle) calc(var(--offset-weight) * 100%)
		);
		stroke-linecap: round;
		stroke-width: calc(4px + var(--offset-weight) * -1px);
		transition: stroke-width var(--tq-hover-transition-duration) cubic-bezier(0.4, 0, 0.2, 1);
	}
</style>
