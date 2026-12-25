import {linearChart} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {
	decimalsOf,
	decimalsShown,
	displayedRange,
	fieldPrecision,
	type NumberDisplay,
	precisionOf,
	printNumber,
	roundTo,
	scaledBy,
	toFixed,
	valuePerPixel,
} from './display'

describe('scaledBy', () => {
	const percent = scaledBy(100)

	it('shows a value, and has what is shown come back to it', () => {
		expect(percent.to(0.5)).toBe(50)
		expect(percent.from(50)).toBe(0.5)
	})

	it('leaves nothing behind of floating point', () => {
		expect(percent.to(0.07)).toBe(7)
		expect(percent.from(61.2)).toBe(0.612)
	})
})

describe('displayedRange', () => {
	const percent = scaledBy(100)

	it('says what is said in terms of what is shown', () => {
		expect(displayedRange({min: 0, max: 1, step: 0.01, default: 0.5}, percent)).toEqual({
			min: 0,
			max: 100,
			step: 1,
			default: 50,
		})
	})

	it('says nothing of what was not said', () => {
		expect(displayedRange({}, percent)).toEqual({})
		expect(displayedRange({min: 0}, percent)).toEqual({min: 0})
	})

	it('turns around a range that is shown backwards', () => {
		const negated: NumberDisplay = {to: v => -v, from: v => -v}
		expect(displayedRange({min: 0, max: 1, step: 1}, negated)).toEqual({
			min: -1,
			max: -0,
			step: 1,
		})
	})

	it('goes by a function that is not a scale', () => {
		const squared: NumberDisplay = {to: v => v * v, from: Math.sqrt}
		expect(displayedRange({min: 2, max: 3}, squared)).toEqual({min: 4, max: 9})
	})
})

describe('decimalsOf', () => {
	it('counts the decimal places a number needs', () => {
		expect(decimalsOf(40)).toBe(0)
		expect(decimalsOf(1.5)).toBe(1)
		expect(decimalsOf(-0.125)).toBe(3)
		expect(decimalsOf(1e21)).toBe(0)
		expect(decimalsOf(1e-7)).toBe(7)
		expect(decimalsOf(1.5e-7)).toBe(8)
		expect(decimalsOf(Infinity)).toBe(0)
		expect(decimalsOf(NaN)).toBe(0)
	})

	it('keeps a value intact when used as the precision', () => {
		expect(toFixed(1.5, decimalsOf(1.5))).toBe('1.5')
	})
})

describe('precisionOf, toFixed, decimalsShown, roundTo', () => {
	it('gives the decimals at which a change of a step shows', () => {
		expect(precisionOf(0.01)).toBe(2)
		expect(precisionOf(0.5)).toBe(1)
		expect(precisionOf(5)).toBe(0)
		expect(precisionOf(0)).toBe(0)
	})

	it('removes the zeros at the end of the decimals', () => {
		expect(toFixed(1.5, 3)).toBe('1.5')
		expect(toFixed(2, 2)).toBe('2')
		expect(toFixed(0.125, 2)).toBe('0.13')
	})

	it('counts the decimals a text shows', () => {
		expect(decimalsShown('1.250')).toBe(3)
		expect(decimalsShown('12')).toBe(0)
	})

	it('rounds to a number of decimals', () => {
		expect(roundTo(62.113, 0)).toBe(62)
		expect(roundTo(0.15000000001, 2)).toBe(0.15)
	})
})

describe('valuePerPixel', () => {
	it('gives how much one pixel of the chart changes the value', () => {
		expect(valuePerPixel(linearChart([0, 100], [0, 200]), 50)).toBe(0.5)
	})
})

describe('fieldPrecision', () => {
	const base = {shown: '50', value: 50, precision: 4, perPixel: 0.5, gain: null, bounded: true}

	it('goes by the step alone when there is one', () => {
		expect(fieldPrecision({...base, step: 0.01, gain: 0.0001})).toBe(2)
	})

	it('shows what one pixel of the bar changes', () => {
		expect(fieldPrecision(base)).toBe(1)
	})

	it('shows more decimals during a drag with a small gain, past the precision prop', () => {
		expect(fieldPrecision({...base, gain: 0.001, precision: 2})).toBe(3)
	})

	it('lets an unbounded value speak for itself, up to the precision prop', () => {
		expect(fieldPrecision({...base, perPixel: null, bounded: false, value: 1.5, shown: '2'})).toBe(1)
		expect(fieldPrecision({...base, perPixel: null, bounded: false, value: 1.123456, shown: '1'})).toBe(4)
	})
})

describe('printNumber', () => {
	it('keeps every decimal during a drag, so that the text does not jitter', () => {
		expect(printNumber(1.5, 2, true)).toBe('1.50')
		expect(printNumber(1.5, 2, false)).toBe('1.5')
	})
})
