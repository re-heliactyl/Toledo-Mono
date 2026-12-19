import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUp, Ellipsis, LifeBuoy, LoaderCircle, Plus } from 'lucide-react';
import { useAction, usePageVisible } from '../hooks';
import { useSettings } from '@/hooks/useSettings';
import { Screen } from '../nav/Screen';
import { ActionSheet, ConfirmSheet } from '../nav/Sheet';
import { useIsTopScreen } from '../nav/Stack';
import { BarButton, EmptyPanel, Section, Select, SkeletonPanel, Status, type StatusInfo } from '../ui';
import {
  createTicket,
  fetchTicket,
  fetchTickets,
  replyTicket,
  setTicketStatus,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
} from '../economy/api';
import { formatRelative } from '../data';

const ticketsKey = ['pwa', 'support', 'tickets'];
const ticketKey = (id: string) => ['pwa', 'support', 'ticket', id];

function ticketStatus(ticket: Ticket): StatusInfo {
  if (ticket.status === 'closed') return { label: 'Closed', tone: 'idle' };
  const last = ticket.messages[ticket.messages.length - 1];
  return last?.staff ? { label: 'Replied', tone: 'success' } : { label: 'Open', tone: 'warning' };
}

const CATEGORY_LABEL: Record<TicketCategory, string> = {
  technical: 'Technical',
  billing: 'Billing',
  general: 'General',
  abuse: 'Abuse report',
};

/* ───────────── List ───────────── */

export function SupportList() {
  const navigate = useNavigate();
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const { settings } = useSettings();
  const isTicketsEnabled = settings?.features?.tickets !== false;
  const { data, isError } = useQuery({
    queryKey: ticketsKey,
    queryFn: fetchTickets,
    enabled: isTicketsEnabled,
    refetchInterval: isTicketsEnabled && isTop && visible ? 60_000 : false,
  });
  const open = data?.filter((t) => t.status !== 'closed') ?? [];
  const closed = data?.filter((t) => t.status === 'closed') ?? [];

  if (!isTicketsEnabled) {
    return (
      <Screen title="Support" back="/account" refreshable={false}>
        <Section>
          <EmptyPanel
            title="Support tickets disabled"
            text="The support ticket system is currently disabled by the administrator."
          />
        </Section>
      </Screen>
    );
  }

  const row = (ticket: Ticket) => (
    <Link key={ticket.id} to={`/support/${encodeURIComponent(ticket.id)}`} className="app-row app-row--link">
      <div className="app-row-main">
        <div className="app-row-name">{ticket.subject}</div>
        <div className="app-row-meta">
          #{ticket.displayId} · {CATEGORY_LABEL[ticket.category as TicketCategory] ?? ticket.category} · {formatRelative(new Date(ticket.updated).toISOString())}
        </div>
      </div>
      <Status info={ticketStatus(ticket)} />
    </Link>
  );

  return (
    <Screen
      title="Support"
      back="/account"
      actions={
        <BarButton label="New ticket" onClick={() => navigate('/support/new')}>
          <Plus size={21} />
        </BarButton>
      }
    >
      {!data ? (
        <Section>{isError ? <EmptyPanel title="Couldn't load your tickets" text="Pull down to try again." /> : <SkeletonPanel rows={3} />}</Section>
      ) : data.length === 0 ? (
        <Section>
          <EmptyPanel
            title="Need a hand?"
            text="Open a ticket and the team will answer here."
            action={
              <button className="app-button app-button--primary" onClick={() => navigate('/support/new')}>
                <Plus size={16} /> New ticket
              </button>
            }
          />
        </Section>
      ) : (
        <>
          {open.length > 0 && (
            <Section title="Open">
              <div className="app-panel">{open.map(row)}</div>
            </Section>
          )}
          {closed.length > 0 && (
            <Section title="Closed" delayed>
              <div className="app-panel">{closed.map(row)}</div>
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}

/* ───────────── New ticket ───────────── */

export function NewTicket() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const isTicketsEnabled = settings?.features?.tickets !== false;
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('technical');
  const [priority, setPriority] = useState<TicketPriority>('medium');

  const create = useAction(() => createTicket({ subject: subject.trim(), description: description.trim(), category, priority }), {
    success: 'Ticket sent',
    error: "Couldn't send your ticket",
    invalidate: [ticketsKey],
    onSuccess: (ticket) => navigate(ticket.id ? `/support/${encodeURIComponent(ticket.id)}` : '/support', { replace: true }),
  });

  if (!isTicketsEnabled) {
    return (
      <Screen title="New ticket" back="/account" refreshable={false}>
        <Section>
          <EmptyPanel
            title="Support tickets disabled"
            text="The support ticket system is currently disabled by the administrator."
          />
        </Section>
      </Screen>
    );
  }

  const subjectOk = subject.trim().length >= 3;
  const descriptionOk = description.trim().length >= 10;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (subjectOk && descriptionOk) create.mutate();
  };

  return (
    <Screen title="New ticket" back="/support" refreshable={false}>
      <Section>
        <form className="app-panel app-form" onSubmit={submit}>
          <label className="app-field">
            <span className="app-field-label">Subject</span>
            <input className="app-input" maxLength={200} placeholder="My server won't start" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <div className="app-form-row">
            <label className="app-field">
              <span className="app-field-label">Topic</span>
              <Select
                value={category}
                onChange={(v) => setCategory(v as TicketCategory)}
                options={(Object.keys(CATEGORY_LABEL) as TicketCategory[]).map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
              />
            </label>
            <label className="app-field">
              <span className="app-field-label">Urgency</span>
              <Select
                value={priority}
                onChange={(v) => setPriority(v as TicketPriority)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Normal' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
              />
            </label>
          </div>
          <label className="app-field">
            <span className="app-field-label">What's going on?</span>
            <textarea
              className="app-input app-textarea"
              rows={7}
              maxLength={5000}
              placeholder="Which server, what you did, and what you expected to happen."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <span className="app-field-hint">{descriptionOk ? `${description.trim().length} / 5000` : 'At least 10 characters'}</span>
          </label>
          <button type="submit" className="app-button app-button--primary app-button--block" disabled={!subjectOk || !descriptionOk || create.isPending}>
            {create.isPending && <LoaderCircle size={16} className="app-spin" />}
            Send ticket
          </button>
        </form>
      </Section>
    </Screen>
  );
}

/* ───────────── Conversation ───────────── */

export function TicketThread() {
  const { ticketId = '' } = useParams();
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const { settings } = useSettings();
  const isTicketsEnabled = settings?.features?.tickets !== false;
  const key = ticketKey(ticketId);
  const { data, isError } = useQuery({
    queryKey: key,
    queryFn: () => fetchTicket(ticketId),
    enabled: isTicketsEnabled,
    refetchInterval: (query) => (isTicketsEnabled && isTop && visible && query.state.data?.status !== 'closed' ? 20_000 : false),
  });
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const [closing, setClosing] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const firstScroll = useRef(true);

  const reply = useAction((content: string) => replyTicket(ticketId, content), {
    error: "Couldn't send your message",
    invalidate: [key, ticketsKey],
    onSuccess: () => {
      setDraft('');
      if (textareaRef.current) textareaRef.current.style.height = '';
    },
  });
  const setStatus = useAction((status: 'open' | 'closed') => setTicketStatus(ticketId, status), {
    success: (_r, status) => (status === 'closed' ? 'Ticket closed' : 'Ticket reopened'),
    error: "Couldn't update the ticket",
    invalidate: [key, ticketsKey],
  });

  const count = data?.messages.length ?? 0;
  useLayoutEffect(() => {
    if (!count) return;
    endRef.current?.scrollIntoView({ behavior: firstScroll.current ? 'auto' : 'smooth', block: 'end' });
    firstScroll.current = false;
  }, [count]);

  // Keep the composer above the keyboard on iOS without double-counting the tabbar + safe-bottom offset of .app-fill.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !isTop) return;
    const onResize = () => {
      const rawKeyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const tabbarHeight = document.querySelector<HTMLElement>('.app-tabbar')?.getBoundingClientRect().height ?? 52;
      const offset = rawKeyboard > 0 ? Math.max(0, rawKeyboard - tabbarHeight) : 0;
      document.documentElement.style.setProperty('--app-keyboard', `${offset}px`);
    };
    onResize();
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    return () => {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
      document.documentElement.style.removeProperty('--app-keyboard');
    };
  }, [isTop]);

  const closed = data?.status === 'closed';
  const send = (event: FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (content && !reply.isPending) reply.mutate(content);
  };

  if (!isTicketsEnabled) {
    return (
      <Screen title="Support" back="/account" refreshable={false}>
        <Section>
          <EmptyPanel
            title="Support tickets disabled"
            text="The support ticket system is currently disabled by the administrator."
          />
        </Section>
      </Screen>
    );
  }

  return (
    <Screen
      title={data?.subject ?? 'Ticket'}
      subtitle={data ? `#${data.displayId} · ${CATEGORY_LABEL[data.category as TicketCategory] ?? data.category}` : undefined}
      back="/support"
      fill
      actions={
        data ? (
          <BarButton label="Ticket actions" onClick={() => setMenu(true)}>
            <Ellipsis size={21} />
          </BarButton>
        ) : undefined
      }
    >
      <div className="app-thread">
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load this ticket" text="Go back and try again." /> : <SkeletonPanel rows={3} />
        ) : (
          <>
            <div className="app-bubble app-bubble--me">
              <p>{data.description}</p>
              <time>{formatRelative(new Date(data.created).toISOString())}</time>
            </div>
            {data.messages
              .filter((m, i) => !(i === 0 && !m.staff && m.content.trim() === data.description.trim()))
              .map((m) =>
                m.system ? (
                  <div key={m.id} className="app-bubble-system">
                    {m.content}
                  </div>
                ) : (
                  <motion.div
                    key={m.id}
                    className={m.staff ? 'app-bubble' : 'app-bubble app-bubble--me'}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22 }}
                  >
                    {m.staff && <strong>Support</strong>}
                    <p>{m.content}</p>
                    <time>{formatRelative(new Date(m.timestamp).toISOString())}</time>
                  </motion.div>
                )
              )}
            {closed && <div className="app-bubble-system">This ticket is closed. Reopen it to continue the conversation.</div>}
            <div ref={endRef} />
          </>
        )}
      </div>

      {data && !closed && (
        <form className="app-composer" onSubmit={send}>
          <textarea
            ref={textareaRef}
            className="app-input"
            rows={1}
            placeholder="Message"
            value={draft}
            maxLength={10000}
            onChange={(e) => {
              setDraft(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
            }}
          />
          <button type="submit" className="app-composer-send" disabled={!draft.trim() || reply.isPending} aria-label="Send">
            {reply.isPending ? <LoaderCircle size={18} className="app-spin" /> : <ArrowUp size={19} />}
          </button>
        </form>
      )}

      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={data?.subject}
        actions={
          closed
            ? [{ label: 'Reopen ticket', icon: <LifeBuoy size={16} />, onSelect: () => setStatus.mutate('open') }]
            : [{ label: 'Close ticket', destructive: true, onSelect: () => setClosing(true) }]
        }
      />
      <ConfirmSheet
        open={closing}
        onClose={() => setClosing(false)}
        title="Close this ticket?"
        message="Close it once your problem is solved. You can reopen it later."
        confirmLabel="Close ticket"
        onConfirm={() => setStatus.mutateAsync('closed')}
      />
    </Screen>
  );
}
