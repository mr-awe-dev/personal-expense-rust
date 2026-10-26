import { lazy } from 'react'

export const LoginPage = lazy(() => import('~/features/auth/login-page'))
export const ResetPasswordPage = lazy(() => import('~/features/auth/reset-password-page'))
export const TodayPage = lazy(() => import('~/features/today/today-page'))
export const TransactionsPage = lazy(() => import('~/features/transactions/transactions-page'))
export const CategoriesPage = lazy(() => import('~/features/categories/categories-page'))
export const SummaryPage = lazy(() => import('~/features/summary/summary-page'))
export const InsightsPage = lazy(() => import('~/features/insights/insights-page'))
export const GoalsPage = lazy(() => import('~/features/goals/goals-page'))
export const ScanPage = lazy(() => import('~/features/receipts/scan-page'))
export const SettingsPage = lazy(() => import('~/features/settings/settings-page'))
export const NotFoundPage = lazy(() => import('~/features/not-found/not-found-page'))