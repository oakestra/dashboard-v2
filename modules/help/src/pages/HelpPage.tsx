import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  LinkList,
  LinkListItem,
  Page,
  PageSection,
} from '@oakestra/ui';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

import { CONTACT_TEXT, FAQ_ITEMS, HELP_LINKS } from '../content';

const FAQ_PREFIX = 'faq-';

export function HelpPage() {
  const { hash } = useLocation();
  // `/help#faq-instance-status` opens that answer, so error pages can deep-link into the FAQ. A
  // manual choice wins until the hash changes again.
  const hashId = hash.startsWith(`#${FAQ_PREFIX}`) ? hash.slice(1 + FAQ_PREFIX.length) : '';
  const linkedId = FAQ_ITEMS.some((item) => item.id === hashId) ? hashId : '';
  const [chosen, setChosen] = useState<{ hash: string; value: string } | null>(null);
  const open = chosen?.hash === hash ? chosen.value : linkedId;

  useEffect(() => {
    if (linkedId) document.getElementById(`${FAQ_PREFIX}${linkedId}`)?.scrollIntoView?.();
  }, [linkedId]);

  return (
    <Page title="Help" width="readable">
      <PageSection title="Get in touch" description={CONTACT_TEXT}>
        <LinkList>
          {HELP_LINKS.map((link) => (
            <LinkListItem
              key={link.id}
              href={link.href}
              title={link.label}
              description={link.description}
              external
            />
          ))}
        </LinkList>
      </PageSection>

      <PageSection title="Frequently asked questions">
        <Accordion
          type="single"
          className="bg-card overflow-hidden rounded-lg border shadow-xs"
          collapsible
          value={open}
          onValueChange={(value) => setChosen({ hash, value })}
        >
          {FAQ_ITEMS.map((item) => (
            <AccordionItem
              key={item.id}
              value={item.id}
              id={`${FAQ_PREFIX}${item.id}`}
              className="scroll-mt-20 last:border-b-0"
            >
              <AccordionTrigger className="px-5 py-2.5">{item.question}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground max-w-prose px-5">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </PageSection>
    </Page>
  );
}
