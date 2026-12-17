import type {
  Attachment,
  Comment,
  CommentFormat,
  IssueType,
  Priority,
  Project,
  ProjectAttachment,
  Stage,
  Ticket,
  TimelineEntry,
  User,
} from '../types'

// The API always lives at the same address as the page (in development, Vite
// forwards /api to the backend), so the session cookie never crosses sites.
const API_BASE_URL = '/api/v1'

interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
  errors: unknown
}

export class ApiError extends Error {
  errors: unknown
  status: number
  constructor(message: string, errors: unknown, status: number) {
    super(message)
    this.name = 'ApiError'
    this.errors = errors
    this.status = status
  }
}

async function send<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", null, 0)
  }

  const envelope = (await res.json().catch(() => null)) as ApiEnvelope<T> | null
  if (!res.ok || !envelope?.success) {
    throw new ApiError(envelope?.message ?? `The server answered with an error (${res.status}).`, envelope?.errors, res.status)
  }
  return envelope.data
}

// The short-lived access token is held in memory only, never in localStorage, so
// nothing readable is left behind in the browser. A reload gets a new one using
// the session cookie, which scripts can't read.
let accessToken: string | null = null
let onTokenChange: (token: string | null) => void = () => {}

/** Lets the store mirror the token, which `request` replaces behind the scenes. */
export function watchAccessToken(listener: (token: string | null) => void): () => void {
  onTokenChange = listener
  return () => {
    onTokenChange = () => {}
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token
  onTokenChange(token)
}

/** Reads who a token belongs to, only to pick out "me" among the loaded users.
 * The backend checks the token's signature and expiry on every request, so
 * nothing security-relevant depends on this. */
export function tokenSubject(token: string): string | null {
  try {
    const [, payloadB64] = token.split('.')
    const payload = JSON.parse(atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: string }
    return payload.sub ?? null
  } catch {
    return null
  }
}

let refreshInFlight: Promise<string | null> | null = null

/**
 * Trades the session cookie for a new access token. Parallel callers share one
 * request, because each refresh also replaces the cookie. Resolves null when
 * nobody is signed in, and throws when the server couldn't be asked.
 */
export function refreshAccessToken(): Promise<string | null> {
  refreshInFlight ??= send<{ accessToken: string }>('/auth/refresh', { method: 'POST' })
    .then((data) => {
      setAccessToken(data.accessToken)
      return data.accessToken
    })
    .catch((err) => {
      if (!(err instanceof ApiError) || err.status !== 401) throw err
      setAccessToken(null)
      return null
    })
    .finally(() => {
      refreshInFlight = null
    })
  return refreshInFlight
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const askedAs = accessToken && tokenSubject(accessToken)
  try {
    return await send<T>(path, options)
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err
    // Expired access token: quietly get a new one and replay the request once,
    // unless another tab has signed in as someone else in the meantime.
    const fresh = await refreshAccessToken()
    if (!fresh || tokenSubject(fresh) !== askedAs) throw err
    return send<T>(path, options)
  }
}

export type OAuthProvider = 'google' | 'github'

export interface SignInOptions {
  providers: OAuthProvider[]
  passwordSignup: boolean
  signupCodeRequired: boolean
}

export interface Account {
  userId: string
  hasPassword: boolean
  /** False right after signing in with Google or GitHub, which is how a forgotten password is replaced. */
  needsCurrentPassword: boolean
  providers: OAuthProvider[]
  githubLogin: string | null
}

export const authApi = {
  options: () => send<SignInOptions>('/auth/options'),
  login: (email: string, password: string) =>
    send<{ accessToken: string }>('/auth/login', { method: 'POST', body: { email, password } }),
  register: (input: { name: string; email: string; password: string; signupCode: string }) =>
    send<{ accessToken: string }>('/auth/register', { method: 'POST', body: input }),
  logout: () => send<null>('/auth/logout', { method: 'POST' }),
  /** Not fetched: the browser itself has to go there. */
  oauthUrl: (provider: OAuthProvider) => `${API_BASE_URL}/auth/oauth/${provider}/login`,
  account: () => request<Account>('/auth/account'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<Account>('/auth/password', { method: 'POST', body: { currentPassword, newPassword } }),
  saveGithubToken: (token: string) => request<Account>('/auth/github-token', { method: 'PUT', body: { token } }),
  removeGithubToken: () => request<Account>('/auth/github-token', { method: 'DELETE' }),
}

export const usersApi = {
  list: () => request<User[]>('/users'),
  updatePublicUrl: (userId: string, publicUrl: string) =>
    request<User>(`/users/${userId}/public-url`, { method: 'PATCH', body: { publicUrl } }),
}

export const projectsApi = {
  list: () => request<Project[]>('/projects'),
  resolve: (projectSlug: string) => request<Project>(`/projects/resolve/${encodeURIComponent(projectSlug)}`),
  create: (input: {
    name: string
    key: string
    purpose: string
    description: string
    memberIds: string[]
  }) =>
    request<Project>('/projects', {
      method: 'POST',
      body: {
        name: input.name,
        key: input.key,
        purpose: input.purpose || null,
        description: input.description,
        memberIds: input.memberIds,
      },
    }),
  update: (
    projectId: string,
    patch: { name?: string; purpose?: string; description?: string; status?: 'active' | 'archived' },
  ) => request<Project>(`/projects/${projectId}`, { method: 'PATCH', body: patch }),
  remove: (projectId: string) => request<null>(`/projects/${projectId}`, { method: 'DELETE' }),
  addMember: (projectId: string, userId: string) =>
    request<Project>(`/projects/${projectId}/members`, { method: 'POST', body: { userId } }),
  linkGithub: (projectId: string, repo: string) =>
    request<Project>(`/projects/${projectId}/github`, { method: 'PUT', body: { repo } }),
  unlinkGithub: (projectId: string) => request<Project>(`/projects/${projectId}/github`, { method: 'DELETE' }),
  openPulls: (projectId: string) =>
    request<GitHubPullRequest[]>(`/projects/${projectId}/github/pulls`),
}

export interface GitHubPullRequest {
  number: number
  title: string
  url: string
  author: string
  authorAvatarUrl: string | null
  createdAt: string | null
  updatedAt: string | null
  draft: boolean
  headRef: string | null
  baseRef: string | null
}

export interface GitHubCommit {
  sha: string
  shortSha: string
  message: string
  url: string
  author: string
  authoredAt: string | null
  ticketKeys: string[]
}

export interface GitHubRepo {
  /** "owner/name" */
  fullName: string
  private: boolean
  description: string | null
  updatedAt: string | null
}

export const githubApi = {
  /** Repositories your saved token can read; a 409 means no token is saved yet. */
  listRepos: () => request<GitHubRepo[]>('/github/repos'),
}

export const projectAttachmentsApi = {
  list: () => request<ProjectAttachment[]>('/project-attachments'),
  create: (input: {
    projectId: string
    title: string
    comment: string
    fileName: string
    sizeBytes: number
    dataUrl: string
  }) =>
    request<ProjectAttachment>('/project-attachments', {
      method: 'POST',
      body: {
        projectId: input.projectId,
        title: input.title,
        comment: input.comment || null,
        fileName: input.fileName,
        sizeBytes: input.sizeBytes,
        dataUrl: input.dataUrl,
      },
    }),
  /** Lists leave out file contents; this fetches one file's, for downloading it. */
  get: (attachmentId: string) =>
    request<ProjectAttachment & { dataUrl: string }>(`/project-attachments/${attachmentId}`),
  remove: (attachmentId: string) => request<null>(`/project-attachments/${attachmentId}`, { method: 'DELETE' }),
}

export const stagesApi = {
  /** Every board's stages: each project's own board plus every story's/epic's
   * drill-down board, so a full reload never drops the latter. */
  list: () => request<Stage[]>('/stages?allBoards=true'),
  /** Fetches (auto-seeding on first call, as a copy of the project's own stages)
   * the independent stage set for a story's/epic's own drill-down board. */
  listForTicket: (projectId: string, ownerTicketId: string) =>
    request<Stage[]>(
      `/stages?projectId=${encodeURIComponent(projectId)}&ownerTicketId=${encodeURIComponent(ownerTicketId)}&seedForTicket=true`,
    ),
  create: (projectId: string, name: string, insertIndex?: number, ownerTicketId?: string | null) =>
    request<Stage>('/stages', { method: 'POST', body: { projectId, name, insertIndex, ownerTicketId } }),
  update: (stageId: string, patch: { name?: string }) =>
    request<Stage>(`/stages/${stageId}`, { method: 'PATCH', body: patch }),
  remove: (stageId: string) => request<null>(`/stages/${stageId}`, { method: 'DELETE' }),
  reorder: (projectId: string, orderedStageIds: string[], ownerTicketId?: string | null) =>
    request<Stage[]>('/stages/reorder', { method: 'POST', body: { projectId, orderedStageIds, ownerTicketId } }),
}

export interface TicketInput {
  projectId: string
  stageId: string
  type: IssueType
  title: string
  description: string
  priority: Priority
  startDate: string | null
  dueDate: string | null
  assignedToIds: string[]
  reportToId: string | null
  epicId: string | null
  storyId: string | null
  parentId: string | null
  releaseId: string | null
  linkedTicketIds: string[]
  storyPoints: number | null
  labels: string[]
}

export const ticketsApi = {
  list: () => request<Ticket[]>('/tickets'),
  create: (input: TicketInput) => request<Ticket>('/tickets', { method: 'POST', body: input }),
  update: (ticketId: string, patch: Partial<Ticket> & { note?: string }) =>
    request<Ticket>(`/tickets/${ticketId}`, { method: 'PATCH', body: patch }),
  remove: (ticketId: string) => request<null>(`/tickets/${ticketId}`, { method: 'DELETE' }),
  githubCommits: (ticketId: string) =>
    request<GitHubCommit[]>(`/tickets/${ticketId}/github/commits`),
}

export const commentsApi = {
  list: () => request<Comment[]>('/comments'),
  create: (ticketId: string, text: string, format: CommentFormat, parentId?: string | null) =>
    request<Comment>('/comments', { method: 'POST', body: { ticketId, text, format, parentId: parentId ?? null } }),
  update: (commentId: string, text: string) =>
    request<Comment>(`/comments/${commentId}`, { method: 'PATCH', body: { text } }),
  addReaction: (commentId: string, emoji: string) =>
    request<Comment>(`/comments/${commentId}/reactions`, { method: 'POST', body: { emoji } }),
  removeReaction: (commentId: string, emoji: string) =>
    request<Comment>(`/comments/${commentId}/reactions?emoji=${encodeURIComponent(emoji)}`, { method: 'DELETE' }),
}

export const attachmentsApi = {
  list: () => request<Attachment[]>('/attachments'),
  create: (input: { ticketId: string; name: string; fileName?: string; comment?: string; sizeBytes: number; dataUrl: string }) =>
    request<Attachment>('/attachments', { method: 'POST', body: input }),
  /** Lists leave out file contents; this fetches one file's, for downloading it. */
  get: (attachmentId: string) => request<Attachment & { dataUrl: string }>(`/attachments/${attachmentId}`),
  remove: (attachmentId: string) => request<null>(`/attachments/${attachmentId}`, { method: 'DELETE' }),
}

export const timelineApi = {
  list: () => request<TimelineEntry[]>('/timeline'),
}
