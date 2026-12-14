'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { AdminFeedbackProvider } from '@/components/admin-feedback';
import { refreshAdminSession } from '@/lib/admin-api';
import { useAdminAuthStore } from '@/store/admin-auth.store';

export function AdminProviders({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 20_000, retry: 1 },
        },
      }),
  );

  useEffect(() => {
    const state = useAdminAuthStore.getState();
    if (state.user && !state.accessToken) {
      void refreshAdminSession();
    }
  }, []);

  return (
    <QueryClientProvider client={client}>
      <AdminFeedbackProvider>{children}</AdminFeedbackProvider>
    </QueryClientProvider>
  );
}
