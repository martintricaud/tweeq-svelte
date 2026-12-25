import {createHost} from 'olduvai'

/** The package's one olduvai host: every widget registers its targets and views here. */
export const host = createHost()

export const {machine, router} = host

// TODO(checkpoint 2): attach olduvai's keyboard adapter here, as
// `fromKeyboard(machine, window, keys)`, once olduvai exports it.
