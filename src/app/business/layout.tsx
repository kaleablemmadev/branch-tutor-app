import { Suspense } from 'react';
import WorkspaceNavigation from '@/components/WorkspaceNavigation';
import BusinessMobileNav from './BusinessMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function BusinessLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><WorkspaceNavigation root="/business" label="Business workspace" /><PullToRefresh>{children}</PullToRefresh><Suspense fallback={null}><BusinessMobileNav/></Suspense></>;
}
