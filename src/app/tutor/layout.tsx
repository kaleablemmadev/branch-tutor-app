import { Suspense } from 'react';
import WorkspaceNavigationBoundary from '@/components/WorkspaceNavigationBoundary';
import TutorMobileNav from './TutorMobileNav';
import PullToRefresh from './PullToRefresh';

export default function TutorLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <WorkspaceNavigationBoundary root="/tutor" label="Tutor workspace" />
      <PullToRefresh>{children}</PullToRefresh>
      <Suspense fallback={null}><TutorMobileNav /></Suspense>
    </>
  );
}
