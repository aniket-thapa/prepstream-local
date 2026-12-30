import { Library } from 'lucide-react';
import { PlaceholderPage } from '../components/ui/PlaceholderPage';

export function CoursesPage() {
  return (
    <PlaceholderPage
      title="Courses & Playlists"
      description="Folder playlists and custom virtual playlists will appear here after the folder sync engine is built."
      phase="Phase 2"
      icon={Library}
    />
  );
}
