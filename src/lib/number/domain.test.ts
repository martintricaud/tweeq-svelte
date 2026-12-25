import {member} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {numberDomain, PX_PER_STEP, showsBar, snapTo, validBounds} from './domain'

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
