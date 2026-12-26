/**
 * Select: the instrument that decides, from presses and keys, which elements of a view are selected, by
 * the rules of Tweeq's multi-select. The selection itself is a substrate, olduvai's `createSelection`,
 * which holds the names of the selected targets; this instrument writes to it with the commands of
 * olduvai's `select`, and widgets never hold the selection. Marks on the selected elements are drawn from
 * the substrate's state.
 *
 * The rules, for a press with the primary button:
 * - a press on an element selects it alone, unless it is selected along with others: the selection then
 *   stays, so that a drag moves them all, and a release without a drag narrows the selection to it;
 * - Shift+press selects, in order, every element whose place meets the rectangle that spans the element
 *   selected last and the pressed one;
 * - Cmd+press or Ctrl+press adds the element, or takes it out if it is selected;
 * - a press on the background clears the selection, unless a modifier is down; a press set aside (in a
 *   popup, a menu, a widget's own control, a disabled element) changes nothing.
 * `clear` empties the selection; the host sends it for Escape and Tab.
 *
 * This file also holds the pure part of moving the selected numbers together.
 */
import {ABSENT, converse, correspondence, rectRegion, select} from 'olduvai'
import type {Addressed, Grip, Instrument, Occurrence, Rect, SelectionCommand, View} from 'olduvai'

/** Where a press landed. `aside` is a place whose press leaves the selection as it is. */
export type Pressed =
	| {readonly kind: 'element'; readonly element: string}
	| {readonly kind: 'aside'}
	| {readonly kind: 'background'}

/** The pairs of an element and a rectangle that draws it, as a view's `graph` gives them. */
export type Shown = readonly (readonly [string, Rect])[]

/**
 * What Select receives. A `press` gives where it landed, whether the keys that extend (Shift) and toggle
 * (Cmd or Ctrl) are down, the names the selection holds, and the view's graph at the press.
 * A `release` says whether the press was a click: nothing was dragged. `forget` takes an element out of
 * the selection, as when its widget goes.
 */
export type SelectInput =
	| {
			readonly kind: 'press'
			readonly on: Pressed
			readonly extend: boolean
			readonly toggle: boolean
			readonly chosen: ReadonlySet<string>
			readonly shown: Shown
	  }
	| {readonly kind: 'release'; readonly click: boolean}
	| {readonly kind: 'clear'; readonly chosen: ReadonlySet<string>}
	| {readonly kind: 'forget'; readonly element: string}

/**
 * The state of Select. `anchor` is the element it selected last, from which Shift+press selects a range.
 * `narrowing` is the element a plain press was on, until the release: the selection becomes that
 * element alone if the press turns out to be a click.
 */
export interface SelectAttrs {
	readonly anchor: string | null
	readonly narrowing: string | null
}

/** The smallest rectangle that holds every rectangle of `rects`, or undefined for none. */
export const bounding = (rects: readonly Rect[]): Rect | undefined =>
	rects.length === 0
		? undefined
		: {
				left: Math.min(...rects.map(rect => rect.left)),
				top: Math.min(...rects.map(rect => rect.top)),
				right: Math.max(...rects.map(rect => rect.right)),
				bottom: Math.max(...rects.map(rect => rect.bottom)),
			}

const centre = (rect: Rect): {readonly x: number; readonly y: number} => ({
	x: (rect.left + rect.right) / 2,
	y: (rect.top + rect.bottom) / 2,
})

/** The view whose graph is `shown`. Its own place is the rectangle that holds every element. */
const viewOf = (shown: Shown): View => ({
	name: 'shown',
	rect: () => bounding(shown.map(([, rect]) => rect)) ?? {left: 0, top: 0, right: 0, bottom: 0},
	graph: () => shown,
})

/** The place of an element: the rectangle that holds every rectangle that draws it. */
export const placeOf = (shown: Shown, element: string): Rect | undefined =>
	bounding(correspondence(viewOf(shown)).image([element]))

/**
 * The elements whose place meets the rectangle that spans the places of `from` and `to`, in the order
 * of their centres along the direction from `from` to `to`, as Tweeq's `selectInbetween` gives them.
 * Only `to` when either element is not shown.
 */
export const between = (shown: Shown, from: string, to: string): readonly string[] => {
	const start = placeOf(shown, from)
	const end = placeOf(shown, to)
	const span = start && end && bounding([start, end])
	if (start === undefined || end === undefined || span === undefined) return [to]
	const origin = centre(start)
	const towards = {x: centre(end).x - origin.x, y: centre(end).y - origin.y}
	const along = (element: string): number => {
		const place = placeOf(shown, element)
		if (place === undefined) return 0
		const at = centre(place)
		return (at.x - origin.x) * towards.x + (at.y - origin.y) * towards.y
	}
	return converse(viewOf(shown))
		.image(rectRegion(span))
		.map(element => [element, along(element)] as const)
		.sort(([, a], [, b]) => a - b)
		.map(([element]) => element)
}

/**
 * The values the members of a selection take when the value of the pressed one, the representative,
 * goes from `base` to `next`: each member moves by the same amount, from its value at the press.
 */
export const movedTogether = (
	starts: ReadonlyMap<string, number>,
	base: number,
	next: number
): ReadonlyMap<string, number> => new Map([...starts].map(([member, start]) => [member, start + (next - base)]))

/**
 * Select, writing to the selection named `selection`. The selection holds target names: `nameOf` gives
 * the name of the target that an element of the view stands for.
 */
export const selecting = (
	selection: string,
	nameOf: (element: string) => string
): Instrument<SelectInput, SelectAttrs, Addressed<Grip<SelectionCommand>>> => {
	const writes = select(selection)
	const send = (kind: SelectionCommand['kind'], elements: readonly string[]) =>
		writes.transfer({kind, names: new Set(elements.map(nameOf))}, null)[1]
	const nothing: Occurrence<Addressed<Grip<SelectionCommand>>> = ABSENT

	return {
		initial: {anchor: null, narrowing: null},
		transfer: (input, attrs) => {
			switch (input.kind) {
				case 'release': {
					const {narrowing} = attrs
					if (narrowing === null || !input.click) return [{...attrs, narrowing: null}, nothing]
					return [{anchor: narrowing, narrowing: null}, send('replace', [narrowing])]
				}
				case 'clear':
					return [{anchor: null, narrowing: null}, input.chosen.size === 0 ? nothing : send('replace', [])]
				case 'forget':
					return [
						{
							anchor: attrs.anchor === input.element ? null : attrs.anchor,
							narrowing: attrs.narrowing === input.element ? null : attrs.narrowing,
						},
						send('remove', [input.element]),
					]
				case 'press':
					break
			}
			const {on, extend, toggle, chosen, shown} = input
			const modified = extend || toggle
			if (on.kind === 'aside') return [{...attrs, narrowing: null}, nothing]
			if (on.kind === 'background') {
				if (modified || chosen.size === 0) return [{...attrs, narrowing: null}, nothing]
				return [{anchor: null, narrowing: null}, send('replace', [])]
			}
			const {element} = on
			const selected = chosen.has(nameOf(element))
			const anchor = attrs.anchor !== null && chosen.has(nameOf(attrs.anchor)) ? attrs.anchor : null
			if (extend)
				return [
					{anchor: element, narrowing: null},
					send('add', anchor === null ? [element] : between(shown, anchor, element)),
				]
			if (toggle)
				return selected
					? [{anchor: anchor === element ? null : anchor, narrowing: null}, send('remove', [element])]
					: [{anchor: element, narrowing: null}, send('add', [element])]
			if (selected && chosen.size > 1) return [{anchor, narrowing: element}, nothing]
			if (selected) return [{anchor: element, narrowing: null}, nothing]
			// A plain press on an unselected element drops the selection; the element itself is selected
			// at the release when the press was a click, as Tweeq selects an input when its text takes
			// the focus, and not during a drag.
			return [{anchor: element, narrowing: element}, chosen.size === 0 ? nothing : send('replace', [])]
		},
	}
}
