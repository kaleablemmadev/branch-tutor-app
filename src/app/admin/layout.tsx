import WorkspaceNavigation from '@/components/WorkspaceNavigation';

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><WorkspaceNavigation root="/admin" label="Admin workspace" />{children}</>;
}
