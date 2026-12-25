<script lang="ts">
	/**
	 * The text box every text-like field is built on, ported from Tweeq's InputTextBase: a native input
	 * over a back layer and under a front layer, with what to show while it has no focus. The right-click
	 * menu, the icons, the presets and the multiline mode of the original are not part of this port yet.
	 */
	import type {Snippet} from 'svelte'

	interface Props {
		value: string
		focused?: boolean
		/** The input lets the pointer through to what is under it. */
		ignoreInput?: boolean
		active?: boolean
		invalid?: boolean
		disabled?: boolean
		font?: 'numeric' | 'monospace'
		align?: 'left' | 'center' | 'right'
		placeholder?: string
		back?: Snippet
		front?: Snippet
		/** Shown in place of the text while the input has no focus. */
		inactiveContent?: Snippet
		onfocus?: (event: FocusEvent) => void
		onblur?: (event: FocusEvent) => void
		onkeydown?: (event: KeyboardEvent) => void
	}

	let {
		value = $bindable(),
		focused = $bindable(false),
		ignoreInput = false,
		active = false,
		invalid = false,
		disabled = false,
		font,
		align,
		placeholder,
		back,
		front,
		inactiveContent,
		onfocus,
		onblur,
		onkeydown,
	}: Props = $props()

	let input: HTMLInputElement | undefined = $state()

	/** Selects the whole text, or the characters from `start` to `end`, and gives the input the focus. */
	export function select(start?: number, end?: number): void {
		if (start === undefined) {
			input?.focus()
			input?.select()
		} else {
			input?.setSelectionRange(start, end ?? start + 1)
			input?.focus()
		}
	}

	export function blur(): void {
		input?.blur()
	}

	function onKeydown(event: KeyboardEvent): void {
		// A character typed in a field does not reach the application's single-key shortcuts. Every
		// other key goes on, among them the modifiers and the arrows that the keyboard adapter reads.
		if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) event.stopPropagation()
		onkeydown?.(event)
	}
</script>

<div class={['TqInputTextBase', {active, invalid}]} data-font={font} data-align={align}>
	{@render back?.()}
	<input
		bind:this={input}
		bind:value
		class={['input', {ignore: ignoreInput, 'has-inactive-content': inactiveContent !== undefined}]}
		type="text"
		{placeholder}
		disabled={disabled || undefined}
		onfocus={event => {
			focused = true
			onfocus?.(event)
		}}
		onblur={event => {
			focused = false
			onblur?.(event)
		}}
		onkeydown={onKeydown}
	/>
	{#if inactiveContent}
		<div class="inactive-content">{@render inactiveContent()}</div>
	{/if}
	{@render front?.()}
</div>

<style>
	.TqInputTextBase {
		position: relative;
		block-size: var(--tq-input-height);
		border-radius: var(--tq-radius-input);
		background: var(--tq-color-input);
		color: var(--tq-color-text);
		transition:
			background var(--tq-hover-transition-duration) cubic-bezier(0.4, 0, 0.2, 1),
			box-shadow var(--tq-hover-transition-duration) cubic-bezier(0.4, 0, 0.2, 1);
		flex-grow: 1;
		overflow: hidden;
		container-type: inline-size;
		font-family: var(--tq-font-ui);
		font-size: var(--tq-rem);
	}

	.TqInputTextBase[data-font='numeric'] {
		font-family: var(--tq-font-numeric);
		font-variant-numeric: tabular-nums;
	}

	.TqInputTextBase[data-font='monospace'] {
		font-family: var(--tq-font-code);
	}

	.TqInputTextBase[data-align='left'] {
		text-align: left;
	}

	.TqInputTextBase[data-align='center'] {
		text-align: center;
	}

	.TqInputTextBase[data-align='right'] {
		text-align: right;
	}

	.TqInputTextBase:hover {
		background: var(--tq-color-input-hover);
	}

	.TqInputTextBase:focus-within,
	.TqInputTextBase.active {
		z-index: 1;
		box-shadow: 0 0 0 1px var(--tq-color-accent);
	}

	/* An input that is not to be touched: nothing fills it, a line goes around it, its text is subtle. */
	.TqInputTextBase:has(.input:disabled) {
		cursor: not-allowed;
		background: transparent;
		box-shadow: inset 0 0 0 1px var(--tq-color-border);
		--tq-color-accent: var(--tq-color-border);
		--tq-color-accent-hover: var(--tq-color-border);
		--tq-color-accent-soft: var(--tq-color-border-subtle);
		--tq-color-accent-soft-hover: var(--tq-color-border-subtle);
		--tq-color-input-hover: transparent;
		--tq-color-text: var(--tq-color-text-subtle);
		--tq-color-text-mute: var(--tq-color-text-subtle);
	}

	.TqInputTextBase.invalid {
		--tq-color-text: var(--tq-color-error);
	}

	.input,
	.inactive-content {
		position: absolute;
		inset-block: 0;
		inset-inline: 0.5em;
	}

	.input {
		box-sizing: border-box;
		inline-size: calc(100% - 1em);
		block-size: var(--tq-input-height);
		margin: 0;
		padding: 0;
		border: 0;
		outline: none;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: inherit;
	}

	.input::placeholder {
		color: var(--tq-color-text-mute);
	}

	@container (max-width: 100px) {
		.input {
			padding-inline: 0;
		}
	}

	.input.has-inactive-content:not(:focus) {
		opacity: 0;
	}

	.input.ignore {
		pointer-events: none;
	}

	.inactive-content {
		pointer-events: none;
	}

	.input:focus + .inactive-content {
		display: none;
	}
</style>
