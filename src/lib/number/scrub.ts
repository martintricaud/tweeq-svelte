/**
 * Scrub: the displacement instrument that changes a number while the user drags, as Tweeq's InputNumber
 * does. Horizontal movement moves the value through the target's chart. Vertical movement changes the
 * instrument's own gain: down slows it, up speeds it up, by 0.98 per pixel. A direction filter decides
 * how much of a movement is horizontal, so that a vertical stroke changes the gain without moving the value.
 * The value sent is rounded to the precision the drag shows; what is left over stays in the travel and
 * counts in the next move.
 * The keys that modulate the drag are not read here: the host feeds their gain through the gain input of
 * `displacementInstrument`.
 */
import {clampTo, identity} from 'olduvai'
import type {Chart, Displacement, Pt} from 'olduvai'

import {precisionOf, roundTo, valuePerPixel} from './display'

/** The smallest gain vertical movement reaches, as Tweeq's default precision of 4 decimals gives. */
export const MIN_GESTURE = 1e-4
/** The largest gain vertical movement reaches on a bounded target: one bar width covers the range. */
export const MAX_GESTURE_BOUNDED = 1
/** The largest gain vertical movement reaches on a target with an open end. */
export const MAX_GESTURE_OPEN = 1000
/** The factor by which one pixel of downward movement multiplies the gain. */
export const GESTURE_PER_PIXEL = 0.98

/**
 * The target held since the press. `start` is its value at the press. `travel` is the distance, in
 * pixels of the chart, that the drag has moved the value since the press, before rounding. `sent` is the
 * value the last endo led to from `start`.
 */
export interface ScrubHeld {
	readonly chart: Chart<number>
	readonly start: number
	readonly travel: number
	readonly sent: number
}

/**
 * The state of Scrub. `p` is the pointer. `gesture` is the gain set by vertical movement. `direction` is
 * the running average of the direction of movement, with both components positive and a length of 1.
 * `weight`, from 0 to 1, is how horizontal that direction is: the share of a movement that moves the value.
 */
export interface ScrubAttrs {
	readonly p: Pt
	readonly gesture: number
	readonly direction: Pt
	readonly weight: number
	readonly held: ScrubHeld | null
}

const smoothstep = (edge0: number, edge1: number, x: number): number => {
	const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
	return t * t * (3 - 2 * t)
}

const UNIT_X: Pt = {x: 1, y: 0}

/** The average direction after a movement `d`, as Tweeq computes it: 10% of the new direction, normalised. */
const averaged = (direction: Pt, d: Pt): Pt => {
	const x = direction.x + (Math.abs(d.x) - direction.x) * 0.1
	const y = direction.y + (Math.abs(d.y) - direction.y) * 0.1
	const length = Math.hypot(x, y)
	return length === 0 ? direction : {x: x / length, y: y / length}
}

const bounded = (chart: Chart<number>): boolean =>
	Number.isFinite(chart.bounds[0]) && Number.isFinite(chart.bounds[1])

/** The number of decimals the drag shows: what one pixel of the chart changes, or what the gain asks for. */
export const scrubPrecision = (held: ScrubHeld, gesture: number): number =>
	Math.max(precisionOf(valuePerPixel(held.chart, held.start)), precisionOf(gesture))

const INITIAL: ScrubAttrs = {p: {x: 0, y: 0}, gesture: 1, direction: UNIT_X, weight: 1, held: null}

export const scrub: Displacement<ScrubAttrs> = {
	name: 'scrub',
	label: 'Scrub',
	instrument: {
		attrs: INITIAL,
		transfer: (input, attrs) => {
			switch (input.kind) {
				case 'press': {
					const {target} = input
					const held = target && {chart: target.chart, start: target.value, travel: 0, sent: target.value}
					return [{...attrs, gesture: 1, direction: UNIT_X, weight: 1, held}, identity]
				}
				case 'release':
					return [{...attrs, gesture: 1, held: null}, identity]
				case 'modifier':
				case 'frame':
					return [attrs, identity]
				case 'move':
					break
			}
			const d = {x: input.p.x - attrs.p.x, y: input.p.y - attrs.p.y}
			const {held} = attrs
			if (held === null || (d.x === 0 && d.y === 0)) return [{...attrs, p: input.p}, identity]

			const direction = averaged(attrs.direction, d)
			const weight = smoothstep(0.4, 0.6, direction.x)
			const travel = held.travel + d.x * attrs.gesture * weight
			const digits = scrubPrecision(held, attrs.gesture)
			const exact = held.chart.fromPixel(held.chart.toPixel(held.start) + travel)
			const next = clampTo(held.chart, roundTo(exact, digits))

			const highest = bounded(held.chart) ? MAX_GESTURE_BOUNDED : MAX_GESTURE_OPEN
			const steered = attrs.gesture * GESTURE_PER_PIXEL ** d.y
			const gesture = Math.min(highest, Math.max(MIN_GESTURE, steered + (attrs.gesture - steered) * weight))

			const nextAttrs: ScrubAttrs = {p: input.p, gesture, direction, weight, held: {...held, travel, sent: next}}
			if (next === held.sent) return [nextAttrs, identity]
			const by = next - held.sent
			return [nextAttrs, (v: number) => roundTo(v + by, digits)]
		},
	},
	gain: attrs => attrs.gesture,
	pick: (_attrs, pointer) => pointer,
	mapPoints: (attrs, f) => ({...attrs, p: f(attrs.p)}),
}

/** One line of scale dots that the overlay draws while Scrub is held. */
export interface ScaleLine {
	/** The decimal place the line stands for, from 0 to 3: its dots are `10 ** precision` pixels apart. */
	readonly precision: number
	readonly opacity: number
	/** How far the dots are shifted along the line, in pixels. */
	readonly dashoffset: number
}

/**
 * The three lines of dots that show the gain of a drag, as Tweeq draws them: each stands for a decimal
 * place, and fades in or out as the gain moves through it. `along` is where the value is on the line,
 * in pixels.
 */
export const scaleLines = (gain: number, along: number): readonly ScaleLine[] =>
	[0, 1, 2].map(offset => {
		const raw = -Math.log(gain) / Math.log(10) + offset
		const precision = raw - 3 * Math.floor(raw / 3)
		return {precision, opacity: Math.pow(smoothstep(1, 2, precision), 0.5), dashoffset: -along}
	})
