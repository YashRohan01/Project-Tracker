export interface User {
  id: string
  name: string
  email: string
  publicUrl: string
  avatarColor: string
}

export interface Stage {
  id: string
  projectId: string
  /** null = the project's own top-level board; set = a story's/epic's own drill-down board. */
  ownerTicketId: string | null
  name: string
  order: number
}

export type IssueType = 'epic' | 'story' | 'task' | 'bug' | 'release'
export type Priority = 'Low' | 'Medium' | 'High'

export type ProjectStatus = 'active' | 'archived'

export interface Project {
  id: string
  key: string
  name: string
  publicUrl: string
  purpose: string | null
  description: string
  creatorId: string
  status: ProjectStatus
  memberIds: string[]
  /** When each member was added to the project, by user id; null if it predates tracking. */
  memberJoinedAt?: Record<string, string | null>
  stageIds: string[]
  /** The linked repository as "owner/name", or null. */
  githubRepo: string | null
  createdAt: string
  updatedAt: string
}

export interface Ticket {
  id: string
  key: string
  projectId: string
  stageId: string
  type: IssueType
  title: string
  description: string
  priority: Priority
  startDate: string | null
  dueDate: string | null
  reporterId: string
  assignedToIds: string[]
  reportToId: string | null
  epicId: string | null
  storyId: string | null
  parentId: string | null
  /** Only meaningful on an epic: the release it's been slotted into, if any. */
  releaseId: string | null
  linkedTicketIds: string[]
  storyPoints: number | null
  createdAt: string
  updatedAt: string
  labels: string[]
}

export type CommentFormat = 'text' | 'markdown'

export interface CommentReaction {
  emoji: string
  userIds: string[]
}

export interface Comment {
  id: string
  ticketId: string
  authorId: string
  /** Set on a reply: the comment it answers, which may itself be a reply. */
  parentId: string | null
  text: string
  format: CommentFormat
  createdAt: string
  /** When its author last changed it; null if never edited. */
  editedAt: string | null
  reactions: CommentReaction[]
}

export interface Attachment {
  id: string
  ticketId: string
  /** Editable display title; `fileName` is the original upload's name. */
  name: string
  fileName: string
  comment: string | null
  sizeBytes: number
  uploadedById: string
  uploadedAt: string
}

export interface ProjectAttachment {
  id: string
  projectId: string
  title: string
  comment: string | null
  fileName: string
  sizeBytes: number
  uploadedById: string
  uploadedAt: string
}

export type TimelineEntryType = 'stage_change' | 'comment' | 'field_edit' | 'created'

export interface TimelineEntry {
  id: string
  ticketId: string
  type: TimelineEntryType
  actorId: string
  details: string
  timestamp: string
}
