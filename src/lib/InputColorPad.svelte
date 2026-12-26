<script lang="ts">
	/**
	 * A color swatch with a picker, ported from Tweeq's InputColorPad. The color is bound as a CSS
	 * string with `bind:value`; inside, it is an HSVA record, which the swatch and every part of the
	 * picker are bound to both ways. The swatch registers itself with the host as a swatch, whose color
	 * substrate follows the record both ways. A drag moves the saturation along x and the value along y;
	 * while Shift is down, x turns the hue instead, and with the alpha shown, while Alt is down, x changes
	 * the alpha. A press without travel opens or closes the picker. The swatch takes no part in the
	 * selection.
	 */
	import {untrack} from 'svelte'

	import {BLACK, hsvaFromCss, hsvaToHex, padRectAt, SWATCH_TRACK} from './color/hsva'
	import type {Channel, HSVA} from './color/hsva'
	import {padBackground} from './color/pad'
	import {registerSwatch, SWATCH_CONTAINER, swatchDrag} from './host'
	import type {SwatchRegistration} from './host'
	import InputColorPicker from './InputColorPicker.svelte'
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

	/** The size of the overlay's pad and ring: the pixels of drag that cover a channel's range. */
	const TURN = SWATCH_TRACK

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

	let registered: SwatchRegistration | undefined

	// The swatch registers again when `alpha` changes, since its routing has a rule for Alt only with it.
	$effect(() => {
		const withAlpha = alpha
		const swatch = untrack(() =>
			registerSwatch(id, {
				root: () => button,
				read: () => hsva,
				write: setColor,
				alpha: () => withAlpha,
				disabled: () => disabled,
				click: toggle,
			})
		)
		registered = swatch
		return () => {
			registered = undefined
			swatch.remove()
		}
	})

	// The picker and a string from outside change the record; the color substrate follows it.
	$effect(() => {
		void hsva
		untrack(() => registered?.changed())
	})

	const drag = $derived($swatchDrag?.id === id ? $swatchDrag : null)
	// A press that has not changed the color yet may still be a click: the overlay waits for the first change.
	const tweaking = $derived(drag?.moved === true)
	const channels = $derived<readonly Channel[]>(drag?.channels ?? [])

	// A drag closes the picker, as in Tweeq.
	$effect(() => {
		if (tweaking) open = false
	})

	/** The centre of the swatch in client pixels. */
	const centre = (): {x: number; y: number} | undefined => {
		const rect = button?.getBoundingClientRect()
		return rect && {x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2}
	}

	const center = $derived.by((): readonly [number, number] | null => {
		const at = tweaking ? centre() : undefined
		return at === undefined ? null : [at.x, at.y]
	})

	// The pad is placed with the color at the centre of the swatch, so that its handle stays there and
	// the pad moves under it, as in Tweeq, where the pointer is locked during the drag.
	const pad = $derived(center === null ? undefined : padRectAt(hsva, {x: center[0], y: center[1]}, TURN))

	/** How the overlay's label names a channel and writes its value. */
	const LABELS: Readonly<Record<Channel, readonly [string, (color: HSVA) => string]>> = {
		h: ['Hue', color => `${color.h.toFixed(1)}°`],
		s: ['Sat', color => `${(color.s * 100).toFixed(1)}%`],
		v: ['Val', color => `${(color.v * 100).toFixed(1)}%`],
		a: ['Alpha', color => `${(color.a * 100).toFixed(1)}%`],
	}

	const opaque = $derived(hsvaToHex({...hsva, a: 1}))
</script>

<div class="TqInputColorPad">
	<button
		bind:this={button}
		type="button"
		class={['swatch', {open, tweaking}]}
		style:--swatch={hsvaToHex(hsva)}
		aria-label="Color {hsvaToHex(hsva)}"
		aria-expanded={open}
		{disabled}
		data-container={SWATCH_CONTAINER}
		data-element={id}
	></button>
	<Popover bind:open anchor={button}>
		<div class="floating">
			<InputColorPicker bind:hsva={() => hsva, setColor} {alpha} />
		</div>
	</Popover>
	{#if center}
		<TweakOverlay keepInView={{center, reach: TURN * 0.35}}>
			{#if pad}
				<div
					class={['pad', {active: channels.includes('s')}]}
					style:left="{pad.left}px"
					style:top="{pad.top}px"
					style:inline-size="{TURN}px"
					style:background={padBackground(hsva.h)}
				>
					{#if channels.includes('s')}
						<div class="handle" style:left="{hsva.s * 100}%" style:bottom="{hsva.v * 100}%" style:background={opaque}></div>
					{/if}
				</div>
			{/if}
			<div
				class={['wheel', {active: channels.includes('h')}]}
				style:left="{center[0]}px"
				style:top="{center[1]}px"
				style:rotate="{-hsva.h}deg"
			></div>
			{#if !channels.includes('s')}
				<div
					class="preview"
					style:left="{center[0]}px"
					style:top="{center[1]}px"
					style:background={channels.includes('a') ? hsvaToHex(hsva) : opaque}
				></div>
			{/if}
			<div class="label" style:left="{center[0]}px" style:top="{center[1]}px">
				{#each channels as channel (channel)}
					<span>{LABELS[channel][0]}</span><span class="value">{LABELS[channel][1](hsva)}</span>
				{/each}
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
		cursor: move;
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

	/* The ring above shows the focus; the browser's outline, which a press also brings, does not. */
	.swatch:focus {
		outline: none;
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

	/* The pad and the ring of hues: the one the drag is on is opaque, the other faint, as in Tweeq. */
	.pad,
	.wheel {
		opacity: 0.1;
		transition: opacity var(--tq-active-transition-duration) ease;
	}

	.pad.active,
	.wheel.active {
		opacity: 1;
	}

	.pad {
		position: absolute;
		aspect-ratio: 1;
		border-radius: var(--tq-radius-input);
	}

	.handle {
		position: absolute;
		inline-size: calc(0.7 * var(--tq-input-height));
		block-size: calc(0.7 * var(--tq-input-height));
		margin-block-end: calc(-0.35 * var(--tq-input-height));
		margin-inline-start: calc(-0.35 * var(--tq-input-height));
		border-radius: 50%;
		box-shadow:
			0 0 0 1.5px #fff,
			inset 0 0 0 1px rgb(0 0 0 / 0.2),
			0 0 1px 2px rgb(0 0 0 / 0.4);
		transform: scale(2);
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

	.label .value:not(:last-child) {
		margin-inline-end: 1em;
	}

	.label .value {
		inline-size: 3.7em;
		text-align: end;
		color: var(--tq-color-text);
	}
</style>
