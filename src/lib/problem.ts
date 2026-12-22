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

export class Refusal extends Error {
  readonly status: number
  readonly type?: string
  readonly title?: string
  readonly detail?: string
  readonly errors: FieldProblem[]
  readonly correlationId?: string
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
