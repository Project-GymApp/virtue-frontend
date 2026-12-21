import { outcome, refusedOr, type Messages } from '@/lib/forms'

/** Nothing is shown as done without an answer: the screen has read the state again by then (015 console-api). */
const NO_ANSWER = 'No recibimos respuesta y no sabemos si se guardó. Ya volvimos a leer el estado actual: revísalo antes de repetir.'

const withDefaults = (messages: Messages = {}): Messages => ({ ...messages, types: { 'no-answer': NO_ANSWER, ...messages.types } })

export const refused = (error: unknown, messages?: Messages) => refusedOr(error, withDefaults(messages))
export const attempt = (work: () => Promise<unknown>, messages?: Messages) => outcome(work, withDefaults(messages))
