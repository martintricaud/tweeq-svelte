<script lang="ts">
	/**
	 * An angle in degrees, ported from Tweeq's InputAngle: a dial beside a number field. Both show one
	 * number element, which the field registers with the domain of an angle: `wrap` keeps the angle
	 * within one turn, and without it the angle keeps its count of turns. The field is hidden, and stays
	 * registered, while the widget is no wider than four inputs are high, as in Tweeq.
	 */
	import InputNumber from './InputNumber.svelte'
	import InputRotary from './InputRotary.svelte'
	import {angleDomain} from './number/domain'

	interface Props {
		value: number
		/** Whether a drag past 360 continues from 0. False keeps the count of turns, as Tweeq does. */
		wrap?: boolean
		/** The multiple the dial snaps to (45 when absent) and the field's `snap` (10 when absent). */
		snap?: number
		/** The direction of the value 0 on the dial, in degrees clockwise from the right. */
		angleOffset?: number
		/** The steps of the dial's bands outside its ring of meters, outward ([15, 5, 1] when absent). */
		finer?: readonly number[]
		precision?: number
		disabled?: boolean
		invalid?: boolean
	}

	let {
		value = $bindable(),
		wrap = false,
		snap,
		angleOffset = -90,
		finer,
		precision,
		disabled = false,
		invalid = false,
	}: Props = $props()

	const id = $props.id()
	const domain = $derived(angleDomain(wrap))

	let width = $state(0)
	let height = $state(0)
	const showNumber = $derived(width > height * 4)
</script>

<div class="TqInputAngle" bind:clientWidth={width} bind:clientHeight={height}>
	<InputRotary {id} {value} snap={snap ?? 45} {angleOffset} {finer} {disabled} />
	<div class={['number', {hidden: !showNumber}]}>
		<InputNumber bind:value {id} {domain} snap={snap ?? 10} suffix="°" {precision} {disabled} {invalid} />
	</div>
</div>

<style>
	.TqInputAngle {
		display: flex;
		gap: var(--tq-gap-control);
		block-size: var(--tq-input-height);
	}

	.number {
		flex: 1;
		min-inline-size: 0;
	}

	.number.hidden {
		display: none;
	}
</style>
