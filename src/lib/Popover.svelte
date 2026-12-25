<script lang="ts">
	/**
	 * A popup in the browser's top layer, with the native `popover` attribute in its `auto` state: a
	 * press outside it and Escape close it, as the browser does. It is placed below the start of its
	 * anchor, above it when there is no room below, and slid sideways to stay in the viewport. Ported
	 * from Tweeq's Popover for the bottom-start placement only. Its content exists only while it is open.
	 */
	import type {Snippet} from 'svelte'

	interface Props {
		open: boolean
		/** The element the popup is placed against. */
		anchor: HTMLElement | undefined
		/** The gap between the anchor and the popup, in pixels. */
		offset?: number
		children?: Snippet
	}

	let {open = $bindable(), anchor, offset = 4, children}: Props = $props()

	/** The gap kept between the popup and the edges of the viewport, in pixels. */
	const VIEWPORT_MARGIN = 8

	let root: HTMLDivElement | undefined = $state()
	let left = $state(0)
	let top = $state(0)

	const place = (): void => {
		if (root === undefined || anchor === undefined) return
		const at = anchor.getBoundingClientRect()
		const {width, height} = root.getBoundingClientRect()
		const {clientWidth, clientHeight} = document.documentElement
		const below = at.bottom + offset
		const above = at.top - offset - height
		top = below + height > clientHeight - VIEWPORT_MARGIN && above >= VIEWPORT_MARGIN ? above : below
		left = Math.max(VIEWPORT_MARGIN, Math.min(at.left, clientWidth - VIEWPORT_MARGIN - width))
	}

	// The browser closes the popup on its own: `open` follows it.
	$effect(() => {
		const popup = root
		if (popup === undefined) return
		const follow = (event: Event): void => {
			if (event instanceof ToggleEvent) open = event.newState === 'open'
		}
		popup.addEventListener('toggle', follow)
		return () => popup.removeEventListener('toggle', follow)
	})

	$effect(() => {
		const popup = root
		if (popup === undefined) return
		const shown = popup.matches(':popover-open')
		try {
			if (open && !shown) popup.showPopover()
			if (!open && shown) popup.hidePopover()
		} catch {
			// The popup is not in the document, or the browser has no popover support.
		}
		if (!open) return
		place()
		const frame = requestAnimationFrame(place)
		window.addEventListener('scroll', place, {capture: true, passive: true})
		window.addEventListener('resize', place)
		return () => {
			cancelAnimationFrame(frame)
			window.removeEventListener('scroll', place, {capture: true})
			window.removeEventListener('resize', place)
		}
	})
</script>

<div bind:this={root} class="TqPopover" popover="auto" style:left="{left}px" style:top="{top}px">
	{#if open}
		{@render children?.()}
	{/if}
</div>

<style>
	.TqPopover {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: 0;
		border: none;
		background: transparent;
		overflow: visible;
		transition: opacity var(--tq-active-transition-duration) ease-out;
	}

	@starting-style {
		.TqPopover:popover-open {
			opacity: 0;
		}
	}
</style>
