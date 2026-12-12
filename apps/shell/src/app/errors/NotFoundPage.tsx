import { Button, NotFoundState } from '@oakestra/ui';
import { ArrowLeftIcon } from 'lucide-react';
import { useNavigate } from 'react-router';

// Not "overview": `/` leads to the preset's start page, which may be another one.
export const BACK_TO_START = { href: '/', label: 'Back to start' };

export function GoBackButton() {
  const navigate = useNavigate();
  return (
    <Button variant="outline" onClick={() => void navigate(-1)}>
      <ArrowLeftIcon aria-hidden />
      Go back
    </Button>
  );
}

export function NotFoundPage() {
  return (
    <NotFoundState
      standalone
      data-testid="not-found"
      code={404}
      back={BACK_TO_START}
      actions={<GoBackButton />}
    >
      The page you are looking for does not exist. Check the address or use the navigation.
    </NotFoundState>
  );
}
