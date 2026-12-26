/**
 * The geometry of an angle's dial, as Tweeq's InputRotary draws it: angles around a centre, the dial's
 * polar frame, in which a drag on the dial is given to Scrub, and the SVG paths of what the dial's
 * overlay shows. Angles are in degrees, measured clockwise on the screen from the direction of the
 * positive x axis, as CSS `rotate` measures them.
 */
import type {Chart, Pt, Rect} from 'olduvai'

/** The degrees in one turn. */
export const TURN = 360

/** `value` modulo `period`, from 0 up to `period` excluded. */
export const unsignedMod = (value: number, period: number): number => {
	const rest = value % period
	return rest < 0 ? (rest + period) % period : rest
}

/** The angle, from -180 up to 180 excluded, that turns `source` to `target` the short way. */
export const signedAngleBetween = (target: number, source: number): number =>
	unsignedMod(target - source + TURN / 2, TURN) - TURN / 2

/** The direction of `p` seen from `centre`. */
export const angleAround = (centre: Pt, p: Pt): number => (Math.atan2(p.y - centre.y, p.x - centre.x) * 180) / Math.PI

/**
 * The angle the pointer turns around `centre` when it moves from `from` to `to`, the short way, from
 * -180 up to 180 excluded. It is 0 when either point is on the centre, which has no direction.
 */
export const sweepAround = (centre: Pt, from: Pt, to: Pt): number => {
	const on = (p: Pt): boolean => p.x === centre.x && p.y === centre.y
	return on(from) || on(to) ? 0 : signedAngleBetween(angleAround(centre, to), angleAround(centre, from))
}

/**
 * The pointer in the polar frame of a dial. `angle` is the pointer's direction from `centre`, unwrapped:
 * it is the sum of the turns the pointer has made around the centre, so that it goes on past 180 and
 * past -180, and grows by 360 for each clockwise loop. `p` is the last point off the centre, in client
 * pixels: a pointer that crosses the centre turns, from there, the short way.
 */
export interface Polar {
	readonly centre: Pt
	readonly p: Pt
	readonly angle: number
}

/** The pointer at `p`, in the polar frame of the dial whose centre is `centre`. */
export const polarAt = (centre: Pt, p: Pt): Polar => ({centre, p, angle: angleAround(centre, p)})

/** The pointer after it moves to `p`: the angle grows by the turn from the last point to `p`. */
export const polarMoved = (polar: Polar, p: Pt): Polar =>
	p.x === polar.centre.x && p.y === polar.centre.y
		? polar
		: {...polar, p, angle: polar.angle + sweepAround(polar.centre, polar.p, p)}

/**
 * The point Scrub receives for the pointer: x is the unwrapped angle, in degrees, and y is 0, so that
 * the distance from the centre never changes Scrub's gain.
 */
export const polarPoint = (polar: Polar): Pt => ({x: polar.angle, y: 0})

/**
 * The chart of a drag on the dial, in the polar frame: one degree of the pointer's turn is one degree of
 * the value. `bounds` are the bounds of the angle's domain.
 */
export const turnChart = (bounds: Chart<number>['bounds']): Chart<number> => ({
	toPixel: v => v,
	fromPixel: px => px,
	bounds,
})

/** The point at `radius` from `centre` in the direction `angle`. */
export const pointAt = (centre: Pt, angle: number, radius: number): Pt => {
	const a = (angle * Math.PI) / 180
	return {x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a)}
}

const at = ({x, y}: Pt): string => `${x} ${y}`

/** The path of the segment in the direction `angle` from `inner` to `outer` from the centre. */
export const radialLine = (centre: Pt, angle: number, inner: number, outer: number): string =>
	`M ${at(pointAt(centre, angle, inner))} L ${at(pointAt(centre, angle, outer))}`

/**
 * The path of the arc of `radius` around `centre`, from the direction `from` to the direction `to`. It
 * goes clockwise when `to` is larger than `from`. `to - from` must be less than a turn either way.
 */
export const arcPath = (centre: Pt, radius: number, from: number, to: number): string => {
	const sweep = to - from
	const start = `M ${at(pointAt(centre, from, radius))}`
	if (sweep === 0) return start
	const large = Math.abs(sweep) > TURN / 2 ? 1 : 0
	const clockwise = sweep > 0 ? 1 : 0
	return `${start} A ${radius} ${radius} 0 ${large} ${clockwise} ${at(pointAt(centre, to, radius))}`
}

/** The path of the circle of `radius` around `centre`, as two half turns. */
export const circlePath = (centre: Pt, radius: number): string =>
	`${arcPath(centre, radius, 0, TURN / 2)} A ${radius} ${radius} 0 0 1 ${at(pointAt(centre, 0, radius))}`

/**
 * The trace of a turn from the direction `start` to the direction `end`, as Tweeq's relative mode draws
 * it: a circle for each whole turn, the first of `radius`, each next one `step` further out for a
 * clockwise turn and further in for an anticlockwise one, then the arc of what is left of a turn, on
 * the next circle out (or in). The arc ends at `end`, where the overlay draws its arrow.
 */
export const turnTrace = (centre: Pt, start: number, end: number, radius: number, step: number): string => {
	const change = end - start
	const whole = Math.trunc(change / TURN)
	const rest = change - whole * TURN
	const direction = Math.sign(change)
	const circles = Array.from({length: Math.abs(whole)}, (_, i) => circlePath(centre, radius + direction * i * step))
	const from = unsignedMod(start, TURN)
	return [...circles, arcPath(centre, radius + whole * step, from, from + rest)].join(' ')
}

/** The path of the snap meters: a segment from `inner` to `outer` at each multiple of `snap` in one turn, turned by `offset`. */
export const metersPath = (centre: Pt, snap: number, inner: number, outer: number, offset: number): string => {
	if (!(snap > 0)) return ''
	const count = Math.ceil(TURN / snap)
	return Array.from({length: count}, (_, i) => radialLine(centre, i * snap + offset, inner, outer)).join(' ')
}

/** What the dial's label says for `value`: the count of whole turns when there is one, then the rest, with one decimal. */
export const turnLabel = (value: number): string => {
	const revs = Math.trunc(value / TURN)
	const rot = value - revs * TURN
	return `${revs !== 0 ? `${revs}x ` : ''}${rot.toFixed(1)}°`
}

/** Whether `radius` lies within `band`, both ends included. */
export const inBand = (radius: number, band: readonly [number, number]): boolean =>
	band[0] <= radius && radius <= band[1]

/** Whether `p` lies within the ring around `centre` whose radii are `band`, both ends included. */
export const inRing = (centre: Pt, p: Pt, band: readonly [number, number]): boolean =>
	inBand(Math.hypot(p.x - centre.x, p.y - centre.y), band)

/** The point where the segment from `a` to `b` crosses the segment from `c` to `d`, if they cross. */
const crossing = (a: Pt, b: Pt, c: Pt, d: Pt): Pt | undefined => {
	const denominator = (d.y - c.y) * (b.x - a.x) - (d.x - c.x) * (b.y - a.y)
	if (denominator === 0) return undefined
	const t = ((d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x)) / denominator
	const u = ((b.x - a.x) * (a.y - c.y) - (b.y - a.y) * (a.x - c.x)) / denominator
	if (t < 0 || t > 1 || u < 0 || u > 1) return undefined
	return {x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y)}
}

/**
 * Where the dial's label goes: at `p`, unless the segment from `origin` to `p` leaves `rect`, in which
 * case at the point where it crosses the edge of `rect`. Tweeq's `clampPosWithinRect`.
 */
export const keptWithin = (origin: Pt, p: Pt, rect: Rect): Pt => {
	const {left, top, right, bottom} = rect
	const corners: readonly Pt[] = [
		{x: left, y: top},
		{x: right, y: top},
		{x: right, y: bottom},
		{x: left, y: bottom},
	]
	for (const [i, corner] of corners.entries()) {
		const next = corners[(i + 1) % corners.length] ?? corner
		const found = crossing(origin, p, corner, next)
		if (found !== undefined) return found
	}
	return p
}
