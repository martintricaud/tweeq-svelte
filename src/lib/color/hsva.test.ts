import {
	axis,
	booleanType,
	createHost,
	createMachine,
	createRouter,
	displace,
	displaceValues,
	from,
	inputsOf,
	marksOfValues,
	openValuePorts,
	or,
	pickUp,
	signature,
	source,
	valuesGrip,
	vector,
	vectorType,
} from 'olduvai'
import type {ContainerInput, DisplacementInput, Endo, Hit, Rect, ValuesControl} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {scrub} from '../number/scrub'
import type {ScrubAttrs} from '../number/scrub'
import {
	BLACK,
	CHANNEL_DOMAINS,
	channelDomainOn,
	CHANNELS,
	colorSubstrate,
	drivenChannels,
	hsvaFromCss,
	hsvaToHex,
	padAt,
	padCharts,
	padPlaced,
	padRectAt,
	routeSwatch,
	swatchDomains,
	swatchRouting,
	withChannel,
} from './hsva'
import type {ColorRecord, HSVA, PadSource} from './hsva'

const box = (left: number, top: number, right: number, bottom: number): Rect => ({left, top, right, bottom})

/** A pad 200 pixels square, with its top left corner at (100, 50). */
const PAD = box(100, 50, 300, 250)

const close = (a: HSVA, b: HSVA, digits = 2): void => {
	expect(a.h).toBeCloseTo(b.h, digits)
	expect(a.s).toBeCloseTo(b.s, digits)
	expect(a.v).toBeCloseTo(b.v, digits)
	expect(a.a).toBeCloseTo(b.a, digits)
}

describe('the channels of a color', () => {
	it('wrap the hue past 360 and below 0', () => {
		expect(withChannel(BLACK, 'h', 370).h).toBe(10)
		expect(withChannel(BLACK, 'h', -10).h).toBe(350)
	})

	it('keep the saturation, the value and the alpha from 0 to 1', () => {
		const color = withChannel(withChannel(withChannel(BLACK, 's', 1.5), 'v', -0.5), 'a', 2)
		expect(color).toEqual({h: 0, s: 1, v: 0, a: 1})
	})

	it('are drawn along a slider with 0 at its left end and the end of the range at its right end', () => {
		const hue = channelDomainOn('h', 100, 340)
		expect(hue.chart.fromPixel(100)).toBe(0)
		expect(hue.chart.fromPixel(340)).toBe(360)
		expect(hue.chart.bounds).toEqual([-Infinity, Infinity])
		const alpha = channelDomainOn('a', 100, 340)
		expect(alpha.chart.fromPixel(220)).toBe(0.5)
		expect(alpha.chart.bounds).toEqual([0, 1])
	})
})

/** The state and the last endo after a sequence of inputs, fed to Scrub's transfer directly. */
const scrubbed = (...inputs: DisplacementInput[]): readonly [ScrubAttrs, Endo<number>] =>
	inputs.reduce<readonly [ScrubAttrs, Endo<number>]>(
		([attrs], input) => scrub.instrument.transfer(input, attrs),
		[scrub.instrument.attrs, v => v]
	)

describe('Scrub on the hue slider', () => {
	it('wraps the hue past 360 when it drags beyond the right end of the slider', () => {
		// A slider 240 pixels wide: 1.5 degrees per pixel. 80 pixels from 300 degrees make 420, that is 60.
		const {chart, into} = channelDomainOn('h', 0, 240)
		const p = (x: number): DisplacementInput => ({kind: 'move', p: {x, y: 0}})
		const [, endo] = scrubbed(p(200), {kind: 'press', target: {chart, value: 300}}, p(280))
		expect(into(endo(300))).toBeCloseTo(60)
	})
})

describe('the pad of a color', () => {
	it('has the saturation along x and the value along y, upwards', () => {
		const {x, y} = padCharts(PAD)
		expect(x.fromPixel(100)).toBe(0)
		expect(x.fromPixel(300)).toBe(1)
		expect(y.fromPixel(250)).toBe(0)
		expect(y.fromPixel(50)).toBe(1)
	})

	it('lies at a point on the place `padRectAt` gives', () => {
		const color = {h: 120, s: 0.25, v: 0.75, a: 1}
		const rect = padRectAt(color, {x: 20, y: 30}, 240)
		expect(rect).toEqual({left: -40, top: -30, right: 200, bottom: 210})
		expect(padAt(color, rect, {x: 20, y: 30})).toEqual(color)
	})

	it('puts its element under a point, within the pad', () => {
		const color = {h: 120, s: 0.5, v: 0.5, a: 0.4}
		expect(padAt(color, PAD, {x: 150, y: 100})).toEqual({h: 120, s: 0.25, v: 0.75, a: 0.4})
		expect(padAt(color, PAD, {x: 400, y: 400})).toEqual({h: 120, s: 1, v: 0, a: 0.4})
	})
})

describe('a drag on the pad, run by olduvai', () => {
	/** One pad, registered as the container `pad` of a host of its own, with Displace attached. */
	const hosted = (start: HSVA, rect: Rect = PAD) => {
		const host = createHost()
		let color = start
		const source: PadSource = {read: () => color, write: next => (color = next), rect: () => rect}
		host.registerPlaced('pad', padPlaced(id => (id === 'p' ? source : undefined)), true)
		host.registerView({name: 'pad', rect: () => rect, graph: () => [['p', rect]]})
		const planar = host.displacement('displace', displace)
		const detach = planar.attach(new EventTarget())
		const hit: Hit = {container: 'pad', kinds: [], element: 'p', place: {x: 0, y: 0, index: undefined}}
		const pointer = (kind: 'down' | 'move' | 'up', x: number, y: number): ContainerInput => ({kind, hit, x, y})
		return {input: planar.input, pointer, color: () => color, detach}
	}

	it('moves the saturation along x and the value along y, and leaves the hue and the alpha', () => {
		const pad = hosted({h: 200, s: 0.5, v: 0.5, a: 0.3})
		pad.input(pad.pointer('down', 200, 150))
		pad.input(pad.pointer('move', 240, 150))
		expect(pad.color()).toEqual({h: 200, s: 0.7, v: 0.5, a: 0.3})
		pad.input(pad.pointer('move', 240, 110))
		expect(pad.color()).toEqual({h: 200, s: 0.7, v: 0.7, a: 0.3})
		pad.input(pad.pointer('up', 240, 110))
		pad.input(pad.pointer('move', 300, 50))
		expect(pad.color()).toEqual({h: 200, s: 0.7, v: 0.7, a: 0.3})
		pad.detach()
	})

	it('moves the element of a swatch by 1/240 per pixel on each axis, with the charts of `padRectAt`', () => {
		const start = {h: 200, s: 0.5, v: 0.5, a: 1}
		const swatch = hosted(start, padRectAt(start, {x: 20, y: 20}, 240))
		swatch.input(swatch.pointer('down', 20, 20))
		swatch.input(swatch.pointer('move', 68, 20))
		close(swatch.color(), {h: 200, s: 0.7, v: 0.5, a: 1}, 9)
		swatch.input(swatch.pointer('move', 68, -28))
		close(swatch.color(), {h: 200, s: 0.7, v: 0.7, a: 1}, 9)
		swatch.input(swatch.pointer('up', 68, -28))
		swatch.detach()
	})

	it('stops at the edges of the pad', () => {
		const pad = hosted({h: 0, s: 0.5, v: 0.5, a: 1})
		pad.input(pad.pointer('down', 200, 150))
		pad.input(pad.pointer('move', 500, -200))
		expect(pad.color()).toEqual({h: 0, s: 1, v: 1, a: 1})
		pad.detach()
	})
})

describe('the conversions of a color', () => {
	it('read a CSS color', () => {
		close(hsvaFromCss('#ff0000'), {h: 0, s: 1, v: 1, a: 1})
		close(hsvaFromCss('#0000ff80'), {h: 240, s: 1, v: 1, a: 128 / 255})
		close(hsvaFromCss('rgb(0 128 0)'), {h: 120, s: 1, v: 128 / 255, a: 1})
	})

	it('write a hex code, with the alpha only when the color is not opaque', () => {
		expect(hsvaToHex({h: 0, s: 1, v: 1, a: 1})).toBe('#ff0000')
		expect(hsvaToHex({h: 200, s: 0.5, v: 0.8, a: 0.5})).toBe('#66aacc80')
	})

	it('give back the color from its hex code, to the precision of 8 bits per channel', () => {
		const color = {h: 33, s: 0.61, v: 0.72, a: 0.5}
		close(hsvaFromCss(hsvaToHex(color)), color, 0)
		const back = hsvaFromCss(hsvaToHex(color))
		expect(Math.abs(back.s - color.s)).toBeLessThan(2 / 255)
		expect(Math.abs(back.v - color.v)).toBeLessThan(1 / 255)
	})

	it('keep the hue of the previous color for a gray, and its saturation for black', () => {
		const previous = {h: 200, s: 0.6, v: 0.5, a: 1}
		expect(hsvaFromCss('#808080', previous).h).toBe(200)
		expect(hsvaFromCss('#808080', previous).s).toBe(0)
		expect(hsvaFromCss('#000000', previous)).toEqual({h: 200, s: 0.6, v: 0, a: 1})
	})

	it('give the previous color for a string that is no color', () => {
		const previous = {h: 10, s: 0.2, v: 0.3, a: 0.4}
		expect(hsvaFromCss('none of it', previous)).toBe(previous)
		expect(hsvaFromCss('nope')).toBe(BLACK)
	})

	it('wrap a hue at 360 to 0', () => {
		expect(CHANNEL_DOMAINS.h.into(360)).toBe(0)
	})
})

/** A record held in a variable, which counts the writes it receives. */
const recorded = (start: HSVA) => {
	let color = start
	let writes = 0
	const record: ColorRecord = {
		read: () => color,
		write: next => {
			color = next
			writes += 1
		},
	}
	return {
		record,
		color: () => color,
		writes: () => writes,
		/** Changes the record as the picker does, without the substrate. */
		set: (next: HSVA) => {
			color = next
		},
	}
}

describe('the color substrate', () => {
	it('starts at the values of the record, with one held target per channel and one for the group', () => {
		const m = createMachine()
		const {record, writes} = recorded({h: 200, s: 0.5, v: 0.25, a: 0.75})
		const color = colorSubstrate(m, createRouter(m), 'c', record)

		expect(color.current()).toEqual({h: 200, s: 0.5, v: 0.25, a: 0.75})
		expect(color.group).toBe('c.color')
		expect(Object.values(color.substrate.targets).map(target => target.name)).toEqual([
			'c.h',
			'c.s',
			'c.v',
			'c.a',
			'c.color',
		])
		expect(writes()).toBe(0)
	})

	it('takes the record after it changed, and does not write the same values back', () => {
		const m = createMachine()
		const {record, set, writes} = recorded({h: 200, s: 0.5, v: 0.25, a: 1})
		const color = colorSubstrate(m, createRouter(m), 'c', record)

		set({h: 10, s: 0.9, v: 0.1, a: 0.5})
		color.follow()

		expect(color.current()).toEqual({h: 10, s: 0.9, v: 0.1, a: 0.5})
		expect(writes()).toBe(0)
	})

	it('writes back to the record the member of its allowed set that a value outside it gives', () => {
		const m = createMachine()
		const {record, set, color: now, writes} = recorded(BLACK)
		const color = colorSubstrate(m, createRouter(m), 'c', record)

		set({h: 370, s: 1.5, v: 0.5, a: 1})
		color.follow()

		expect(color.current()).toEqual({h: 10, s: 1, v: 0.5, a: 1})
		expect(now()).toEqual({h: 10, s: 1, v: 0.5, a: 1})
		expect(writes()).toBe(1)
	})
})

const LEVEL = signature(booleanType, or, [true, false])
const MOVEMENT = signature(vectorType(2), vector(2), [
	[1, 0],
	[-2, 3],
])

/**
 * A swatch's color and instrument, wired as the host wires them, with a pointer and the Shift and Alt
 * levels fed by hand: the color substrate `c`, the ports of `displaceValues` picked up as `swatch`, and
 * the routing of `swatchRouting(alpha)`.
 */
const swatch = (start: HSVA, alpha = true) => {
	const m = createMachine()
	const router = createRouter(m)
	const held = recorded(start)
	const color = colorSubstrate(m, router, 'c', held.record)
	const pointer = m.pushChannel<readonly number[]>('pointer')
	const movement = source('pointer', MOVEMENT, () => from(m, pointer))
	const shift = m.pushChannel<boolean>('shift')
	const alt = m.pushChannel<boolean>('alt')
	const {ports} = openValuePorts(router, 'swatch', CHANNELS)
	const unroute = routeSwatch(
		router,
		ports,
		{
			axes: [axis(m, movement, 0), axis(m, movement, 1)],
			levels: {
				Shift: source('shift', LEVEL, () => from(m, shift)),
				Alt: source('alt', LEVEL, () => from(m, alt)),
			},
		},
		swatchRouting(alpha)
	)
	const controls = m.pushChannel<ValuesControl>('controls')
	const hand = pickUp(
		m,
		'swatch',
		displaceValues(CHANNELS, swatchDomains()),
		valuesGrip(CHANNELS),
		inputsOf(m, ports, from(m, controls)),
		Object.values(color.substrate.targets)
	)
	return {
		router,
		ports,
		color,
		hand,
		unroute,
		record: held.color,
		press: () => controls.push({kind: 'press', to: color.group, values: color.substrate.current()}),
		release: () => controls.push({kind: 'release'}),
		abort: () => controls.push({kind: 'abort'}),
		move: (dx: number, dy = 0) => pointer.push([dx, dy]),
		shift: (down: boolean) => shift.push(down),
		alt: (down: boolean) => alt.push(down),
	}
}

describe('a drag on a swatch, through its routing', () => {
	const START = {h: 120, s: 0.5, v: 0.5, a: 1}

	it('moves s along x, then the hue while Shift is down, then s again, and holds the group throughout', () => {
		const {color, record, press, move, shift, release} = swatch(START)
		const holders: (string | undefined)[] = []

		press()
		move(48)
		holders.push(color.substrate.holder('color'))
		// 48 pixels of 240 add 0.2 to s.
		close(record(), {h: 120, s: 0.7, v: 0.5, a: 1}, 9)

		shift(true)
		move(24)
		holders.push(color.substrate.holder('color'))
		// 24 pixels of 240 turn the hue by 36 degrees; s stays where the first movement left it.
		close(record(), {h: 156, s: 0.7, v: 0.5, a: 1}, 9)

		shift(false)
		move(-24)
		holders.push(color.substrate.holder('color'))
		close(record(), {h: 156, s: 0.6, v: 0.5, a: 1}, 9)

		release()
		expect(holders).toEqual(['swatch', 'swatch', 'swatch'])
		expect(color.substrate.holder('color')).toBeUndefined()
	})

	it('turns the hue from the first pixel when Shift is down before the press, and wraps it past 360', () => {
		const {record, press, move, shift} = swatch({...START, h: 350})

		shift(true)
		press()
		move(20)

		close(record(), {h: 20, s: 0.5, v: 0.5, a: 1}, 9)
	})

	it('moves the value up as the pointer goes up', () => {
		const {record, press, move} = swatch(START)

		press()
		move(0, -24)

		close(record(), {h: 120, s: 0.5, v: 0.6, a: 1}, 9)
	})

	it('changes the alpha along x while Alt is down, only for a color whose alpha can be changed', () => {
		const withAlpha = swatch(START)
		withAlpha.alt(true)
		withAlpha.press()
		withAlpha.move(-48)
		close(withAlpha.record(), {h: 120, s: 0.5, v: 0.5, a: 0.8}, 9)

		const opaque = swatch(START, false)
		opaque.alt(true)
		opaque.press()
		opaque.move(-48)
		close(opaque.record(), {h: 120, s: 0.3, v: 0.5, a: 1}, 9)
	})

	it('moves s back from its end at once, as its chart stays within 0 and 1', () => {
		const {record, press, move} = swatch({...START, s: 0.9})

		press()
		move(48)
		move(48)
		expect(record().s).toBe(1)
		move(-24)

		close(record(), {h: 120, s: 0.9, v: 0.5, a: 1}, 9)
	})

	it('puts every channel back and frees the group on an abort', () => {
		const {color, record, press, move, shift, abort} = swatch(START)

		press()
		move(48, 24)
		shift(true)
		move(24)
		abort()

		close(record(), START, 9)
		expect(color.substrate.holder('color')).toBeUndefined()
	})

	it('shows in its routing table the channels a drag changes now', () => {
		const {router, ports, press, shift, alt, hand, move} = swatch(START)

		expect(drivenChannels(router.bindings(), ports)).toEqual(['s', 'v'])
		shift(true)
		expect(drivenChannels(router.bindings(), ports)).toEqual(['h', 'v'])
		alt(true)
		expect(drivenChannels(router.bindings(), ports)).toEqual(['h', 'v', 'a'])
		shift(false)
		alt(false)
		expect(drivenChannels(router.bindings(), ports)).toEqual(['s', 'v'])

		press()
		move(5)
		expect(marksOfValues(hand.attrs())).toEqual({held: 'c.color', moved: ['s']})
	})

	it('leaves the ports unfed once its routing is revoked', () => {
		const {router, ports, unroute} = swatch(START)

		unroute()

		expect(drivenChannels(router.bindings(), ports)).toEqual([])
		expect(router.rules()).toEqual([])
	})
})
