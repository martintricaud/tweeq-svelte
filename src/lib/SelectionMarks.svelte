<script lang="ts">
	/**
	 * The marks on the selected number elements: a ring around each selected field whose text does not
	 * have the focus, as Tweeq draws its selected inputs. The marks are drawn from the state of the
	 * selection substrate; they write nothing into the fields. One instance goes inside the `Theme`.
	 * The places are read again at each animation frame while something is selected, so that the marks
	 * follow the fields when the page scrolls or its layout changes.
	 */
	import type {Rect} from 'olduvai'

	import {selectedNumbers, selectionMarks} from './host'

	let marks = $state<readonly {readonly id: string; readonly rect: Rect}[]>([])

	const same = (a: typeof marks, b: typeof marks): boolean =>
		a.length === b.length &&
		a.every(
			({id, rect}, i) =>
				b[i]?.id === id &&
				b[i]?.rect.left === rect.left &&
				b[i]?.rect.top === rect.top &&
				b[i]?.rect.right === rect.right &&
				b[i]?.rect.bottom === rect.bottom
		)

	$effect(() => {
		const names = $selectedNumbers
		// What this run of the effect last drew; null until its first frame, which always draws.
		let shown: typeof marks | null = null
		let frame = 0
		const follow = (): void => {
			const next = names.size === 0 ? [] : selectionMarks(names)
			if (shown === null || !same(next, shown)) marks = shown = next
			if (names.size > 0) frame = requestAnimationFrame(follow)
		}
		follow()
		return () => cancelAnimationFrame(frame)
	})
</script>

<div class="TqSelectionMarks" aria-hidden="true">
	{#each marks as { id, rect } (id)}
		<div
			class="mark"
			data-marks={id}
			style:left="{rect.left}px"
			style:top="{rect.top}px"
			style:width="{rect.right - rect.left}px"
			style:height="{rect.bottom - rect.top}px"
		></div>
	{/each}
</div>

<style>
	.TqSelectionMarks {
		display: contents;
	}

	.mark {
		position: fixed;
		z-index: 1;
		box-sizing: border-box;
		border-radius: var(--tq-radius-input);
		box-shadow: 0 0 0 1px var(--tq-color-accent);
		pointer-events: none;
	}
</style>
