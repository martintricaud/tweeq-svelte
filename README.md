# tweeq-svelte

`tweeq-svelte` is a Svelte 5 port of [Tweeq](https://github.com/baku89/tweeq), a library of parameter-tuning widgets for creative tools by Baku Hashimoto. All credit for the design and the original implementation goes to Baku Hashimoto and the contributors of the original repository. Tweeq is described in the paper "Tweeq: Parameter-Tuning GUI Widgets by/for Creative Professionals" by Baku Hashimoto and Jun Kato, UIST 2025, [doi:10.1145/3746059.3747723](https://doi.org/10.1145/3746059.3747723).

The visuals and the theme follow the original. The interaction layer does not: every drag, key press and pointer press goes through [olduvai](https://github.com/martintricaud/olduvai), a library for instrumental interaction. The widgets therefore behave differently from the original's in places. Each difference will be listed under Components, with the component that has it.

## Install

The package is not yet published on npm. Once it is, it will be installed with:

```sh
pnpm add tweeq-svelte
```

## Usage

`Theme` computes the theme's CSS custom properties (`--tq-color-accent`, `--tq-input-height` and the others) and sets them on a wrapper element. The components inside the wrapper read them.

```svelte
<script lang="ts">
	import {Theme} from 'tweeq-svelte'
</script>

<Theme colorMode="dark" accentColor="#0000ff">
	<!-- components -->
</Theme>
```

`Theme` takes four props:

| Prop | Default | Meaning |
|---|---|---|
| `colorMode` | `'light'` | `'light'` or `'dark'` |
| `accentColor` | `'#0000ff'` | The color the accent scale is generated from |
| `grayColor` | `'#8B8D98'` | The color the gray scale is generated from |
| `backgroundColor` | `'#ffffff'` in light mode, `'#111111'` in dark mode | The background the scales are fitted to |

The wrapper also carries `data-color-mode`, set to the color mode, for the CSS rules that must differ between light and dark.

## Components

This version contains `Theme`, `InputNumber` and `SelectionMarks`. The other widgets will be added one at a time.

### InputNumber

`InputNumber` is a number field with a bar when both `min` and `max` are given. Its value is bound with `bind:value`.

```svelte
<script lang="ts">
	import {InputNumber, Theme} from 'tweeq-svelte'

	let opacity = $state(50)
</script>

<Theme>
	<InputNumber bind:value={opacity} min={0} max={100} />
</Theme>
```

It takes the props `min`, `max`, `step`, `snap` (10 by default), `bar`, `clampMin`, `clampMax`, `precision`, `prefix`, `suffix`, `display`, `disabled` and `invalid`, with the meanings they have in Tweeq.

The field handles no input itself. Three olduvai instruments act on it through the package's host, and stay in hand for every `InputNumber`:

- Scrub changes the value while the pointer drags it. Horizontal movement moves the value, so that the width of the bar covers the range. Vertical movement changes the speed: down slows it, up speeds it up. Alt divides the speed by 10, Shift multiplies it by `snap`, and Q rounds the value to a multiple of `snap`. Escape during a drag puts the value back where it was before the press.
- Jump sets the value under the press, when the bar is shown and the text is not being edited.
- Step adds one step for the up arrow and removes one for the down arrow while the text has the focus. Shift multiplies the step by `snap`.

A press during which Scrub changes nothing counts as a click: the value stays as it was and the text gets the focus. Enter sets the value from the typed text.

The field differs from Tweeq's in these ways:

- What is typed must be a number; Tweeq also evaluates a JavaScript expression of `x`.
- The right-click menu, the icons and the presets are not part of this version.
- Alt and Shift also scale the vertical movement that changes the speed, because olduvai's gain input scales both axes.
- A press with only vertical movement counts as a click, where Tweeq counts any movement past 3 pixels as a drag.
- Q rounds the value only during a drag, and only once the pointer moves after Q is pressed.

### Multi-select

Several `InputNumber` fields can be selected and then changed together. The selection is held by the package's host, not by the fields. `SelectionMarks` draws a ring around each selected field whose text does not have the focus; an application must place one `SelectionMarks` inside its `Theme`.

```svelte
<Theme>
	<InputNumber bind:value={x} />
	<InputNumber bind:value={y} />
	<InputNumber bind:value={z} />
	<SelectionMarks />
</Theme>
```

The selection changes as follows:

- A press on a field selects that field alone.
- Shift+press selects every field whose rectangle meets the rectangle spanned by the field selected last and the pressed field.
- Cmd+press or Ctrl+press adds the pressed field to the selection, or removes it if it is selected.
- A press on the page outside every field clears the selection, unless Shift, Cmd or Ctrl is down. A press in a popover or a menu leaves the selection as it is.
- Escape, when no drag is in progress, and Tab clear the selection.

A drag on a selected field moves every selected field by the same amount, and Escape during the drag puts every one of them back. A press on a selected field that changes nothing narrows the selection to that field and gives its text the focus.

The multi-select differs from Tweeq's in these ways:

- Only `InputNumber` takes part; Tweeq also selects its other inputs.
- Escape during a drag aborts the drag and keeps the selection.
- A press on a selected field that shows a bar moves every selected field by the change it makes to the pressed one; Tweeq sets every selected field to the pressed value.
- Shift+click and Cmd+click do not give the text the focus.
- Focusing a field with the keyboard does not select it.
- The arrow keys change only the field whose text has the focus.
- The popup of commands for the selection is not part of this version.

## License

MIT. See `LICENSE`, which holds the copyright of the original and of the port.
