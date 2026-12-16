'use client';

import ErrorRecovery from './ErrorRecovery';

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorRecovery reset={reset} />;
}
