import {ABSENT} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {numberDomain} from './domain'
import {jump, valueAt} from './jump'
import type {JumpInput} from './jump'

/** The chart of a bar from 0 to 100 that is 200 pixels wide, with its left edge at pixel 50. */
const {chart} = numberDomain({min: 0, max: 100}, {left: 50, width: 200})

const press = (overrides: Partial<Extract<JumpInput, {kind: 'press'}>> = {}): JumpInput => ({
	kind: 'press',
	to: 'n',
	chart,
	x: 110,
	value: 70,
	bar: true,
	focused: false,
	...overrides,
})

describe('valueAt', () => {
	it('gives the value under a pixel, rounded to what one pixel changes', () => {
		expect(valueAt(chart, 110)).toBe(30)
		expect(valueAt(chart, 111)).toBe(30.5)
	})
})

describe('Jump', () => {
	it('sets the value under the press with a once grip', () => {
		const [attrs, effect] = jump.transfer(press(), jump.initial)
		expect(effect.present).toBe(true)
		if (!effect.present) return
		expect(effect.value.to).toBe('n')
		expect(effect.value.effect.kind).toBe('once')
		if (effect.value.effect.kind !== 'once') return
		expect(effect.value.effect.command(70)).toBe(30)
		expect(attrs.last).toEqual({to: 'n', before: 70})
	})

	it('does nothing when the bar is hidden or the text has the focus', () => {
		expect(jump.transfer(press({bar: false}), jump.initial)[1]).toEqual(ABSENT)
		expect(jump.transfer(press({focused: true}), jump.initial)[1]).toEqual(ABSENT)
	})

	it('puts back the value it replaced on undo, once', () => {
		const [pressed] = jump.transfer(press(), jump.initial)
		const [undone, effect] = jump.transfer({kind: 'undo'}, pressed)
		expect(effect.present && effect.value.effect.kind === 'once' && effect.value.effect.command(30)).toBe(70)
		expect(jump.transfer({kind: 'undo'}, undone)[1]).toEqual(ABSENT)
	})

	it('has nothing to undo after forget', () => {
		const [pressed] = jump.transfer(press(), jump.initial)
		const [forgotten] = jump.transfer({kind: 'forget'}, pressed)
		expect(jump.transfer({kind: 'undo'}, forgotten)[1]).toEqual(ABSENT)
	})
})
