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
 *
 * An angle is a number element whose domain is an angle's (`angleDomain`), and its dial is a second
 * place that shows it. A press on the dial's absolute area picks the absolute instrument
 * (`./angle/absolute`), which points the angle at the pointer; a press anywhere else on the angle's
 * places picks Scrub, as on any number. The dial registers its geometry with `registerDial`.
 *
 * The hue and alpha sliders of a color picker are number elements too. The 2D pad of the picker is not
 * a number: every pad is an element of one olduvai container whose elements have a position, `(s, v)`,
 * and olduvai's `displacementOnPlane`, run with `displace` by `host.displacement`, moves it. A pad
 * registers itself with `registerPad`.
 *
 * The swatch of an InputColorPad registers itself with `registerSwatch`. Its color is a constrained
 * substrate (`colorSubstrate`), and the swatch has an instrument of its own, olduvai's `displaceValues`
 * over the four channels, picked up at the registration. The pointer's x and y feed the instrument's
 * ports through the router, and the swatch's routing rules change which port x feeds while Shift or Alt
 * is down, during a drag as well as before it.
 */
import {
	axis,
	booleanType,
	correspondence,
	createHost,
	createSelection,
	displace,
	displacementGrip,
	displacementInstrument,
	displaceValues,
	endoType,
	from,
	fromKeyboard,
	fromPointer,
	gripType,
	heldPerformer,
	inputsOf,
	nearest,
	openValuePorts,
	or,
	pickUp,
	pointRegion,
	port,
	scalarType,
	selectionGrip,
	signature,
	sum,
	valuesGrip,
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
	ValuesControl,
	View,
} from 'olduvai'
import {type Readable, writable} from 'svelte/store'

import {absolute} from './angle/absolute'
import type {AbsoluteAttrs, AbsoluteInput} from './angle/absolute'
import {
	CHANNELS,
	colorSubstrate,
	drivenChannels,
	padAt,
	padMoved,
	padPlaced,
	padPosition,
	routeSwatch,
	swatchDomains,
	swatchRouting,
} from './color/hsva'
import type {Channel, ColorRecord, PadSource, SwatchSources} from './color/hsva'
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

/** The container of the absolute areas of the dials; each one is an element of it, named as the angle it shows. */
export const DIAL_CONTAINER = 'tq-dial'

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
	/**
	 * Whether the element takes part in the selection. True when absent. A press on an element that
	 * does not is set aside: it leaves the selection as it is.
	 */
	selectable?(): boolean
	/**
	 * Whether a press without travel keeps the value the press set, as on a slider. False when absent:
	 * the press then counts as a click, which takes back the jump and calls `focusText`.
	 */
	clickSets?(): boolean
}

/**
 * What the dial of an angle tells the host about itself. `root` holds every place of the dial: a press
 * inside it is a press on the dial. `centre` is in client pixels. `offset` is the direction of the value
 * 0. `band` is the snap band of the absolute instrument, in pixels from the centre.
 */
export interface DialElement {
	root(): Element | undefined
	centre(): Pt
	offset(): number
	snap(): number
	band(): readonly [number, number]
}

/**
 * The press in progress on a dial: the angle's element, the instrument the press picked, Scrub
 * (`relative`) or the absolute instrument, the pressed point and the pointer, in client pixels.
 */
export interface DialPress {
	readonly id: string
	readonly mode: 'relative' | 'absolute'
	readonly origin: Pt
	readonly pointer: Pt
}

const dials = new Map<string, DialElement>()

const dialPressed = writable<DialPress | null>(null)

/** The press in progress on a dial, which the dial's overlay draws; null outside such a press. */
export const dialPress: Readable<DialPress | null> = {subscribe: dialPressed.subscribe}

const absoluteTurned = writable<AbsoluteAttrs>(absolute.initial)

/** The state of the absolute instrument, which the dial's overlay draws. */
export const absoluteState: Readable<AbsoluteAttrs> = {subscribe: absoluteTurned.subscribe}

/** Registers the dial of the angle element `id`. Returns the function that removes it. */
export const registerDial = (id: string, dial: DialElement): (() => void) => {
	dials.set(id, dial)
	return () => {
		if (dials.get(id) === dial) dials.delete(id)
	}
}

const scrubbingInstrument = displacementInstrument(scrub)

const scrubbed = writable<DisplacementState<ScrubAttrs>>(scrubbingInstrument.initial)

/** The state of Scrub, which its overlay draws. `held.to` names the number element it holds. */
export const scrubbing: Readable<DisplacementState<ScrubAttrs>> = {subscribe: scrubbed.subscribe}

const LEVEL = signature(booleanType, or, [true, false])
const PRESSES = signature(scalarType, sum, [1, 2])

/** Whether the keys that modulate the number instruments, and the keys that extend and toggle the selection, are down. */
const levels = {
	slower: false,
	faster: false,
	snap: false,
	extend: false,
	meta: false,
	control: false,
	angleSnap: false,
	angleSnapShift: false,
}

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
 * `by` is the instrument the press picked; `dial` is true when the press is on a dial.
 */
type Hold = {
	readonly id: string
	readonly name: string
	readonly modified: boolean
	readonly by: 'scrub' | 'absolute'
	readonly dial: boolean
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

/** The view of the number elements: every InputNumber's root and grab zones, and every dial, wherever they are on the page. */
const marked = `[data-container="${NUMBER_CONTAINER}"][data-element], [data-container="${NUMBER_CONTAINER}"] [data-element]`
const numberView: View = {
	name: NUMBER_CONTAINER,
	rect: () => ({left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight}),
	graph: () =>
		[...document.querySelectorAll<HTMLElement>(marked)].map(
			shown => [shown.dataset.element ?? '', shown.getBoundingClientRect()] as const
		),
}

/** The view of the dials' absolute areas. */
const dialView: View = {
	name: DIAL_CONTAINER,
	rect: () => ({left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight}),
	graph: () =>
		[...document.querySelectorAll<Element>(`[data-container="${DIAL_CONTAINER}"][data-element]`)].map(
			shown => [shown.getAttribute('data-element') ?? '', shown.getBoundingClientRect()] as const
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

/** Asks for the pointer to be locked to `root`. False when the browser cannot be asked. */
const requestLock = (root: Element | undefined): boolean => {
	if (root === undefined || !root.isConnected) return false
	try {
		const asked: unknown = root.requestPointerLock()
		// The grant is asynchronous; a refusal (no focus, a lock exited moments ago) leaves the drag unlocked.
		if (asked instanceof Promise) asked.catch(() => {})
		return true
	} catch {
		// Pointer lock is not available here: the drag goes on without it.
		return false
	}
}

const lockPointer = (current: Hold, element: NumberElement): void => {
	if (requestLock(element.root())) current.locked = true
}

/**
 * Gives `root` the focus when the document has none. A press whose default is prevented gives the
 * document no focus. Safari then sends the keys that follow to whatever had it, such as the address
 * bar, so the modifiers never reach the keyboard adapter on window. A focus from a press draws no ring.
 */
const focusOnPress = (root: HTMLElement | undefined): void => {
	if (document.activeElement !== null && document.activeElement !== document.body) return
	if (root === undefined) return
	if (!root.hasAttribute('tabindex')) root.tabIndex = -1
	root.focus({preventScroll: true})
}

/** Whether a press on `element` can select it. */
const selectable = (element: NumberElement): boolean => element.selectable?.() !== false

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
	/** The levels of the keys that the swatches' routing rules watch. */
	readonly swatchLevels: SwatchSources['levels']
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
	const absoluteInputs = machine.pushChannel<AbsoluteInput>('absolute:inputs')
	const absoluteHand = pickUp(machine, 'absolute', absolute, displacementGrip, from(machine, absoluteInputs), [])
	machine.output(absoluteHand.attrsStream(), state => absoluteTurned.set(state))

	const selection = createSelection(machine, router, SELECTION, new Set())
	const selectInputs = machine.pushChannel<SelectInput>('select:inputs')
	pickUp(machine, 'select', selecting(SELECTION, numberTarget), selectionGrip, from(machine, selectInputs), [selection])
	machine.output(selection.states(), names => chosen.set(names))

	const together = heldPerformer(machine, router, SELECTED_NUMBERS, endoType(scalarType), command =>
		performOnSelected(together.holder(), command)
	)
	const hands = [scrubHand, jumpHand, stepHand, absoluteHand]
	for (const hand of hands) hand.reach(together)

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
	// The snap keys of the absolute instrument: Q or Shift, as in Tweeq's InputRotary. Two ports, as below.
	const angleSnap = (): void => absoluteInputs.push({kind: 'snap', on: levels.angleSnap || levels.angleSnapShift})
	wire('angle:snap', LEVEL, keyboard.keys.q.level, down => {
		levels.angleSnap = down
		angleSnap()
	})
	wire('angle:snap-shift', LEVEL, keyboard.keys.Shift.level, down => {
		levels.angleSnapShift = down
		angleSnap()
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

	// Escape aborts the press in progress, on a number or on a pad, which keeps the selection; without
	// one, it clears the selection, unless it is for a popover to close.
	const escape = (): void => {
		if (abortSwatch() || abortPad?.() === true) return
		if (hold === null) {
			if (document.querySelector('[popover="auto"]:popover-open') === null) clearSelection()
			return
		}
		hold = null
		dialPressed.set(null)
		feed({kind: 'abort'})
		absoluteInputs.push({kind: 'abort'})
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

	/** The node the last primary press landed on. */
	let pressed: EventTarget | null = null

	const begin = (hit: Hit, x: number, y: number): void => {
		const id = hit.element
		const entry = id === undefined ? undefined : numbers.get(id)
		if (id === undefined || entry === undefined) return
		const {element} = entry
		const dial = dials.get(id)
		const onDial = dial !== undefined && pressed instanceof Node && dial.root()?.contains(pressed) === true
		// The press is taken before the browser acts on it, which also keeps the focus where it was:
		// a field that had it loses it, unless it is the one pressed.
		const active = document.activeElement
		if (active instanceof HTMLElement && element.root()?.contains(active) !== true) active.blur()
		focusOnPress(element.root())
		const modified = levels.extend || levels.meta || levels.control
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
		if (dial !== undefined && hit.container === DIAL_CONTAINER) {
			// The press sets the angle: it is never a click.
			hold = {id, name, modified, by: 'absolute', dial: true, pointer: p, applied: true, locked: false, unsnapped: null}
			dialPressed.set({id, mode: 'absolute', origin: p, pointer: p})
			const [offset, snap, band] = [dial.offset(), dial.snap(), dial.band()]
			absoluteInputs.push({kind: 'press', to: name, centre: dial.centre(), p, value: before, offset, snap, band})
			return
		}
		hold = {id, name, modified, by: 'scrub', dial: onDial, pointer: p, applied: false, locked: false, unsnapped: null}
		if (onDial) dialPressed.set({id, mode: 'relative', origin: p, pointer: p})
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
		dialPressed.set(null)
		if (current.by === 'absolute') {
			absoluteInputs.push({kind: 'release'})
			selectInputs.push({kind: 'release', click: false})
			group = null
			return
		}
		feed({kind: 'feed', input: {kind: 'release'}, to: current.name})
		unlockPointer()
		// Provisional rule, recorded in the plan as an open decision: a press during which Scrub sent no
		// value counts as a click. The jump it made is taken back, a selection of several narrows to the
		// pressed element, and the text input gets the focus, unless the press was to extend or toggle
		// the selection. On an element whose press sets its value, such as a slider, the jump stays.
		const sets = element.clickSets?.() === true
		jumpInputs.push({kind: current.applied || sets ? 'forget' : 'undo'})
		selectInputs.push({kind: 'release', click: !current.applied})
		group = null
		if (!current.applied && !current.modified && !sets) element.focusText()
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
			return entry.element.disabled() || host.claimed(NUMBER_CONTAINER) || !selectable(entry.element)
				? {kind: 'aside'}
				: {kind: 'element', element: id}
		const {target} = event
		const aside = target instanceof Element && target.closest('[popover], [role="menu"], .TqMenu, [data-container]')
		return aside ? {kind: 'aside'} : {kind: 'background'}
	}

	let primary = true
	const onPointerDown = (event: PointerEvent): void => {
		primary = event.button === 0 && event.isPrimary
		if (!primary) return
		pressed = event.target
		selectInputs.push({
			kind: 'press',
			on: pressedAt(event),
			extend: levels.extend,
			toggle: levels.meta || levels.control,
			chosen: selection.chosen(),
			shown: numberView.graph().filter(([id]) => {
				const entry = numbers.get(id)
				return entry !== undefined && selectable(entry.element)
			}),
		})
	}
	const onPointerMove = (event: PointerEvent): void => {
		const found = held()
		if (found === undefined) return
		const {current, element} = found
		if (current.by === 'absolute') {
			current.pointer = {x: event.clientX, y: event.clientY}
			dialPressed.update(press => press && {...press, pointer: current.pointer})
			absoluteInputs.push({kind: 'move', p: current.pointer})
			return
		}
		current.pointer = current.locked
			? {
					x: current.pointer.x + event.movementX / zoom(),
					y: current.pointer.y + event.movementY / zoom(),
				}
			: {x: event.clientX, y: event.clientY}
		if (current.dial) dialPressed.update(press => press && {...press, pointer: current.pointer})
		feed({kind: 'feed', input: {kind: 'move', p: current.pointer}, to: current.name})
		if (current.applied && !current.locked && !element.bar()) lockPointer(current, element)
	}

	// The moves are read here, as `listen` reports client coordinates, which pointer lock freezes.
	// These listeners are added before `listen`'s, so that they run first in the capture phase.
	window.addEventListener('pointerdown', onPointerDown, {capture: true})
	window.addEventListener('pointermove', onPointerMove, {capture: true})
	// A lock granted after the release must not outlive it.
	document.addEventListener('pointerlockchange', () => {
		if (hold === null && swatchHold === null) unlockPointer()
	})

	const accepts = (hit: Hit): boolean => {
		const {container, element: id} = hit
		if (id === undefined) return false
		if (container !== NUMBER_CONTAINER && !(container === DIAL_CONTAINER && dials.has(id))) return false
		const entry = numbers.get(id)
		const claimed = host.claimed(NUMBER_CONTAINER) || host.claimed(container)
		return primary && entry !== undefined && !entry.element.disabled() && !claimed
	}

	host.listen(
		window,
		(input: ContainerInput) => {
			if (input.kind === 'down' && input.hit !== undefined) begin(input.hit, input.x, input.y)
			if (input.kind === 'up') end()
		},
		{accepts, capture: true}
	)

	host.registerView(numberView)
	host.registerView(dialView)

	return {
		hands,
		forget: id => selectInputs.push({kind: 'forget', element: id}),
		swatchLevels: {Shift: keyboard.keys.Shift.level, Alt: keyboard.keys.Alt.level},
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

/** The container every color pad declares with `data-container`; each pad is an element of it. */
export const PAD_CONTAINER = 'tq-color-pad'

const pads = new Map<string, PadSource>()

/** The press in progress on a pad element: the element, and its position before the press. */
let padHold: {readonly id: string; readonly before: Pt} | null = null

const padHeldBy = writable<string | null>(null)

/** The pad a press holds, which draws its handle larger; null outside such a press. */
export const padHeld: Readable<string | null> = {subscribe: padHeldBy.subscribe}

/** Puts the held pad back where it was before the press and ends the hold; false when no pad is held. */
let abortPad: (() => boolean) | undefined

const letPadGo = (): void => {
	padHold = null
	padHeldBy.set(null)
}

/** The view of the pads: each pad shows its one element over the whole of its place. */
const padView: View = {
	name: PAD_CONTAINER,
	rect: () => ({left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight}),
	graph: () =>
		[...document.querySelectorAll<HTMLElement>(`[data-container="${PAD_CONTAINER}"][data-element]`)].map(
			shown => [shown.dataset.element ?? '', shown.getBoundingClientRect()] as const
		),
}

/**
 * Registers the pads as a container whose elements have a position, taken by Displace whatever is in
 * hand, and attaches Displace through `displacementOnPlane`. Displace has no abort on a plane: Escape
 * puts the element back itself, then feeds Displace a release.
 */
const startPadHosting = (): void => {
	host.registerPlaced(
		PAD_CONTAINER,
		padPlaced(id => pads.get(id)),
		true
	)
	host.registerView(padView)
	const planar = host.displacement('pad', displace)

	// Added before the listeners of `attach`, so that it runs first: a press outside the handle puts the
	// handle under the pointer, as Tweeq's pad does, and Displace then holds it there from the press.
	const onPointerDown = (event: PointerEvent): void => {
		if (event.button !== 0 || !event.isPrimary || host.claimed(PAD_CONTAINER)) return
		const {target} = event
		const root =
			target instanceof Element
				? target.closest<HTMLElement>(`[data-container="${PAD_CONTAINER}"][data-element]`)
				: null
		const id = root?.dataset.element
		const pad = id === undefined ? undefined : pads.get(id)
		const rect = pad?.rect()
		if (id === undefined || pad === undefined || rect === undefined) return
		const color = pad.read()
		padHold = {id, before: padPosition(color)}
		padHeldBy.set(id)
		if (target === root) pad.write(padAt(color, rect, {x: event.clientX, y: event.clientY}))
	}
	window.addEventListener('pointerdown', onPointerDown, {capture: true})
	window.addEventListener('pointerup', letPadGo, {capture: true})
	planar.attach(window)

	abortPad = () => {
		const held = padHold
		if (held === null) return false
		letPadGo()
		const pad = pads.get(held.id)
		pad?.write(padMoved(pad.read(), held.before))
		// The release ends Displace's hold; the moves that follow until the pointer is released move nothing.
		planar.input({kind: 'up', hit: undefined, x: 0, y: 0})
		return true
	}
}

let padHosting = false

/**
 * Registers the pad `id`, and starts the hosting of the pads on the first call. Returns the function
 * that removes the pad. The pad's root carries `data-container` set to `PAD_CONTAINER` and
 * `data-element` set to `id`; a press on the root itself, outside the pad's handle, first puts the
 * handle under the pointer.
 */
export const registerPad = (id: string, pad: PadSource): (() => void) => {
	// The keys reach the pads through the hosting of the numbers: Escape is wired there.
	hosting ??= startHosting()
	if (!padHosting) {
		startPadHosting()
		padHosting = true
	}
	pads.set(id, pad)
	return () => {
		if (padHold?.id === id) letPadGo()
		if (pads.get(id) === pad) pads.delete(id)
	}
}

/** The container every swatch declares with `data-container`; each swatch is an element of it. */
export const SWATCH_CONTAINER = 'tq-color-swatch'

/**
 * What a swatch tells the host about itself. `read` and `write` are the record of its color, which the
 * color substrate follows both ways. `alpha` is whether the alpha can be changed. `click` is called
 * at a release that no movement of the color preceded.
 */
export interface SwatchElement extends ColorRecord {
	root(): HTMLElement | undefined
	alpha(): boolean
	disabled(): boolean
	click(): void
}

/** What `registerSwatch` returns: `changed` tells the host that the record changed, `remove` removes the swatch. */
export interface SwatchRegistration {
	readonly changed: () => void
	readonly remove: () => void
}

/**
 * The press in progress on a swatch, which its overlay draws. `moved` becomes true at the first
 * change of the color; before it, the press may still be a click. `channels` are the channels whose
 * ports the routing table feeds now, in the order h, s, v, a.
 */
export interface SwatchDrag {
	readonly id: string
	readonly moved: boolean
	readonly channels: readonly Channel[]
}

const swatchDragged = writable<SwatchDrag | null>(null)

/** The press in progress on a swatch; null outside such a press. */
export const swatchDrag: Readable<SwatchDrag | null> = {subscribe: swatchDragged.subscribe}

type SwatchEntry = {
	readonly element: SwatchElement
	readonly color: ReturnType<typeof colorSubstrate>
	readonly ports: ReturnType<typeof openValuePorts<Channel>>['ports']
	readonly controls: {push(control: ValuesControl): void}
}

const swatches = new Map<string, SwatchEntry>()

/** The swatch a press holds, and whether the color has changed since the press. */
let swatchHold: {readonly id: string; moved: boolean} | null = null

/** Publishes the press in progress on a swatch, with the channels the routing table feeds now. */
const showSwatchDrag = (): void => {
	const held = swatchHold
	const entry = held === null ? undefined : swatches.get(held.id)
	swatchDragged.set(
		held === null || entry === undefined
			? null
			: {id: held.id, moved: held.moved, channels: drivenChannels(router.bindings(), entry.ports)}
	)
}

/** Ends the press on a swatch: a release ends the hold, an abort puts the color back first. */
const letSwatchGo = (kind: 'release' | 'abort'): SwatchEntry | undefined => {
	const held = swatchHold
	if (held === null) return undefined
	swatchHold = null
	const entry = swatches.get(held.id)
	entry?.controls.push({kind})
	unlockPointer()
	showSwatchDrag()
	return entry
}

/** Cancels the press on a swatch; false when no swatch is held. */
const abortSwatch = (): boolean => {
	if (swatchHold === null) return false
	letSwatchGo('abort')
	return true
}

/** The view of the swatches: each swatch shows its one element over the whole of its place. */
const swatchView: View = {
	name: SWATCH_CONTAINER,
	rect: () => ({left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight}),
	graph: () =>
		[...document.querySelectorAll<HTMLElement>(`[data-container="${SWATCH_CONTAINER}"][data-element]`)].map(
			shown => [shown.dataset.element ?? '', shown.getBoundingClientRect()] as const
		),
}

/**
 * Sets up, once, what every swatch shares: the pointer's movement, read by olduvai's pointer adapter,
 * as the two scalar sources of its axes; the presses and releases on the swatches; and the keys'
 * levels, from the hosting of the numbers.
 *
 * During a press on a swatch, `accepts` refuses the pointer's events, so that the pointermoves reach
 * the pointer adapter, which listens on window after the capture phase. The release still reaches the
 * listener, as an input with no hit.
 */
const startSwatchHosting = (levels: SwatchSources['levels']): SwatchSources => {
	const pointer = fromPointer(machine, window)
	const axes = [axis(machine, pointer.movement, 0), axis(machine, pointer.movement, 1)] as const

	let primary = true
	window.addEventListener(
		'pointerdown',
		event => {
			primary = event.button === 0 && event.isPrimary
		},
		{capture: true}
	)

	const accepts = (hit: Hit): boolean => {
		const entry = hit.element === undefined ? undefined : swatches.get(hit.element)
		return (
			primary &&
			swatchHold === null &&
			hit.container === SWATCH_CONTAINER &&
			entry !== undefined &&
			!entry.element.disabled() &&
			!host.claimed(SWATCH_CONTAINER)
		)
	}

	const press = (id: string): void => {
		const entry = swatches.get(id)
		if (entry === undefined) return
		const {element, color} = entry
		const active = document.activeElement
		if (active instanceof HTMLElement && element.root()?.contains(active) !== true) active.blur()
		focusOnPress(element.root())
		color.follow()
		swatchHold = {id, moved: false}
		entry.controls.push({kind: 'press', to: color.group, values: color.substrate.current()})
		showSwatchDrag()
	}

	host.listen(
		window,
		(input: ContainerInput) => {
			if (input.kind === 'down' && input.hit?.container === SWATCH_CONTAINER && input.hit.element !== undefined)
				press(input.hit.element)
			if (input.kind !== 'up' || swatchHold === null) return
			const moved = swatchHold.moved
			const entry = letSwatchGo('release')
			if (!moved) entry?.element.click()
		},
		{accepts, capture: true}
	)
	host.registerView(swatchView)

	// A rule that turns on or off during a press changes the channels the overlay shows.
	machine.output(router.changes(), () => {
		if (swatchHold !== null) showSwatchDrag()
	})

	return {axes, levels}
}

let swatchSources: SwatchSources | undefined

/**
 * Registers the swatch `id`, and starts the hosting of the swatches on the first call. The swatch's
 * root carries `data-container` set to `SWATCH_CONTAINER` and `data-element` set to `id`.
 *
 * The registration is the pick-up of the swatch's instrument, `displaceValues` over h, s, v and a,
 * named `tq-swatch:{id}`: it opens the instrument's ports, binds the pointer's x to `s` and y to `v`,
 * and declares the rules of `swatchRouting`. They are declared now and not at the press, because the
 * router takes a key that no rule watched before as up until it changes: Shift held before the press
 * then turns the hue from the first pixel. A press holds the group of the swatch's color substrate,
 * from the press to the release, whatever the rules do in between. The pointer is locked from the
 * first change of the color to the release, whichever channel the drag is on.
 */
export const registerSwatch = (id: string, element: SwatchElement): SwatchRegistration => {
	hosting ??= startHosting()
	swatchSources ??= startSwatchHosting(hosting.swatchLevels)
	const name = `tq-swatch:${id}`
	const color = colorSubstrate(machine, router, `tq-color:${id}`, element)
	const {ports, close} = openValuePorts(router, name, CHANNELS)
	const unroute = routeSwatch(router, ports, swatchSources, swatchRouting(element.alpha()))
	const controls = machine.pushChannel<ValuesControl>(`${name}:controls`)
	const hand = pickUp(
		machine,
		name,
		displaceValues(CHANNELS, swatchDomains()),
		valuesGrip(CHANNELS),
		inputsOf(machine, ports, from(machine, controls)),
		Object.values(color.substrate.targets)
	)
	const unwatch = machine.output(hand.attrsStream(), state => {
		const held = swatchHold
		if (held?.id !== id || held.moved || state.moved.length === 0) return
		held.moved = true
		requestLock(element.root())
		showSwatchDrag()
	})
	swatches.set(id, {element, color, ports, controls})
	return {
		changed: color.follow,
		remove: () => {
			if (swatchHold?.id === id) letSwatchGo('abort')
			swatches.delete(id)
			unwatch()
			hand.drop()
			unroute()
			close()
			controls.close()
			color.dispose()
		},
	}
}
