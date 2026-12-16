import { Suspense } from 'react';
import WorkspaceNavigationBoundary from '@/components/WorkspaceNavigationBoundary';
import ParentMobileNav from './ParentMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function ParentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><WorkspaceNavigationBoundary root="/parent" label="Parent workspace" /><PullToRefresh>{children}</PullToRefresh><Suspense fallback={null}><ParentMobileNav/></Suspense></>;
}
