<script lang="ts">
	/**
	 * The channels of a color as numbers, ported from Tweeq's InputColorChannelValues in its HSV mode:
	 * the hue in degrees, and the saturation, the value and the alpha in percent. Each is an InputNumber
	 * bound both ways to one channel of the record, so that what is typed or dragged in one of them is
	 * the color the pad, the sliders and the swatch show.
	 */
	import {cyclicReals} from 'olduvai'

	import {withChannel} from './color/hsva'
	import type {Channel, HSVA} from './color/hsva'
	import InputNumber from './InputNumber.svelte'
	import {scaledBy} from './number/display'

	interface Props {
		hsva: HSVA
		alpha?: boolean
	}

	let {hsva = $bindable(), alpha = true}: Props = $props()

	/** One degree per pixel of drag, as Tweeq's field from 0 to 360 without a bar gives. */
	const HUE = cyclicReals(360, 360)
	const PERCENT = scaledBy(100)

	/** The channels shown in percent. */
	const percents = $derived<readonly ('s' | 'v' | 'a')[]>(alpha ? ['s', 'v', 'a'] : ['s', 'v'])

	const set = (channel: Channel) => (value: number) => {
		hsva = withChannel(hsva, channel, value)
	}
</script>

<div class={['TqInputColorChannelValues', {alpha}]}>
	<InputNumber bind:value={() => hsva.h, set('h')} domain={HUE} precision={0} suffix="°" />
	{#each percents as channel (channel)}
		<InputNumber
			bind:value={() => hsva[channel], set(channel)}
			min={0}
			max={1}
			display={PERCENT}
			bar={false}
			precision={0}
			suffix="%"
		/>
	{/each}
</div>

<style>
	.TqInputColorChannelValues {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--tq-gap-group);
	}

	.TqInputColorChannelValues.alpha {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}
</style>
