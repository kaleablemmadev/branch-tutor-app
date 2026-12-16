import { Suspense } from 'react';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import TutorMobileNav from './TutorMobileNav';
import PullToRefresh from './PullToRefresh';

export default function TutorLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <PullToRefresh>{children}</PullToRefresh>
      <Suspense fallback={null}><TutorMobileNav /></Suspense>
    </>
  );
}
