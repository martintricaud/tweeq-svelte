<script lang="ts">
	/**
	 * A slider of one channel of a color, ported from Tweeq's InputColorChannelSlider for the hue and
	 * the alpha. It draws the channel's sweep and its handle, and declares itself to the host as a
	 * number element whose domain is the channel's, drawn along the slider. It handles no drag itself:
	 * Jump sets the value under the press and Scrub moves it, as on the bar of an InputNumber. The hue
	 * wraps past either end. The slider takes no part in the selection, and a press without travel keeps
	 * the value it set.
	 */
	import {NUMBER_CONTAINER, numberTarget, registerNumber, scrubbing} from './host'
	import {channelDomainOn, channelExtent, hsvaToHex, withChannel} from './color/hsva'
	import type {HSVA} from './color/hsva'
	import {alphaSweep, HUE_SWEEP} from './color/pad'
	import {keyIncrement} from './number/step'

	interface Props {
		hsva: HSVA
		channel: 'h' | 'a'
	}

	let {hsva = $bindable(), channel}: Props = $props()

	const id = $props.id()

	let root: HTMLDivElement | undefined = $state()

	/** The multiple Q snaps to during a drag, and the factor of Shift, as the `snap` of an InputNumber. */
	const snap = $derived(channel === 'h' ? 15 : 0.1)
	const extent = $derived(channelExtent(channel))

	$effect(() =>
		registerNumber(id, {
			root: () => root,
			domain: () => {
				const rect = root?.getBoundingClientRect()
				return channelDomainOn(channel, rect?.left ?? 0, rect?.right ?? 1)
			},
			read: () => hsva[channel],
			write: value => {
				hsva = withChannel(hsva, channel, value)
			},
			bar: () => true,
			jumps: () => true,
			focused: () => false,
			disabled: () => false,
			snap: () => snap,
			increment: () => keyIncrement({min: 0, max: extent}),
			focusText: () => {},
			commitText: () => {},
			selectable: () => false,
			clickSets: () => true,
		})
	)

	const held = $derived($scrubbing.held?.to === numberTarget(id))
	const sweep = $derived(channel === 'h' ? HUE_SWEEP : alphaSweep(hsva))
</script>

<div
	bind:this={root}
	class={['TqInputColorChannelSlider', channel, {held}]}
	style:--sweep={sweep}
	data-container={NUMBER_CONTAINER}
	data-element={id}
>
	<div
		class="circle"
		style:left="{(hsva[channel] / extent) * 100}%"
		style:background={hsvaToHex({...hsva, a: 1})}
	></div>
</div>

<style>
	.TqInputColorChannelSlider {
		position: relative;
		inline-size: 100%;
		block-size: calc(0.7 * var(--tq-input-height));
		border-radius: var(--tq-radius-input);
		background: var(--sweep);
		touch-action: none;
		user-select: none;
	}

	/* The alpha is drawn over a checkerboard, as Tweeq draws it. */
	.TqInputColorChannelSlider.a {
		background-color: white;
		background-image:
			var(--sweep),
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
	}

	/* While a press holds the slider, the handle stands for the pointer. */
	.TqInputColorChannelSlider.held {
		cursor: none;
	}

	.circle {
		position: absolute;
		z-index: 1;
		inset-block-start: 50%;
		inline-size: calc(0.7 * var(--tq-input-height));
		block-size: calc(0.7 * var(--tq-input-height));
		margin-block-start: calc(-0.35 * var(--tq-input-height));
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
