import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketCategory = 'technical' | 'billing' | 'general' | 'abuse';

export interface TicketMessage {
  id: string;
  content: string;
  timestamp: number;
  staff: boolean;
  system: boolean;
}

export interface Ticket {
  id: string;
  displayId: string;
  subject: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  created: number;
  updated: number;
  messages: TicketMessage[];
}

function parseTicket(value: unknown): Ticket {
  const t = asRecord(value);
  return {
    id: asString(t.id),
    displayId: asString(t.displayId) || asString(t.id).slice(0, 8).toUpperCase(),
    subject: asString(t.subject),
    description: asString(t.description),
    status: asString(t.status, 'open'),
    priority: asString(t.priority, 'medium'),
    category: asString(t.category, 'general'),
    created: asNumber(t.created),
    updated: asNumber(t.updated),
    messages: asRecordList(t.messages).map((item) => {
      const m = asRecord(item);
      return { id: asString(m.id), content: asString(m.content), timestamp: asNumber(m.timestamp), staff: m.isStaff === true, system: m.isSystem === true };
    }),
  };
}

export async function fetchTickets(): Promise<Ticket[]> {
  const result = await apiClient.GET('/api/tickets', {
    querySerializer: () => 'page=1&per_page=100',
  });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load tickets'));
  return asRecordList(raw.data).map(parseTicket);
}

export async function fetchTicket(id: string): Promise<Ticket> {
  const result = await apiClient.GET('/api/tickets/{id}', {
    params: { path: { id } },
  });
  return parseTicket(unwrapApiResponse(result, 'Failed to load ticket'));
}

export async function createTicket(input: {
  subject: string;
  description: string;
  priority: TicketPriority;
  category: TicketCategory;
}): Promise<Ticket> {
  const result = await apiClient.POST('/api/tickets', { body: input });
  return parseTicket(unwrapApiResponse(result, 'Failed to create ticket'));
}

export const replyTicket = async (id: string, content: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/tickets/{id}/messages', {
    params: { path: { id } },
    body: { content },
  });
  return unwrapApiResponse(result, 'Failed to send reply');
};

export const setTicketStatus = async (id: string, status: 'open' | 'closed'): Promise<unknown> => {
  const result = await apiClient.PATCH('/api/tickets/{id}/status', {
    params: { path: { id } },
    body: { status },
  });
  return unwrapApiResponse(result, 'Failed to update ticket status');
};
