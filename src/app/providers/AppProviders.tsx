import type { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from '@/components/common';
import { ToastProvider } from '@/components/ui';
import { AppStateProvider } from './AppStateContext';
import { AuthProvider } from './AuthContext';

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <ToastProvider>
            <AppStateProvider>{children}</AppStateProvider>
          </ToastProvider>
        </AuthProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
