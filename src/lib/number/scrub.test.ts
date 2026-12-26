import {
	createMachine,
	createRouter,
	displacementGain,
	displacementGrip,
	displacementInstrument,
	endoType,
	from,
	heldSubstrate,
	linearChart,
	pickUp,
	scalarType,
} from 'olduvai'
import type {Chart, DisplacementFeed, DisplacementInput, Endo} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {MAX_GESTURE_BOUNDED, scaleLines, scrub} from './scrub'
import type {ScrubAttrs} from './scrub'

/** One value per pixel, pixel 0 at value 0, with no end. */
const unit: Chart<number> = {...linearChart([0, 1], [0, 1]), bounds: [-Infinity, Infinity]}

const move = (x: number, y = 0): DisplacementInput => ({kind: 'move', p: {x, y}})
const pressOn = (value: number, chart: Chart<number> = unit, snap?: number): DisplacementInput => ({
	kind: 'press',
	target: snap === undefined ? {chart, value} : {chart, value, snap},
})
const level = (on: boolean, name = 'snap'): DisplacementInput => ({kind: 'level', name, on})

/** The state and the last endo after a sequence of inputs, fed to Scrub's transfer directly. */
const run = (...inputs: DisplacementInput[]): readonly [ScrubAttrs, Endo<number>] =>
	inputs.reduce<readonly [ScrubAttrs, Endo<number>]>(
		([attrs], input) => scrub.instrument.transfer(input, attrs),
		[scrub.instrument.attrs, v => v]
	)

describe("Scrub's transfer", () => {
	it('returns, for a move of 40 pixels at gain 1 on a chart of 1 per pixel, an endo that maps 10 to 50', () => {
		const [, endo] = run(move(0), pressOn(10), move(40))
		expect(endo(10)).toBe(50)
	})

	it('moves nothing before a press', () => {
		const [attrs, endo] = run(move(0), move(40))
		expect(endo(10)).toBe(10)
		expect(attrs.held).toBeNull()
	})

	it('changes its gain and not the value on a vertical stroke', () => {
		const [attrs, endo] = run(move(0), pressOn(10), ...Array.from({length: 30}, (_, i) => move(0, i + 1)))
		expect(endo(10)).toBe(10)
		expect(attrs.weight).toBeLessThan(0.01)
		expect(attrs.gesture).toBeLessThan(1)
		expect(scrub.gain(attrs)).toBe(attrs.gesture)
	})

	it('speeds up on an upward stroke, up to one bar width per range on a bounded target', () => {
		const bar = linearChart([0, 100], [0, 200])
		const strokes = Array.from({length: 40}, (_, i) => move(0, -(i + 1) * 10))
		const [attrs] = run(move(0), pressOn(50, bar), ...strokes)
		expect(attrs.gesture).toBe(MAX_GESTURE_BOUNDED)
	})

	it('carries the remainder below the shown precision to the next move', () => {
		// 0.3 per pixel through a bounded chart shows 1 decimal; a slow drag of 1 pixel at a time
		// must still add 0.3 per pixel in total.
		const chart = linearChart([0, 60], [0, 200])
		const steps = Array.from({length: 10}, (_, i) => move(i + 1))
		const [attrs] = run(move(0), pressOn(0, chart), ...steps)
		expect(attrs.held?.sent).toBe(3)
	})

	it('stops at the bounds of the chart, and comes back from them only once the travel does', () => {
		const chart = linearChart([0, 100], [0, 100])
		const [attrs] = run(move(0), pressOn(90, chart), move(30))
		expect(attrs.held?.sent).toBe(100)
		const [, back] = scrub.instrument.transfer(move(25), attrs)
		expect(back(100)).toBe(100)
		const [later] = scrub.instrument.transfer(move(25), attrs)
		const [, under] = scrub.instrument.transfer(move(5), later)
		expect(under(100)).toBe(95)
	})
})

describe("Scrub's snapping", () => {
	it('sends, when snapping turns on during a hold at 60 on a grid of 45, the endo that gives 45 at once', () => {
		const [attrs, endo] = run(move(0), pressOn(60, unit, 45), level(true))
		expect(endo(60)).toBe(45)
		expect(attrs.snap).toBe(true)
		expect(attrs.held?.sent).toBe(45)
		expect(attrs.held?.travel).toBe(0)
	})

	it('snaps each move from the unsnapped travel: 60, 70, 80 and 90 give 45, 90, 90 and 90', () => {
		const [snapped, onEndo] = run(move(0), pressOn(60, unit, 45), level(true))
		expect(onEndo(60)).toBe(45)
		const [first, firstEndo] = scrub.instrument.transfer(move(10), snapped)
		expect(firstEndo(45)).toBe(90)
		const [second, secondEndo] = scrub.instrument.transfer(move(20), first)
		expect(secondEndo(90)).toBe(90)
		const [third, thirdEndo] = scrub.instrument.transfer(move(30), second)
		expect(thirdEndo(90)).toBe(90)
		expect(third.held?.travel).toBe(30)
		expect(third.held?.sent).toBe(90)
	})

	it('gives the unsnapped value back when snapping turns off', () => {
		const [attrs] = run(move(0), pressOn(60, unit, 45), level(true), move(10), move(20))
		expect(attrs.held?.sent).toBe(90)
		const [off, endo] = scrub.instrument.transfer(level(false), attrs)
		expect(endo(90)).toBe(80)
		expect(off.snap).toBe(false)
		expect(off.held?.sent).toBe(80)
	})

	it('keeps the state of the level across a press and a release', () => {
		const [held] = run(level(true), move(0), pressOn(60, unit, 45))
		expect(held.snap).toBe(true)
		const [, endo] = scrub.instrument.transfer(move(10), held)
		expect(endo(60)).toBe(90)
		const [released] = scrub.instrument.transfer({kind: 'release'}, held)
		expect(released.snap).toBe(true)
	})

	it('never snaps on a target that offered no multiple at the press', () => {
		const [attrs, endo] = run(move(0), pressOn(60), level(true))
		expect(endo(60)).toBe(60)
		const [, moved] = scrub.instrument.transfer(move(10), attrs)
		expect(moved(60)).toBe(70)
	})

	it('ignores a level with another name, during a hold and outside one', () => {
		const [held] = run(move(0), pressOn(60, unit, 45))
		const [during, duringEndo] = scrub.instrument.transfer(level(true, 'other'), held)
		expect(during).toBe(held)
		expect(duringEndo(60)).toBe(60)
		const [outside, outsideEndo] = scrub.instrument.transfer(level(true, 'other'), scrub.instrument.attrs)
		expect(outside).toBe(scrub.instrument.attrs)
		expect(outsideEndo(60)).toBe(60)
	})

	it('only sets the flag when snapping turns on outside a hold', () => {
		const [attrs, endo] = run(level(true))
		expect(attrs.snap).toBe(true)
		expect(attrs.held).toBeNull()
		expect(endo(60)).toBe(60)
	})
})

/** Scrub in hand over a held number that starts at `initial`. */
const inHand = (initial: number) => {
	const m = createMachine()
	const target = heldSubstrate(
		m,
		createRouter(m),
		'number',
		endoType(scalarType),
		initial,
		(value: number, f: Endo<number>) => f(value)
	)
	const inputs = m.pushChannel<DisplacementFeed>('inputs')
	const hand = pickUp(m, 'scrub', displacementInstrument(scrub), displacementGrip, from(m, inputs), [target])
	const feed = (to: string | null, ...sequence: DisplacementInput[]): void => {
		for (const input of sequence) inputs.push({kind: 'feed', input, to})
	}
	return {target, inputs, hand, feed}
}

describe('Scrub run by displacementInstrument', () => {
	it('moves a target at 10 by 40 at gain 1, and by 4 with the gain of Alt fed before the move', () => {
		const plain = inHand(10)
		plain.feed(null, move(0))
		plain.feed('number', pressOn(10), move(40))
		expect(plain.target.current()).toBe(50)

		const slow = inHand(10)
		slow.feed(null, move(0))
		slow.feed('number', pressOn(10))
		slow.inputs.push({kind: 'gain', value: 0.1})
		slow.feed('number', move(40))
		expect(slow.target.current()).toBe(14)
		expect(displacementGain(scrub, slow.hand.attrs())).toBeCloseTo(0.1)
	})

	it('puts the target back at its value at the press on abort, and lets go of it', () => {
		const {target, inputs, hand, feed} = inHand(10)
		feed(null, move(0))
		feed('number', pressOn(10), move(30))
		expect(target.current()).toBe(40)

		inputs.push({kind: 'abort'})

		expect(target.current()).toBe(10)
		expect(target.holder()).toBeUndefined()
		expect(hand.attrs().attrs.held).toBeNull()
	})

	it('moves a held target at 60 to 45 when the level named snap turns on, on a grid of 45', () => {
		const {target, feed} = inHand(60)
		feed(null, move(0))
		feed('number', pressOn(60, unit, 45), level(true))
		expect(target.current()).toBe(45)
	})

	it('ends the hold at the release', () => {
		const {target, feed} = inHand(10)
		feed(null, move(0))
		feed('number', pressOn(10), move(5), {kind: 'release'})
		expect(target.current()).toBe(15)
		expect(target.holder()).toBeUndefined()
	})
})

describe('scaleLines', () => {
	it('gives three lines, one per decimal place, whose precisions are one apart modulo 3', () => {
		const lines = scaleLines(1, 12)
		expect(lines.map(line => line.precision)).toEqual([0, 1, 2])
		expect(lines.map(line => line.dashoffset)).toEqual([-12, -12, -12])
		expect(lines[0]?.opacity).toBe(0)
		expect(lines[2]?.opacity).toBe(1)
	})

	it('moves every line one decimal place when the gain is divided by 10', () => {
		expect(scaleLines(0.1, 0).map(line => Number(line.precision.toFixed(6)))).toEqual([1, 2, 0])
	})
})
