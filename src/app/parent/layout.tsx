import ParentMobileNav from './ParentMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function ParentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><PullToRefresh>{children}</PullToRefresh><ParentMobileNav/></>;
}
