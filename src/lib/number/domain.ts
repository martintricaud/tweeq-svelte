/**
 * The olduvai domain of an InputNumber: the set its value belongs to, from Tweeq's props, and the chart
 * a drag moves through. The chart is in client pixels, so that a pressed position converts to a value.
 */
import {cyclicReals, DOMAIN_TRACK, turns} from 'olduvai'
import type {Chart, Domain} from 'olduvai'

import {settled} from './display'

/** The props of an InputNumber that say which numbers it takes. */
export interface NumberRange {
	readonly min?: number
	readonly max?: number
	/** Whether a value below `min` is brought back to `min`. True when absent. */
	readonly clampMin?: boolean
	/** Whether a value above `max` is brought back to `max`. True when absent. */
	readonly clampMax?: boolean
	/** The values are the multiples of `step`, when it is given and positive. */
	readonly step?: number
}

/** The place of the bar on the screen, in client pixels. */
export interface BarPlace {
	readonly left: number
	readonly width: number
}

/** Without a bar, the pixels of drag that add one `step`, as in Tweeq. */
export const PX_PER_STEP = 20

/** Whether the field shows a bar: Tweeq shows one when both bounds are given and the field has a width. */
export function showsBar(range: NumberRange, bar: number | boolean, width: number): boolean {
	return bar !== false && range.min !== undefined && range.max !== undefined && range.max > range.min && width > 0
}

/** The smallest and the largest value the field takes; a side that is not clamped has no end. */
export function validBounds(range: NumberRange): readonly [number, number] {
	const low = range.clampMin !== false && range.min !== undefined ? range.min : -Infinity
	const high = range.clampMax !== false && range.max !== undefined ? range.max : Infinity
	return [low, high]
}

const stepOf = (range: NumberRange): number | undefined =>
	range.step !== undefined && range.step > 0 ? range.step : undefined

/**
 * The domain of a field. With `bar`, the bar's width covers the range from `min` to `max`, and pixel
 * `bar.left` is `min`. Without it, one pixel adds `step / PX_PER_STEP`, or 1 when there is no step.
 * `into` clamps the sides that are clamped and rounds to the nearest multiple of `step`.
 */
export function numberDomain(range: NumberRange, bar: BarPlace | null): Domain {
	const bounds = validBounds(range)
	const [low, high] = bounds
	const step = stepOf(range)
	const {min, max} = range
	const chart: Chart<number> =
		bar !== null && min !== undefined && max !== undefined && max > min
			? {
					toPixel: v => bar.left + ((v - min) / (max - min)) * bar.width,
					fromPixel: px => min + ((px - bar.left) / bar.width) * (max - min),
					bounds,
				}
			: {
					toPixel: v => v / (step === undefined ? 1 : step / PX_PER_STEP),
					fromPixel: px => px * (step === undefined ? 1 : step / PX_PER_STEP),
					bounds,
				}
	return {
		name: `numbers from ${low} to ${high}${step === undefined ? '' : `, by ${step}`}`,
		into: v => {
			const stepped = step === undefined ? v : settled(Math.round(v / step) * step)
			return Math.min(high, Math.max(low, stepped))
		},
		chart,
	}
}

/** `value` rounded to the nearest multiple of `snap`; a `snap` that is not positive leaves it alone. */
export const snapTo = (value: number, snap: number): number =>
	snap > 0 ? settled(Math.round(value / snap) * snap) : value

/**
 * The domain of an angle in degrees. With `wraps`, the angle stays within one turn, from 0 up to 360
 * excluded, and a drag past 360 continues from 0; without it, the angle keeps its count of turns.
 * `track` pixels of drag make one turn.
 */
export const angleDomain = (wraps: boolean, track = DOMAIN_TRACK): Domain =>
	wraps ? cyclicReals(360, track) : turns(360, track)
