import type { Meta, StoryObj } from '@storybook/react-vite';
import { PaperclipIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button, cn, EmptyState, focusRingClassName } from '../../src';
import { Composer, MessageList } from '../../src/chat';

interface Turn {
  id: number;
  question: string;
  reasoning: string;
  answer: string;
}

const REASONING =
  'The question is about placement. The service asks for 2 GB of memory, and only one of the clusters has that much left, so the scheduler had one candidate.';
const ANSWER = Array.from(
  { length: 12 },
  (_, index) =>
    `${index + 1}. The scheduler compares what the service asks for with what each cluster reported last, and drops the ones that cannot hold it.`,
).join('\n');

/** What an addon writes itself: how a turn looks. */
function TurnView({ turn, writing }: { turn: Turn; writing: boolean }) {
  return (
    <>
      <div className="max-w-[85%] self-end rounded-lg bg-muted px-3 py-2 break-words whitespace-pre-wrap">
        <span className="sr-only">You: </span>
        {turn.question}
      </div>
      {/* While aria-busy, a screen reader waits instead of reading every piece of the answer. */}
      <div aria-busy={writing} className="flex flex-col gap-2">
        {turn.reasoning ? (
          <details className="text-muted-foreground">
            <summary className={cn('w-fit cursor-pointer rounded-sm', focusRingClassName)}>
              Reasoning
            </summary>
            <p className="mt-1 border-l pl-3 whitespace-pre-wrap">{turn.reasoning}</p>
          </details>
        ) : null}
        <p className="break-words whitespace-pre-wrap">{turn.answer || 'Thinking...'}</p>
      </div>
    </>
  );
}

const written = (id: number): Turn => ({
  id,
  question: 'Why does my service run in this cluster?',
  reasoning: REASONING,
  answer: ANSWER,
});

const meta: Meta = {
  title: 'Composites/Chat',
  component: MessageList,
  parameters: {
    docs: {
      description: {
        component:
          '`MessageList` and `Composer` from the `@oakestra/ui/chat` subpath. They scroll and send; how a message looks, and where answers come from, is up to the addon. The user bubble and the reasoning block here are part of the story.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[44rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
};

export default meta;

const frame = 'flex h-[32rem] flex-col rounded-lg border bg-card shadow-xs';

/** Send a message and scroll up while the answer is written: the text in view stays where it is. */
export const Conversation: StoryObj = {
  render: function Render() {
    const [turns, setTurns] = useState([written(0)]);
    const [draft, setDraft] = useState('');
    const [pending, setPending] = useState(false);
    const timer = useRef<ReturnType<typeof setInterval>>(undefined);
    const stop = () => {
      clearInterval(timer.current);
      setPending(false);
    };
    useEffect(() => () => clearInterval(timer.current), []);

    const send = (question: string) => {
      setDraft('');
      setPending(true);
      setTurns((all) => [...all, { id: all.length, question, reasoning: '', answer: '' }]);
      let at = 0;
      timer.current = setInterval(() => {
        at += 12;
        const reasoning = REASONING.slice(0, at);
        const answer = ANSWER.slice(0, Math.max(0, at - REASONING.length));
        setTurns((all) => [...all.slice(0, -1), { ...all.at(-1)!, reasoning, answer }]);
        if (answer.length === ANSWER.length) stop();
      }, 50);
    };

    return (
      <section aria-label="Assistant" className={frame}>
        <MessageList>
          {turns.map((turn, index) => (
            <TurnView key={turn.id} turn={turn} writing={pending && index === turns.length - 1} />
          ))}
        </MessageList>
        <div className="p-4 pt-0">
          <Composer
            value={draft}
            onValueChange={setDraft}
            onSend={send}
            onStop={stop}
            pending={pending}
            placeholder="Ask about your services"
            actions={
              <Button variant="ghost" size="sm">
                <PaperclipIcon aria-hidden />
                Attach
              </Button>
            }
          />
        </div>
      </section>
    );
  },
};

/** `empty` says what the chat is for. An example fills the message box. */
export const Empty: StoryObj = {
  render: function Render() {
    const [draft, setDraft] = useState('');
    const example = 'Which clusters have a GPU?';
    return (
      <section aria-label="Assistant" className={frame}>
        <MessageList
          empty={
            <EmptyState
              title="Ask about your services"
              description="Answers come from the model you picked."
              actions={
                <Button variant="outline" size="sm" onClick={() => setDraft(example)}>
                  {example}
                </Button>
              }
            />
          }
        />
        <div className="p-4 pt-0">
          <Composer value={draft} onValueChange={setDraft} onSend={() => setDraft('')} />
        </div>
      </section>
    );
  },
};

/** For longer texts: Enter starts a new line and Cmd or Ctrl with Enter sends. */
export const ModEnter: StoryObj = {
  render: function Render() {
    const [draft, setDraft] = useState('Two services:\n- a web server\n- a database');
    return (
      <Composer
        value={draft}
        onValueChange={setDraft}
        onSend={() => setDraft('')}
        submitKey="mod+enter"
        label="Describe your deployment"
      />
    );
  },
};

/** Without `onStop` the button is busy until the answer is there. */
export const Pending: StoryObj = {
  render: function Render() {
    const [draft, setDraft] = useState('And the other one?');
    return <Composer value={draft} onValueChange={setDraft} onSend={() => {}} pending />;
  },
};

export const Disabled: StoryObj = {
  render: () => (
    <Composer
      value=""
      onValueChange={() => {}}
      onSend={() => {}}
      disabled
      placeholder="The agent is not ready"
    />
  ),
};
