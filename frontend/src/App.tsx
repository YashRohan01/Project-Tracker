import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppStoreProvider, useAppStore } from './store/AppStore'
import { AppShell } from './components/AppShell'
import { LoginPage } from './pages/LoginPage'
import { ProjectListPage } from './pages/ProjectListPage'
import { ProjectDetailsPage } from './pages/ProjectDetailsPage'
import { ProjectMembersPage } from './pages/ProjectMembersPage'
import { MyWorkPage } from './pages/MyWorkPage'
import { KanbanBoardPage } from './pages/KanbanBoardPage'
import { ReportsPage } from './pages/ReportsPage'
import { UserProfilePage } from './pages/UserProfilePage'
import { SettingsPage } from './pages/SettingsPage'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAppStore()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <AppShell>{children}</AppShell>
}

export default function App() {
  return (
    <AppStoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <ProjectListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-work"
            element={
              <ProtectedRoute>
                <MyWorkPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/project/:projectSlug"
            element={
              <ProtectedRoute>
                <ProjectDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/project/:projectSlug/members"
            element={
              <ProtectedRoute>
                <ProjectMembersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/project/:projectSlug/board"
            element={
              <ProtectedRoute>
                <KanbanBoardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/project/:projectSlug/board/story/:storyId"
            element={
              <ProtectedRoute>
                <KanbanBoardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/project/:projectSlug/board/epic/:epicId"
            element={
              <ProtectedRoute>
                <KanbanBoardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/:publicUrl"
            element={
              <ProtectedRoute>
                <UserProfilePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppStoreProvider>
  )
}
