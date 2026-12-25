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

This version contains `Theme` only. The widgets will be added one at a time.

## License

MIT. See `LICENSE`, which holds the copyright of the original and of the port.
