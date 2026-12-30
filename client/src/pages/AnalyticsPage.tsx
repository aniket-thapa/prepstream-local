import { BarChart3 } from 'lucide-react';
import { PlaceholderPage } from '../components/ui/PlaceholderPage';

export function AnalyticsPage() {
  return (
    <PlaceholderPage
      title="Analytics"
      description="Study streaks, the 90-day consistency heatmap, and subject-wise hours will appear once study sessions are tracked."
      phase="Phase 4"
      icon={BarChart3}
    />
  );
}
