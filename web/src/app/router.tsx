import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { AppShell } from '~/components/layout/app-shell'
import { RequireAuth } from '~/features/auth/require-auth'
import { RedirectIfAuthenticated } from '~/features/auth/redirect-if-authenticated'
import {
  CategoriesPage,
  GoalsPage,
  InsightsPage,
  LoginPage,
  NotFoundPage,
  ResetPasswordPage,
  ScanPage,
  SettingsPage,
  SummaryPage,
  TodayPage,
  TransactionsPage,
} from '~/app/lazy-pages'

const routes: RouteObject[] = [
  {
    element: <RedirectIfAuthenticated />,
    children: [
      { path: '/masuk', element: <LoginPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'transaksi', element: <TransactionsPage /> },
      { path: 'kategori', element: <CategoriesPage /> },
      { path: 'ringkasan', element: <SummaryPage /> },
      { path: 'insights', element: <InsightsPage /> },
      { path: 'goals', element: <GoalsPage /> },
      { path: 'scan', element: <ScanPage /> },
      { path: 'pengaturan', element: <SettingsPage /> },
      { path: '404', element: <NotFoundPage /> },
      { path: '*', element: <Navigate to="/404" replace /> },
    ],
  },
]

export const router = createBrowserRouter(routes)