<script lang="ts">
	/**
	 * A color picker, ported from Tweeq's InputColorPicker with its default pickers: the 2D pad of the
	 * saturation and the value, the hue slider, the alpha slider, and the channel values. Every part is
	 * bound both ways to one HSVA record.
	 */
	import type {HSVA} from './color/hsva'
	import InputColorChannelPad from './InputColorChannelPad.svelte'
	import InputColorChannelSlider from './InputColorChannelSlider.svelte'
	import InputColorChannelValues from './InputColorChannelValues.svelte'

	interface Props {
		hsva: HSVA
		/** Whether the alpha is shown and can be changed. */
		alpha?: boolean
	}

	let {hsva = $bindable(), alpha = true}: Props = $props()
</script>

<div class="TqInputColorPicker">
	<InputColorChannelPad bind:hsva />
	<InputColorChannelSlider bind:hsva channel="h" />
	{#if alpha}
		<InputColorChannelSlider bind:hsva channel="a" />
	{/if}
	<InputColorChannelValues bind:hsva {alpha} />
</div>

<style>
	.TqInputColorPicker {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--tq-gap-control);
	}
</style>
