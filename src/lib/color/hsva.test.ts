import {createHost, displace} from 'olduvai'
import type {ContainerInput, DisplacementInput, Endo, Hit, Rect} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {scrub} from '../number/scrub'
import type {ScrubAttrs} from '../number/scrub'
import {
	BLACK,
	CHANNEL_DOMAINS,
	channelDomainOn,
	hsvaFromCss,
	hsvaToHex,
	padAt,
	padCharts,
	padPlaced,
	padRectAt,
	withChannel,
} from './hsva'
import type {HSVA, PadSource} from './hsva'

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
