import { Suspense } from 'react';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import TutorMobileNav from './TutorMobileNav';
import PullToRefresh from './PullToRefresh';

export default function TutorLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <WorkspaceNavigation root="/tutor" label="Tutor workspace" />
      <PullToRefresh>{children}</PullToRefresh>
      <Suspense fallback={null}><TutorMobileNav /></Suspense>
    </>
  );
}
