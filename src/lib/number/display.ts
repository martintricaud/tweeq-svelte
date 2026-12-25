/**
 * How a number is shown: as something other than what it is (a ratio as a percentage), and with how
 * many decimals. Ported from Tweeq's `InputNumber/display.ts` and the precision helpers of its `util.ts`.
 */
import type {Chart} from 'olduvai'

/**
 * How a number is shown, where that is not what it is: a ratio as a percentage, a linear gain as
 * decibels. Everything about a field goes by what it shows, as that is what is being dragged.
 */
export interface NumberDisplay {
	/** What to show for a value. */
	to(value: number): number
	/** The value for what is shown. It is expected to undo `to`. */
	from(shown: number): number
}

/** Past this many digits, a difference is only what floating point leaves behind. */
const DIGITS = 12

/** The value with the digits that floating point adds past the twelfth removed. */
export const settled = (value: number): number => Number(value.toPrecision(DIGITS))

/** Shown as `factor` times what it is, like 100 for a percentage. */
export const scaledBy = (factor: number): NumberDisplay => ({
	to: value => settled(value * factor),
	from: shown => settled(shown / factor),
})

export interface DisplayedRange {
	readonly min?: number
	readonly max?: number
	readonly step?: number
	readonly default?: number
}

/**
 * What is said in terms of values, in terms of what is shown. Being shown backwards turns a range
 * around, and a step is how far it goes from where it is, around 0 for want of anywhere else.
 */
export function displayedRange(
	{min, max, step, default: initial}: DisplayedRange,
	{to}: NumberDisplay
): DisplayedRange {
	const ends = [min, max].map(end => (end === undefined ? undefined : to(end)))
	const [low, high] = ends
	const backwards = low !== undefined && high !== undefined && low > high
	const [shownMin, shownMax] = backwards ? [high, low] : ends
	return {
		...(shownMin === undefined ? {} : {min: shownMin}),
		...(shownMax === undefined ? {} : {max: shownMax}),
		...(step === undefined ? {} : {step: Math.abs(to(step) - to(0))}),
		...(initial === undefined ? {} : {default: to(initial)}),
	}
}

/** The number of decimals at which a change of `step` shows: 2 for 0.01, 0 for 5. */
export function precisionOf(step: number): number {
	if (step === 0 || !Number.isFinite(step)) return 0
	return Math.max(0, Math.ceil(-Math.log10(Math.abs(step))))
}

/** The value with `precision` decimals, and the zeros at the end of its decimals removed. */
export function toFixed(value: number, precision: number): string {
	return value
		.toFixed(precision)
		.replace(/\.(.*?)[0]+$/, '.$1')
		.replace(/\.$/, '')
}

/** The number of decimals a text shows: 3 for "1.250", 0 for "12". */
export function decimalsShown(text: string): number {
	const floats = /\.[0-9]*$/.exec(text)
	return floats ? floats[0].length - 1 : 0
}

/** The number of decimals a number needs to be written exactly: 1 for 1.5, 7 for 1e-7. */
export function decimalsOf(value: number): number {
	if (!Number.isFinite(value)) return 0
	const [mantissa = '', exponent = '0'] = String(value).split('e')
	const fraction = mantissa.split('.')[1] ?? ''
	return Math.max(0, fraction.length - Number(exponent))
}

/** The value rounded to `precision` decimals. */
export const roundTo = (value: number, precision: number): number => Number(value.toFixed(precision))

/** How much a value changes for one pixel of drag through `chart`, measured at the pixel of `value`. */
export function valuePerPixel(chart: Chart<number>, value: number): number {
	const at = chart.toPixel(value)
	return Math.abs(chart.fromPixel(at + 1) - chart.fromPixel(at))
}

/** What the precision of a field is computed from. */
export interface PrecisionInputs {
	/** The text the field shows now. */
	readonly shown: string
	/** The value of the field. */
	readonly value: number
	readonly step?: number
	/** The most decimals the field shows while nothing else asks for more. */
	readonly precision: number
	/** How much the value changes per pixel of the bar, or null when no bar is shown. */
	readonly perPixel: number | null
	/** The gain of the drag in progress, or null when no drag is in progress. */
	readonly gain: number | null
	/** Whether the field has both a lower and an upper bound. */
	readonly bounded: boolean
}

/**
 * The number of decimals a field shows, by Tweeq's rules. A step decides alone. During a drag, the
 * precision is the largest of what is shown, what one pixel of the bar changes and what the gain makes
 * one pixel change. Otherwise it is the largest of what is shown and what one pixel of the bar changes,
 * up to `precision`; without bounds, a value that has just arrived also speaks for itself.
 */
export function fieldPrecision({shown, value, step, precision, perPixel, gain, bounded}: PrecisionInputs): number {
	if (step !== undefined && step > 0) return precisionOf(step)
	const slider = perPixel === null ? 0 : precisionOf(perPixel)
	if (gain !== null) return Math.max(decimalsShown(shown), slider, precisionOf(gain))
	const own = bounded ? 0 : decimalsOf(value)
	return Math.min(precision, Math.max(decimalsShown(shown), slider, own))
}

/** The text of a value: with exactly `precision` decimals during a drag, so that it does not jitter, and trimmed otherwise. */
export const printNumber = (value: number, precision: number, dragging: boolean): string =>
	dragging ? value.toFixed(precision) : toFixed(value, precision)
