/** A field a service named in its refusal. */
export interface FieldProblem {
  field: string
  message?: string
}

interface RefusalInit {
  status: number
  type?: string
  title?: string
  detail?: string
  errors?: FieldProblem[]
  correlationId?: string
  extensions?: Record<string, unknown>
}

/**
 * What a service (or the network) answered instead of the data: RFC 9457 problem details plus
 * `correlationId` and `errors[]` (001 contracts README, "Error shape").
 *
 * Status 0 is the client's own: `type` `unreachable` (a read that got no answer), `no-answer` (a write
 * that got none: it may or may not have been saved) or `reauth-needed` (the session could not be renewed).
 */
export class Refusal extends Error {
  readonly status: number
  /** The last segment of the problem `type` URL: `plan-archived`, `invalid-code`. */
  readonly type?: string
  readonly title?: string
  /** The service's own words, in English: matched, never shown (research R-806). */
  readonly detail?: string
  readonly errors: FieldProblem[]
  readonly correlationId?: string
  /** The problem's other members, as the service sent them: `endsAt` of `membership-still-active`. */
  readonly extensions: Record<string, unknown>

  constructor(init: RefusalInit) {
    super(init.title ?? `HTTP ${init.status}`)
    this.name = 'Refusal'
    this.status = init.status
    this.type = init.type
    this.title = init.title
    this.detail = init.detail
    this.errors = init.errors ?? []
    this.correlationId = init.correlationId
    this.extensions = init.extensions ?? {}
  }
}

const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)

/** Services shape a field error as `{ field, message? }` (Nest), `"field: message"` (Spring) or a bare name (Catalog's `fields`). */
function fieldProblem(item: unknown): FieldProblem | null {
  if (typeof item === 'string') {
    const at = item.indexOf(':')
    return at > 0 ? { field: item.slice(0, at).trim(), message: item.slice(at + 1).trim() } : { field: item.trim() }
  }
  if (item && typeof item === 'object' && typeof (item as FieldProblem).field === 'string') {
    const { field, message } = item as FieldProblem
    return { field, message: text(message) }
  }
  return null
}

/** Any body becomes a `Refusal`; one that is not a problem keeps only the status. */
export function parseProblem(status: number, body: unknown): Refusal {
  if (!body || typeof body !== 'object') return new Refusal({ status })
  const problem = body as Record<string, unknown>
  const type = text(problem.type)?.split('/').pop()
  const named = [problem.errors, problem.fields].flatMap((list) => (Array.isArray(list) ? list : []))
  const errors = named.map(fieldProblem).filter((item): item is FieldProblem => item !== null)
  return new Refusal({
    status,
    type,
    title: text(problem.title),
    detail: text(problem.detail),
    errors,
    correlationId: text(problem.correlationId),
    extensions: problem,
  })
}

export async function refusalFrom(response: Response): Promise<Refusal> {
  const body: unknown = await response.json().catch(() => null)
  return parseProblem(response.status, body)
}
