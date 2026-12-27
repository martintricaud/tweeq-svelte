/**
 * The rotary stage: the instrument that runs in series before Scrub during a press on a dial. It
 * receives the pointer on the screen and gives Scrub the pointer in the dial's polar frame, where x is
 * the pointer's unwrapped turn around the centre (`./dial`). It also reads which band around the centre
 * the pointer is in, so that the host can feed Scrub the step of that band. The dial's geometry comes
 * with the press, on its target; every other feed passes through unchanged.
 */
import {present} from 'olduvai'
import type {DisplacementFeed, DisplacementInput, Instrument, Pt} from 'olduvai'

import {inBand, polarAt, polarMoved, polarPoint} from './dial'
import type {Polar} from './dial'

/** A ring around the dial's centre, in pixels from it, and the step a drag snaps to while the pointer is in it. */
export interface RotaryBand {
	readonly inner: number
	readonly outer: number
	readonly step: number
}

/**
 * The geometry of a dial, taken at a press on it. `centre` is in client pixels. `offset` is the
 * direction of the value 0, in degrees. `bands` go outward from the centre; band 0 is the ring of
 * meters, with the dial's own step.
 */
export interface RotaryGeometry {
	readonly centre: Pt
	readonly offset: number
	readonly bands: readonly RotaryBand[]
}

type PressTarget = NonNullable<Extract<DisplacementInput, {kind: 'press'}>['target']>

/** A displacement input whose press may carry the geometry of the dial pressed. */
export type RotaryInput =
	| Exclude<DisplacementInput, {kind: 'press'}>
	| {readonly kind: 'press'; readonly target: (PressTarget & {readonly rotary?: RotaryGeometry}) | null}

/** What the rotary stage receives: a displacement feed, whose press may carry a dial's geometry. */
export type RotaryFeed =
	| Exclude<DisplacementFeed, {kind: 'feed'}>
	| {readonly kind: 'feed'; readonly input: RotaryInput; readonly to: string | null}

/**
 * The state of the rotary stage. `p` is the last point on the screen. `frame` holds the geometry of the
 * dial pressed and the pointer in its polar frame, from the press to the release; it is null outside a
 * press on a dial. `band` is the index of the band the pointer is in, or null when it is in none.
 */
export interface RotaryAttrs {
	readonly p: Pt
	readonly frame: {readonly geometry: RotaryGeometry; readonly polar: Polar} | null
	readonly band: number | null
}

/** The index of the first band of `bands` around `centre` that contains `p`, both ends included; null when none does. */
export const bandOf = (centre: Pt, bands: readonly RotaryBand[], p: Pt): number | null => {
	const radius = Math.hypot(p.x - centre.x, p.y - centre.y)
	const index = bands.findIndex(band => inBand(radius, [band.inner, band.outer]))
	return index === -1 ? null : index
}

/** Whether the pointer is in the ring of meters of the dial pressed. */
export const inRing = (attrs: RotaryAttrs): boolean => attrs.frame !== null && attrs.band === 0

/** The step of the band the pointer is in; Infinity outside a press on a dial or outside every band. */
export const stepOf = (attrs: RotaryAttrs): number =>
	attrs.frame === null || attrs.band === null ? Infinity : (attrs.frame.geometry.bands[attrs.band]?.step ?? Infinity)

const CLOSED: Pick<RotaryAttrs, 'frame' | 'band'> = {frame: null, band: null}

/** The move Scrub receives for the pointer in the polar frame. */
const polarMove = (polar: Polar, to: string | null): DisplacementFeed => ({
	kind: 'feed',
	input: {kind: 'move', p: polarPoint(polar)},
	to,
})

/**
 * The rotary stage. Outside a press on a dial, every feed passes through, and a move records its point.
 * A press whose target carries a dial's geometry opens the polar frame at the last point and gives two
 * feeds: a move to the pointer in the polar frame, so that Scrub's pointer is in that frame at the press,
 * then the press without the geometry. Within the frame, a move gives the move in the polar frame. A
 * release, an abort or a press on no dial closes the frame. Each step gives one feed or two, never none.
 */
export const rotary: Instrument<RotaryFeed, RotaryAttrs, readonly DisplacementFeed[]> = {
	initial: {p: {x: 0, y: 0}, ...CLOSED},
	transfer: (fed, attrs) => {
		if (fed.kind !== 'feed') return [fed.kind === 'abort' ? {...attrs, ...CLOSED} : attrs, present([fed])]
		const {input, to} = fed
		switch (input.kind) {
			case 'press': {
				const {target} = input
				if (target === null || target.rotary === undefined)
					return [{...attrs, ...CLOSED}, present([{kind: 'feed', input: {kind: 'press', target}, to}])]
				const {rotary: geometry, ...rest} = target
				const polar = polarAt(geometry.centre, attrs.p)
				const band = bandOf(geometry.centre, geometry.bands, attrs.p)
				const press: DisplacementFeed = {kind: 'feed', input: {kind: 'press', target: rest}, to}
				return [{...attrs, frame: {geometry, polar}, band}, present([polarMove(polar, null), press])]
			}
			case 'move': {
				const {frame} = attrs
				if (frame === null) return [{...attrs, p: input.p}, present([{kind: 'feed', input, to}])]
				const polar = polarMoved(frame.polar, input.p)
				const band = bandOf(frame.geometry.centre, frame.geometry.bands, input.p)
				return [{p: input.p, frame: {...frame, polar}, band}, present([polarMove(polar, to)])]
			}
			case 'release':
				return [{...attrs, ...CLOSED}, present([{kind: 'feed', input, to}])]
			default:
				return [attrs, present([{kind: 'feed', input, to}])]
		}
	},
}
