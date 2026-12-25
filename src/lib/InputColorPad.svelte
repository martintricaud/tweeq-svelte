<script lang="ts">
	/**
	 * A color swatch with a picker, ported from Tweeq's InputColorPad. The color is bound as a CSS
	 * string with `bind:value`; inside, it is an HSVA record, which the swatch and every part of the
	 * picker are bound to both ways. The swatch declares itself to the host as a number element that
	 * shows the hue: Scrub turns the hue while the pointer drags it, and a press without travel opens or
	 * closes the picker, by the host's rule for clicks. The swatch takes no part in the selection.
	 */
	import {cyclicReals} from 'olduvai'
	import {untrack} from 'svelte'

	import {BLACK, hsvaFromCss, hsvaToHex, withChannel} from './color/hsva'
	import type {HSVA} from './color/hsva'
	import {NUMBER_CONTAINER, numberTarget, registerNumber, scrubbing} from './host'
	import InputColorPicker from './InputColorPicker.svelte'
	import {keyIncrement} from './number/step'
	import Popover from './Popover.svelte'
	import TweakOverlay from './TweakOverlay.svelte'

	interface Props {
		value: string
		/** Whether the picker shows the alpha and lets it be changed. */
		alpha?: boolean
		disabled?: boolean
	}

	let {value = $bindable(), alpha = true, disabled = false}: Props = $props()

	const id = $props.id()

	/** The pixels of drag on the swatch that make one turn of the hue: the width of Tweeq's popup. */
	const TURN = 240
	const HUE = cyclicReals(360, TURN)
	/** The multiple Q snaps the hue to during a drag on the swatch, and the factor of Shift. */
	const HUE_SNAP = 15

	let hsva = $state<HSVA>(BLACK)
	/** The string this widget last wrote to `value`; a different one comes from outside. */
	let said: string | null = null

	// A string from outside sets the record; one this widget wrote does not, so that a color dragged
	// through gray keeps its hue.
	$effect.pre(() => {
		const css = value
		untrack(() => {
			if (css !== said) hsva = hsvaFromCss(css, hsva)
		})
	})

	const setColor = (next: HSVA): void => {
		hsva = next
		said = hsvaToHex(next)
		value = said
	}

	let button: HTMLButtonElement | undefined = $state()
	let open = $state(false)

	// Whether the picker was open when the last press began: a press outside an open picker closes it
	// before the click is known, and the click must then not open it again.
	let openAtPress = false
	$effect(() => {
		const note = (): void => {
			openAtPress = open
		}
		window.addEventListener('pointerdown', note, {capture: true})
		return () => window.removeEventListener('pointerdown', note, {capture: true})
	})

	/**
	 * Opens the picker, or closes it if it was open at the press. The browser closes an `auto` popover
	 * on the click of a press outside it, so the picker opens only once that click has been dispatched,
	 * or 300 milliseconds later if no click comes, as Tweeq does.
	 */
	const toggle = (): void => {
		const next = !openAtPress
		let done = false
		const show = (): void => {
			if (done) return
			done = true
			window.removeEventListener('click', show, {capture: true})
			setTimeout(() => {
				open = next
			})
		}
		window.addEventListener('click', show, {capture: true})
		setTimeout(show, 300)
	}

	$effect(() =>
		registerNumber(id, {
			root: () => button,
			domain: () => HUE,
			read: () => hsva.h,
			write: h => setColor(withChannel(hsva, 'h', h)),
			bar: () => false,
			jumps: () => false,
			focused: () => false,
			disabled: () => disabled,
			snap: () => HUE_SNAP,
			increment: () => keyIncrement({}),
			focusText: toggle,
			commitText: () => {},
			selectable: () => false,
		})
	)

	const tweaking = $derived($scrubbing.held?.to === numberTarget(id))

	// A press that has not turned the hue yet may still be a click: the overlay waits for the first turn.
	let turned = $state(false)
	$effect(() => {
		if (!tweaking) turned = false
		else if ($scrubbing.held?.value !== hsva.h) turned = true
	})

	// A drag closes the picker, as in Tweeq.
	$effect(() => {
		if (turned) open = false
	})

	const center = $derived.by((): readonly [number, number] | null => {
		if (!turned || button === undefined) return null
		const rect = button.getBoundingClientRect()
		return [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2]
	})

	const opaque = $derived(hsvaToHex({...hsva, a: 1}))
</script>

<div class="TqInputColorPad">
	<button
		bind:this={button}
		type="button"
		class={['swatch', {open, tweaking: turned}]}
		style:--swatch={hsvaToHex(hsva)}
		aria-label="Color {hsvaToHex(hsva)}"
		aria-expanded={open}
		{disabled}
		data-container={NUMBER_CONTAINER}
		data-element={id}
	></button>
	<Popover bind:open anchor={button}>
		<div class="floating">
			<InputColorPicker bind:hsva={() => hsva, setColor} {alpha} />
		</div>
	</Popover>
	{#if center}
		<TweakOverlay keepInView={{center, reach: TURN * 0.35}}>
			<div class="wheel" style:left="{center[0]}px" style:top="{center[1]}px" style:rotate="{-hsva.h}deg"></div>
			<div class="preview" style:left="{center[0]}px" style:top="{center[1]}px" style:background={opaque}></div>
			<div class="label" style:left="{center[0]}px" style:top="{center[1]}px">
				<span>Hue</span><span class="value">{hsva.h.toFixed(1)}°</span>
			</div>
		</TweakOverlay>
	{/if}
</div>

<style>
	.TqInputColorPad {
		inline-size: fit-content;
		display: flex;
	}

	/* The color over a checkerboard, so that its alpha shows. */
	.swatch {
		--outline: var(--tq-color-border);
		inline-size: var(--tq-input-height);
		block-size: var(--tq-input-height);
		padding: 0;
		border: 0;
		border-radius: var(--tq-radius-input);
		background-color: white;
		background-image:
			linear-gradient(var(--swatch), var(--swatch)),
			linear-gradient(45deg, #ddd 25%, transparent 25%),
			linear-gradient(135deg, #ddd 25%, transparent 25%),
			linear-gradient(45deg, transparent 75%, #ddd 75%),
			linear-gradient(135deg, transparent 75%, #ddd 75%);
		background-position:
			0 0,
			0 0,
			6px 0,
			6px -6px,
			0 6px;
		background-size:
			100% 100%,
			12px 12px,
			12px 12px,
			12px 12px,
			12px 12px;
		box-shadow: inset 0 0 0 1px var(--outline);
		cursor: ew-resize;
		touch-action: none;
		transition: box-shadow var(--tq-hover-transition-duration) cubic-bezier(0.4, 0, 0.2, 1);
	}

	.swatch:focus-visible,
	.swatch.open,
	.swatch.tweaking,
	.swatch:not(:disabled):hover {
		--outline: var(--tq-color-accent);
		box-shadow: 0 0 0 1px var(--outline);
	}

	.swatch:disabled {
		cursor: not-allowed;
		opacity: 0.4;
	}

	.floating {
		box-sizing: border-box;
		inline-size: var(--tq-popup-width);
		padding: var(--tq-popup-padding);
		border: 1px solid var(--tq-color-border);
		border-radius: var(--tq-radius-popup);
		background: var(--tq-color-surface);
		backdrop-filter: blur(var(--tq-popup-blur));
		box-shadow: var(--tq-shadow-menu);
		color: var(--tq-color-text);
		font-family: var(--tq-font-ui);
	}

	/* The ring of hues, its top at the swatch, turned so that the current hue is at the top. */
	.wheel {
		position: absolute;
		inline-size: var(--tq-popup-width);
		aspect-ratio: 1;
		margin-inline-start: calc(var(--tq-popup-width) / -2);
		margin-block-start: -4px;
		border-radius: 50%;
		background: conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
		mask: radial-gradient(closest-side, transparent calc(100% - 4.5px), black calc(100% - 4px));
	}

	.preview {
		position: absolute;
		inline-size: var(--tq-input-height);
		block-size: var(--tq-input-height);
		margin: calc(var(--tq-input-height) / -2) 0 0 calc(var(--tq-input-height) / -2);
		border-radius: 50%;
		transform: scale(1.8);
		box-shadow: 0 0 1px 0 var(--tq-color-shadow);
	}

	.label {
		position: absolute;
		display: flex;
		gap: 0.2em;
		padding: 2px 6px;
		border-radius: var(--tq-radius-input);
		background: var(--tq-color-surface);
		box-shadow: var(--tq-shadow-popup);
		color: var(--tq-color-text-mute);
		font-family: var(--tq-font-numeric);
		font-size: 11px;
		white-space: nowrap;
		transform: translate(-50%, calc(-100% - var(--tq-input-height) * 1.7));
	}

	.label .value {
		inline-size: 3.7em;
		text-align: end;
		color: var(--tq-color-text);
	}
</style>
