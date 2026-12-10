import { Button, NotFoundState } from '@oakestra/ui';
import { ArrowLeftIcon } from 'lucide-react';
import { useNavigate } from 'react-router';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <NotFoundState
      standalone
      data-testid="not-found"
      code={404}
      // Not "overview": `/` leads to the preset's start page, which may be another one.
      back={{ href: '/', label: 'Back to start' }}
      actions={
        <Button variant="outline" onClick={() => void navigate(-1)}>
          <ArrowLeftIcon aria-hidden />
          Go back
        </Button>
      }
    >
      The page you are looking for does not exist. Check the address or use the navigation.
    </NotFoundState>
  );
}
