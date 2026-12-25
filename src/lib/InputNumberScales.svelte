<script lang="ts">
	/** The graduations of a stepped InputNumber: one line per step, drawn when steps are at least 10 pixels apart. */
	interface Props {
		min?: number
		max?: number
		step?: number
	}

	let {min, max, step}: Props = $props()

	let width = $state(0)

	const gap = $derived.by(() => {
		if (min === undefined || max === undefined || step === undefined || width === 0) return 0
		const spacing = (step / (max - min)) * width
		return spacing < 10 ? 0 : spacing
	})
</script>

<div
	class="TqInputNumberScales"
	bind:clientWidth={width}
	style:background-size={gap === 0 ? undefined : `${gap}px 100%`}
></div>

<style>
	.TqInputNumberScales {
		position: absolute;
		inset: 0;
		background-image: linear-gradient(to right, var(--tq-color-border-subtle) 1px, transparent 1px);
		mask: linear-gradient(
			to right,
			transparent 1px,
			black 1px,
			transparent calc(100% - 1px),
			black calc(100% - 1px)
		);
		pointer-events: none;
	}
</style>
