import { Clock } from 'lucide-react';
import { PlaceholderPage } from '../components/ui/PlaceholderPage';

export function HistoryPage() {
  return (
    <PlaceholderPage
      title="Watch History"
      description="Chronological watch history and Continue Watching entries will appear here once playback and progress tracking are connected."
      phase="Phase 4"
      icon={Clock}
    />
  );
}
