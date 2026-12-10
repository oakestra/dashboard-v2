import { useAddonPath } from '@oakestra/dashboard-sdk';
import { Button, Page } from '@oakestra/ui';
import { Link, useParams } from 'react-router';

export function DetailsPage() {
  const { itemId } = useParams();
  const addonPath = useAddonPath();
  return (
    <Page
      title={<span data-testid="example-details">Item {itemId}</span>}
      fallbackTitle={`Item ${itemId ?? ''}`}
      description="A nested page of the example addon."
      width="readable"
      actions={
        <Button asChild variant="outline">
          <Link to={addonPath()}>Back</Link>
        </Button>
      }
    />
  );
}
