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
 */
import {
	booleanType,
	createHost,
	displacementGrip,
	displacementInstrument,
	endoType,
	from,
	fromKeyboard,
	gripType,
	heldPerformer,
	or,
	pickUp,
	port,
	scalarType,
	signature,
	sum,
} from 'olduvai'
import type {ContainerInput, DisplacementFeed, DisplacementState, Domain, Endo, Hit, Pt, Signature, Source} from 'olduvai'
import {type Readable, writable} from 'svelte/store'

import {snapTo} from './number/domain'
import {jump} from './number/jump'
import type {JumpInput} from './number/jump'
import {scrub} from './number/scrub'
import type {ScrubAttrs} from './number/scrub'
import {keyFactor, step} from './number/step'
import type {KeyIncrement, StepInput} from './number/step'

/** The package's one olduvai host: every widget registers its targets and views here. */
export const host = createHost()

export const {machine, router} = host

/** The keys the number instruments read, named as `KeyboardEvent.key` names them. */
export const KEYS = ['Alt', 'Shift', 'q', 'ArrowUp', 'ArrowDown', 'Escape', 'Enter'] as const

/** The container every InputNumber declares with `data-container`; each one is an element of it. */
export const NUMBER_CONTAINER = 'tq-number'

/** The name of the held target of the number element `id`. */
export const numberTarget = (id: string): string => `${NUMBER_CONTAINER}:${id}`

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

/** Whether the keys that modulate the number instruments are down. */
const levels = {slower: false, faster: false, snap: false}

type Entry = {readonly element: NumberElement; readonly performer: ReturnType<typeof heldPerformer<Endo<number>>>}

const numbers = new Map<string, Entry>()

/**
 * The press in progress on a number element. `pointer` is where the pointer is, accumulated from its
 * movements while the pointer is locked. `applied` becomes true at the first value Scrub sends.
 * `unsnapped` is the value Scrub's commands lead to before snapping, or null before the first one: the
 * next command applies to it, so that a drag goes on moving under the snap, as Tweeq's does.
 */
type Hold = {
	readonly id: string
	readonly name: string
	pointer: Pt
	applied: boolean
	locked: boolean
	unsnapped: number | null
}

let hold: Hold | null = null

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
	machine.output(scrubHand.attrsStream(), state => scrubbed.set(state))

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

	const abort = (): void => {
		if (hold === null) return
		hold = null
		feed({kind: 'abort'})
		jumpInputs.push({kind: 'undo'})
		unlockPointer()
	}
	wire('number:abort', PRESSES, keyboard.keys.Escape.presses, abort)

	const begin = (id: string, x: number, y: number): void => {
		const entry = numbers.get(id)
		if (entry === undefined) return
		const {element} = entry
		// The press is taken before the browser acts on it, which also keeps the focus where it was:
		// a field that had it loses it, unless it is the one pressed.
		const active = document.activeElement
		if (active instanceof HTMLElement && element.root()?.contains(active) !== true) active.blur()
		const name = numberTarget(id)
		const p = {x, y}
		hold = {id, name, pointer: p, applied: false, locked: false, unsnapped: null}
		const {chart} = element.domain()
		const before = element.read()
		jumpInputs.push({kind: 'press', to: name, chart, x, value: before, bar: element.jumps(), focused: element.focused()})
		// Scrub starts from the value after the jump; an abort brings it back there, then Jump's undo to `before`.
		feed({kind: 'gain', value: gainOf(element)})
		feed({kind: 'feed', input: {kind: 'move', p}, to: null})
		feed({kind: 'feed', input: {kind: 'press', target: {chart, value: element.read()}}, to: name})
	}

	const end = (): void => {
		const found = held()
		hold = null
		if (found === undefined) return
		const {current, element} = found
		feed({kind: 'feed', input: {kind: 'release'}, to: current.name})
		unlockPointer()
		// Provisional rule, recorded in the plan as an open decision: a press during which Scrub sent no
		// value counts as a click. The jump it made is taken back and the text input gets the focus.
		if (current.applied) {
			jumpInputs.push({kind: 'forget'})
		} else {
			jumpInputs.push({kind: 'undo'})
			element.focusText()
		}
	}

	// The browser's zoom scales the pointer's movements, which pointer lock reports unscaled.
	const zoom = (): number =>
		window.outerWidth > 0 && window.innerWidth > 0 ? window.outerWidth / window.innerWidth : 1

	let primary = true
	const onPointerDown = (event: PointerEvent): void => {
		primary = event.button === 0 && event.isPrimary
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

	// Every InputNumber's root and grab zones, wherever they are on the page.
	const marked = `[data-container="${NUMBER_CONTAINER}"][data-element], [data-container="${NUMBER_CONTAINER}"] [data-element]`
	host.registerView({
		name: NUMBER_CONTAINER,
		rect: () => ({left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight}),
		graph: () =>
			[...document.querySelectorAll<HTMLElement>(marked)].map(
				shown => [shown.dataset.element ?? '', shown.getBoundingClientRect()] as const
			),
	})

	return {hands: [scrubHand, jumpHand, stepHand]}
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
	const {hands} = hosting
	for (const hand of hands) hand.reach(performer)
	return () => {
		if (hold?.id === id) hold = null
		for (const hand of hands) hand.leave(name)
		performer.dispose()
		numbers.delete(id)
	}
}
