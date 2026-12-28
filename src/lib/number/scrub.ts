/**
 * Scrub: the displacement instrument that changes a number while the user drags, as Tweeq's InputNumber
 * does. Horizontal movement moves the value through the target's chart. Vertical movement changes the
 * instrument's own gain: down slows it, up speeds it up, by 0.98 per pixel. A direction filter decides
 * how much of a movement is horizontal, so that a vertical stroke changes the gain without moving the value.
 * The value sent is rounded to the precision the drag shows; what is left over stays in the travel and
 * counts in the next move. Each endo adds the change from the value last sent: during a hold, the target
 * holds the value unwrapped and unrounded, so the change is not lost.
 * While snapping is on and the target offered a multiple at the press, the value sent is the nearest
 * multiple of the step in force: the smaller of that multiple and the last step fed. The travel stays
 * unsnapped, so turning snapping off gives the unsnapped value back.
 * The keys that modulate the drag are not read here: the host feeds the gain through the gain input of
 * `displacementInstrument`, the snapping through the level input named `snap`, and the step through the
 * quantity input named `grid`, from a router state port.
 */
import {clampTo, identity} from 'olduvai'
import type {Chart, Displacement, Pt} from 'olduvai'

import {precisionOf, roundTo, valuePerPixel} from './display'
import {snapTo} from './domain'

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
 * pixels of the chart, that the drag has moved the value since the press, before rounding and snapping.
 * `sent` is the value the last endo led to from `start`. `grid` is the multiple the target offered at the
 * press for snapping, or null if it offered none.
 */
export interface ScrubHeld {
	readonly chart: Chart<number>
	readonly start: number
	readonly travel: number
	readonly sent: number
	readonly grid: number | null
}

/**
 * The state of Scrub. `p` is the pointer. `gesture` is the gain set by vertical movement. `direction` is
 * the running average of the direction of movement, with both components positive and a length of 1.
 * `weight`, from 0 to 1, is how horizontal that direction is: the share of a movement that moves the value.
 * `snap` is whether the values sent are snapped to the held target's grid. It is the state of the level
 * named `snap`, so a press and a release leave it as it is. `fine` is the last value of the quantity named
 * `grid`, Infinity until one arrives; a press and a release leave it as it is too.
 */
export interface ScrubAttrs {
	readonly p: Pt
	readonly gesture: number
	readonly direction: Pt
	readonly weight: number
	readonly snap: boolean
	readonly fine: number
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

/**
 * The step the values sent are snapped to: while snapping is on, the smaller of the held target's multiple
 * and the step fed. It is null when snapping is off or the target offered no multiple at the press.
 */
const gridOf = (held: ScrubHeld, attrs: ScrubAttrs): number | null =>
	attrs.snap && held.grid !== null ? Math.min(held.grid, attrs.fine) : null

/** The step in force now, for the overlay: null when Scrub holds nothing, does not snap, or has no step. */
export const scrubStep = (attrs: ScrubAttrs): number | null =>
	attrs.held === null ? null : gridOf(attrs.held, attrs)

/**
 * The number of decimals of the values sent: the drag's precision, and while snapping, enough decimals
 * to write a multiple of the grid.
 */
const sentPrecision = (held: ScrubHeld, gesture: number, grid: number | null): number =>
	Math.max(scrubPrecision(held, gesture), grid === null ? 0 : precisionOf(grid))

/** The value that `travel` leads to from the press: rounded to `digits`, snapped to `grid`, and clamped. */
const valueAt = (held: ScrubHeld, travel: number, digits: number, grid: number | null): number => {
	const exact = held.chart.fromPixel(held.chart.toPixel(held.start) + travel)
	const rounded = roundTo(exact, digits)
	return clampTo(held.chart, grid === null ? rounded : snapTo(rounded, grid))
}

/**
 * The endo that moves the target from the value last sent to `next`, by adding the difference. The
 * target's value during a hold is unwrapped and unrounded, so the addition loses nothing; the owner
 * projects what it stores at the write.
 */
const moveTo = (held: ScrubHeld, next: number, digits: number) => {
	const by = next - held.sent
	return (v: number) => roundTo(v + by, digits)
}

/** Snaps the held target again from its unsnapped travel, after a change of `attrs.snap` or `attrs.fine`. */
const resnap = (attrs: ScrubAttrs): readonly [ScrubAttrs, (v: number) => number] => {
	const {held} = attrs
	if (held === null) return [attrs, identity]
	const grid = gridOf(held, attrs)
	const digits = sentPrecision(held, attrs.gesture, grid)
	const next = valueAt(held, held.travel, digits, grid)
	if (next === held.sent) return [attrs, identity]
	return [{...attrs, held: {...held, sent: next}}, moveTo(held, next, digits)]
}

const INITIAL: ScrubAttrs = {
	p: {x: 0, y: 0},
	gesture: 1,
	direction: UNIT_X,
	weight: 1,
	snap: false,
	fine: Infinity,
	held: null,
}

export const scrub: Displacement<ScrubAttrs> = {
	name: 'scrub',
	label: 'Scrub',
	instrument: {
		attrs: INITIAL,
		transfer: (input, attrs) => {
			switch (input.kind) {
				case 'press': {
					const {target} = input
					const held = target && {
						chart: target.chart,
						start: target.value,
						travel: 0,
						sent: target.value,
						grid: target.snap ?? null,
					}
					return [{...attrs, gesture: 1, direction: UNIT_X, weight: 1, held}, identity]
				}
				case 'release':
					return [{...attrs, gesture: 1, held: null}, identity]
				case 'level':
					return input.name === 'snap' ? resnap({...attrs, snap: input.on}) : [attrs, identity]
				case 'quantity': {
					if (input.name !== 'grid') return [attrs, identity]
					const nextAttrs: ScrubAttrs = {...attrs, fine: input.value}
					// Outside a hold, or while not snapping, a new step changes no value.
					const snapping = attrs.held !== null && gridOf(attrs.held, attrs) !== null
					return snapping ? resnap(nextAttrs) : [nextAttrs, identity]
				}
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
			const grid = gridOf(held, attrs)
			const digits = sentPrecision(held, attrs.gesture, grid)
			const next = valueAt(held, travel, digits, grid)

			const highest = bounded(held.chart) ? MAX_GESTURE_BOUNDED : MAX_GESTURE_OPEN
			const steered = attrs.gesture * GESTURE_PER_PIXEL ** d.y
			const gesture = Math.min(highest, Math.max(MIN_GESTURE, steered + (attrs.gesture - steered) * weight))

			const nextAttrs: ScrubAttrs = {
				...attrs,
				p: input.p,
				gesture,
				direction,
				weight,
				held: {...held, travel, sent: next},
			}
			if (next === held.sent) return [nextAttrs, identity]
			return [nextAttrs, moveTo(held, next, digits)]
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
