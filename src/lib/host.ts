/**
 * The package's one olduvai host, and the hosting of the number instruments over it.
 *
 * Every InputNumber registers itself as a number element: a held target that receives endos of its
 * value. Scrub, Jump and Step stay in hand from the first registration on, as the defaults of number
 * elements: this is the counterpart, for targets of a number, of the `always` flag that olduvai's host
 * gives to containers whose elements have a position. An instrument that claims the number container
 * with `host.claim` takes the number elements from them.
 *
 * The keys reach the instruments through the router: each key source of the keyboard adapter is bound to
 * a port, and the host reads the ports, so that a program can bind another source in place of a key.
 *
 * The number elements can be selected together. The selection is a substrate of olduvai's, which Select
 * writes to (`./select`). A press on an element selected along with others makes the selected numbers
 * the target of the press: one held target, which Scrub and Jump reach as they reach a single number,
 * and which moves every member by the change the instrument makes to the pressed one.
 */
import {
	booleanType,
	correspondence,
	createHost,
	createSelection,
	displacementGrip,
	displacementInstrument,
	endoType,
	from,
	fromKeyboard,
	gripType,
	heldPerformer,
	nearest,
	or,
	pickUp,
	pointRegion,
	port,
	scalarType,
	selectionGrip,
	signature,
	sum,
} from 'olduvai'
import type {
	ContainerInput,
	DisplacementFeed,
	DisplacementState,
	Domain,
	Endo,
	Hit,
	Pt,
	Rect,
	Signature,
	Source,
	View,
} from 'olduvai'
import {type Readable, writable} from 'svelte/store'

import {snapTo} from './number/domain'
import {jump} from './number/jump'
import type {JumpInput} from './number/jump'
import {scrub} from './number/scrub'
import type {ScrubAttrs} from './number/scrub'
import {keyFactor, step} from './number/step'
import type {KeyIncrement, StepInput} from './number/step'
import {bounding, movedTogether, selecting} from './select'
import type {Pressed, SelectInput} from './select'

/** The package's one olduvai host: every widget registers its targets and views here. */
export const host = createHost()

export const {machine, router} = host

/** The keys the number instruments read, named as `KeyboardEvent.key` names them. */
export const KEYS = ['Alt', 'Shift', 'Meta', 'Control', 'q', 'ArrowUp', 'ArrowDown', 'Escape', 'Enter', 'Tab'] as const

/** The container every InputNumber declares with `data-container`; each one is an element of it. */
export const NUMBER_CONTAINER = 'tq-number'

/** The name of the held target of the number element `id`. */
export const numberTarget = (id: string): string => `${NUMBER_CONTAINER}:${id}`

/** The selection substrate: it holds the names of the selected number targets. */
export const SELECTION = 'tq-selection'

/** The held target that stands for the selected numbers during a press on one of them. */
export const SELECTED_NUMBERS = 'tq-selected-numbers'

/**
 * What an InputNumber tells the host about itself. Values are in the terms the field shows.
 * `domain` gives the field's domain now, with its chart in client pixels.
 */
export interface NumberElement {
	root(): HTMLElement | undefined
	domain(): Domain
	read(): number
	write(value: number): void
	/** Whether the field shows its bar. */
	bar(): boolean
	/** Whether a press sets the value under it: the bar is shown and holds the value. */
	jumps(): boolean
	focused(): boolean
	disabled(): boolean
	snap(): number
	increment(): KeyIncrement
	focusText(): void
	commitText(): void
}

const scrubbingInstrument = displacementInstrument(scrub)

const scrubbed = writable<DisplacementState<ScrubAttrs>>(scrubbingInstrument.initial)

/** The state of Scrub, which its overlay draws. `held.to` names the number element it holds. */
export const scrubbing: Readable<DisplacementState<ScrubAttrs>> = {subscribe: scrubbed.subscribe}

const LEVEL = signature(booleanType, or, [true, false])
const PRESSES = signature(scalarType, sum, [1, 2])

/** Whether the keys that modulate the number instruments, and the keys that extend and toggle the selection, are down. */
const levels = {slower: false, faster: false, snap: false, extend: false, meta: false, control: false}

const chosen = writable<ReadonlySet<string>>(new Set())

/** The names of the selected number targets, as `numberTarget` gives them. */
export const selectedNumbers: Readable<ReadonlySet<string>> = {subscribe: chosen.subscribe}

type Entry = {readonly element: NumberElement; readonly performer: ReturnType<typeof heldPerformer<Endo<number>>>}

const numbers = new Map<string, Entry>()

/**
 * The press in progress on a number element. `pointer` is where the pointer is, accumulated from its
 * movements while the pointer is locked. `applied` becomes true at the first value Scrub sends.
 * `unsnapped` is the value Scrub's commands lead to before snapping, or null before the first one: the
 * next command applies to it, so that a drag goes on moving under the snap, as Tweeq's does.
 * `modified` is true when a key that extends or toggles the selection was down at the press.
 */
type Hold = {
	readonly id: string
	readonly name: string
	readonly modified: boolean
	pointer: Pt
	applied: boolean
	locked: boolean
	unsnapped: number | null
}

let hold: Hold | null = null

/**
 * The selected numbers, while a press on one of them makes them its target. `representative` is the
 * pressed element; `base` is its value at the press, and `moved` the value the commands lead it to,
 * before snapping. `starts` gives each member's value at the press.
 * It outlives `hold` until the end of the release or of the abort, whose commands still reach it.
 */
type Group = {
	readonly representative: string
	readonly base: number
	readonly starts: ReadonlyMap<string, number>
	moved: number
}

let group: Group | null = null

/** The gain the levels give to a drag on `element`: 0.1 with Alt, its `snap` with Shift. */
const gainOf = (element: NumberElement): number => keyFactor(levels, element.snap())

/** Gives the command of an instrument to the element `id`. A value Scrub sends is snapped while Q is down. */
const performOn =
	(id: string) =>
	(command: Endo<number>): void => {
		const entry = numbers.get(id)
		if (entry === undefined) return
		const {element, performer} = entry
		const current = performer.holder() === 'scrub' && hold?.id === id ? hold : null
		const next = command(current?.unsnapped ?? element.read())
		element.write(element.domain().into(current !== null && levels.snap ? snapTo(next, element.snap()) : next))
		if (current === null) return
		current.applied = true
		current.unsnapped = next
	}

/**
 * Gives the command of an instrument to the selected numbers. The command acts on the value of the
 * pressed element, and every member moves by the change it makes there, from its own value at the
 * press. For Scrub's endos, which add an amount, this is the same as applying the endo to each member;
 * for a constant endo, such as the abort's, it puts every member back where it was.
 * A value Scrub sends is snapped while Q is down, to each member's own `snap`.
 */
const performOnSelected = (holder: string | undefined, command: Endo<number>): void => {
	if (group === null) return
	const scrubbing = hold !== null && holder === 'scrub'
	group.moved = command(group.moved)
	for (const [member, value] of movedTogether(group.starts, group.base, group.moved)) {
		const element = numbers.get(member)?.element
		if (element === undefined) continue
		element.write(element.domain().into(scrubbing && levels.snap ? snapTo(value, element.snap()) : value))
	}
	if (scrubbing && hold !== null) hold.applied = true
}

/** The view of the number elements: every InputNumber's root and grab zones, wherever they are on the page. */
const marked = `[data-container="${NUMBER_CONTAINER}"][data-element], [data-container="${NUMBER_CONTAINER}"] [data-element]`
const numberView: View = {
	name: NUMBER_CONTAINER,
	rect: () => ({left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight}),
	graph: () =>
		[...document.querySelectorAll<HTMLElement>(marked)].map(
			shown => [shown.dataset.element ?? '', shown.getBoundingClientRect()] as const
		),
}

/**
 * Where the marks of the selected numbers go: the place of each selected element whose text does not
 * have the focus. A focused field shows its own focus ring instead, as in Tweeq.
 */
export const selectionMarks = (names: ReadonlySet<string>): readonly {readonly id: string; readonly rect: Rect}[] =>
	[...numbers].flatMap(([id, {element}]) => {
		if (!names.has(numberTarget(id)) || element.focused()) return []
		const rect = bounding(correspondence(numberView).image([id]))
		return rect === undefined ? [] : [{id, rect}]
	})

const lockPointer = (current: Hold, element: NumberElement): void => {
	const root = element.root()
	if (root === undefined || !root.isConnected) return
	try {
		const asked: unknown = root.requestPointerLock()
		// The grant is asynchronous; a refusal (no focus, a lock exited moments ago) leaves the drag unlocked.
		if (asked instanceof Promise) asked.catch(() => {})
		current.locked = true
	} catch {
		// Pointer lock is not available here: the drag goes on without it.
	}
}

const unlockPointer = (): void => {
	if (document.pointerLockElement !== null) document.exitPointerLock()
}

/** What `startHosting` sets up once, on the first registration. */
type Hosting = {
	readonly hands: readonly {
		readonly reach: (target: Entry['performer']) => unknown
		readonly leave: (name: string) => void
	}[]
	/** Takes an element out of the selection. */
	readonly forget: (id: string) => void
}

let hosting: Hosting | undefined

const startHosting = (): Hosting => {
	const keyboard = fromKeyboard(machine, window, KEYS)
	const scrubInputs = machine.pushChannel<DisplacementFeed>('scrub:inputs')
	const jumpInputs = machine.pushChannel<JumpInput>('jump:inputs')
	const stepInputs = machine.pushChannel<StepInput>('step:inputs')
	const once = gripType(endoType(scalarType))
	const scrubHand = pickUp(machine, 'scrub', scrubbingInstrument, displacementGrip, from(machine, scrubInputs), [])
	const jumpHand = pickUp(machine, 'jump', jump, once, from(machine, jumpInputs), [])
	const stepHand = pickUp(machine, 'step', step, once, from(machine, stepInputs), [])

	const selection = createSelection(machine, router, SELECTION, new Set())
	const selectInputs = machine.pushChannel<SelectInput>('select:inputs')
	pickUp(machine, 'select', selecting(SELECTION, numberTarget), selectionGrip, from(machine, selectInputs), [selection])
	machine.output(selection.states(), names => chosen.set(names))

	const together = heldPerformer(machine, router, SELECTED_NUMBERS, endoType(scalarType), command =>
		performOnSelected(together.holder(), command)
	)
	for (const hand of [scrubHand, jumpHand, stepHand]) hand.reach(together)

	// During a press on the selected numbers, Scrub holds their target; its overlay is drawn on the pressed one.
	machine.output(scrubHand.attrsStream(), state =>
		scrubbed.set(
			state.held?.to === SELECTED_NUMBERS && group !== null
				? {...state, held: {...state.held, to: numberTarget(group.representative)}}
				: state
		)
	)

	const feed = (input: DisplacementFeed): void => scrubInputs.push(input)

	/** Opens a port, binds `bound` to it, and calls `use` with each value that reaches it. */
	const wire = <T>(name: string, declared: Signature<T>, bound: Source<T>, use: (value: T) => void): void => {
		const inlet = router.open(port(name, declared))
		inlet.bind(bound)
		machine.output(inlet.stream(), use)
	}

	const held = (): {readonly current: Hold; readonly element: NumberElement} | undefined => {
		const entry = hold === null ? undefined : numbers.get(hold.id)
		return hold === null || entry === undefined ? undefined : {current: hold, element: entry.element}
	}

	const regain = (): void => {
		const found = held()
		if (found !== undefined) feed({kind: 'gain', value: gainOf(found.element)})
	}

	wire('number:slower', LEVEL, keyboard.keys.Alt.level, down => {
		levels.slower = down
		stepInputs.push({kind: 'level', key: 'slower', down})
		regain()
	})
	wire('number:faster', LEVEL, keyboard.keys.Shift.level, down => {
		levels.faster = down
		stepInputs.push({kind: 'level', key: 'faster', down})
		regain()
	})
	// The snap input of the number elements: while it is on, a value sent during a hold is snapped.
	wire('number:snap', LEVEL, keyboard.keys.q.level, down => {
		levels.snap = down
	})
	wire('select:extend', LEVEL, keyboard.keys.Shift.level, down => {
		levels.extend = down
	})
	// Two ports, as a level port receives the values of its sources and not whether one of them is down.
	wire('select:toggle', LEVEL, keyboard.keys.Meta.level, down => {
		levels.meta = down
	})
	wire('select:toggle-alt', LEVEL, keyboard.keys.Control.level, down => {
		levels.control = down
	})
	const clearSelection = (): void => selectInputs.push({kind: 'clear', chosen: selection.chosen()})
	wire('select:clear', PRESSES, keyboard.keys.Tab.presses, clearSelection)

	const focusedNumber = (): readonly [string, NumberElement] | undefined => {
		for (const [id, {element}] of numbers) if (element.focused()) return [id, element]
		return undefined
	}

	const stepBy = (count: number): void => {
		const found = focusedNumber()
		if (found === undefined) return
		const [id, element] = found
		stepInputs.push({
			kind: 'press',
			to: numberTarget(id),
			count,
			increment: element.increment(),
			snap: element.snap(),
		})
	}
	wire('number:up', PRESSES, keyboard.keys.ArrowUp.presses, count => stepBy(count))
	wire('number:down', PRESSES, keyboard.keys.ArrowDown.presses, count => stepBy(-count))
	wire('number:commit', PRESSES, keyboard.keys.Enter.presses, () => focusedNumber()?.[1].commitText())

	// Escape aborts the press in progress, which keeps the selection; without one, it clears the
	// selection, unless it is for a popover to close.
	const escape = (): void => {
		if (hold === null) {
			if (document.querySelector('[popover="auto"]:popover-open') === null) clearSelection()
			return
		}
		hold = null
		feed({kind: 'abort'})
		jumpInputs.push({kind: 'undo'})
		selectInputs.push({kind: 'release', click: false})
		// Escape arrives during a step of the machine, so the inputs above are handled after it, and the
		// abort's command must still find the group: it is let go once they have run.
		queueMicrotask(() => {
			if (hold === null) group = null
		})
		unlockPointer()
	}
	wire('number:abort', PRESSES, keyboard.keys.Escape.presses, escape)

	const begin = (id: string, x: number, y: number): void => {
		const entry = numbers.get(id)
		if (entry === undefined) return
		const {element} = entry
		// The press is taken before the browser acts on it, which also keeps the focus where it was:
		// a field that had it loses it, unless it is the one pressed.
		const active = document.activeElement
		if (active instanceof HTMLElement && element.root()?.contains(active) !== true) active.blur()
		const before = element.read()
		// Select has taken the press already: the pressed element may now be selected along with others.
		const names = selection.chosen()
		const members = [...numbers].filter(([member]) => names.has(numberTarget(member)))
		const joint = names.size > 1 && names.has(numberTarget(id))
		group = joint
			? {
					representative: id,
					base: before,
					moved: before,
					starts: new Map(members.map(([member, each]) => [member, each.element.read()])),
				}
			: null
		const name = joint ? SELECTED_NUMBERS : numberTarget(id)
		const p = {x, y}
		const modified = levels.extend || levels.meta || levels.control
		hold = {id, name, modified, pointer: p, applied: false, locked: false, unsnapped: null}
		const {chart} = element.domain()
		jumpInputs.push({kind: 'press', to: name, chart, x, value: before, bar: element.jumps(), focused: element.focused()})
		// Scrub starts from the value after the jump; an abort brings it back there, then Jump's undo to `before`.
		feed({kind: 'gain', value: gainOf(element)})
		feed({kind: 'feed', input: {kind: 'move', p}, to: null})
		feed({kind: 'feed', input: {kind: 'press', target: {chart, value: element.read()}}, to: name})
	}

	const end = (): void => {
		const found = held()
		hold = null
		if (found === undefined) {
			group = null
			return
		}
		const {current, element} = found
		feed({kind: 'feed', input: {kind: 'release'}, to: current.name})
		unlockPointer()
		// Provisional rule, recorded in the plan as an open decision: a press during which Scrub sent no
		// value counts as a click. The jump it made is taken back, a selection of several narrows to the
		// pressed element, and the text input gets the focus, unless the press was to extend or toggle
		// the selection.
		jumpInputs.push({kind: current.applied ? 'forget' : 'undo'})
		selectInputs.push({kind: 'release', click: !current.applied})
		group = null
		if (!current.applied && !current.modified) element.focusText()
	}

	// The browser's zoom scales the pointer's movements, which pointer lock reports unscaled.
	const zoom = (): number =>
		window.outerWidth > 0 && window.innerWidth > 0 ? window.outerWidth / window.innerWidth : 1

	/**
	 * Where a press landed, for Select: on a number element, or set aside (on a disabled or claimed one,
	 * in a popup or a menu, in a widget but on none of its elements, such as a focused field's text), or
	 * on the background.
	 */
	const pressedAt = (event: PointerEvent): Pressed => {
		const id = nearest(numberView, pointRegion(event.clientX, event.clientY))
		const entry = id === undefined ? undefined : numbers.get(id)
		if (id !== undefined && entry !== undefined)
			return entry.element.disabled() || host.claimed(NUMBER_CONTAINER) ? {kind: 'aside'} : {kind: 'element', element: id}
		const {target} = event
		const aside = target instanceof Element && target.closest('[popover], [role="menu"], .TqMenu, [data-container]')
		return aside ? {kind: 'aside'} : {kind: 'background'}
	}

	let primary = true
	const onPointerDown = (event: PointerEvent): void => {
		primary = event.button === 0 && event.isPrimary
		if (!primary) return
		selectInputs.push({
			kind: 'press',
			on: pressedAt(event),
			extend: levels.extend,
			toggle: levels.meta || levels.control,
			chosen: selection.chosen(),
			shown: numberView.graph(),
		})
	}
	const onPointerMove = (event: PointerEvent): void => {
		const found = held()
		if (found === undefined) return
		const {current, element} = found
		current.pointer = current.locked
			? {
					x: current.pointer.x + event.movementX / zoom(),
					y: current.pointer.y + event.movementY / zoom(),
				}
			: {x: event.clientX, y: event.clientY}
		feed({kind: 'feed', input: {kind: 'move', p: current.pointer}, to: current.name})
		if (current.applied && !current.locked && !element.bar()) lockPointer(current, element)
	}

	// The moves are read here, as `listen` reports client coordinates, which pointer lock freezes.
	// These listeners are added before `listen`'s, so that they run first in the capture phase.
	window.addEventListener('pointerdown', onPointerDown, {capture: true})
	window.addEventListener('pointermove', onPointerMove, {capture: true})
	// A lock granted after the release must not outlive it.
	document.addEventListener('pointerlockchange', () => {
		if (hold === null) unlockPointer()
	})

	const accepts = (hit: Hit): boolean => {
		if (hit.container !== NUMBER_CONTAINER || hit.element === undefined) return false
		const entry = numbers.get(hit.element)
		return primary && entry !== undefined && !entry.element.disabled() && !host.claimed(NUMBER_CONTAINER)
	}

	host.listen(
		window,
		(input: ContainerInput) => {
			if (input.kind === 'down' && input.hit?.element !== undefined) begin(input.hit.element, input.x, input.y)
			if (input.kind === 'up') end()
		},
		{accepts, capture: true}
	)

	host.registerView(numberView)

	return {
		hands: [scrubHand, jumpHand, stepHand],
		forget: id => selectInputs.push({kind: 'forget', element: id}),
	}
}

/**
 * Registers a number element under `id`, and starts the hosting of the number instruments on the first
 * call. Returns the function that removes the element.
 */
export const registerNumber = (id: string, element: NumberElement): (() => void) => {
	const name = numberTarget(id)
	const performer = heldPerformer(machine, router, name, endoType(scalarType), performOn(id))
	numbers.set(id, {element, performer})
	hosting ??= startHosting()
	const {hands, forget} = hosting
	for (const hand of hands) hand.reach(performer)
	return () => {
		if (hold?.id === id) hold = null
		for (const hand of hands) hand.leave(name)
		performer.dispose()
		numbers.delete(id)
		forget(id)
	}
}
