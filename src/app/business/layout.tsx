import BusinessMobileNav from './BusinessMobileNav';
import PullToRefresh from '../tutor/PullToRefresh';

export default function BusinessLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><PullToRefresh>{children}</PullToRefresh><BusinessMobileNav/></>;
}
