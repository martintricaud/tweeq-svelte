import {describe, expect, it} from 'vitest'

import {
	angleAround,
	arcPath,
	circlePath,
	inBand,
	inRing,
	keptWithin,
	metersPath,
	pointAt,
	polarAt,
	polarMoved,
	polarPoint,
	radialLine,
	signedAngleBetween,
	sweepAround,
	turnChart,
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

describe('sweepAround', () => {
	it('gives the turn around the centre, clockwise on the screen as positive', () => {
		expect(sweepAround(O, {x: 1, y: 0}, {x: 0, y: 1})).toBeCloseTo(90)
		expect(sweepAround(O, {x: 0, y: 1}, {x: 1, y: 0})).toBeCloseTo(-90)
	})

	it('turns the short way across the direction of -180 and 180', () => {
		expect(sweepAround(O, {x: -1, y: 0.01}, {x: -1, y: -0.01})).toBeCloseTo(1.146, 3)
	})

	it('gives 0 when either point is on the centre', () => {
		expect(sweepAround(O, O, {x: 1, y: 0})).toBe(0)
		expect(sweepAround(O, {x: 1, y: 0}, O)).toBe(0)
	})

	it('matches Tweeq for a press 8 px below the centre and a move 5 px right', () => {
		expect(sweepAround(O, {x: 0, y: 8}, {x: 5, y: 8})).toBeCloseTo(-32.005, 3)
	})
})

describe('the polar frame', () => {
	/** The pointer moved through `points` in order, from the first. */
	const through = (points: readonly {x: number; y: number}[]) =>
		points.slice(1).reduce(polarMoved, polarAt(O, points[0] ?? O))

	it('starts at the direction of the pointer', () => {
		expect(polarAt(O, {x: 0, y: 1}).angle).toBe(90)
	})

	it('accumulates a full clockwise loop as 360, past the seam at 180', () => {
		const loop = Array.from({length: 13}, (_, i) => pointAt(O, 90 + i * 30, 10))
		expect(through(loop).angle).toBeCloseTo(90 + 360)
	})

	it('accumulates an anticlockwise loop as -360', () => {
		const loop = Array.from({length: 13}, (_, i) => pointAt(O, -i * 30, 10))
		expect(through(loop).angle).toBeCloseTo(-360)
	})

	it('keeps the last point off the centre while the pointer is on it', () => {
		const polar = through([{x: 1, y: 0}, O, {x: 0, y: 1}])
		expect(polar.angle).toBeCloseTo(90)
		expect(polar.p).toEqual({x: 0, y: 1})
	})

	it('gives Scrub the unwrapped angle as x and a constant y', () => {
		const polar = through([{x: 0, y: 10}, {x: -10, y: 0}, {x: 0, y: -10}])
		expect(polarPoint(polar)).toEqual({x: 270, y: 0})
	})

	it('charts one degree of turn as one degree of value, within the given bounds', () => {
		const chart = turnChart([-Infinity, Infinity])
		expect(chart.fromPixel(chart.toPixel(30) + 45)).toBe(75)
		expect(chart.bounds).toEqual([-Infinity, Infinity])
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

	it('measures the ring from its centre', () => {
		expect(inRing({x: 10, y: 10}, {x: 10, y: 110}, [96, 160])).toBe(true)
		expect(inRing({x: 10, y: 10}, {x: 10, y: 50}, [96, 160])).toBe(false)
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
