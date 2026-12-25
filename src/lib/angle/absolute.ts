/**
 * The absolute instrument of an angle: while it holds an angle, the angle points where the pointer is,
 * seen from the centre of the angle's dial, as in the absolute mode of Tweeq's InputRotary. It is a
 * held instrument: a press begins the hold and sets the angle, each move sets it again, and the
 * release ends the hold.
 *
 * The angle keeps its count of turns: at the press it goes the short way to the pointer's direction,
 * and afterwards it follows the pointer's turns around the centre, so that a pointer that goes once
 * around adds a turn. A target whose domain wraps brings that back within one turn itself.
 * The values are snapped to a multiple of the target's `snap` while the snap keys are down, or while
 * the pointer is within the snap band, a ring around the centre.
 */
import {ABSENT, present} from 'olduvai'
import type {Addressed, Endo, Grip, Instrument, Pt} from 'olduvai'

import {roundTo} from '../number/display'
import {snapTo} from '../number/domain'
import {angleAround, inBand, signedAngleBetween} from './dial'

/** The decimals an angle the instrument sets is rounded to, as in Tweeq's multi-select range for an angle. */
export const ABSOLUTE_PRECISION = 2

/**
 * What the absolute instrument receives. Points are in client pixels.
 * A `press` gives the name of the target, the centre of its dial, the pointer, the target's value,
 * the direction of the value 0 on the dial (`offset`), the multiple values snap to, and the snap band:
 * the smallest and the largest distance from the centre at which the values are snapped.
 * `snap` gives whether the snap keys are down. `abort` puts the target back at its value at the press
 * and ends the hold.
 */
export type AbsoluteInput =
	| {
			readonly kind: 'press'
			readonly to: string
			readonly centre: Pt
			readonly p: Pt
			readonly value: number
			readonly offset: number
			readonly snap: number
			readonly band: readonly [number, number]
	  }
	| {readonly kind: 'move'; readonly p: Pt}
	| {readonly kind: 'snap'; readonly on: boolean}
	| {readonly kind: 'release'}
	| {readonly kind: 'abort'}

/**
 * The angle held since the press. `start` is its value at the press. `direction` is the pointer's
 * direction at the last input, in the terms of the value. `local` is the value the pointer's turns
 * lead to, before snapping; `sent` is the value last sent.
 */
export interface AbsoluteHeld {
	readonly to: string
	readonly centre: Pt
	readonly offset: number
	readonly snap: number
	readonly band: readonly [number, number]
	readonly start: number
	readonly direction: number
	readonly local: number
	readonly sent: number
}

/** The state of the absolute instrument: the pointer, whether the snap keys are down, and the held angle. */
export interface AbsoluteAttrs {
	readonly p: Pt
	readonly keys: boolean
	readonly held: AbsoluteHeld | null
}

/** Whether the values are snapped now: the snap keys are down, or the pointer is within the snap band. */
export const snapping = (attrs: AbsoluteAttrs): boolean => {
	const {held} = attrs
	if (held === null) return false
	return attrs.keys || inBand(Math.hypot(attrs.p.x - held.centre.x, attrs.p.y - held.centre.y), held.band)
}

const valueOf = (attrs: AbsoluteAttrs, held: AbsoluteHeld): number =>
	snapping(attrs) ? snapTo(held.local, held.snap) : roundTo(held.local, ABSOLUTE_PRECISION)

/** The pointer's direction from the centre, in the terms of the value; the last one when the pointer is on the centre. */
const directionOf = (held: AbsoluteHeld, p: Pt): number =>
	p.x === held.centre.x && p.y === held.centre.y ? held.direction : angleAround(held.centre, p) - held.offset

type Grips = readonly Grip<Endo<number>>[]

const send = (to: string, ...grips: Grip<Endo<number>>[]) => present<Addressed<Grips>>({to, effect: grips})

/** The next state, and the value to send when it differs from the last one sent. */
const resent = (attrs: AbsoluteAttrs, held: AbsoluteHeld) => {
	const next = valueOf(attrs, held)
	const state: AbsoluteAttrs = {...attrs, held: {...held, sent: next}}
	return [state, next === held.sent ? ABSENT : send(held.to, {kind: 'apply', command: () => next})] as const
}

const INITIAL: AbsoluteAttrs = {p: {x: 0, y: 0}, keys: false, held: null}

export const absolute: Instrument<AbsoluteInput, AbsoluteAttrs, Addressed<Grips>> = {
	initial: INITIAL,
	transfer: (input, attrs) => {
		switch (input.kind) {
			case 'press': {
				const {to, centre, p, value, offset, snap, band} = input
				const direction = angleAround(centre, p) - offset
				const local = value + signedAngleBetween(direction, value)
				const held: AbsoluteHeld = {to, centre, offset, snap, band, start: value, direction, local, sent: value}
				const state: AbsoluteAttrs = {...attrs, p, held}
				const next = valueOf(state, held)
				return [
					{...state, held: {...held, sent: next}},
					send(to, {kind: 'begin'}, {kind: 'apply', command: () => next}),
				]
			}
			case 'move': {
				const {held} = attrs
				if (held === null) return [{...attrs, p: input.p}, ABSENT]
				const direction = directionOf(held, input.p)
				const local = held.local + signedAngleBetween(direction, held.direction)
				return resent({...attrs, p: input.p}, {...held, direction, local})
			}
			case 'snap': {
				const {held} = attrs
				const state = {...attrs, keys: input.on}
				return held === null ? [state, ABSENT] : resent(state, held)
			}
			case 'release': {
				const {held} = attrs
				return [{...attrs, held: null}, held === null ? ABSENT : send(held.to, {kind: 'end'})]
			}
			case 'abort': {
				const {held} = attrs
				if (held === null) return [attrs, ABSENT]
				const back = held.start
				return [{...attrs, held: null}, send(held.to, {kind: 'apply', command: () => back}, {kind: 'end'})]
			}
		}
	},
}
