/**
 * Jump: the instrument that sets a number to the value under the press, as Tweeq's InputNumber does in
 * its absolute mode. It acts only when the field shows its bar and its text is not being edited.
 * It remembers the value it replaced, so that the host can take the jump back: when the press turns out
 * to be a click, and when the drag that follows is aborted.
 */
import {ABSENT, clampTo, present} from 'olduvai'
import type {Addressed, Chart, Endo, Grip, Instrument} from 'olduvai'

import {precisionOf, roundTo, valuePerPixel} from './display'

/**
 * What Jump receives. A `press` gives the target's name, its chart in client pixels, the pressed `x`
 * in client pixels, the target's value, whether the target shows a bar that holds its value, and
 * whether its text has the focus.
 * `undo` puts back the value the last jump replaced. `forget` makes the last jump final.
 */
export type JumpInput =
	| {
			readonly kind: 'press'
			readonly to: string
			readonly chart: Chart<number>
			readonly x: number
			readonly value: number
			readonly bar: boolean
			readonly focused: boolean
	  }
	| {readonly kind: 'undo'}
	| {readonly kind: 'forget'}

/** The last jump that can still be taken back: its target and the value it replaced. */
export interface JumpAttrs {
	readonly last: {readonly to: string; readonly before: number} | null
}

const once = (to: string, command: Endo<number>) => present({to, effect: {kind: 'once' as const, command}})

/** The value under the pixel `x`, rounded to what one pixel changes. */
export const valueAt = (chart: Chart<number>, x: number): number => {
	const exact = chart.fromPixel(x)
	return clampTo(chart, roundTo(exact, precisionOf(valuePerPixel(chart, exact))))
}

export const jump: Instrument<JumpInput, JumpAttrs, Addressed<Grip<Endo<number>>>> = {
	initial: {last: null},
	transfer: (input, attrs) => {
		switch (input.kind) {
			case 'press': {
				if (!input.bar || input.focused) return [{last: null}, ABSENT]
				const at = valueAt(input.chart, input.x)
				return [{last: {to: input.to, before: input.value}}, once(input.to, () => at)]
			}
			case 'undo': {
				const {last} = attrs
				if (last === null) return [attrs, ABSENT]
				return [{last: null}, once(last.to, () => last.before)]
			}
			case 'forget':
				return [{last: null}, ABSENT]
		}
	},
}
