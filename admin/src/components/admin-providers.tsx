'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AdminFeedbackProvider } from '@/components/admin-feedback';

export function AdminProviders({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 20_000, retry: 1 },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      <AdminFeedbackProvider>{children}</AdminFeedbackProvider>
    </QueryClientProvider>
  );
}
