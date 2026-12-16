import WorkspaceNavigationBoundary from '@/components/WorkspaceNavigationBoundary';

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><WorkspaceNavigationBoundary root="/admin" label="Admin workspace" />{children}</>;
}
