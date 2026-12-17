import type { Project, Stage } from '../types'
import type { UserWorkload } from './workload'

const MARGIN_X = 14
const PAGE_WIDTH = 210
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2

const GRAY_HEADER: [number, number, number] = [229, 229, 229]
const GRAY_SUBHEADER: [number, number, number] = [238, 238, 238]
const GRID_LINE: [number, number, number] = [210, 210, 210]

function slug(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function titleBar(doc: any, text: string, y: number): number {
  doc.setFillColor(...GRAY_HEADER)
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, 10, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(20)
  doc.text(text, MARGIN_X + 3, y + 7)
  doc.setFont('helvetica', 'normal')
  return y + 10
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sectionHeader(doc: any, text: string, y: number): number {
  doc.setFillColor(...GRAY_SUBHEADER)
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(20)
  doc.text(text, MARGIN_X + 3, y + 5.5)
  doc.setFont('helvetica', 'normal')
  return y + 8
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function emptyNote(doc: any, text: string, y: number): number {
  doc.setFontSize(9)
  doc.setTextColor(130)
  doc.text(text, MARGIN_X + 2, y + 6)
  return y + 12
}

/**
 * Builds and downloads a standalone PDF of one user's workload report — the
 * same data shown on the Reports > User-wise > [user] page — styled as a
 * boxed document (gray section bars, bordered field/table grids) rather than
 * a plain text dump. jsPDF and its autotable plugin are loaded on demand so
 * they never bloat the main bundle for people who never click "Download as
 * PDF".
 */
export async function downloadUserWorkloadPdf(workload: UserWorkload, stages: Stage[], projects: Project[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF()
  doc.setProperties({ title: `${workload.user.name} - Workload Report` })

  let y = 14
  y = titleBar(doc, `${workload.user.name} - Workload report`, y)
  y += 6

  doc.setFontSize(9)
  doc.setTextColor(110)
  doc.text(
    `Generated ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`,
    MARGIN_X,
    y,
  )
  y += 6

  y = sectionHeader(doc, 'Overview', y)
  autoTable(doc, {
    startY: y,
    theme: 'grid',
    body: [
      ['Name', workload.user.name],
      ['Email', workload.user.email],
      ['Open story points', String(workload.openPoints)],
      ['Active projects', String(workload.projectCount)],
      ['Open tickets', String(workload.openTicketCount)],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 55, fillColor: [249, 249, 249] } },
    styles: { fontSize: 10, cellPadding: 3, lineColor: GRID_LINE, lineWidth: 0.2, textColor: 30 },
    margin: { left: MARGIN_X, right: MARGIN_X },
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 8

  y = sectionHeader(doc, `Active Projects (${workload.activeProjects.length})`, y)
  if (workload.activeProjects.length > 0) {
    autoTable(doc, {
      startY: y,
      theme: 'grid',
      head: [['Project', 'Key', 'Open tickets here']],
      body: workload.activeProjects.map((p) => [
        p.name,
        p.key,
        String(workload.openTickets.filter((t) => t.projectId === p.id).length),
      ]),
      headStyles: { fillColor: GRAY_SUBHEADER, textColor: 20, fontStyle: 'bold', lineColor: GRID_LINE, lineWidth: 0.2 },
      styles: { fontSize: 9, cellPadding: 2.5, lineColor: GRID_LINE, lineWidth: 0.2, textColor: 30 },
      margin: { left: MARGIN_X, right: MARGIN_X },
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 8
  } else {
    y = emptyNote(doc, 'Not a member of any active project.', y)
  }

  y = sectionHeader(doc, `Open Tickets (${workload.openTickets.length})`, y)
  if (workload.openTickets.length > 0) {
    autoTable(doc, {
      startY: y,
      theme: 'grid',
      head: [['Key', 'Type', 'Title', 'Project', 'Stage', 'Points']],
      body: workload.openTickets.map((t) => {
        const stage = stages.find((s) => s.id === t.stageId)
        const project = projects.find((p) => p.id === t.projectId)
        return [t.key, t.type, t.title, project?.name ?? '—', stage?.name ?? '—', String(t.storyPoints ?? '—')]
      }),
      headStyles: { fillColor: GRAY_SUBHEADER, textColor: 20, fontStyle: 'bold', lineColor: GRID_LINE, lineWidth: 0.2 },
      styles: { fontSize: 8.5, cellPadding: 2.5, lineColor: GRID_LINE, lineWidth: 0.2, textColor: 30 },
      columnStyles: { 2: { cellWidth: 45 } },
      margin: { left: MARGIN_X, right: MARGIN_X },
    })
  } else {
    emptyNote(doc, `No open tickets assigned to ${workload.user.name}.`, y)
  }

  doc.save(`${slug(workload.user.name)}-report.pdf`)
}
