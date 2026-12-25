import {ABSENT} from 'olduvai'
import type {Endo} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {keyIncrement, step} from './step'
import type {StepAttrs, StepInput} from './step'

const press = (count: number, increment = {by: 0.5, stepped: true}, to: string | null = 'n'): StepInput => ({
	kind: 'press',
	to,
	count,
	increment,
	snap: 10,
})

/** The endo a press gives with these levels. */
const endoOf = (attrs: StepAttrs, input: StepInput): Endo<number> => {
	const [, effect] = step.transfer(input, attrs)
	if (!effect.present || effect.value.effect.kind !== 'once') throw new Error('no once grip')
	return effect.value.effect.command
}

describe('keyIncrement', () => {
	it('is the step, or 1, or 0.1 for a range no wider than 1', () => {
		expect(keyIncrement({step: 0.5})).toEqual({by: 0.5, stepped: true})
		expect(keyIncrement({min: 0, max: 100})).toEqual({by: 1, stepped: false})
		expect(keyIncrement({min: 0, max: 1})).toEqual({by: 0.1, stepped: false})
		expect(keyIncrement({})).toEqual({by: 1, stepped: false})
	})
})

describe('Step', () => {
	it('adds one step for ArrowUp and removes one for ArrowDown', () => {
		expect(endoOf(step.initial, press(1))(10)).toBe(10.5)
		expect(endoOf(step.initial, press(-1))(10)).toBe(9.5)
	})

	it('adds step times snap with Shift held', () => {
		const [shifted] = step.transfer({kind: 'level', key: 'faster', down: true}, step.initial)
		expect(endoOf(shifted, press(1))(10)).toBe(15)
	})

	it('never goes below one step for a stepped field, and divides by 10 with Alt otherwise', () => {
		const [slow] = step.transfer({kind: 'level', key: 'slower', down: true}, step.initial)
		expect(endoOf(slow, press(1))(10)).toBe(10.5)
		expect(endoOf(slow, press(1, {by: 1, stepped: false}))(10)).toBe(10.1)
	})

	it('releases a level', () => {
		const [down] = step.transfer({kind: 'level', key: 'faster', down: true}, step.initial)
		const [up] = step.transfer({kind: 'level', key: 'faster', down: false}, down)
		expect(up).toEqual(step.initial)
	})

	it('sends nothing when no number has the focus', () => {
		expect(step.transfer(press(1, undefined, null), step.initial)[1]).toEqual(ABSENT)
	})
})
