import Color from 'colorjs.io'
import {describe, expect, it} from 'vitest'

import {alphaSweep, HUE_SWEEP, hueColor, padBackground} from './pad'

/** The sRGB color the three layers of the pad compose at `(s, v)` over the color `hue`. */
const composed = (hue: readonly number[], s: number, v: number): readonly number[] =>
	hue.map(c => v * ((1 - s) * 1 + s * c))

describe('the backgrounds of the color picker', () => {
	it('give the hue at full saturation and value', () => {
		expect(hueColor(0)).toBe('#ff0000')
		expect(hueColor(120)).toBe('#00ff00')
		expect(hueColor(360)).toBe('#ff0000')
	})

	it('compose the HSV color at every point of the pad', () => {
		for (const h of [0, 50, 200, 330])
			for (const s of [0, 0.3, 1])
				for (const v of [0, 0.6, 1]) {
					const hue = new Color('hsv', [h, 100, 100]).to('srgb').coords
					const expected = new Color('hsv', [h, s * 100, v * 100]).to('srgb').coords
					composed(hue, s, v).forEach((c, i) => expect(c).toBeCloseTo(expected[i] ?? 0, 6))
				}
	})

	it('layer black over white over the hue', () => {
		expect(padBackground(120)).toBe(
			'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), #00ff00'
		)
	})

	it('sweep the hues in seven stops', () => {
		expect(HUE_SWEEP.match(/#[0-9a-f]{6}/g)).toEqual([
			'#ff0000',
			'#ffff00',
			'#00ff00',
			'#00ffff',
			'#0000ff',
			'#ff00ff',
			'#ff0000',
		])
	})

	it('sweep the alpha of a color from transparent to opaque', () => {
		expect(alphaSweep({h: 0, s: 1, v: 1, a: 0.5})).toBe('linear-gradient(to right, #ff000000, #ff0000)')
	})
})
