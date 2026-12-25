/**
 * Step: the instrument that adds or removes one increment to the number whose text has the focus, for
 * the arrow keys, as Tweeq's InputNumber does. The Alt and Shift levels reach it as inputs: Alt divides
 * the increment by 10 and Shift multiplies it by the target's `snap`.
 */
import {ABSENT, present} from 'olduvai'
import type {Addressed, Endo, Grip, Instrument} from 'olduvai'

import {settled} from './display'
import {validBounds} from './domain'
import type {NumberRange} from './domain'

/** What one press adds. With `stepped`, the modifiers never make it smaller than `by`. */
export interface KeyIncrement {
	readonly by: number
	readonly stepped: boolean
}

/** The increment of a field: its step, or 1, or 0.1 when the whole range is no wider than 1. */
export function keyIncrement(range: NumberRange): KeyIncrement {
	if (range.step !== undefined && range.step > 0) return {by: range.step, stepped: true}
	const [low, high] = validBounds(range)
	return {by: high - low <= 1 ? 0.1 : 1, stepped: false}
}

/**
 * What Step receives. A `level` says whether the key that slows (Alt) or the one that speeds up (Shift)
 * is down. A `press` asks for `count` increments, negative for down, on the target `to`, which is null
 * when no number has the focus.
 */
export type StepInput =
	| {readonly kind: 'level'; readonly key: 'slower' | 'faster'; readonly down: boolean}
	| {
			readonly kind: 'press'
			readonly to: string | null
			readonly count: number
			readonly increment: KeyIncrement
			readonly snap: number
	  }

export interface StepAttrs {
	readonly slower: boolean
	readonly faster: boolean
}

/** The factor the levels give: 0.1 with Alt, `snap` with Shift, as Tweeq's key speed. */
export const keyFactor = (attrs: StepAttrs, snap: number): number =>
	(attrs.slower ? 0.1 : 1) * (attrs.faster ? snap : 1)

/** How much one press adds with these levels. */
export const stepSize = (attrs: StepAttrs, increment: KeyIncrement, snap: number): number => {
	const factor = keyFactor(attrs, snap)
	return increment.by * (increment.stepped ? Math.max(1, factor) : factor)
}

export const step: Instrument<StepInput, StepAttrs, Addressed<Grip<Endo<number>>>> = {
	initial: {slower: false, faster: false},
	transfer: (input, attrs) => {
		if (input.kind === 'level') return [{...attrs, [input.key]: input.down}, ABSENT]
		if (input.to === null || input.count === 0) return [attrs, ABSENT]
		const by = input.count * stepSize(attrs, input.increment, input.snap)
		return [attrs, present({to: input.to, effect: {kind: 'once', command: (v: number) => settled(v + by)}})]
	},
}
