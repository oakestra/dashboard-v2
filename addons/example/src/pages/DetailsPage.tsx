import { useAddonPath } from '@oakestra/dashboard-sdk';
import { Button, Page } from '@oakestra/ui';
import { Link, useParams } from 'react-router';

export default function DetailsPage() {
  const { itemId } = useParams();
  const addonPath = useAddonPath();
  return (
    <Page
      title={<span data-testid="example-details">Item {itemId}</span>}
      fallbackTitle={`Item ${itemId ?? ''}`}
      description="A nested page of the example addon."
      actions={
        <Button asChild variant="outline">
          <Link to={addonPath()}>Back</Link>
        </Button>
      }
    />
  );
}
