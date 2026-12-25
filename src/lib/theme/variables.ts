import {buildHueColors, buildSemanticColors, PALETTE, type SkinSeeds} from './palette'
import {generateThemeColorsRadix} from './radix'
import type {ColorMode, Theme} from './types'

/** The settings a theme grows from when no base16 scheme is given. */
export interface ThemeSettings {
	colorMode: ColorMode
	accentColor: string
	grayColor: string
	backgroundColor: string
}

export const DEFAULT_ACCENT_COLOR = '#0000ff'
export const DEFAULT_GRAY_COLOR = '#8B8D98'

/** The background a color mode has unless one is chosen. */
export function defaultBackgroundColor(colorMode: ColorMode): string {
	return colorMode === 'light' ? '#ffffff' : '#111111'
}

/** The seeds of a skin out of the settings, with the default hues. */
export function seedsOfSettings(settings: ThemeSettings): SkinSeeds {
	return {
		colorMode: settings.colorMode,
		background: settings.backgroundColor,
		gray: settings.grayColor,
		accent: settings.accentColor,
		palette: PALETTE,
	}
}

/** The theme a skin's seeds give, as Tweeq's theme store computes it. */
export function buildTheme(seeds: SkinSeeds): Theme {
	// Accent + gray scales, fit to the chosen background (the Radix engine). A
	// scheme's own tones are the gray scale as they are, so that its surfaces are
	// the color it has them, and not a gray made up to go with it.
	const generated = generateThemeColorsRadix({
		appearance: seeds.colorMode,
		background: seeds.background,
		accent: seeds.accent,
		gray: seeds.gray,
	})
	const {grayScale, grayScaleAlpha} = seeds
	const radixColors =
		grayScale === undefined || grayScaleAlpha === undefined
			? generated
			: {...generated, background: seeds.background, grayScale, grayScaleAlpha}

	const exact = seeds.exactHues ?? false
	const dark = seeds.colorMode === 'dark'
	// A shadow of so much black: in the dark, more of it, as there is less to tell it from.
	const shade = (alpha: number): string => `rgb(0 0 0 / ${Math.min(1, dark ? alpha * 3 : alpha)})`

	return {
		// Accent
		colorAccent: radixColors.accentScale[8],
		colorOnAccent: radixColors.accentContrast,
		colorAccentHover: radixColors.accentScale[10],
		colorAccentSoft: radixColors.accentScale[4],
		colorAccentSoftHover: radixColors.accentScale[5],

		// Background
		colorBackground: radixColors.background,
		colorText: radixColors.grayScale[11],
		colorTextMute: radixColors.grayScale[10],
		colorTextSubtle: radixColors.grayScale[9],

		// Surface
		colorSurface: `color-mix(in srgb, transparent, ${radixColors.grayScale[0]} 80%)`,
		colorBorder: radixColors.grayScaleAlpha[3],
		colorBorderSubtle: radixColors.grayScaleAlpha[2],
		colorShadow: dark ? '#00000080' : `color-mix(in srgb, transparent, ${radixColors.grayScale[11]} 12%)`,
		// No spread, so that it also goes in a drop-shadow().
		shadowPopup: `0 2px 8px var(--tq-color-shadow)`,
		// What floats is told from what is under it by three shadows, as Figma's are: a hair of
		// a line all around, a soft one that reaches, and a tight one close under it. A panel is
		// near what it is over, and a menu or a popup further off.
		shadowPane: `0 0 0.5px ${shade(0.18)}, 0 3px 8px ${shade(0.1)}, 0 1px 3px ${shade(0.1)}`,
		shadowMenu: `0 0 0.5px ${shade(0.12)}, 0 10px 16px ${shade(0.12)}, 0 2px 5px ${shade(0.15)}`,

		// Input
		colorInput: radixColors.grayScale[2],
		colorInputHover: radixColors.grayScale[3],

		// Neutral: an achromatic filled-button tone. More present than the
		// input/checkbox-off background (grayScale[2]) so it reads as a real
		// button, but without borrowing the accent color.
		colorNeutral: radixColors.grayScale[4],
		colorNeutralHover: radixColors.grayScale[5],

		// Selection
		colorSelection: radixColors.accentScale[10],
		colorOnSelection: radixColors.background,

		// Semantic Colors (curated palette, see palette.ts)
		...buildSemanticColors({
			background: seeds.background,
			accent: seeds.accent,
			palette: seeds.palette,
			exact,
		}),
		...buildHueColors({
			appearance: seeds.colorMode,
			background: seeds.background,
			palette: seeds.palette,
			exact,
		}),

		fontCode: "'Geist Mono', monospace",
		fontHeading: 'Geist, sans-serif',
		fontUi: 'system-ui, sans-serif',
		fontNumeric: 'Geist, system-ui, sans-serif',

		rem: 12,

		radiusInput: 4,
		// Concentric with the content: inner control radius (4) + popup padding
		// (9), so a popup's corners stay parallel to the controls inside it.
		radiusPopup: 13,
		radiusPane: 12,

		popupWidth: 240,
		popupPadding: 9,
		// Shared backdrop blur for popup surfaces (menus, dropdowns, balloons,
		// tooltips) so they read as the same frosted glass.
		popupBlur: 6,

		iconSize: 18,
		inputHeight: 24,
		// Width at which every input renders its full (non-compact) form
		// comfortably. Hosts that size to content use it as a min width.
		inputComfortableWidth: 224,

		// Gap scale, named by how related the two things being separated are
		// (tightest to loosest): segments of one control, items that read as a
		// unit (icon + label, a parameter's inputs), independent controls, and
		// whole sections.
		gapGroup: 2,
		gapRelated: 6,
		gapControl: 9,
		gapSection: 18,

		panePadding: 12,
		// Gutter kept between a top-layer pane/modal and the viewport edge
		// when its content would otherwise reach (or overflow) the screen.
		paneMargin: 48,
		scrollbarWidth: 6,

		hoverTransitionDuration: '0.15s',
		activeTransitionDuration: '64ms',
	}
}

/** `colorAccentSoft` as `color-accent-soft`. */
export function kebabCase(key: string): string {
	return key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

export type ThemeVariables = Readonly<Record<`--tq-${string}`, string>>

/** One `--tq-*` custom property per entry of the theme; numbers are pixels. */
export function themeVariables(theme: Theme): ThemeVariables {
	return Object.fromEntries(
		Object.entries(theme).map(([key, value]: [string, string | number]) => [
			`--tq-${kebabCase(key)}`,
			typeof value === 'number' ? `${value}px` : value,
		])
	)
}
