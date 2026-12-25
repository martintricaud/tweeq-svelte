import {member} from 'olduvai'
import type {DisplacementInput, Endo} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {angleDomain, numberDomain, PX_PER_STEP, showsBar, snapTo, validBounds} from './domain'
import {scrub} from './scrub'

describe('showsBar', () => {
	it('shows a bar when both bounds are given and the field has a width', () => {
		expect(showsBar({min: 0, max: 100}, 0, 200)).toBe(true)
		expect(showsBar({min: 0}, 0, 200)).toBe(false)
		expect(showsBar({min: 0, max: 100}, false, 200)).toBe(false)
		expect(showsBar({min: 0, max: 100}, 0, 0)).toBe(false)
	})
})

describe('validBounds', () => {
	it('opens the sides that are not clamped', () => {
		expect(validBounds({min: 0, max: 1})).toEqual([0, 1])
		expect(validBounds({min: 0, max: 1, clampMin: false})).toEqual([-Infinity, 1])
		expect(validBounds({min: 0, max: 1, clampMax: false})).toEqual([0, Infinity])
		expect(validBounds({})).toEqual([-Infinity, Infinity])
	})
})

describe('numberDomain', () => {
	it('clamps to the bounds and rounds to the step', () => {
		const domain = numberDomain({min: 0, max: 10, step: 0.5}, null)
		expect(domain.into(12)).toBe(10)
		expect(domain.into(-1)).toBe(0)
		expect(domain.into(3.3)).toBe(3.5)
		expect(member(domain, 3.5)).toBe(true)
		expect(member(domain, 3.3)).toBe(false)
	})

	it('leaves alone a side that is not clamped', () => {
		const domain = numberDomain({min: 0, max: 10, clampMax: false}, null)
		expect(domain.into(12)).toBe(12)
		expect(domain.into(-1)).toBe(0)
	})

	it('does not leave floating point behind a step', () => {
		expect(numberDomain({step: 0.1}, null).into(0.30000000000000004)).toBe(0.3)
	})

	it('maps the bar from its left edge to its right edge, in client pixels', () => {
		const {chart} = numberDomain({min: 0, max: 100}, {left: 50, width: 200})
		expect(chart.toPixel(0)).toBe(50)
		expect(chart.toPixel(100)).toBe(250)
		expect(chart.fromPixel(110)).toBe(30)
		expect(chart.bounds).toEqual([0, 100])
	})

	it('without a bar, moves one step per PX_PER_STEP pixels, or 1 per pixel without a step', () => {
		const stepped = numberDomain({step: 2}, null).chart
		expect(stepped.fromPixel(stepped.toPixel(10) + PX_PER_STEP)).toBe(12)
		const plain = numberDomain({}, null).chart
		expect(plain.fromPixel(plain.toPixel(10) + 7)).toBe(17)
	})
})

describe('snapTo', () => {
	it('rounds to the nearest multiple of the snap', () => {
		expect(snapTo(47, 10)).toBe(50)
		expect(snapTo(0.37, 0.1)).toBe(0.4)
		expect(snapTo(47, 0)).toBe(47)
	})
})

describe('angleDomain', () => {
	it('brings a wrapping angle back within one turn', () => {
		const domain = angleDomain(true)
		expect(domain.into(370)).toBe(10)
		expect(domain.into(-90)).toBe(270)
		expect(domain.into(360)).toBe(0)
	})

	it('keeps the count of turns of an angle that does not wrap', () => {
		expect(angleDomain(false).into(370)).toBe(370)
		expect(angleDomain(false).into(-720)).toBe(-720)
	})

	it('makes one turn over the track, 200 pixels by default', () => {
		for (const wraps of [true, false]) {
			const {chart} = angleDomain(wraps)
			expect(chart.fromPixel(chart.toPixel(10) + 200)).toBeCloseTo(370)
			expect(chart.bounds).toEqual([-Infinity, Infinity])
		}
		const {chart} = angleDomain(false, 100)
		expect(chart.fromPixel(chart.toPixel(0) + 100)).toBeCloseTo(360)
	})
})

describe('Scrub on an angle', () => {
	/** The value a target with `domain` reaches from `value` after a horizontal drag of `pixels`, in steps of 10. */
	const dragged = (wraps: boolean, value: number, pixels: number): number => {
		const domain = angleDomain(wraps)
		const press: DisplacementInput = {kind: 'press', target: {chart: domain.chart, value}}
		const moves = Array.from({length: pixels / 10}, (_, i): DisplacementInput => ({kind: 'move', p: {x: (i + 1) * 10, y: 0}}))
		let attrs = scrub.instrument.attrs
		let current = value
		for (const input of [{kind: 'move', p: {x: 0, y: 0}} as const, press, ...moves]) {
			const [next, endo]: readonly [typeof attrs, Endo<number>] = scrub.instrument.transfer(input, attrs)
			attrs = next
			current = domain.into(endo(current))
		}
		return current
	}

	it('brings a wrapping angle back to its start after a drag of the whole track', () => {
		expect(dragged(true, 30, 200)).toBe(30)
		expect(dragged(true, 30, 100)).toBe(210)
	})

	it('keeps the turn of an angle that does not wrap', () => {
		expect(dragged(false, 10, 200)).toBe(370)
	})
})
