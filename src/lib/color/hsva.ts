/**
 * The color of an InputColorPad as an HSVA record: four numbers, each a target with its own domain.
 * The hue `h` is in degrees and wraps past 360; the saturation `s`, the value `v` and the alpha `a` go
 * from 0 to 1. The 2D pad shows the record as an element of a container, whose position is `(s, v)`:
 * olduvai's `displacementOnPlane` moves it as it moves any element with a position.
 *
 * The swatch acts on the record through an olduvai constrained substrate that follows it both ways
 * (`colorSubstrate`): the four channels are its values, and the group `color` holds them together for
 * `displaceValues`, whose ports the swatch's routing table feeds from the pointer's axes
 * (`swatchRouting`, `routeSwatch`). Conversions to and from CSS colors go through colorjs.io.
 */
import Color from 'colorjs.io'
import {clamp, constrainedSubstrate, Cyclic, cyclicReals, interval, linearChart, Range} from 'olduvai'
import type {
	Binding,
	Bindable,
	Chart,
	Domain,
	Level,
	OpenedPort,
	Placed,
	Pt,
	Rect,
	Router,
	Machine,
	Values,
} from 'olduvai'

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

/** The channels in the order the substrate, the swatch's ports and its overlay list them. */
export const CHANNELS = ['h', 's', 'v', 'a'] as const satisfies readonly Channel[]

/** The group of the color substrate that holds the four channels together. */
export const COLOR_GROUP = 'color'

const valuesOf = ({h, s, v, a}: HSVA): Values<number> => ({h, s, v, a})

const hsvaOf = (values: Values<number>): HSVA => ({
	h: values.h ?? 0,
	s: values.s ?? 0,
	v: values.v ?? 0,
	a: values.a ?? 1,
})

const same = (a: HSVA, b: HSVA): boolean => a.h === b.h && a.s === b.s && a.v === b.v && a.a === b.a

/** The record a color substrate follows: what it reads at construction and on `follow`, and writes back. */
export interface ColorRecord {
	read(): HSVA
	write(color: HSVA): void
}

/**
 * The color `record` as the constrained substrate `name`: the values `h` (the reals modulo 360), `s`,
 * `v` and `a` (from 0 to 1), no rule between them, and the group `color` of all four, whose held
 * target is named `group`. The two follow each other: each state of the substrate that differs from
 * the record is written to it, and `follow`, called after the record changed, puts the record's values
 * into the substrate when they differ from its own.
 */
export const colorSubstrate = (m: Machine, router: Router, name: string, record: ColorRecord) => {
	const substrate = constrainedSubstrate(m, router, name, valuesOf(record.read()), {
		allowed: {h: new Cyclic(360), s: new Range(0, 1), v: new Range(0, 1), a: new Range(0, 1)},
		rules: [],
		groups: {[COLOR_GROUP]: CHANNELS},
	})
	const stop = m.output(substrate.states(), state => {
		const color = hsvaOf(state.values)
		if (!same(color, record.read())) record.write(color)
	})
	return {
		substrate,
		group: `${name}.${COLOR_GROUP}`,
		current: (): HSVA => hsvaOf(substrate.current()),
		follow: (): void => {
			const color = record.read()
			if (!same(color, hsvaOf(substrate.current()))) substrate.put(valuesOf(color))
		},
		dispose: (): void => {
			stop()
			substrate.dispose()
		},
	}
}

/** The pixels of drag on a swatch that make one turn of the hue, or cover the range of `s`, `v` or `a`. */
export const SWATCH_TRACK = 240

/** A chart whose values stay within its bounds, so that a drag back from beyond an end moves at once. */
const bounded = (chart: Chart<number>): Chart<number> => ({
	...chart,
	fromPixel: px => clamp(chart.bounds[0], chart.bounds[1], chart.fromPixel(px)),
})

/**
 * The domains of a drag on a swatch: `track` pixels make one turn of the hue and cover the range of the
 * other channels. The value grows upwards, against the pointer's y. The charts of `s`, `v` and `a` stay
 * within 0 and 1.
 */
export const swatchDomains = (track: number = SWATCH_TRACK): Readonly<Record<Channel, Domain>> => {
	const unit = interval(0, 1, track)
	return {
		h: cyclicReals(360, track),
		s: {...unit, chart: bounded(unit.chart)},
		v: {...unit, chart: bounded(linearChart([0, 1], [track, 0]))},
		a: {...unit, chart: bounded(unit.chart)},
	}
}

/** The keys that change the swatch's routing while they are down. */
export type SwatchKey = 'Shift' | 'Alt'

/** The axis of the pointer's movement that feeds a port: 0 is x, 1 is y. */
export type PointerAxis = 0 | 1

/**
 * The swatch's routing table: which pointer axis feeds the port of which channel by default, and the
 * rules that change it while a key is down.
 */
export interface SwatchRouting {
	readonly bindings: readonly {readonly axis: PointerAxis; readonly port: Channel}[]
	readonly rules: readonly {
		readonly while: SwatchKey
		readonly axis: PointerAxis
		readonly port: Channel
		readonly insteadOf?: Channel
	}[]
}

/**
 * The routing of a swatch: x feeds `s` and y feeds `v`; while Shift is down, x feeds `h` instead of `s`;
 * with `alpha`, while Alt is down, x feeds `a` instead of `s`.
 */
export const swatchRouting = (alpha: boolean): SwatchRouting => ({
	bindings: [
		{axis: 0, port: 's'},
		{axis: 1, port: 'v'},
	],
	rules: [
		{while: 'Shift', axis: 0, port: 'h', insteadOf: 's'},
		...(alpha ? [{while: 'Alt', axis: 0, port: 'a', insteadOf: 's'} as const] : []),
	],
})

/** What `routeSwatch` reads: the two axes of the pointer's movement and the level of each key. */
export interface SwatchSources {
	readonly axes: readonly [Bindable, Bindable]
	readonly levels: Readonly<Record<SwatchKey, Level>>
}

/**
 * Binds and declares `routing` on `router`, between `sources` and the ports of a `displaceValues`.
 * Returns the function that revokes the rules and unbinds the axes. Throws when the router refuses a
 * line, which only a port closed beforehand causes, since every port and axis is a scalar.
 */
export const routeSwatch = (
	router: Router,
	ports: Readonly<Record<Channel, OpenedPort<number>>>,
	sources: SwatchSources,
	routing: SwatchRouting
): (() => void) => {
	const undo: (() => void)[] = []
	const refused = (line: string, reason: string): Error => new Error(`the swatch's routing refused ${line}: ${reason}`)
	for (const {axis, port} of routing.bindings) {
		const verdict = ports[port].bind(sources.axes[axis])
		if (!verdict.ok) throw refused(`axis ${axis} to ${port}`, verdict.reason)
		undo.push(verdict.unbind)
	}
	for (const rule of routing.rules) {
		const verdict = router.rule({
			while: sources.levels[rule.while],
			source: sources.axes[rule.axis],
			port: ports[rule.port],
			...(rule.insteadOf === undefined ? {} : {insteadOf: ports[rule.insteadOf]}),
		})
		if (!verdict.ok) throw refused(`the rule of ${rule.while}`, verdict.reason)
		undo.push(verdict.revoke)
	}
	return () => {
		for (const each of [...undo].reverse()) each()
	}
}

/**
 * The channels whose ports some source feeds in the routing table `bindings`, in the order of
 * `CHANNELS`: the channels a drag on the swatch changes now. `ports` gives each channel's port.
 */
export const drivenChannels = (
	bindings: readonly Binding[],
	ports: Readonly<Record<Channel, {readonly name: string}>>
): readonly Channel[] => {
	const fed = new Set(bindings.map(binding => binding.port))
	return CHANNELS.filter(channel => fed.has(ports[channel].name))
}
