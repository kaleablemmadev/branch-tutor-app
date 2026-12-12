import { redirect } from 'next/navigation';

// Search now lives on the tutor dashboard.
export default function TutorSearchRedirect() {
  redirect('/tutor');
}
