import {describe, expect, it} from 'vitest'

import {
	angleAround,
	arcPath,
	circlePath,
	inBand,
	keptWithin,
	metersPath,
	pointAt,
	radialLine,
	signedAngleBetween,
	turnLabel,
	turnTrace,
	unsignedMod,
} from './dial'

const O = {x: 0, y: 0}

/** The numbers in a path, rounded to 3 decimals, so that a path can be compared without float noise. */
const numbers = (path: string): number[] =>
	(path.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(n => Math.round(Number(n) * 1000) / 1000 + 0)

describe('unsignedMod and signedAngleBetween', () => {
	it('brings a value within one period', () => {
		expect(unsignedMod(370, 360)).toBe(10)
		expect(unsignedMod(-10, 360)).toBe(350)
		expect(unsignedMod(-1e-17, 360)).toBe(0)
	})

	it('gives the short way from one angle to another', () => {
		expect(signedAngleBetween(10, 350)).toBe(20)
		expect(signedAngleBetween(350, 10)).toBe(-20)
		expect(signedAngleBetween(90, -270)).toBe(0)
		expect(signedAngleBetween(180, 0)).toBe(-180)
	})
})

describe('angleAround and pointAt', () => {
	it('measures clockwise on the screen from the positive x axis', () => {
		expect(angleAround(O, {x: 1, y: 0})).toBe(0)
		expect(angleAround(O, {x: 0, y: 1})).toBe(90)
		expect(angleAround(O, {x: 0, y: -1})).toBe(-90)
	})

	it('puts the point at the radius in the direction', () => {
		const p = pointAt({x: 10, y: 10}, 90, 5)
		expect(p.x).toBeCloseTo(10)
		expect(p.y).toBeCloseTo(15)
	})
})

describe('the paths', () => {
	it('draws a radial line from the inner to the outer radius', () => {
		expect(numbers(radialLine(O, 0, 2, 5))).toEqual([2, 0, 5, 0])
	})

	it('draws an arc clockwise when the end is larger, with the large-arc flag past a half turn', () => {
		expect(numbers(arcPath(O, 10, 0, 90))).toEqual([10, 0, 10, 10, 0, 0, 1, 0, 10])
		expect(numbers(arcPath(O, 10, 0, -270))).toEqual([10, 0, 10, 10, 0, 1, 0, 0, 10])
		expect(arcPath(O, 10, 30, 30)).not.toContain('A')
	})

	it('draws a circle as two half turns that close on the start', () => {
		const path = numbers(circlePath(O, 10))
		expect(path.slice(0, 2)).toEqual([10, 0])
		expect(path.slice(-2)).toEqual([10, 0])
	})

	it('traces a turn of less than one turn as one arc', () => {
		expect(turnTrace(O, 0, 90, 10, 2)).toBe(arcPath(O, 10, 0, 90))
	})

	it('traces each whole turn as a circle, one step further out, then the rest on the next circle', () => {
		const trace = turnTrace(O, 0, 370, 10, 2)
		expect(trace).toBe(`${circlePath(O, 10)} ${arcPath(O, 12, 0, 10)}`)
	})

	it('traces an anticlockwise turn inward, from the start within one turn', () => {
		const trace = turnTrace(O, 370, -20, 10, 2)
		expect(trace).toBe(`${circlePath(O, 10)} ${arcPath(O, 8, 10, -20)}`)
	})

	it('draws a meter at each multiple of the snap within one turn', () => {
		expect(metersPath(O, 45, 1, 2, 0).match(/M/g)).toHaveLength(8)
		expect(metersPath(O, 0, 1, 2, 0)).toBe('')
		expect(numbers(metersPath(O, 180, 1, 2, -90))).toEqual([0, -1, 0, -2, 0, 1, 0, 2])
	})
})

describe('turnLabel', () => {
	it('says the whole turns, then the rest with one decimal', () => {
		expect(turnLabel(45)).toBe('45.0°')
		expect(turnLabel(370)).toBe('1x 10.0°')
		expect(turnLabel(-370)).toBe('-1x -10.0°')
	})
})

describe('inBand and keptWithin', () => {
	it('includes both ends of the band', () => {
		expect(inBand(96, [96, 160])).toBe(true)
		expect(inBand(160, [96, 160])).toBe(true)
		expect(inBand(161, [96, 160])).toBe(false)
	})

	const rect = {left: 0, top: 0, right: 100, bottom: 100}

	it('leaves a point inside the rectangle where it is', () => {
		expect(keptWithin({x: 50, y: 50}, {x: 80, y: 20}, rect)).toEqual({x: 80, y: 20})
	})

	it('stops a point outside at the edge the segment from the origin crosses', () => {
		expect(keptWithin({x: 50, y: 50}, {x: 150, y: 50}, rect)).toEqual({x: 100, y: 50})
		expect(keptWithin({x: 50, y: 50}, {x: 50, y: -50}, rect)).toEqual({x: 50, y: 0})
	})
})
