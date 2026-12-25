<script lang="ts">
	/**
	 * A layer the size of the viewport, in the browser's top layer, for what a drag shows around the
	 * widget it changes. The top layer is laid out against the viewport whatever the ancestors are, so a
	 * `transform` or a `backdrop-filter` on a surrounding pane does not move or hide what is inside.
	 * Ported from Tweeq's TweakOverlay.
	 */
	import {onMount, type Snippet} from 'svelte'

	import {inwardOffset} from './number/inwardOffset'

	interface Props {
		/**
		 * Where the content is centred on the screen and how far around that must stay in view. Near an
		 * edge, the content slides inward by the distance `inwardOffset` gives, computed once at opening.
		 */
		keepInView?: {readonly center: readonly [number, number]; readonly reach: number}
		children?: Snippet
	}

	let {keepInView, children}: Props = $props()

	let root: HTMLDivElement | undefined = $state()
	let offset = $state<readonly [number, number]>([0, 0])

	onMount(() => {
		if (keepInView !== undefined) {
			const {clientWidth, clientHeight} = document.documentElement
			offset = inwardOffset(keepInView.center, keepInView.reach, [clientWidth, clientHeight])
		}
		try {
			root?.showPopover()
		} catch {
			// Without popover support, the layer still renders in place.
		}
		return () => {
			try {
				root?.hidePopover()
			} catch {
				// The layer is already hidden or detached.
			}
		}
	})
</script>

<div bind:this={root} class="TqTweakOverlay" popover="manual">
	{#if keepInView}
		<div class="shift" style:--shift="{offset[0]}px {offset[1]}px">
			{@render children?.()}
		</div>
	{:else}
		{@render children?.()}
	{/if}
</div>

<style>
	/*
	 * The user agent's popover box, made a transparent full-viewport layer that lets the pointer through.
	 * It has no transform, filter or containment, so it does not become the containing block of the
	 * fixed content inside it.
	 */
	.TqTweakOverlay {
		position: fixed;
		inset: 0;
		inline-size: 100vw;
		block-size: 100vh;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		overflow: visible;
		pointer-events: none;
	}

	/* As large as the viewport, so that fixed content lands where it would without the layer, plus the shift. */
	.shift {
		position: fixed;
		inset: 0;
		translate: var(--shift);
		transition: translate var(--tq-active-transition-duration) cubic-bezier(0.4, 0, 0.2, 1);
	}

	@starting-style {
		.shift {
			translate: 0 0;
		}
	}
</style>
