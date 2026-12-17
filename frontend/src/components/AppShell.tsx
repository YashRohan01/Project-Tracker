import { type ReactNode, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar } from './Avatar'
import { MAIN_AREA_ID } from './MainAreaOverlay'
import { APP_NAME, BrandMark } from './BrandLogo'
import { ThemeToggle } from './ThemeToggle'

const HEADER_HEIGHT = 56
const SIDEBAR_WIDTH = 240
const SIDEBAR_WIDTH_COLLAPSED = 64
const MOBILE_BREAKPOINT = 768

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < MOBILE_BREAKPOINT,
  )
  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const handler = () => setIsMobile(mql.matches)
    handler()
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])
  return isMobile
}

function UserAccountMenu() {
  const { currentUser, signOut } = useAppStore()
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full px-2.5 py-1 hover:bg-canvas-sunken transition-colors cursor-pointer"
      >
        <Avatar user={currentUser} size={30} />
        <div className="text-left hidden sm:block">
          <div className="text-sm font-medium text-text-primary leading-tight">{currentUser.name}</div>
        </div>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="text-text-subtle">
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 w-64 bg-canvas-surface rounded-md flyout-shadow border border-border-subtle p-3 z-50">
            <div className="flex items-center gap-3 pb-3 border-b border-border-subtle">
              <Avatar user={currentUser} size={36} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-text-primary truncate">{currentUser.name}</div>
                <div className="text-xs text-text-subtle truncate">{currentUser.email}</div>
              </div>
            </div>

            <div className="py-2 border-b border-border-subtle">
              <Link
                to={`/${currentUser.publicUrl}`}
                onClick={() => setOpen(false)}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs text-text-primary font-medium rounded hover:bg-canvas-sunken transition-colors cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
                  <circle cx="8" cy="5.5" r="2.75" />
                  <path d="M2.5 14c.6-3 2.7-4.8 5.5-4.8s4.9 1.8 5.5 4.8" strokeLinecap="round" />
                </svg>
                <span>My Profile</span>
              </Link>
              <Link
                to="/settings"
                onClick={() => setOpen(false)}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs text-text-primary font-medium rounded hover:bg-canvas-sunken transition-colors cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
                  <circle cx="8" cy="8" r="2.2" />
                  <path d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M3.4 12.6l1.3-1.3M11.3 4.7l1.3-1.3" strokeLinecap="round" />
                </svg>
                <span>Settings</span>
              </Link>
            </div>

            <div className="pt-2">
              <button
                onClick={() => {
                  signOut()
                  setOpen(false)
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs text-destructive-text font-medium rounded hover:bg-destructive-bg transition-colors cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Sidebar({
  collapsed,
  onToggle,
  isMobile,
  mobileOpen,
  onNavigate,
}: {
  collapsed: boolean
  onToggle: () => void
  isMobile: boolean
  mobileOpen: boolean
  onNavigate: () => void
}) {
  const { projects, getProjectPath } = useAppStore()
  const location = useLocation()
  // useParams() only resolves inside the <Routes> tree; Sidebar sits above it in
  // AppShell, so the active project must be parsed from the path directly instead.
  // Project URLs are /project/<project-slug>[/board].
  const activeProjectSlug = location.pathname.startsWith('/project/')
    ? location.pathname.split('/')[2]
    : undefined
  // Only the bare list page lights up "Projects" — once a specific project is
  // active, that project's own row is the one that should be highlighted,
  // not both at once.
  const onProjectsList = location.pathname === '/'
  const projs = projects.filter((p) => p.status !== 'archived')
  const effectiveCollapsed = !isMobile && collapsed

  return (
    <aside
      className={`fixed left-0 bg-nav-bg text-white/90 flex flex-col shrink-0 z-40 transition-[width,transform] duration-150 ${
        isMobile ? (mobileOpen ? 'translate-x-0' : '-translate-x-full') : 'translate-x-0'
      }`}
      style={{
        top: HEADER_HEIGHT,
        bottom: 0,
        width: isMobile ? SIDEBAR_WIDTH : effectiveCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH,
      }}
    >
      {!isMobile && (
        <div className={`flex items-center px-2 pt-2 ${effectiveCollapsed ? 'justify-center' : 'justify-end'}`}>
          <button
            onClick={onToggle}
            className="w-7 h-7 grid place-items-center text-white/60 hover:text-white hover:bg-white/10 rounded transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              className={`transition-transform ${collapsed ? 'rotate-180' : ''}`}
            >
              <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
      <nav className="px-2 pt-1">
        <NavLink
          to="/"
          active={onProjectsList}
          collapsed={effectiveCollapsed}
          label="Projects"
          onClick={onNavigate}
        >
          <IconGrid />
        </NavLink>
        <NavLink
          to="/my-work"
          active={location.pathname.startsWith('/my-work')}
          collapsed={effectiveCollapsed}
          label="My Tickets"
          onClick={onNavigate}
        >
          <IconMyWork />
        </NavLink>
        <NavLink
          to="/reports"
          active={location.pathname.startsWith('/reports')}
          collapsed={effectiveCollapsed}
          label="Reports"
          onClick={onNavigate}
        >
          <IconReport />
        </NavLink>
      </nav>
      {!effectiveCollapsed && (
        <div className="mt-4 px-3 text-[11px] font-bold uppercase tracking-wide text-white/60">Your project boards</div>
      )}
      <div className={`mt-1 px-2 flex-1 overflow-y-auto ${effectiveCollapsed ? 'text-center' : ''}`}>
        {projs.map((p) => {
          const active = activeProjectSlug === p.publicUrl
          return (
            <Link
              key={p.id}
              to={getProjectPath(p.id, '/board')}
              title={p.name}
              onClick={onNavigate}
              className={`flex items-center gap-2 rounded px-2.5 py-2 text-sm mb-0.5 transition-colors ${
                effectiveCollapsed ? 'justify-center px-0' : ''
              } ${active ? 'bg-white/15 text-white font-medium' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
            >
              <span
                className="w-6 h-6 rounded grid place-items-center text-[10px] font-bold shrink-0 bg-white/10"
              >
                {p.key.slice(0, 2)}
              </span>
              {!effectiveCollapsed && <span className="truncate">{p.name}</span>}
            </Link>
          )
        })}
      </div>
    </aside>
  )
}

function NavLink({
  to,
  active,
  children,
  collapsed,
  label,
  onClick,
}: {
  to: string
  active: boolean
  children: ReactNode
  collapsed: boolean
  label: string
  onClick?: () => void
}) {
  return (
    <Link
      to={to}
      title={label}
      onClick={onClick}
      className={`flex items-center gap-2 rounded px-2.5 py-2 text-sm mb-0.5 transition-colors ${
        collapsed ? 'justify-center px-0' : ''
      } ${active ? 'bg-white/15 text-white font-medium' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
    >
      {children}
      {!collapsed && label}
    </Link>
  )
}

function IconMenu() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
      <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function IconGrid() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="2" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="9" y="2" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="2" y="9" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="9" y="9" width="5" height="5" rx="1" fill="currentColor" />
    </svg>
  )
}
function IconMyWork() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="2.5" width="3.6" height="11" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <rect x="6.2" y="2.5" width="3.6" height="7" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <rect x="10.4" y="2.5" width="3.6" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function IconReport() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5 5h6M5 8h6M5 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const isMobile = useIsMobile()
  const location = useLocation()

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const sidebarWidth = isMobile ? 0 : collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH
  // Content fades in whenever you land on a different page. The key is the page
  // itself (`/project/<slug>/board`), not the full path, so drilling from a board
  // into one of its story/epic boards keeps the same page instance — and its state.
  const pageKey = location.pathname.split('/').slice(0, 4).join('/')

  return (
    <div className="h-screen w-screen overflow-hidden">
      <header
        className="fixed top-0 left-0 right-0 bg-canvas-surface border-b border-border-subtle flex items-center justify-between px-3 sm:px-4 shrink-0 z-50"
        style={{ height: HEADER_HEIGHT }}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={() => setMobileOpen((o) => !o)}
            className="md:hidden w-8 h-8 -ml-1 grid place-items-center rounded text-text-secondary hover:bg-canvas-sunken shrink-0"
            title="Toggle menu"
          >
            <IconMenu />
          </button>
          <Link to="/" className="flex items-center gap-2 text-text-primary font-semibold min-w-0">
            <BrandMark />
            <span className="hidden sm:inline truncate">{APP_NAME}</span>
          </Link>
        </div>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <UserAccountMenu />
        </div>
      </header>
      {isMobile && mobileOpen && (
        <div
          className="fixed inset-x-0 bottom-0 bg-overlay z-30"
          style={{ top: HEADER_HEIGHT }}
          onClick={() => setMobileOpen(false)}
        />
      )}
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        isMobile={isMobile}
        mobileOpen={mobileOpen}
        onNavigate={() => setMobileOpen(false)}
      />
      <main
        id={MAIN_AREA_ID}
        className="absolute bg-canvas-base overflow-hidden transition-[left] duration-150"
        style={{ top: HEADER_HEIGHT, left: sidebarWidth, right: 0, bottom: 0 }}
      >
        <div key={pageKey} className="page-enter h-full">
          {children}
        </div>
      </main>
    </div>
  )
}
