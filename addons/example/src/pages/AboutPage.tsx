import { useAddonContext } from '@oakestra/dashboard-sdk';
import { Fact, FactList, InlineCode, Page, SectionCard } from '@oakestra/ui';

export function AboutPage() {
  const { addonId, version, basePath } = useAddonContext();
  return (
    <Page
      title={<span data-testid="example-about">About the example addon</span>}
      fallbackTitle="About the example addon"
      description="A second page, reached through a nested item under the addon's sidebar entry."
      width="readable"
    >
      <SectionCard title="Addon">
        <FactList>
          <Fact label="Addon">{addonId}</Fact>
          <Fact label="Version">{version}</Fact>
          <Fact label="Base path">
            <InlineCode>{basePath}</InlineCode>
          </Fact>
        </FactList>
      </SectionCard>
    </Page>
  );
}
