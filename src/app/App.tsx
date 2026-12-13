import { lazy } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { ErrorBoundary } from './ErrorBoundary';
import { PublicOnly, RequireAuth } from './guards';

const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const TransactionsPage = lazy(() => import('@/pages/TransactionsPage'));
const AssistantPage = lazy(() => import('@/pages/AssistantPage'));
const GoalsPage = lazy(() => import('@/pages/GoalsPage'));
const CardsPage = lazy(() => import('@/pages/CardsPage'));
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const EducationPage = lazy(() => import('@/pages/EducationPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: 'entrar', element: <LoginPage /> },
      { path: 'criar-conta', element: <RegisterPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'transacoes', element: <TransactionsPage /> },
      { path: 'assistente', element: <AssistantPage /> },
      { path: 'metas', element: <GoalsPage /> },
      { path: 'cartoes', element: <CardsPage /> },
      { path: 'relatorios', element: <ReportsPage /> },
      { path: 'educacao', element: <EducationPage /> },
      { path: 'configuracoes', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
