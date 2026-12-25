/**
 * The CSS backgrounds of the color picker, in place of Tweeq's shaders.
 * The pad of a hue is three layers: a black gradient from the bottom, over a white gradient from the
 * left, over the hue at full saturation and value. At a point `(s, v)` of the pad, the white layer
 * covers the hue by `1 - s` and the black one covers the result by `1 - v`, which composes
 * `v * (1 - s * (1 - hue))`: the sRGB color of `(h, s, v)`.
 */
import {hsvaToHex} from './hsva'
import type {HSVA} from './hsva'

/** The color of the hue `h`, in degrees, at full saturation and value. */
export const hueColor = (h: number): string => hsvaToHex({h, s: 1, v: 1, a: 1})

/** The background of the pad of the hue `h`: what the pad shows at each `(s, v)`. */
export const padBackground = (h: number): string =>
	`linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), ${hueColor(h)}`

/**
 * The hues from 0 to 360, left to right. Between two multiples of 60 degrees, a hue at full saturation
 * and value is linear in sRGB, so seven stops give the sweep exactly.
 */
export const HUE_SWEEP = `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360]
	.map(h => `${hueColor(h)} ${((h / 360) * 100).toFixed(4)}%`)
	.join(', ')})`

/** The alphas of a color from 0 to 1, left to right, to be drawn over a checkerboard. */
export const alphaSweep = (color: HSVA): string =>
	`linear-gradient(to right, ${hsvaToHex({...color, a: 0})}, ${hsvaToHex({...color, a: 1})})`
