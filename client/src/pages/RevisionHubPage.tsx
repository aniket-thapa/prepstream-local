import { FileText } from 'lucide-react';
import { PlaceholderPage } from '../components/ui/PlaceholderPage';

export function RevisionHubPage() {
  return (
    <PlaceholderPage
      title="Revision Notes"
      description="Timestamped bookmarks and revision notes from all lectures will be searchable here."
      phase="Phase 4"
      icon={FileText}
    />
  );
}
