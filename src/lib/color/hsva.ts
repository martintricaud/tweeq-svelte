/**
 * The color of an InputColorPad as an HSVA record: four numbers, each a target with its own domain.
 * The hue `h` is in degrees and wraps past 360; the saturation `s`, the value `v` and the alpha `a` go
 * from 0 to 1. The 2D pad shows the record as an element of a container, whose position is `(s, v)`:
 * olduvai's `displacementOnPlane` moves it as it moves any element with a position. The swatch shows the
 * same record as a second element of that container, with the same position and charts of its own.
 * Conversions to and from CSS colors go through colorjs.io.
 */
import Color from 'colorjs.io'
import {cyclicReals, interval, linearChart} from 'olduvai'
import type {Chart, Domain, Placed, Pt, Rect} from 'olduvai'

export interface HSVA {
	readonly h: number
	readonly s: number
	readonly v: number
	readonly a: number
}

export type Channel = keyof HSVA

/** The domain of each channel. */
export const CHANNEL_DOMAINS: Readonly<Record<Channel, Domain>> = {
	h: cyclicReals(360),
	s: interval(0, 1),
	v: interval(0, 1),
	a: interval(0, 1),
}

/** The length of the range of each channel: one turn for the hue, 1 for the others. */
export const channelExtent = (channel: Channel): number => (channel === 'h' ? 360 : 1)

/** Opaque black, the color of a CSS string that is no color. */
export const BLACK: HSVA = {h: 0, s: 0, v: 0, a: 1}

/** The record with `channel` set to the member of its domain that stands for `value`. */
export const withChannel = (color: HSVA, channel: Channel, value: number): HSVA => ({
	...color,
	[channel]: CHANNEL_DOMAINS[channel].into(value),
})

/**
 * The domain of `channel` drawn along a slider from `left` to `right`, in client pixels: the left end
 * is 0 and the right end is the end of the range. The bounds stay those of the channel, so a drag on
 * the hue goes on past either end and wraps.
 */
export const channelDomainOn = (channel: Channel, left: number, right: number): Domain => {
	const own = CHANNEL_DOMAINS[channel]
	const chart = linearChart([0, channelExtent(channel)], [left, Math.max(right, left + 1)])
	return {name: own.name, into: own.into, chart: {...chart, bounds: own.chart.bounds}}
}

/** The position of the pad's element: `x` is the saturation and `y` the value. */
export const padPosition = (color: HSVA): Pt => ({x: color.s, y: color.v})

/** The record with its pad element at `to`, brought into the domains of `s` and `v`. */
export const padMoved = (color: HSVA, to: Pt): HSVA => withChannel(withChannel(color, 's', to.x), 'v', to.y)

/** The charts of the pad in client pixels: the saturation from left to right, the value from bottom to top. */
export const padCharts = (rect: Rect): {readonly x: Chart<number>; readonly y: Chart<number>} => ({
	x: linearChart([0, 1], [rect.left, Math.max(rect.right, rect.left + 1)]),
	y: linearChart([0, 1], [rect.bottom, Math.min(rect.top, rect.bottom - 1)]),
})

/**
 * The place, in client pixels, of a pad `size` pixels square on which `color` lies at the point `at`.
 * As the charts of a drag, it moves the saturation and the value by `1 / size` per pixel.
 */
export const padRectAt = (color: HSVA, at: Pt, size: number): Rect => {
	const left = at.x - color.s * size
	const bottom = at.y + color.v * size
	return {left, top: bottom - size, right: left + size, bottom}
}

/** The record with its pad element under the client point `p`. */
export const padAt = (color: HSVA, rect: Rect, p: Pt): HSVA => {
	const {x, y} = padCharts(rect)
	return padMoved(color, {x: x.fromPixel(p.x), y: y.fromPixel(p.y)})
}

/** What the pad container reads and writes of one pad. `rect` is undefined while the pad is not shown. */
export interface PadSource {
	read(): HSVA
	write(color: HSVA): void
	rect(): Rect | undefined
}

/**
 * The pads as one olduvai container whose elements have a position: element `id` is the pad that
 * `pads(id)` gives, positioned at `(s, v)`, with the charts of its place on the screen.
 */
export const padPlaced = (pads: (id: string) => PadSource | undefined): Placed => ({
	position: id => {
		const pad = pads(id)
		return pad === undefined ? undefined : padPosition(pad.read())
	},
	move: (id, to) => {
		const pad = pads(id)
		pad?.write(padMoved(pad.read(), to))
	},
	charts: id => {
		const rect = pads(id)?.rect()
		return rect === undefined ? undefined : padCharts(rect)
	},
})

/** The CSS hex code of a color: `#rrggbb`, or `#rrggbbaa` when it is not opaque. */
export const hsvaToHex = (color: HSVA): string =>
	new Color('hsv', [color.h, color.s * 100, color.v * 100], color.a)
		.to('srgb')
		.toString({format: 'hex', collapse: false})

/**
 * The record of a CSS color. A gray has no hue and black has no saturation; they keep those of
 * `previous`, so that a color dragged to gray or to black and back has its hue again. A string that
 * is no color gives `previous`.
 */
export const hsvaFromCss = (css: string, previous: HSVA = BLACK): HSVA => {
	let parsed: Color
	try {
		parsed = new Color(css).to('hsv')
	} catch {
		return previous
	}
	const [h, s, v] = parsed.coords
	const value = v / 100
	return {
		h: Number.isNaN(h) || s === 0 || value === 0 ? previous.h : CHANNEL_DOMAINS.h.into(h),
		s: value === 0 ? previous.s : CHANNEL_DOMAINS.s.into(s / 100),
		v: CHANNEL_DOMAINS.v.into(value),
		a: CHANNEL_DOMAINS.a.into(parsed.alpha),
	}
}
