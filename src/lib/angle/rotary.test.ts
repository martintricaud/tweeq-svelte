import {ABSENT, lifecycleViolations, linearChart, present} from 'olduvai'
import type {DisplacementFeed, Occurrence, Pt} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {bandOf, inRing, rotary, stepOf} from './rotary'
import type {RotaryAttrs, RotaryFeed, RotaryGeometry} from './rotary'

const O = {x: 0, y: 0}
const chart = linearChart([0, 1], [0, 1])

/** The ring of meters from 96 to 160 at 45, then two bands of the same width at 15 and 5. */
const geometry: RotaryGeometry = {
	centre: O,
	offset: -90,
	bands: [
		{inner: 96, outer: 160, step: 45},
		{inner: 160, outer: 224, step: 15},
		{inner: 224, outer: 288, step: 5},
	],
}

const move = (p: Pt, to: string | null = 'dial'): RotaryFeed => ({kind: 'feed', input: {kind: 'move', p}, to})
const press = (withGeometry: boolean): RotaryFeed => ({
	kind: 'feed',
	input: {kind: 'press', target: withGeometry ? {chart, value: 60, snap: 45, rotary: geometry} : {chart, value: 60}},
	to: 'dial',
})
const release: RotaryFeed = {kind: 'feed', input: {kind: 'release'}, to: 'dial'}

/** The state and the effect after a sequence of feeds, from the stage's initial state. */
const run = (...feeds: RotaryFeed[]): readonly [RotaryAttrs, Occurrence<readonly DisplacementFeed[]>] =>
	feeds.reduce<readonly [RotaryAttrs, Occurrence<readonly DisplacementFeed[]>]>(
		([attrs], fed) => rotary.transfer(fed, attrs),
		[rotary.initial, ABSENT]
	)

describe('the rotary stage', () => {
	it('opens the polar frame at a press at radius 120 in band 0, and gives a polar move then the press without the geometry', () => {
		const [attrs, effect] = run(move({x: 0, y: 120}, null), press(true))
		expect(attrs.band).toBe(0)
		expect(inRing(attrs)).toBe(true)
		expect(stepOf(attrs)).toBe(45)
		expect(effect).toEqual(
			present([
				{kind: 'feed', input: {kind: 'move', p: {x: 90, y: 0}}, to: null},
				{kind: 'feed', input: {kind: 'press', target: {chart, value: 60, snap: 45}}, to: 'dial'},
			])
		)
	})

	it('gives band 1 and its step 15 after a move to radius 190, with the move in the polar frame', () => {
		const [attrs, effect] = run(move({x: 0, y: 120}, null), press(true), move({x: 190, y: 0}))
		expect(attrs.band).toBe(1)
		expect(inRing(attrs)).toBe(false)
		expect(stepOf(attrs)).toBe(15)
		expect(effect).toEqual(present([{kind: 'feed', input: {kind: 'move', p: {x: 0, y: 0}}, to: 'dial'}]))
	})

	it('gives no band and the step Infinity after a move outside every band', () => {
		const [attrs] = run(move({x: 0, y: 120}, null), press(true), move({x: 300, y: 0}))
		expect(attrs.band).toBeNull()
		expect(stepOf(attrs)).toBe(Infinity)
		const [inside] = run(move({x: 0, y: 120}, null), press(true), move({x: 50, y: 0}))
		expect(inside.band).toBeNull()
	})

	it('unwraps the angle across 360 as the pointer loops around the centre', () => {
		const loop = [
			{x: 0, y: 120},
			{x: -120, y: 0},
			{x: 0, y: -120},
			{x: 120, y: 0},
			{x: 0, y: 120},
		].map(p => move(p))
		const [attrs, effect] = run(move({x: 120, y: 0}, null), press(true), ...loop)
		expect(attrs.frame?.polar.angle).toBe(450)
		expect(effect).toEqual(present([{kind: 'feed', input: {kind: 'move', p: {x: 450, y: 0}}, to: 'dial'}]))
	})

	it('passes a press without geometry, a move before it, and a gain through, each as a list of one', () => {
		const before = move({x: 5, y: 7})
		const [moved, movedEffect] = run(before)
		expect(moved.p).toEqual({x: 5, y: 7})
		expect(movedEffect).toEqual(present([before]))
		const [pressed, pressedEffect] = rotary.transfer(press(false), moved)
		expect(pressed.frame).toBeNull()
		expect(pressedEffect).toEqual(present([press(false)]))
		const gain: RotaryFeed = {kind: 'gain', value: 0.1}
		expect(rotary.transfer(gain, pressed)).toEqual([pressed, present([gain])])
	})

	it('closes the frame at a release and at an abort, and passes them through', () => {
		const [released, effect] = run(move({x: 0, y: 120}, null), press(true), release)
		expect(released.frame).toBeNull()
		expect(released.band).toBeNull()
		expect(stepOf(released)).toBe(Infinity)
		expect(effect).toEqual(present([release]))
		const [aborted] = run(move({x: 0, y: 120}, null), press(true), {kind: 'abort'})
		expect(aborted.frame).toBeNull()
	})

	it('can always open and always close its frame on sample feeds', () => {
		const feeds = [move({x: 0, y: 120}), move({x: 0, y: 190}), move({x: 0, y: 400}), press(true), press(false), release]
		expect(
			lifecycleViolations(rotary, {
				inputs: feeds,
				engaged: attrs => attrs.frame !== null,
				depth: 4,
				key: attrs => `${attrs.frame === null}/${attrs.band}/${attrs.p.x},${attrs.p.y}`,
			})
		).toEqual({cannotEngage: [], cannotRelease: []})
	})
})

describe('bandOf', () => {
	it('gives the first band that contains the point, both ends included, and null outside every band', () => {
		expect(bandOf(O, geometry.bands, {x: 96, y: 0})).toBe(0)
		expect(bandOf(O, geometry.bands, {x: 160, y: 0})).toBe(0)
		expect(bandOf(O, geometry.bands, {x: 0, y: 250})).toBe(2)
		expect(bandOf(O, geometry.bands, {x: 0, y: 289})).toBeNull()
	})
})
