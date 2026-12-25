import {
	createMachine,
	createRouter,
	displacementGrip,
	endoType,
	from,
	heldPerformer,
	lifecycleViolations,
	pickUp,
	scalarType,
} from 'olduvai'
import type {Endo, Grip, Pt} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {angleDomain} from '../number/domain'
import {absolute, snapping} from './absolute'
import type {AbsoluteAttrs, AbsoluteInput} from './absolute'

const centre: Pt = {x: 100, y: 100}

/** A press with the pointer in the direction `angle` from the centre, at `radius`, on a dial whose 0 points up. */
const pressAt = (value: number, angle: number, radius = 30, offset = -90): AbsoluteInput => ({
	kind: 'press',
	to: 'angle',
	centre,
	p: around(angle + offset, radius),
	value,
	offset,
	snap: 45,
	band: [96, 160],
})

const around = (angle: number, radius = 30): Pt => ({
	x: centre.x + radius * Math.cos((angle * Math.PI) / 180),
	y: centre.y + radius * Math.sin((angle * Math.PI) / 180),
})

/** A move to the direction `angle` of the value, on a dial whose 0 points up. */
const moveTo = (angle: number, radius = 30): AbsoluteInput => ({kind: 'move', p: around(angle - 90, radius)})

type Step = readonly [AbsoluteAttrs, readonly Grip<Endo<number>>[]]

/** The state and the grips of each input, fed to the transfer directly. */
const run = (...inputs: AbsoluteInput[]): readonly Step[] => {
	const steps: Step[] = []
	let attrs = absolute.initial
	for (const input of inputs) {
		const [next, effect] = absolute.transfer(input, attrs)
		attrs = next
		steps.push([next, effect.present ? effect.value.effect : []])
	}
	return steps
}

/** The value the grips of every step lead a target at `value` to. */
const applied = (steps: readonly Step[], value: number): number =>
	steps.flatMap(([, grips]) => grips).reduce((v, grip) => (grip.kind === 'apply' ? grip.command(v) : v), value)

describe("the absolute instrument's transfer", () => {
	it('begins the hold at the press and sets the angle to the pointer, the short way', () => {
		const steps = run(pressAt(10, 90))
		const [, grips] = steps[0] ?? []
		expect(grips?.map(grip => grip.kind)).toEqual(['begin', 'apply'])
		expect(applied(steps, 10)).toBe(90)
		// From 350, pointing at 10 goes forward by 20 and keeps the turn.
		expect(applied(run(pressAt(710, 10)), 710)).toBe(730)
	})

	it('follows the pointer around the centre and counts its turns', () => {
		const loop = [90, 180, 270, 0, 90].map(angle => moveTo(angle))
		const steps = run(pressAt(0, 0), ...loop)
		expect(applied(steps, 0)).toBe(450)
		expect(angleDomain(true).into(applied(steps, 0))).toBe(90)
	})

	it('snaps to a multiple of the snap within the snap band, and while the snap keys are down', () => {
		expect(applied(run(pressAt(0, 50, 120)), 0)).toBe(45)
		expect(applied(run(pressAt(0, 50)), 0)).toBe(50)
		const keyed = run(pressAt(0, 50), {kind: 'snap', on: true})
		expect(applied(keyed, 0)).toBe(45)
		expect(snapping(keyed.at(-1)?.[0] ?? absolute.initial)).toBe(true)
	})

	it('sends nothing for a move that leaves the value as it is', () => {
		const [, , last] = run(pressAt(0, 50, 120), moveTo(46, 120), moveTo(44, 120))
		expect(last?.[1]).toEqual([])
	})

	it('ends the hold at the release', () => {
		const steps = run(pressAt(0, 90), {kind: 'release'})
		expect(steps.at(-1)?.[1].map(grip => grip.kind)).toEqual(['end'])
		expect(steps.at(-1)?.[0].held).toBeNull()
	})

	it('puts the angle back at its value at the press on an abort, and ends the hold', () => {
		const steps = run(pressAt(10, 90), moveTo(200), {kind: 'abort'})
		expect(steps.at(-1)?.[1].map(grip => grip.kind)).toEqual(['apply', 'end'])
		expect(applied(steps, 10)).toBe(10)
		expect(run({kind: 'abort'})[0]?.[1]).toEqual([])
	})

	it('moves nothing before a press', () => {
		expect(run(moveTo(90), {kind: 'release'}).flatMap(([, grips]) => grips)).toEqual([])
	})

	it('meets the lifecycle requirement', () => {
		const inputs: readonly AbsoluteInput[] = [pressAt(0, 90), moveTo(180), {kind: 'release'}, {kind: 'abort'}]
		const engaged = (attrs: AbsoluteAttrs): boolean => attrs.held !== null
		expect(lifecycleViolations(absolute, {inputs, engaged, depth: 3})).toEqual({cannotEngage: [], cannotRelease: []})
	})
})

describe('the absolute instrument on a held target', () => {
	it('reaches a numeric target whose domain wraps, and the target keeps the angle within one turn', () => {
		const m = createMachine()
		const router = createRouter(m)
		const domain = angleDomain(true)
		let value = 300
		const target = heldPerformer(m, router, 'angle', endoType(scalarType), command => {
			value = domain.into(command(value))
		})
		const inputs = m.pushChannel<AbsoluteInput>('inputs')
		const hand = pickUp(m, 'absolute', absolute, displacementGrip, from(m, inputs), [target])
		expect(hand.bound).toEqual(['angle'])
		inputs.push(pressAt(300, 300))
		for (const angle of [330, 0, 30]) inputs.push(moveTo(angle))
		expect(value).toBe(30)
		expect(target.holder()).toBe('absolute')
		inputs.push({kind: 'abort'})
		expect(value).toBe(300)
		expect(target.holder()).toBeUndefined()
	})
})
