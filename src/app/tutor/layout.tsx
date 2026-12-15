import TutorMobileNav from './TutorMobileNav';
import PullToRefresh from './PullToRefresh';

export default function TutorLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <PullToRefresh>{children}</PullToRefresh>
      <TutorMobileNav />
    </>
  );
}
