import { Suspense } from 'react';
import WorkspaceNavigationBoundary from '@/components/WorkspaceNavigationBoundary';
import BusinessMobileNav from './BusinessMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function BusinessLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><WorkspaceNavigationBoundary root="/business" label="Business workspace" /><PullToRefresh>{children}</PullToRefresh><Suspense fallback={null}><BusinessMobileNav/></Suspense></>;
}
