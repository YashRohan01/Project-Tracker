import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ApiError,
  attachmentsApi,
  authApi,
  commentsApi,
  projectAttachmentsApi,
  projectsApi,
  refreshAccessToken,
  setAccessToken,
  stagesApi,
  ticketsApi,
  timelineApi,
  tokenSubject,
  usersApi,
  watchAccessToken,
} from '../lib/api'
import { AppLoadingSkeleton } from '../components/PageSkeletons'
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

// How often the app silently re-syncs with the backend so changes made by
// other people (or in another tab) show up without a manual page refresh. Once a
// minute is enough on top of the sync on focus, and is kind to free hosting.
const POLL_INTERVAL_MS = 60_000
// Don't let a background sync land right after a local edit: the response
// could predate it and briefly roll the UI back.
const MUTATION_QUIET_MS = 4_000

interface NewProjectInput {
  name: string
  key: string
  purpose: string
  description: string
  memberIds: string[]
}

interface NewProjectAttachmentInput {
  title: string
  comment: string
  fileName: string
  sizeBytes: number
  dataUrl: string
}

interface AppState {
  currentUser: User
  users: User[]
  projects: Project[]
  stages: Stage[]
  tickets: Ticket[]
  comments: Comment[]
  attachments: Attachment[]
  projectAttachments: ProjectAttachment[]
  timeline: TimelineEntry[]
  loading: boolean
  error: string | null
  getUser: (id: string | null) => User | undefined
  getProject: (id: string) => Project | undefined
  getProjectBySlug: (projectSlug: string) => Project | undefined
  getProjectPath: (projectId: string, suffix?: string) => string
  getUserPath: (userId: string) => string
  moveTicket: (ticketId: string, stageId: string) => void
  updateTicket: (ticketId: string, patch: Partial<Ticket>, note?: string) => void
  changeTicketType: (ticketId: string, type: IssueType) => Promise<void>
  addTicket: (
    t: Omit<Ticket, 'id' | 'key' | 'createdAt' | 'updatedAt'>,
    options?: { skipTimelineRefresh?: boolean },
  ) => Promise<Ticket>
  refreshTimeline: () => Promise<void>
  deleteTicket: (ticketId: string) => void
  addComment: (ticketId: string, text: string, format: CommentFormat, parentId?: string | null) => void
  editComment: (commentId: string, text: string) => Promise<void>
  toggleReaction: (commentId: string, emoji: string) => void
  addAttachment: (
    ticketId: string,
    file: { name: string; fileName?: string; comment?: string; sizeBytes: number; dataUrl: string },
  ) => Promise<void>
  removeAttachment: (attachmentId: string) => void
  addStage: (projectId: string, name: string, insertIndex?: number, ownerTicketId?: string | null) => void
  renameStage: (stageId: string, name: string) => void
  removeStage: (stageId: string) => void
  reorderStages: (projectId: string, orderedStageIds: string[], ownerTicketId?: string | null) => void
  ensureBoardStages: (projectId: string, ownerTicketId: string) => Promise<Stage[]>
  addProject: (input: NewProjectInput) => Promise<Project>
  setProjectStatus: (projectId: string, status: Project['status']) => void
  updateProjectDetails: (projectId: string, patch: { purpose?: string; description?: string }) => void
  addProjectAttachment: (projectId: string, input: NewProjectAttachmentInput) => Promise<void>
  removeProjectAttachment: (attachmentId: string) => void
  addProjectMember: (projectId: string, userId: string) => Promise<void>
  deleteProject: (projectId: string) => Promise<void>
  linkProjectGithub: (projectId: string, repo: string) => Promise<void>
  unlinkProjectGithub: (projectId: string) => Promise<void>
  isAuthenticated: boolean
  /** Called with the access token a login or sign-up returned. */
  signIn: (accessToken: string) => void
  signOut: () => Promise<void>
}

const AppContext = createContext<AppState | null>(null)

export function AppStoreProvider({ children }: { children: ReactNode }) {
  // Who's signed in, taken from the access token. On a page load there's no token
  // yet: the first effect below asks for one using the session cookie.
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [sessionChecked, setSessionChecked] = useState(false)
  const [users, setUsers] = useState<User[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [comments, setComments] = useState<Comment[]>([])
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [projectAttachments, setProjectAttachments] = useState<ProjectAttachment[]>([])
  const [timeline, setTimeline] = useState<TimelineEntry[]>([])
  // Whose data is in the lists above; it isn't shown until it belongs to the current user.
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const loading = !sessionChecked || (currentUserId !== null && loadedUserId !== currentUserId)

  // Bumped by every local write so a background sync that started before it
  // (and may carry pre-write data) is thrown away instead of applied.
  const mutationRef = useRef({ version: 0, at: 0 })
  const touch = useCallback(() => {
    mutationRef.current = { version: mutationRef.current.version + 1, at: Date.now() }
  }, [])

  const fetchSnapshot = useCallback(async () => {
    const [users, projects, stages, tickets, comments, attachments, projectAttachments, timeline] =
      await Promise.all([
        usersApi.list(),
        projectsApi.list(),
        stagesApi.list(),
        ticketsApi.list(),
        commentsApi.list(),
        attachmentsApi.list(),
        projectAttachmentsApi.list(),
        timelineApi.list(),
      ])
    return { users, projects, stages, tickets, comments, attachments, projectAttachments, timeline }
  }, [])

  const applySnapshot = useCallback((snap: Awaited<ReturnType<typeof fetchSnapshot>>) => {
    setUsers(snap.users)
    setProjects(snap.projects)
    setStages(snap.stages)
    setTickets(snap.tickets)
    setComments(snap.comments)
    setAttachments(snap.attachments)
    setProjectAttachments(snap.projectAttachments)
    setTimeline(snap.timeline)
  }, [])

  const dropSession = useCallback(() => {
    setAccessToken(null)
    setLoadedUserId(null)
    applySnapshot({
      users: [],
      projects: [],
      stages: [],
      tickets: [],
      comments: [],
      attachments: [],
      projectAttachments: [],
      timeline: [],
    })
  }, [applySnapshot])

  useEffect(() => watchAccessToken((token) => setCurrentUserId(token ? tokenSubject(token) : null)), [])

  useEffect(() => {
    let cancelled = false
    refreshAccessToken()
      .then(() => {
        if (!cancelled) setSessionChecked(true)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Something went wrong while signing you in.')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  // Runs after signing in, and again if another tab signed in as someone else.
  useEffect(() => {
    if (!currentUserId) return
    let cancelled = false
    fetchSnapshot()
      .then((snap) => {
        if (cancelled) return
        applySnapshot(snap)
        setLoadedUserId(currentUserId)
      })
      .catch((err) => {
        if (cancelled) return
        // Rejected even after a refresh attempt: the session is really over.
        if (err instanceof ApiError && err.status === 401) dropSession()
        else setError(err instanceof Error ? err.message : "Your projects couldn't be loaded.")
      })
    return () => {
      cancelled = true
    }
  }, [currentUserId, attempt, fetchSnapshot, applySnapshot, dropSession])

  // Keep data live: re-sync on an interval and whenever the tab regains focus
  // or the connection comes back, so nothing needs a manual page refresh.
  useEffect(() => {
    if (!currentUserId || loading || error) return
    let stopped = false
    let syncing = false
    const sync = async () => {
      if (stopped || syncing || document.visibilityState !== 'visible') return
      if (Date.now() - mutationRef.current.at < MUTATION_QUIET_MS) return
      syncing = true
      const startedAt = mutationRef.current.version
      try {
        const snap = await fetchSnapshot()
        if (!stopped && mutationRef.current.version === startedAt) applySnapshot(snap)
      } catch (err) {
        // Transient failures are fine - the next tick retries. Only a
        // definitive auth failure (refresh already tried) ends the session.
        if (err instanceof ApiError && err.status === 401) dropSession()
      } finally {
        syncing = false
      }
    }
    const timer = window.setInterval(sync, POLL_INTERVAL_MS)
    window.addEventListener('focus', sync)
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('focus', sync)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [currentUserId, loading, error, dropSession, fetchSnapshot, applySnapshot])

  const ANONYMOUS_USER: User = {
    id: '',
    name: 'Not signed in',
    email: '',
    publicUrl: '',
    avatarColor: '#62707c',
  }

  const currentUser =
    (currentUserId ? users.find((u) => u.id === currentUserId) : null) ??
    ANONYMOUS_USER

  const isAuthenticated = currentUserId !== null

  const signOut = useCallback(async () => {
    try {
      await authApi.logout()
    } catch (err) {
      // The session cookie is still good, so don't pretend otherwise.
      alert(err instanceof Error ? `You're still signed in. ${err.message}` : "You're still signed in. Please try again.")
      return
    }
    dropSession()
  }, [dropSession])

  const refreshTimeline = useCallback(async () => {
    try {
      setTimeline(await timelineApi.list())
    } catch {
      // non-fatal: activity feed just stays stale until next successful refresh
    }
  }, [])

  const getUser = useCallback((id: string | null) => (id ? users.find((u) => u.id === id) : undefined), [users])
  const getProject = useCallback((id: string) => projects.find((p) => p.id === id), [projects])

  // Project slugs are globally unique (enforced backend-side, see
  // ProjectService), so a /project/<project-slug> URL resolves the project
  // purely by its slug. Kept from already-loaded store state (fetched before
  // routes render).
  const getProjectBySlug = useCallback(
    (projectSlug: string) => projects.find((p) => p.publicUrl === projectSlug),
    [projects],
  )

  const getProjectPath = useCallback(
    (projectId: string, suffix = '') => {
      const project = projects.find((p) => p.id === projectId)
      if (!project) return '/'
      return `/project/${project.publicUrl}${suffix}`
    },
    [projects],
  )

  const getUserPath = useCallback(
    (userId: string) => {
      const user = users.find((u) => u.id === userId)
      return user ? `/${user.publicUrl}` : '/'
    },
    [users],
  )

  const moveTicket = useCallback(
    (ticketId: string, stageId: string) => {
      touch()
      const optimisticUpdatedAt = new Date().toISOString()
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, stageId, updatedAt: optimisticUpdatedAt } : t)),
      )
      ticketsApi
        .update(ticketId, { stageId })
        .then((updated) => {
          setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)))
          refreshTimeline()
        })
        .catch(() => refreshTimeline())
    },
    [refreshTimeline, touch],
  )

  // Lazily loads (and auto-seeds, on the backend, as a copy of the project's
  // own stages) a story's or epic's independent drill-down board stages, then
  // merges them into the shared `stages` list so every board reads from one
  // place. Safe to call repeatedly — later calls just refresh in place.
  const ensureBoardStages = useCallback(async (projectId: string, ownerTicketId: string) => {
    const fetched = await stagesApi.listForTicket(projectId, ownerTicketId)
    // A background sync that started before this board was seeded doesn't
    // have its stages yet; mark this as a local write so it's discarded.
    touch()
    setStages((prev) => {
      const byId = new Map(prev.map((s) => [s.id, s]))
      for (const s of fetched) byId.set(s.id, s)
      return Array.from(byId.values())
    })
    return fetched
  }, [touch])

  // A task/bug that just landed under a story sits on that story's own board
  // (which the backend may have just created), so make sure it's loaded.
  const loadBoardOf = useCallback((ticket: Ticket) => {
    if ((ticket.type === 'task' || ticket.type === 'bug') && ticket.storyId) {
      ensureBoardStages(ticket.projectId, ticket.storyId).catch(() => {})
    }
  }, [ensureBoardStages])

  const updateTicket = useCallback(
    (ticketId: string, patch: Partial<Ticket>, note?: string) => {
      touch()
      const optimisticUpdatedAt = new Date().toISOString()
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, ...patch, updatedAt: optimisticUpdatedAt } : t)),
      )
      ticketsApi
        .update(ticketId, { ...patch, note })
        .then((updated) => {
          setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)))
          if ('storyId' in patch) loadBoardOf(updated)
          refreshTimeline()
        })
        .catch(() => refreshTimeline())
    },
    [refreshTimeline, loadBoardOf, touch],
  )

  // Not optimistic: the backend decides the ticket's new stage (a story and a
  // task live on different boards) and can refuse the change, e.g. for a story
  // that still has tasks under it. Throws with the reason when it does.
  const changeTicketType = useCallback(
    async (ticketId: string, type: IssueType) => {
      const before = tickets.find((t) => t.id === ticketId)
      touch()
      const updated = await ticketsApi.update(ticketId, {
        type,
        note: before ? `changed the type from ${before.type} to ${type}` : undefined,
      })
      touch()
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)))
      loadBoardOf(updated)
      refreshTimeline()
    },
    [tickets, refreshTimeline, loadBoardOf, touch],
  )

  const addTicket = useCallback(
    async (t: Omit<Ticket, 'id' | 'key' | 'createdAt' | 'updatedAt'>, options?: { skipTimelineRefresh?: boolean }) => {
      touch()
      const created = await ticketsApi.create(
        {
          projectId: t.projectId,
          stageId: t.stageId,
          type: t.type,
          title: t.title,
          description: t.description,
          priority: t.priority,
          startDate: t.startDate,
          dueDate: t.dueDate,
          assignedToIds: t.assignedToIds,
          reportToId: t.reportToId,
          epicId: t.epicId,
          storyId: t.storyId,
          parentId: t.parentId,
          releaseId: t.releaseId,
          linkedTicketIds: t.linkedTicketIds,
          storyPoints: t.storyPoints,
          labels: t.labels,
        },
      )
      setTickets((prev) => [...prev, created])
      if (!options?.skipTimelineRefresh) await refreshTimeline()
      return created
    },
    [refreshTimeline, touch],
  )

  const deleteTicket = useCallback((ticketId: string) => {
    touch()
    setTickets((prev) => prev.filter((t) => t.id !== ticketId))
    setComments((prev) => prev.filter((c) => c.ticketId !== ticketId))
    setAttachments((prev) => prev.filter((a) => a.ticketId !== ticketId))
    setTimeline((prev) => prev.filter((tl) => tl.ticketId !== ticketId))
    ticketsApi.remove(ticketId).catch(() => {})
  }, [touch])

  const addComment = useCallback(
    (ticketId: string, text: string, format: CommentFormat, parentId?: string | null) => {
      touch()
      commentsApi
        .create(ticketId, text, format, parentId)
        .then((comment) => {
          setComments((prev) => [...prev, comment])
          refreshTimeline()
        })
    },
    [refreshTimeline, touch],
  )

  // Optimistic, rolled back (and rethrown) if the server refuses it.
  const editComment = useCallback(
    async (commentId: string, text: string) => {
      const before = comments.find((c) => c.id === commentId)
      if (!before || before.text === text) return
      touch()
      setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, text, editedAt: new Date().toISOString() } : c)))
      try {
        const updated = await commentsApi.update(commentId, text)
        touch()
        setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)))
      } catch (err) {
        setComments((prev) => prev.map((c) => (c.id === commentId ? before : c)))
        throw err
      }
    },
    [comments, touch],
  )

  // Optimistic: the chip flips right away, then settles on the server's copy.
  // Each person gets one reaction per comment; a different one needs the
  // current one removed first.
  const toggleReaction = useCallback(
    (commentId: string, emoji: string) => {
      const comment = comments.find((c) => c.id === commentId)
      if (!comment || !currentUserId) return
      const reacted = !!comment.reactions.find((r) => r.emoji === emoji)?.userIds.includes(currentUserId)
      if (!reacted && comment.reactions.some((r) => r.userIds.includes(currentUserId))) return
      touch()
      setComments((prev) =>
        prev.map((c) => {
          if (c.id !== commentId) return c
          const reactions = c.reactions.some((r) => r.emoji === emoji)
            ? c.reactions.map((r) =>
                r.emoji !== emoji
                  ? r
                  : { ...r, userIds: reacted ? r.userIds.filter((id) => id !== currentUserId) : [...r.userIds, currentUserId] },
              )
            : [...c.reactions, { emoji, userIds: [currentUserId] }]
          return { ...c, reactions: reactions.filter((r) => r.userIds.length > 0) }
        }),
      )
      const request = reacted ? commentsApi.removeReaction(commentId, emoji) : commentsApi.addReaction(commentId, emoji)
      request
        .then((updated) => {
          touch()
          setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)))
        })
        .catch(() => {
          // Put back what the server has rather than leave a reaction that didn't stick.
          setComments((prev) => prev.map((c) => (c.id === commentId ? comment : c)))
        })
    },
    [comments, currentUserId, touch],
  )

  const addAttachment = useCallback(
    async (
      ticketId: string,
      file: { name: string; fileName?: string; comment?: string; sizeBytes: number; dataUrl: string },
    ) => {
      touch()
      try {
        const attachment = await attachmentsApi.create({ ticketId, ...file })
        setAttachments((prev) => [...prev, attachment])
        refreshTimeline()
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to upload attachment.')
      }
    },
    [refreshTimeline, touch],
  )

  const removeAttachment = useCallback((attachmentId: string) => {
    touch()
    setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
    attachmentsApi.remove(attachmentId).catch(() => {})
  }, [touch])

  const addStage = useCallback(
    (projectId: string, name: string, insertIndex?: number, ownerTicketId?: string | null) => {
      touch()
      stagesApi.create(projectId, name, insertIndex, ownerTicketId ?? null).then(async (created) => {
        if (!ownerTicketId) {
          // A project-board stage is also copied onto every story board in
          // the project (see StageService.create), so reload them all.
          try {
            const fresh = await stagesApi.list()
            touch()
            setStages(fresh)
            return
          } catch {
            // fall through to placing just the new stage
          }
        }
        setStages((prev) => {
          // Re-index siblings under the same owner (project-level or a specific
          // ticket's board) to make room, mirroring what the backend just did.
          const idx = created.order
          const withShifted = prev.map((s) =>
            s.projectId === projectId && s.ownerTicketId === (ownerTicketId ?? null) && s.order >= idx && s.id !== created.id
              ? { ...s, order: s.order + 1 }
              : s,
          )
          return withShifted.some((s) => s.id === created.id) ? withShifted : [...withShifted, created]
        })
      })
    },
    [touch],
  )

  const renameStage = useCallback((stageId: string, name: string) => {
    touch()
    setStages((prev) => prev.map((s) => (s.id === stageId ? { ...s, name } : s)))
    stagesApi.update(stageId, { name }).catch(() => {})
  }, [touch])

  const removeStage = useCallback((stageId: string) => {
    touch()
    setStages((prev) => prev.filter((s) => s.id !== stageId))
    stagesApi.remove(stageId).catch(() => {})
  }, [touch])

  const reorderStages = useCallback(
    (projectId: string, orderedStageIds: string[], ownerTicketId?: string | null) => {
      touch()
      const owner = ownerTicketId ?? null
      setStages((prev) =>
        prev.map((s) => {
          if (s.projectId !== projectId || s.ownerTicketId !== owner) return s
          const idx = orderedStageIds.indexOf(s.id)
          return idx === -1 ? s : { ...s, order: idx }
        }),
      )
      stagesApi.reorder(projectId, orderedStageIds, owner).catch(() => {})
    },
    [touch],
  )

  const addProject = useCallback(async (input: NewProjectInput) => {
    const created = await projectsApi.create(input)
    setProjects((prev) => [...prev, created])
    const freshStages = await stagesApi.list()
    setStages(freshStages)
    return created
  }, [])

  const setProjectStatus = useCallback((projectId: string, status: Project['status']) => {
    touch()
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, status } : p)))
    projectsApi.update(projectId, { status }).catch(() => {})
  }, [touch])

  const updateProjectDetails = useCallback((projectId: string, patch: { purpose?: string; description?: string }) => {
    touch()
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, ...patch } : p)))
    projectsApi.update(projectId, patch).catch(() => {})
  }, [touch])

  const addProjectAttachment = useCallback(async (projectId: string, input: NewProjectAttachmentInput) => {
    const attachment = await projectAttachmentsApi.create({
      projectId,
      title: input.title,
      comment: input.comment,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      dataUrl: input.dataUrl,
    })
    setProjectAttachments((prev) => [...prev, attachment])
  }, [])

  const removeProjectAttachment = useCallback((attachmentId: string) => {
    touch()
    setProjectAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
    projectAttachmentsApi.remove(attachmentId).catch(() => {})
  }, [touch])

  const replaceProject = useCallback((updated: Project) => {
    touch()
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
  }, [touch])

  const addProjectMember = useCallback(
    async (projectId: string, userId: string) => replaceProject(await projectsApi.addMember(projectId, userId)),
    [replaceProject],
  )

  const deleteProject = useCallback(async (projectId: string) => {
    await projectsApi.remove(projectId)
    setProjects((prev) => prev.filter((p) => p.id !== projectId))
  }, [])

  const linkProjectGithub = useCallback(
    async (projectId: string, repo: string) => replaceProject(await projectsApi.linkGithub(projectId, repo)),
    [replaceProject],
  )

  const unlinkProjectGithub = useCallback(
    async (projectId: string) => replaceProject(await projectsApi.unlinkGithub(projectId)),
    [replaceProject],
  )

  const value = useMemo<AppState>(
    () => ({
      currentUser,
      users,
      projects,
      stages,
      tickets,
      comments,
      attachments,
      projectAttachments,
      timeline,
      loading,
      error,
      getUser,
      getProject,
      getProjectBySlug,
      getProjectPath,
      getUserPath,
      moveTicket,
      updateTicket,
      changeTicketType,
      addTicket,
      refreshTimeline,
      deleteTicket,
      addComment,
      editComment,
      toggleReaction,
      addAttachment,
      removeAttachment,
      addStage,
      renameStage,
      removeStage,
      reorderStages,
      ensureBoardStages,
      addProject,
      setProjectStatus,
      updateProjectDetails,
      addProjectAttachment,
      removeProjectAttachment,
      addProjectMember,
      deleteProject,
      linkProjectGithub,
      unlinkProjectGithub,
      isAuthenticated,
      signIn: setAccessToken,
      signOut,
    }),
    [
      currentUser,
      isAuthenticated,
      users,
      projects,
      stages,
      tickets,
      comments,
      attachments,
      projectAttachments,
      timeline,
      loading,
      error,
      getUser,
      getProject,
      getProjectBySlug,
      getProjectPath,
      getUserPath,
      moveTicket,
      updateTicket,
      changeTicketType,
      addTicket,
      refreshTimeline,
      deleteTicket,
      addComment,
      editComment,
      toggleReaction,
      addAttachment,
      removeAttachment,
      addStage,
      renameStage,
      removeStage,
      reorderStages,
      ensureBoardStages,
      addProject,
      setProjectStatus,
      updateProjectDetails,
      addProjectAttachment,
      removeProjectAttachment,
      addProjectMember,
      deleteProject,
      linkProjectGithub,
      unlinkProjectGithub,
      signOut,
    ],
  )

  if (error) {
    return (
      <div className="h-screen w-screen grid place-items-center bg-canvas-base px-4">
        <div className="text-center max-w-sm">
          <p className="text-text-primary font-semibold mb-1">Lanework couldn't load</p>
          <p className="text-text-secondary text-sm mb-4">{error}</p>
          <button
            onClick={() => {
              setError(null)
              setAttempt((n) => n + 1)
            }}
            className="text-sm font-medium bg-brand text-on-brand rounded-full px-5 py-2 hover:bg-brand-hover"
          >
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (loading) return <AppLoadingSkeleton />

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useAppStore() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useAppStore must be used within AppStoreProvider')
  return ctx
}

export const priorityOrder: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 }
