<script lang="ts">
	/**
	 * The dial of an angle, ported from Tweeq's InputRotary. It shows the value of the number element
	 * `id`, which the InputNumber beside it registers, and declares two places of that element: the
	 * whole dial, where a drag turns the angle as the pointer turns around the centre (Tweeq's relative
	 * mode), and the half of the dial on the side of its tip, the absolute area, where the press first
	 * points the angle at the pointer (Tweeq's absolute mode). It handles no input itself. It tells the
	 * host its geometry, and while a press on it is in progress it draws the overlay from the host's
	 * state of that press, from the rotary stage's state, which says which band the pointer is in, and
	 * from Scrub's state, which says whether the values are snapped and to which step.
	 */
	import type {Pt} from 'olduvai'

	import {circlePath, keptWithin, metersPath, radialLine, turnLabel, turnTrace} from './angle/dial'
	import type {RotaryBand} from './angle/rotary'
	import {DIAL_CONTAINER, dialPress, NUMBER_CONTAINER, registerDial, rotating, scrubbing} from './host'
	import {scrubStep} from './number/scrub'
	import TweakOverlay from './TweakOverlay.svelte'

	interface Props {
		/** The name of the number element whose value the dial shows. */
		id: string
		value: number
		/** The multiple a drag on the dial snaps to, and the step of the meters. */
		snap?: number
		/** The direction of the value 0, in degrees clockwise from the right: -90 puts it at the top. */
		angleOffset?: number
		/**
		 * The steps of the bands outside the ring of meters, outward, each band as wide as the ring. With
		 * Shift down, a drag with the pointer in a band snaps to its step. Only the steps smaller than
		 * `snap` make a band.
		 */
		finer?: readonly number[]
		disabled?: boolean
	}

	let {id, value, snap = 45, angleOffset = -90, finer = [15, 5, 1], disabled = false}: Props = $props()

	/** The outer radius of the ring of meters, in pixels, as in Tweeq. */
	const BAND_OUTER = 160
	/** How far the label stays from the edges of the window, in pixels. */
	const LABEL_MARGIN = 40

	let root: HTMLDivElement | undefined = $state()
	/** The dial's box is as high as an input; its overlay is measured in that height, as Tweeq's is. */
	let inputHeight = $state(24)

	const centre = (): Pt => {
		const rect = root?.getBoundingClientRect()
		return rect === undefined ? {x: 0, y: 0} : {x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2}
	}
	/** The ring of meters, with the dial's own step. */
	const ring = (): RotaryBand => ({inner: inputHeight * 4, outer: BAND_OUTER, step: snap})
	/** The ring, then one band per step of `finer` smaller than `snap`, outward, each as wide as the ring. */
	const bands = (): readonly RotaryBand[] => {
		const width = BAND_OUTER - inputHeight * 4
		const outside = finer
			.filter(step => step < snap)
			.map((step, i) => ({inner: BAND_OUTER + i * width, outer: BAND_OUTER + (i + 1) * width, step}))
		return [ring(), ...outside]
	}

	$effect(() =>
		registerDial(id, {root: () => root, centre, offset: () => angleOffset, snap: () => snap, bands})
	)

	const press = $derived($dialPress?.id === id ? $dialPress : null)
	const markerId = $derived(`tq-rotary-arrow-${id}`)

	/**
	 * What the overlay draws, from the press: on the absolute area, the line from the centre to the
	 * pointer at the angle; elsewhere, the turn made since the press. While the rotary stage holds the
	 * dial's frame, it draws the circles between the bands, and the meters of the step in force in the
	 * band the pointer is in, or in the ring when the pointer is in no band.
	 */
	const overlay = $derived.by(() => {
		if (press === null) return null
		const c = centre()
		const {frame, band} = $rotating
		const shown = frame === null || band === null ? ring() : (frame.geometry.bands[band] ?? ring())
		const step = frame === null ? snap : (scrubStep($scrubbing.attrs) ?? snap)
		const {inner, outer} = shown
		const boundaries = frame === null ? [] : frame.geometry.bands.flatMap(each => [each.inner, each.outer])
		const circles = [...new Set(boundaries)].map(r => circlePath(c, r)).join(' ')
		const radius = Math.hypot(press.pointer.x - c.x, press.pointer.y - c.y)
		const {start, turned} = press
		const snapped = $scrubbing.attrs.snap
		const path =
			press.mode === 'absolute'
				? radialLine(c, turned + angleOffset, inputHeight, radius)
				: turnTrace(c, start + angleOffset, turned + angleOffset, inputHeight * 4, inputHeight / 4)
		const active = snapped && turned % step === 0 ? radialLine(c, turned + angleOffset, inner, outer) : ''
		const bounds = {
			left: LABEL_MARGIN,
			top: LABEL_MARGIN,
			right: window.innerWidth - LABEL_MARGIN,
			bottom: window.innerHeight - LABEL_MARGIN,
		}
		const label = keptWithin(press.origin, press.pointer, bounds)
		const moved = {x: press.pointer.x - press.origin.x, y: press.pointer.y - press.origin.y}
		const arrows = (Math.atan2(moved.y, moved.x) * 180) / Math.PI + 90
		return {meters: metersPath(c, step, inner, outer, angleOffset), circles, snapped, path, active, label, arrows}
	})
</script>

<!-- One place of the number element `id`; its absolute area is the dial container's element `id`. -->
<div
	bind:this={root}
	bind:clientHeight={inputHeight}
	class={['TqInputRotary', {tweaking: press !== null, disabled}]}
	data-tweak-mode={press?.mode}
	data-container={NUMBER_CONTAINER}
	data-element={id}
	aria-hidden="true"
>
	<svg class="rotary" viewBox="0 0 32 32" width="32" height="32">
		<circle class="circle" cx="16" cy="16" r="16" />
		<g transform-origin="16 16" style:transform="rotate({value + angleOffset}deg)">
			<path
				class="absolute-mode-area"
				d="M 16 16 L 16 32 A 16 16 0 0 0 16 0 Z"
				data-container={DIAL_CONTAINER}
				data-element={id}
			/>
			<path class="tip" d="M20 16 L30 16" />
		</g>
		<circle cx="16" cy="16" r="7" fill="transparent" stroke="none" />
	</svg>
</div>

{#if overlay}
	<TweakOverlay>
		<div class="overlay" data-tweak-mode={press?.mode}>
			<svg>
				<defs>
					<marker id={markerId} markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
						<path d="M 0 0 L 6 3 L 0 6 Z" />
					</marker>
				</defs>
				<path class="thin gray bands" d={overlay.circles} />
				<path class={['thin', 'gray', 'meters', {snap: overlay.snapped}]} d={overlay.meters} />
				<path
					class={['bold', press?.mode === 'relative' ? 'trace' : 'meter']}
					d={overlay.path}
					marker-end={press?.mode === 'relative' ? `url(#${markerId})` : undefined}
				/>
				<path class="bold active" d={overlay.active} />
			</svg>
			<div class="label" style:left="{overlay.label.x}px" style:top="{overlay.label.y}px">
				{turnLabel(value)}
				<span class="arrows" style:transform="rotate({overlay.arrows}deg)"></span>
			</div>
		</div>
	</TweakOverlay>
{/if}

<style>
	.TqInputRotary {
		position: relative;
		display: block;
		inline-size: var(--tq-input-height);
		block-size: var(--tq-input-height);
		flex: none;
		z-index: 1;
		touch-action: none;
		user-select: none;
	}

	.TqInputRotary:not(.disabled):hover,
	.TqInputRotary.tweaking {
		z-index: 2;
	}

	.TqInputRotary:not(.disabled):hover .rotary,
	.TqInputRotary.tweaking .rotary {
		transform: scale(1.8);
	}

	.TqInputRotary.disabled {
		cursor: not-allowed;
	}

	/* A ring with its tip, and nothing in it, as the other inputs are outlined. */
	.TqInputRotary.disabled .circle {
		fill: transparent;
		stroke: var(--tq-color-border);
		stroke-width: 2;
		/* The line is half outside of the circle, where it would be cut. */
		transform-origin: 16px 16px;
		transform: scale(0.94);
	}

	.TqInputRotary.disabled .tip {
		stroke: var(--tq-color-text-subtle);
	}

	.rotary {
		display: block;
		inline-size: var(--tq-input-height);
		block-size: var(--tq-input-height);
		overflow: visible;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		transition: transform var(--tq-hover-transition-duration) cubic-bezier(0.4, 0, 0.2, 1);
	}

	.circle {
		fill: var(--tq-color-accent);
		stroke: none;
	}

	.TqInputRotary:not(.disabled):hover .circle,
	.TqInputRotary[data-tweak-mode='relative'] .circle {
		fill: var(--tq-color-accent-hover);
	}

	.TqInputRotary:not(.disabled):hover:has(.absolute-mode-area:hover) .circle,
	.TqInputRotary[data-tweak-mode='absolute'] .circle {
		fill: var(--tq-color-accent-soft);
	}

	.absolute-mode-area {
		fill: transparent;
		stroke: none;
	}

	.tip {
		transform-origin: 16px 16px;
		stroke: var(--tq-color-input);
		stroke-width: 3;
		stroke-linecap: round;
	}

	.TqInputRotary:not(.disabled):hover:has(.absolute-mode-area:hover) .tip,
	.TqInputRotary[data-tweak-mode='absolute'] .tip {
		stroke: var(--tq-color-accent-hover);
	}

	.overlay {
		position: fixed;
		inset: 0;
		z-index: 1000;
		pointer-events: none;
	}

	.overlay svg {
		position: absolute;
		inset: 0;
		inline-size: 100vw;
		block-size: 100vh;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.overlay marker {
		fill: var(--tq-color-accent);
	}

	.thin,
	.bold {
		fill: none;
		stroke: var(--tq-color-accent);
	}

	.gray {
		stroke: var(--tq-color-border);
	}

	.thin {
		stroke-width: 1;
	}

	.bold {
		stroke-width: 2;
	}

	/* The circles between the bands, drawn faintly behind the meters. */
	.bands {
		opacity: 0.5;
	}

	.meters.snap {
		stroke-width: 2;
		stroke: var(--tq-color-accent-soft-hover);
	}

	/* Tweeq's Tooltip, at the pointer. */
	.label {
		position: fixed;
		z-index: 1001;
		translate: -50% -50%;
		padding: 0.2em 0.5em;
		border-radius: 9999px;
		border: 1px solid var(--tq-color-border);
		background: var(--tq-color-surface);
		color: var(--tq-color-text);
		backdrop-filter: blur(var(--tq-popup-blur));
		font-family: var(--tq-font-numeric);
		font-size: 0.9em;
		white-space: nowrap;
	}

	.arrows {
		position: absolute;
		inset: 0;
		color: var(--tq-color-accent);
	}

	.arrows::before,
	.arrows::after {
		position: absolute;
		top: 50%;
		display: block;
		inline-size: 1em;
		font-size: 14px;
		text-align: center;
		font-weight: normal;
		translate: 0 -50%;
	}

	.arrows::before {
		right: 100%;
		content: '<';
	}

	.arrows::after {
		left: 100%;
		content: '>';
	}
</style>
