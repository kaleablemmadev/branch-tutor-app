import { Suspense } from 'react';
import ParentMobileNav from './ParentMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function ParentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><PullToRefresh>{children}</PullToRefresh><Suspense fallback={null}><ParentMobileNav/></Suspense></>;
}
