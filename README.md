# tweeq-svelte

`tweeq-svelte` is a Svelte 5 port of [Tweeq](https://github.com/baku89/tweeq), a library of parameter-tuning widgets for creative tools by Baku Hashimoto. All credit for the design and the original implementation goes to Baku Hashimoto and the contributors of the original repository. Tweeq is described in the paper "Tweeq: Parameter-Tuning GUI Widgets by/for Creative Professionals" by Baku Hashimoto and Jun Kato, UIST 2025, [doi:10.1145/3746059.3747723](https://doi.org/10.1145/3746059.3747723).

The visuals and the theme follow the original. The interaction layer does not: every drag, key press and pointer press goes through [olduvai](https://github.com/martintricaud/olduvai), a library for instrumental interaction. The widgets therefore behave differently from the original's in places. Each difference will be listed under Components, with the component that has it.

## Install

The package is published on npm and is installed with:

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

This version contains `Theme`, `InputNumber`, `InputAngle`, `InputColorPad`, `InputColorPicker` and `SelectionMarks`. The other widgets will be added one at a time.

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

It takes the props `min`, `max`, `step`, `snap` (10 by default), `bar`, `clampMin`, `clampMax`, `precision`, `prefix`, `suffix`, `display`, `disabled` and `invalid`, with the meanings they have in Tweeq. Two props are not in Tweeq: `domain` gives the set the value belongs to, as an olduvai `Domain`, in place of the one `min`, `max`, the clamps and `step` give, and the field then shows no bar; `id` names the field's number element, for a widget that shows the same value in a second place, as `InputAngle` does.

The field handles no input itself. Three olduvai instruments act on it through the package's host, and stay in hand for every `InputNumber`:

- Scrub changes the value while the pointer drags it. Horizontal movement moves the value, so that the width of the bar covers the range. Vertical movement changes the speed: down slows it, up speeds it up. Alt divides the speed by 10, Shift multiplies it by `snap`, and Q rounds the value to a multiple of `snap`. Escape during a drag puts the value back where it was before the press.
- Jump sets the value under the press, when the bar is shown and the text is not being edited.
- Step adds one step for the up arrow and removes one for the down arrow while the text has the focus. Shift multiplies the step by `snap`.

A press during which Scrub changes nothing counts as a click: the value stays as it was and the text gets the focus. Enter sets the value from the typed text.

The field differs from Tweeq's in these ways:

- What is typed must be a number; Tweeq also evaluates a JavaScript expression of `x`.
- The right-click menu, the icons and the presets are not part of this version.
- Escape during a drag puts the value back where it was at the press and ends the drag. Tweeq has no way to cancel a drag once it has started; its Escape only clears the multi-selection.
- A press with only vertical movement counts as a click, where Tweeq counts any movement past 3 pixels as a drag.
- Q rounds the value only during a drag. During a drag, it rounds the value as soon as Q is pressed, without waiting for the pointer to move.

### InputAngle

`InputAngle` is an angle in degrees: a dial beside a number field. Its value is bound with `bind:value`.

```svelte
<script lang="ts">
	import {InputAngle, Theme} from 'tweeq-svelte'

	let rotation = $state(0)
	let hue = $state(200)
</script>

<Theme>
	<InputAngle bind:value={rotation} />
	<InputAngle bind:value={hue} wrap />
</Theme>
```

It takes the props `wrap`, `snap`, `angleOffset` (-90 by default, which puts 0 at the top of the dial), `finer`, `precision`, `disabled` and `invalid`. Without `wrap`, the angle keeps its count of turns: a drag past 360 shows 370. With `wrap`, the angle stays from 0 up to 360 excluded, and a drag past 360 continues from 0. `snap` is the multiple the dial snaps to, 45 when absent, and the field's `snap`, 10 when absent.

The dial and the field show one number element. Two instruments of `InputNumber` act on it, unchanged:

- Scrub acts on a press on the field, where 200 pixels of horizontal drag make one turn, and on a press on the dial. On the dial, the host gives Scrub the pointer's turn around the centre of the dial, in degrees, in place of the pointer's horizontal position, so the angle turns as the pointer turns: a pointer that goes once around clockwise adds 360. The distance from the centre does not change the speed.
- Jump acts on a press on the dial's absolute area, the half of the dial on the side of its tip, except the small disk at its centre (Tweeq's absolute mode). The press points the angle at the pointer, the short way; the drag that follows turns it as on the rest of the dial.

During a drag on the dial, Q or Shift, or the pointer within the ring of meters, snaps the angle. Alt and Shift do not change the speed there. With Shift held, the step the angle snaps to depends on the pointer's distance from the centre: the ring of meters gives the dial's own step, `snap`, and each band outside the ring gives a finer one. The bands go outward from the ring, each as wide as the ring, and their steps are the entries of the prop `finer` that are smaller than `snap`, 15, 5 and 1 by default. On a dial at 45, the ring therefore gives 45 and the three bands give 15, 5 and 1; outside every band, the step is 45 again. Without Shift, Q snaps to the dial's own step at any distance, and the ring keeps the dial's step.

The overlay draws the turn made since the press, as a circle per whole turn and then an arc that ends in an arrow; on the absolute area, it draws a line from the centre towards the pointer at the angle. While the dial is held, the meters show the step in force on the ring of meters; the bands that pick the step are not drawn. A step whose meters would be closer than 3 pixels at the ring's inner edge moves the ring outward, keeping its width, by what that gap needs: with the default steps only the step 1 does, to an inner radius of about 172 pixels.

Escape during either drag puts the angle back where it was before the press. Selected angles move together, as selected numbers do: a drag on the dial of one of them turns each by the same angle.

The angle differs from Tweeq's in these ways:

- One pixel of drag on the field adds 1.8 degrees. Tweeq's field adds 1 degree per pixel.
- A drag on the dial sets whole degrees. Tweeq keeps the fractions of a degree.
- Escape during a drag on the field or on the dial puts the angle back where it was at the press and ends the drag. Tweeq cannot cancel a drag once it has started.
- A press on the dial outside its absolute area without travel gives the text of the field the focus, as a press on the field does. Tweeq gives the focus to the dial.
- The keys A and R, which force the absolute and the relative mode in Tweeq, and the right-click menu that brings the angle within one turn, are not part of this version.
- The pointer stays visible during a drag on the dial. Tweeq hides it.
- With Shift held, the step a drag on the dial snaps to depends on the pointer's distance from the centre. Tweeq has no step by distance: it snaps to `snap` wherever the pointer is.
- `InputRotary`, the dial alone, is not exported: the dial shows the number element that the field registers.

### InputColorPad

`InputColorPad` is a color swatch that opens a color picker. Its value is a CSS color string, bound with `bind:value`; the widget writes it as `#rrggbb`, or `#rrggbbaa` when the color is not opaque.

```svelte
<script lang="ts">
	import {InputColorPad, Theme} from 'tweeq-svelte'

	let fill = $state('#3b82f6a0')
	let stroke = $state('#e5252a')
</script>

<Theme>
	<InputColorPad bind:value={fill} />
	<InputColorPad bind:value={stroke} alpha={false} />
</Theme>
```

It takes the props `alpha` (true by default), which shows the alpha in the picker, and `disabled`. Inside, the color is a record of four channels: the hue in degrees, which wraps past 360, and the saturation, the value and the alpha, from 0 to 1. The swatch and every part of the picker are bound to that record in both directions. A string set from outside replaces the record; a gray or black keeps the hue and the saturation the record had. `InputColorPicker`, the picker alone, takes the record with `bind:hsva`.

Four olduvai instruments act on the color through the package's host. The swatch has one of its own:

- A drag on the swatch moves the saturation along x and the value along y, by 1/240 of their range per pixel. The color behind the swatch is an olduvai constrained substrate with the values `h`, `s`, `v` and `a` and a group `color` of all four, and it follows the record in both directions. The swatch's instrument is olduvai's `displaceValues`, which holds the group from the press to the release and has one movement port per channel. The router feeds the ports from the pointer's movement: x feeds `s` and y feeds `v`.
- While Shift is down, x feeds the hue instead of the saturation, and the hue turns by 240 pixels per turn. When the swatch shows the alpha (`alpha` true), while Alt is down, x feeds the alpha instead of the saturation, by 1/240 per pixel. These are routing rules, applied whenever the key goes down or up, before the press or during the drag: pressing or releasing Shift without releasing the button changes the channel from the next pixel on. A channel that stops receiving movement stays where it is. With Shift and Alt both down, x changes the hue and the alpha together. Q does not snap and Alt does not slow a drag on the swatch.
- The saturation, the value and the alpha stop at 0 and 1, and a drag back from beyond an end changes them from the first pixel. The hue continues past 360 from 0.
- The pointer is locked from the first change of the color to the release, whichever channel the drag is on. An overlay centred on the swatch shows the pad of the current hue, placed so that the color is at the centre of the swatch, and the ring of hues, turned so that the current hue is at the top. The pad is opaque while x feeds the saturation and the ring while x feeds the hue. A label shows the values of the channels the drag changes now. When the browser refuses the lock, the pointer moves away from the pad's handle, which stays at the centre of the swatch.
- A press on the swatch without travel opens the picker, or closes it if it is open.
- In the picker, the hue slider and the alpha slider are number elements, as `InputNumber` fields are. Jump sets the value under the press and Scrub then moves it with the pointer, unchanged from `InputNumber`. A drag on the hue slider continues past either end and wraps. A press without travel keeps the value it set.
- The 2D pad is an element of an olduvai container whose elements have a position: its position is the saturation along x and the value along y. Displace, which olduvai runs on a plane with `displacementOnPlane`, moves it by the pointer's movement. A press on the pad outside its handle first puts the handle under the pointer.

The channel values under the sliders are `InputNumber` fields bound to the hue, the saturation, the value and the alpha. What is typed or dragged in one of them changes the pad, the sliders and the swatch.

Escape during any of these drags puts the color back where it was before the press. During a drag on the pad or on the hue slider, Escape also closes the picker, as the browser closes a popover on Escape.

The color pad differs from Tweeq's in these ways:

- Shift and Alt are the only keys that pick the channel of a drag on the swatch. In Tweeq, H and F also pick the hue, S, V, R, G and B pick one channel, and A also picks the alpha.
- The overlay of a drag on the swatch is centred on the swatch. Tweeq centres it on the press and also draws the sliders and the colors of a mixed selection. The mouse wheel over the swatch does not turn the hue.
- The pad and the sliders are drawn with CSS gradients. Tweeq draws them with WebGL shaders.
- On the hue and alpha sliders, vertical movement changes the speed of the drag, as on an `InputNumber`, and a press on the handle also sets the value under the press. Tweeq's sliders follow the horizontal movement only, and a press on the handle sets nothing.
- Escape during a drag on the swatch, the pad or a slider puts the color back where it was at the press. Tweeq cannot cancel a drag once it has started; its Escape only closes the picker.
- During a drag on the hue or on the alpha, vertical movement changes the value, since the rules route only x. In Tweeq, vertical movement does not change the hue while Shift is down; its effect on the value has not been compared.
- The channel values show HSV only. Tweeq also offers RGB and a hex code.
- The presets, the eyedropper, copy and paste, the right-click menu, and the props `pickers`, `presets`, `mixed` and `mixedRelative` are not part of this version.
- The swatch takes no part in the multi-select. Tweeq selects it with the other inputs.
- The outline of the swatch is always drawn. Tweeq draws it only when the color is close to the background.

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

- A click on a field selects that field alone. A plain press on an unselected field clears the selection; a drag from that press selects nothing, as Tweeq selects an input only when its text takes the focus.
- Shift+press selects every field whose rectangle meets the rectangle spanned by the field selected last and the pressed field.
- Cmd+press or Ctrl+press adds the pressed field to the selection, or removes it if it is selected.
- A press on the page outside every field clears the selection, unless Shift, Cmd or Ctrl is down. A press in a popover or a menu leaves the selection as it is.
- Escape, when no drag is in progress, and Tab clear the selection.

A drag on a selected field moves every selected field by the same amount, and Escape during the drag puts every one of them back. A press on a selected field that changes nothing narrows the selection to that field and gives its text the focus.

The multi-select differs from Tweeq's in these ways:

- Only `InputNumber` fields take part, including the field of an `InputAngle` and the channel values of a color picker. Tweeq also selects its other inputs, among them the color swatch.
- Escape during a drag aborts the drag and keeps the selection.
- A press on a selected field that shows a bar moves every selected field by the change it makes to the pressed one; Tweeq sets every selected field to the pressed value.
- During a drag on several selected numbers, the pressed number snaps, with Q or on its dial, and the others move by the change it makes. Tweeq snaps each selected number to a multiple of its own `snap`.
- Shift+click and Cmd+click do not give the text the focus.
- Focusing a field with the keyboard does not select it.
- The arrow keys change only the field whose text has the focus.
- The popup of commands for the selection is not part of this version.

## License

MIT. See `LICENSE`, which holds the copyright of the original and of the port.
