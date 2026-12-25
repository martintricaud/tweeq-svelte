import Color from 'colorjs.io'
import {describe, expect, it} from 'vitest'

import {
	BASE16_HUES,
	grayScaleOfBase16,
	buildHueColors,
	buildSemanticColors,
	PALETTE,
	parseBase16,
	semanticHue,
	skinOfBase16,
} from './palette'
import {BASE16_SCHEMES, parseBase16Text, printBase16} from './base16'
import {buildTheme, defaultBackgroundColor, DEFAULT_ACCENT_COLOR, DEFAULT_GRAY_COLOR, kebabCase, seedsOfSettings, themeVariables} from './variables'

const NAMES = ['colorError', 'colorWarning', 'colorSuccess', 'colorInfo'] as const
const ACCENTS = ['#878787', '#C85168', '#0000ff', '#2fb36d', '#e5484d', '#ffc53d']

function oklch(hex: string) {
	return new Color(hex).to('oklch').coords
}

function contrast(a: string, b: string) {
	return new Color(a).contrast(new Color(b), 'WCAG21')
}

function distance(a: number, b: number) {
	return Math.abs(((b - a + 540) % 360) - 180)
}

describe('semanticHue', () => {
	it('ignores an accent without a hue', () => {
		expect(semanticHue(23, NaN, 0)).toBe(23)
		expect(semanticHue(23, 200, 0)).toBe(23)
	})

	it('leans toward a far accent, a little', () => {
		const hue = semanticHue(23, 155, 0.15)
		expect(hue).toBeGreaterThan(23)
		expect(hue).toBeLessThanOrEqual(31)
	})

	it('moves away from a near accent', () => {
		expect(distance(semanticHue(23, 11, 0.15), 11)).toBeCloseTo(24)
		expect(semanticHue(23, 11, 0.15)).toBeGreaterThan(23)
		expect(semanticHue(23, 35, 0.15)).toBeLessThan(23)
	})

	it('never leaves its band', () => {
		for (let accent = 0; accent < 360; accent += 5) {
			expect(distance(semanticHue(23, accent, 0.2), 23)).toBeLessThanOrEqual(20)
		}
	})
})

describe('buildSemanticColors', () => {
	for (const background of ['#111111', '#ffffff']) {
		for (const accent of ACCENTS) {
			it(`reads and stays distinct on ${background} with ${accent}`, () => {
				const colors = buildSemanticColors({background, accent})
				for (const name of NAMES) {
					expect(contrast(colors[name], background)).toBeGreaterThanOrEqual(4.5)
				}
				expect(new Set(NAMES.map(name => colors[name])).size).toBe(4)
			})
		}
	}

	it('keeps the palette as it is under a grey accent, where that reads', () => {
		const colors = buildSemanticColors({background: '#111111', accent: '#878787'})
		expect(colors.colorError).toBe(PALETTE.red)
		expect(colors.colorWarning).toBe(PALETTE.yellow)
	})

	it('keeps the vividness of the palette', () => {
		const {colorError} = buildSemanticColors({background: '#111111', accent: '#2fb36d'})
		expect(oklch(colorError)[1]).toBeGreaterThan(0.15)
	})

	it('has a visible icon on an error fill', () => {
		const colors = buildSemanticColors({background: '#111111', accent: '#878787'})
		expect(contrast(colors.colorOnError, colors.colorError)).toBeGreaterThan(3)
	})

	it('has a visible icon on a warning fill', () => {
		const colors = buildSemanticColors({background: '#111111', accent: '#878787'})
		expect(contrast(colors.colorOnWarning, colors.colorWarning)).toBeGreaterThan(4.5)
	})

	it('keeps the recording red canonical', () => {
		expect(buildSemanticColors({background: '#111111', accent: '#0000ff'}).colorRec).toBe('#e5484d')
	})
})

const ONEDARK = {
	scheme: 'onedark',
	author: 'https://github.com/one-dark',
	base00: '#1e222a',
	base01: '#353b45',
	base02: '#3e4451',
	base03: '#545862',
	base04: '#565c64',
	base05: '#abb2bf',
	base06: '#b6bdca',
	base07: '#c8ccd4',
	base08: '#e06c75',
	base09: '#d19a66',
	base0A: '#e5c07b',
	base0B: '#98c379',
	base0C: '#56b6c2',
	base0D: '#61afef',
	base0E: '#c678dd',
	base0F: '#be5046',
}

describe('the palette', () => {
	it('is the eight accents of a base16 scheme, in their order', () => {
		expect(Object.keys(PALETTE)).toEqual(['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'brown'])
		expect(Object.values(BASE16_HUES)).toEqual(Object.keys(PALETTE))
		expect(Object.keys(BASE16_HUES)).toEqual(['base08', 'base09', 'base0A', 'base0B', 'base0C', 'base0D', 'base0E', 'base0F'])
	})
})

describe('a base16 scheme', () => {
	it('is read with or without #, in either case, flat or under `palette`', () => {
		expect(parseBase16(ONEDARK)?.base08).toBe('#e06c75')
		const bare = Object.fromEntries(Object.entries(ONEDARK).map(([k, v]) => [k, v.replace('#', '').toUpperCase()]))
		expect(parseBase16({...bare, scheme: 'x'})?.base0A).toBe('#e5c07b')
		const {scheme: _, author: __, ...colors} = ONEDARK
		const nested = parseBase16({name: 'One Dark', palette: colors})
		expect(nested?.scheme).toBe('One Dark')
		expect(nested?.base0F).toBe('#be5046')
	})

	it('is not one with a color missing, or one that is no color', () => {
		const {base0F: _, ...short} = ONEDARK
		expect(parseBase16(short)).toBeNull()
		expect(parseBase16({...ONEDARK, base00: 'navy'})).toBeNull()
		expect(parseBase16(null)).toBeNull()
		expect(parseBase16('onedark')).toBeNull()
	})

	it('gives the seeds of a skin: its background, whether that is dark, an accent, and its hues as they are', () => {
		const skin = skinOfBase16(parseBase16(ONEDARK)!)
		expect(skin.colorMode).toBe('dark')
		expect(skin.background).toBe('#1e222a')
		expect(skin.accent).toBe('#61afef')
		expect(skin.palette).toEqual({
			red: '#e06c75',
			orange: '#d19a66',
			yellow: '#e5c07b',
			green: '#98c379',
			cyan: '#56b6c2',
			blue: '#61afef',
			purple: '#c678dd',
			brown: '#be5046',
		})
		expect(skin.foreground).toBe('#abb2bf')
		// One whose background is the lighter end is light.
		const light = skinOfBase16(parseBase16({...ONEDARK, base00: '#fafafa', base05: '#383a42'})!)
		expect(light.colorMode).toBe('light')
	})

	it('has what is right or wrong and its hues be its accents, each as it is', () => {
		const skin = skinOfBase16(parseBase16(ONEDARK)!)
		expect(skin.exactHues).toBe(true)
		const semantic = buildSemanticColors({background: skin.background, accent: skin.accent, palette: skin.palette, exact: true})
		expect(semantic.colorError).toBe(ONEDARK.base08)
		expect(semantic.colorSuccess).toBe(ONEDARK.base0B)
		const hues = buildHueColors({appearance: skin.colorMode, background: skin.background, palette: skin.palette, exact: true})
		expect(hues.colorHueBlue).toBe(ONEDARK.base0D)
		expect(hues.colorHueBlueSolid).toBe(ONEDARK.base0D)
		// Without a scheme, a hue is made into a tone that reads, as before.
		const made = buildHueColors({appearance: 'dark', background: '#111111'})
		expect(made.colorHueGreen).not.toBe(PALETTE.green)
	})
})

describe('buildHueColors', () => {
	for (const [appearance, background] of [['dark', '#111111'], ['light', '#ffffff']] as const) {
		it(`has each hue in four tones on ${background}`, () => {
			const colors = buildHueColors({appearance, background})
			expect(Object.keys(colors).length).toBe(8 * 4)
			for (const name of ['Red', 'Orange', 'Yellow', 'Green', 'Cyan', 'Blue', 'Purple', 'Brown'] as const) {
				// As text it reads, and as a tinted background it is near the background.
				expect(contrast(colors[`colorHue${name}`], background)).toBeGreaterThanOrEqual(3)
				expect(contrast(colors[`colorHue${name}Subtle`], background)).toBeLessThan(1.6)
				expect(contrast(colors[`colorHue${name}Muted`], background)).toBeGreaterThan(contrast(colors[`colorHue${name}Subtle`], background))
			}
		})
	}

	it('takes the hues of a scheme', () => {
		const skin = skinOfBase16(parseBase16(ONEDARK)!)
		const colors = buildHueColors({appearance: skin.colorMode, background: skin.background, palette: skin.palette})
		expect(colors.colorHueBlueSolid).not.toBe(buildHueColors({appearance: 'dark', background: skin.background}).colorHueBlueSolid)
	})
})

describe('the text of a base16 scheme', () => {
	it('is read as JSON, or as the YAML it is most often kept as', () => {
		expect(parseBase16Text(JSON.stringify(ONEDARK))?.base0D).toBe('#61afef')
		const yaml = [
			'scheme: "One Dark"',
			'author: "someone"',
			...Object.entries(ONEDARK)
				.filter(([key]) => key.startsWith('base'))
				.map(([key, value]) => `${key}: "${value.slice(1)}" # a note`),
		].join('\n')
		const read = parseBase16Text(yaml)
		expect(read?.scheme).toBe('One Dark')
		expect(read?.base08).toBe('#e06c75')
		expect(read?.base0F).toBe('#be5046')
	})

	it('is none of one for what is not a scheme', () => {
		expect(parseBase16Text('')).toBeNull()
		expect(parseBase16Text('{"base00": "#000000"}')).toBeNull()
		expect(parseBase16Text('hello')).toBeNull()
	})

	it('comes back the same from what it is printed as', () => {
		for (const each of BASE16_SCHEMES) expect(parseBase16Text(printBase16(each))).toEqual(each)
	})
})

describe('the schemes to start from', () => {
	it('each have a red that reads as wrong and a green that reads as right, as what goes by those needs', () => {
		for (const each of BASE16_SCHEMES) {
			const {palette} = skinOfBase16(each)
			const hue = (hex: string) => oklch(hex)[2]!
			expect(distance(hue(palette.red), 25), each.scheme).toBeLessThan(40)
			expect(distance(hue(palette.green), 140), each.scheme).toBeLessThan(45)
		}
	})

	it('are each a whole scheme, called something of its own, light or dark as it says', () => {
		expect(new Set(BASE16_SCHEMES.map(each => each.scheme)).size).toBe(BASE16_SCHEMES.length)
		const light = ['Default Light', 'Solarized Light', 'Gruvbox Light', 'Tomorrow', 'Catppuccin Latte', 'One Light', 'GitHub']
		for (const each of BASE16_SCHEMES) {
			expect(skinOfBase16(each).colorMode, each.scheme).toBe(light.includes(each.scheme!) ? 'light' : 'dark')
		}
		expect(BASE16_SCHEMES.map(each => each.scheme)).toContain('Dracula')
	})
})

describe('the gray scale of a base16 scheme', () => {
	const solarized = BASE16_SCHEMES.find(each => each.scheme === 'Solarized Dark')!
	const {scale, alpha} = grayScaleOfBase16(solarized)

	it('is its own tones: the background first, then its fields, and its text last', () => {
		expect(scale.length).toBe(12)
		expect(scale[0]).toBe(solarized.base00)
		expect(scale[2]).toBe(solarized.base01)
		expect(scale[9]).toBe(solarized.base03)
		expect(scale[10]).toBe(solarized.base04)
		expect(scale[11]).toBe(solarized.base05)
	})

	it('keeps the hue of the scheme in what is behind things, rather than a gray', () => {
		const [, chroma, hue] = oklch(scale[3]!)
		expect(chroma).toBeGreaterThan(0.02)
		expect(distance(hue!, oklch(solarized.base01)[2]!)).toBeLessThan(15)
	})

	it('has its borders be the text over the background, more of it at each step', () => {
		expect(alpha.length).toBe(12)
		expect(alpha[3]!.slice(0, 7)).toBe(solarized.base05)
		expect(alpha[3]!.length).toBe(9)
	})

	it('goes one way from the background to the text', () => {
		const lightness = scale.map(hex => oklch(hex)[0]!)
		for (let i = 1; i < lightness.length; i++) expect(lightness[i]).toBeGreaterThanOrEqual(lightness[i - 1]! - 1e-6)
	})
})


// The variables Tweeq's theme store writes on the body, one per entry of its theme.
const VARIABLES = [
		'--tq-color-accent', '--tq-color-on-accent', '--tq-color-accent-hover', '--tq-color-accent-soft',
		'--tq-color-accent-soft-hover', '--tq-color-background', '--tq-color-text', '--tq-color-text-mute',
		'--tq-color-text-subtle', '--tq-color-surface', '--tq-color-border', '--tq-color-border-subtle',
		'--tq-color-shadow', '--tq-shadow-popup', '--tq-shadow-pane', '--tq-shadow-menu', '--tq-color-input',
		'--tq-color-input-hover', '--tq-color-neutral', '--tq-color-neutral-hover', '--tq-color-selection',
		'--tq-color-on-selection', '--tq-color-error', '--tq-color-on-error', '--tq-color-error-soft',
		'--tq-color-warning', '--tq-color-on-warning', '--tq-color-warning-soft', '--tq-color-success',
		'--tq-color-success-soft', '--tq-color-info', '--tq-color-info-soft', '--tq-color-rec',
		'--tq-color-affirmative', '--tq-color-hue-red', '--tq-color-hue-red-subtle', '--tq-color-hue-red-muted',
		'--tq-color-hue-red-solid', '--tq-color-hue-orange', '--tq-color-hue-orange-subtle',
		'--tq-color-hue-orange-muted', '--tq-color-hue-orange-solid', '--tq-color-hue-yellow',
		'--tq-color-hue-yellow-subtle', '--tq-color-hue-yellow-muted', '--tq-color-hue-yellow-solid',
		'--tq-color-hue-green', '--tq-color-hue-green-subtle', '--tq-color-hue-green-muted',
		'--tq-color-hue-green-solid', '--tq-color-hue-cyan', '--tq-color-hue-cyan-subtle',
		'--tq-color-hue-cyan-muted', '--tq-color-hue-cyan-solid', '--tq-color-hue-blue',
		'--tq-color-hue-blue-subtle', '--tq-color-hue-blue-muted', '--tq-color-hue-blue-solid',
		'--tq-color-hue-purple', '--tq-color-hue-purple-subtle', '--tq-color-hue-purple-muted',
		'--tq-color-hue-purple-solid', '--tq-color-hue-brown', '--tq-color-hue-brown-subtle',
		'--tq-color-hue-brown-muted', '--tq-color-hue-brown-solid', '--tq-font-code', '--tq-font-heading',
		'--tq-font-ui', '--tq-font-numeric', '--tq-rem', '--tq-radius-input', '--tq-radius-pane',
		'--tq-radius-popup', '--tq-icon-size', '--tq-input-height', '--tq-input-comfortable-width',
		'--tq-gap-group', '--tq-gap-related', '--tq-gap-control', '--tq-gap-section', '--tq-popup-width',
		'--tq-popup-padding', '--tq-popup-blur', '--tq-pane-padding', '--tq-pane-margin', '--tq-scrollbar-width',
		'--tq-hover-transition-duration', '--tq-active-transition-duration',
]

const themeOf = (colorMode: 'light' | 'dark') =>
	buildTheme(
		seedsOfSettings({
			colorMode,
			accentColor: DEFAULT_ACCENT_COLOR,
			grayColor: DEFAULT_GRAY_COLOR,
			backgroundColor: defaultBackgroundColor(colorMode),
		})
	)

describe('themeVariables', () => {
	it('writes camel-case keys as kebab-case names', () => {
		expect(kebabCase('colorAccentSoftHover')).toBe('color-accent-soft-hover')
		expect(kebabCase('fontUi')).toBe('font-ui')
		expect(kebabCase('rem')).toBe('rem')
	})

	for (const colorMode of ['light', 'dark'] as const) {
		it(`has one variable per entry of the theme, named as the store names them, in ${colorMode} mode`, () => {
			const variables = themeVariables(themeOf(colorMode))
			expect(Object.keys(variables).sort()).toEqual([...VARIABLES].sort())
			for (const value of Object.values(variables)) expect(value).not.toBe('')
		})
	}

	it('gives numbers in pixels and strings as they are', () => {
		const variables = themeVariables(themeOf('light'))
		expect(variables['--tq-rem']).toBe('12px')
		expect(variables['--tq-radius-popup']).toBe('13px')
		expect(variables['--tq-shadow-popup']).toBe('0 2px 8px var(--tq-color-shadow)')
		expect(variables['--tq-hover-transition-duration']).toBe('0.15s')
	})

	it('has the background of the mode, and a shadow that differs between the modes', () => {
		const light = themeVariables(themeOf('light'))
		const dark = themeVariables(themeOf('dark'))
		expect(light['--tq-color-background']).toBe('#ffffff')
		expect(dark['--tq-color-background']).toBe('#111111')
		expect(light['--tq-color-on-selection']).toBe(light['--tq-color-background'])
		expect(dark['--tq-color-shadow']).toBe('#00000080')
		expect(light['--tq-color-shadow']).toContain('color-mix(')
	})

	it('takes the tones of a base16 scheme as its surfaces', () => {
		const scheme = BASE16_SCHEMES.find(s => s.scheme === 'One Dark')!
		const theme = buildTheme(skinOfBase16(scheme))
		expect(theme.colorBackground).toBe('#1e222a')
		expect(theme.colorHueBlue).toBe('#61afef')
	})
})
