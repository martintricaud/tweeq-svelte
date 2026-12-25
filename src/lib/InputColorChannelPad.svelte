<script lang="ts">
	/**
	 * The 2D pad of a color picker, ported from Tweeq's InputColorChannelPad for the saturation along x
	 * and the value along y. It draws the pad and its handle, and declares itself to the host as the
	 * element `id` of the pad container, positioned at `(s, v)`. It handles no drag itself: Displace,
	 * run on a plane by olduvai, moves it through the host.
	 */
	import {PAD_CONTAINER, padHeld, registerPad} from './host'
	import type {HSVA} from './color/hsva'
	import {hsvaToHex} from './color/hsva'
	import {padBackground} from './color/pad'

	interface Props {
		hsva: HSVA
	}

	let {hsva = $bindable()}: Props = $props()

	const id = $props.id()

	let root: HTMLDivElement | undefined = $state()

	$effect(() =>
		registerPad(id, {
			read: () => hsva,
			write: next => {
				hsva = next
			},
			rect: () => root?.getBoundingClientRect(),
		})
	)

	const held = $derived($padHeld === id)
</script>

<div
	bind:this={root}
	class={['TqInputColorChannelPad', {held}]}
	style:background={padBackground(hsva.h)}
	data-container={PAD_CONTAINER}
	data-element={id}
>
	<div
		class="circle"
		style:left="{hsva.s * 100}%"
		style:bottom="{hsva.v * 100}%"
		style:background={hsvaToHex({...hsva, a: 1})}
	></div>
</div>

<style>
	.TqInputColorChannelPad {
		position: relative;
		inline-size: 100%;
		aspect-ratio: 1;
		border-radius: var(--tq-radius-input);
		touch-action: none;
		user-select: none;
	}

	/* While a press holds the pad, the handle stands for the pointer. */
	.TqInputColorChannelPad.held {
		cursor: none;
	}

	.circle {
		position: absolute;
		z-index: 1;
		inline-size: calc(0.7 * var(--tq-input-height));
		block-size: calc(0.7 * var(--tq-input-height));
		margin-block-end: calc(-0.35 * var(--tq-input-height));
		margin-inline-start: calc(-0.35 * var(--tq-input-height));
		border-radius: 50%;
		box-shadow:
			0 0 0 1.5px #fff,
			inset 0 0 0 1px rgb(0 0 0 / 0.2),
			0 0 1px 2px rgb(0 0 0 / 0.4);
		transition: transform var(--tq-active-transition-duration) ease;
	}

	.circle:hover {
		box-shadow:
			0 0 0 2px #fff,
			inset 0 0 0 1px rgb(0 0 0 / 0.2),
			0 0 1px 3px rgb(0 0 0 / 0.4);
	}

	.held .circle {
		transform: scale(2);
	}
</style>
