import {createMachine, createRouter, createSelection, from, lifecycleViolations, pickUp, selectionGrip} from 'olduvai'
import type {Rect} from 'olduvai'
import {describe, expect, it} from 'vitest'

import {between, bounding, movedTogether, placeOf, selecting} from './select'
import type {Pressed, SelectAttrs, SelectInput, Shown} from './select'

const box = (left: number, top: number, right: number, bottom: number): Rect => ({left, top, right, bottom})

/** Four fields in a row, 100 pixels wide with 10 between them; `b` also has a grab zone inside it. */
const row: Shown = [
	['a', box(0, 0, 100, 20)],
	['b', box(110, 0, 210, 20)],
	['b', box(150, 0, 170, 20)],
	['c', box(220, 0, 320, 20)],
	['d', box(330, 0, 430, 20)],
]

const nameOf = (element: string): string => `n:${element}`
const names = (...elements: string[]): ReadonlySet<string> => new Set(elements.map(nameOf))

const on = (element: string): Pressed => ({kind: 'element', element})
const press = (where: Pressed, chosen: ReadonlySet<string>, keys: {extend?: boolean; toggle?: boolean} = {}): SelectInput => ({
	kind: 'press',
	on: where,
	extend: keys.extend ?? false,
	toggle: keys.toggle ?? false,
	chosen,
	shown: row,
})

/** A selection that holds `initial`, with Select in hand. */
const bench = (...initial: string[]) => {
	const m = createMachine()
	const selection = createSelection(m, createRouter(m), 'selection', names(...initial))
	const inputs = m.pushChannel<SelectInput>('select inputs')
	const hand = pickUp(m, 'select', selecting('selection', nameOf), selectionGrip, from(m, inputs), [selection])
	const chosen = (): ReadonlySet<string> => selection.chosen()
	return {
		chosen,
		attrs: (): SelectAttrs => hand.attrs(),
		/** Presses with the selection as it is now. */
		press: (where: Pressed, keys: {extend?: boolean; toggle?: boolean} = {}) => inputs.push(press(where, chosen(), keys)),
		release: (click: boolean) => inputs.push({kind: 'release', click}),
		clear: () => inputs.push({kind: 'clear', chosen: chosen()}),
		forget: (element: string) => inputs.push({kind: 'forget', element}),
	}
}

describe('bounding and placeOf', () => {
	it('give the rectangle that holds every rectangle, and nothing for none', () => {
		expect(bounding([box(0, 0, 10, 10), box(5, -5, 20, 8)])).toEqual(box(0, -5, 20, 10))
		expect(bounding([])).toBeUndefined()
		expect(placeOf(row, 'b')).toEqual(box(110, 0, 210, 20))
		expect(placeOf(row, 'z')).toBeUndefined()
	})
})

describe('between', () => {
	it('gives the elements that meet the span of the two, from the first to the second', () => {
		expect(between(row, 'a', 'c')).toEqual(['a', 'b', 'c'])
		expect(between(row, 'd', 'b')).toEqual(['d', 'c', 'b'])
	})

	it('leaves out an element that only touches the span on its edge', () => {
		const touching: Shown = [...row, ['e', box(320, 0, 330, 20)]]
		expect(between(touching, 'a', 'c')).toEqual(['a', 'b', 'c'])
	})

	it('gives only the second when the first is not shown', () => {
		expect(between(row, 'z', 'c')).toEqual(['c'])
	})
})

describe('movedTogether', () => {
	it('moves every member by the change of the representative', () => {
		const starts = new Map([
			['a', 10],
			['b', 20],
		])
		expect(movedTogether(starts, 10, 15)).toEqual(
			new Map([
				['a', 15],
				['b', 25],
			])
		)
		expect(movedTogether(starts, 10, 10)).toEqual(starts)
	})
})

describe('Select', () => {
	it('drops the selection at a plain press on an unselected element, and selects it at a click', () => {
		const s = bench('a', 'c')
		s.press(on('b'))
		expect(s.chosen()).toEqual(names())
		s.release(true)
		expect(s.chosen()).toEqual(names('b'))
	})

	it('selects nothing after a drag on an unselected element', () => {
		const s = bench()
		s.press(on('b'))
		s.release(false)
		expect(s.chosen()).toEqual(names())
		expect(s.attrs().anchor).toBe('b')
	})

	it('adds with Shift every element from the one selected last to the pressed one', () => {
		const s = bench()
		s.press(on('a'))
		s.release(true)
		s.press(on('c'), {extend: true})
		expect(s.chosen()).toEqual(names('a', 'b', 'c'))
		s.press(on('d'), {extend: true})
		expect(s.chosen()).toEqual(names('a', 'b', 'c', 'd'))
		expect(s.attrs().anchor).toBe('d')
	})

	it('adds only the pressed element with Shift when nothing was selected', () => {
		const s = bench()
		s.press(on('c'), {extend: true})
		expect(s.chosen()).toEqual(names('c'))
	})

	it('toggles with Cmd or Ctrl', () => {
		const s = bench()
		s.press(on('a'))
		s.release(true)
		s.press(on('c'), {toggle: true})
		expect(s.chosen()).toEqual(names('a', 'c'))
		s.press(on('a'), {toggle: true})
		expect(s.chosen()).toEqual(names('c'))
	})

	it('keeps the selection at a press on one of several selected, and narrows to it at a click', () => {
		const s = bench('a', 'b', 'c')
		s.press(on('b'))
		expect(s.chosen()).toEqual(names('a', 'b', 'c'))
		s.release(true)
		expect(s.chosen()).toEqual(names('b'))
	})

	it('keeps the selection after a drag on one of several selected', () => {
		const s = bench('a', 'b', 'c')
		s.press(on('b'))
		s.release(false)
		expect(s.chosen()).toEqual(names('a', 'b', 'c'))
		expect(s.attrs().narrowing).toBeNull()
	})

	it('clears at a press on the background, unless a modifier is down', () => {
		const s = bench('a', 'b')
		s.press({kind: 'background'}, {extend: true})
		expect(s.chosen()).toEqual(names('a', 'b'))
		s.press({kind: 'background'}, {toggle: true})
		expect(s.chosen()).toEqual(names('a', 'b'))
		s.press({kind: 'background'})
		expect(s.chosen()).toEqual(new Set())
	})

	it('changes nothing at a press set aside', () => {
		const s = bench('a', 'b')
		s.press({kind: 'aside'})
		expect(s.chosen()).toEqual(names('a', 'b'))
	})

	it('clears at clear, and forgets an element that goes', () => {
		const s = bench('a', 'b', 'c')
		s.forget('b')
		expect(s.chosen()).toEqual(names('a', 'c'))
		s.clear()
		expect(s.chosen()).toEqual(new Set())
	})

	it('can always begin and always end a narrowing', () => {
		const chosen = names('a', 'b')
		const inputs: readonly SelectInput[] = [
			press(on('a'), chosen),
			press(on('c'), chosen),
			press({kind: 'background'}, chosen),
			{kind: 'release', click: true},
			{kind: 'release', click: false},
			{kind: 'clear', chosen},
		]
		const violations = lifecycleViolations(selecting('selection', nameOf), {
			inputs,
			engaged: attrs => attrs.narrowing !== null,
			depth: 3,
		})
		expect(violations).toEqual({cannotEngage: [], cannotRelease: []})
	})
})
