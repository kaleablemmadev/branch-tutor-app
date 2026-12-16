import { Suspense } from 'react';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import ParentMobileNav from './ParentMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function ParentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><WorkspaceNavigation root="/parent" label="Parent workspace" /><PullToRefresh>{children}</PullToRefresh><Suspense fallback={null}><ParentMobileNav/></Suspense></>;
}
