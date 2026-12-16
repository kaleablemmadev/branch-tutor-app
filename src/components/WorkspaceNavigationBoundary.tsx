import { Suspense } from 'react';
import WorkspaceNavigation from './WorkspaceNavigation';

type Props = { root: '/' | '/tutor' | '/business' | '/parent' | '/admin'; label: string };

export default function WorkspaceNavigationBoundary(props: Props) {
  return <Suspense fallback={null}><WorkspaceNavigation {...props} /></Suspense>;
}
