import { Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState } from '../../components/common';
import { ROUTES } from '../../routes/routePaths';

export default function AdminSettingsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-4 flex items-center gap-2">
        <Badge variant="gold">Coming Soon</Badge>
        <span className="font-mono text-body-sm text-muted">{ROUTES.ADMIN_SETTINGS}</span>
      </div>
      <EmptyState
        icon={Settings}
        title="Admin Settings — Coming Soon"
        description="System configuration, payment gateways, notification rules, and staff permissions are planned for a future release. These administrative settings are not available yet."
        action={
          <Link to={ROUTES.ADMIN_DASHBOARD}>
            <Button variant="primary">Back to Dashboard</Button>
          </Link>
        }
      />
    </div>
  );
}
