import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/Pagination';
import {
  MessageSquare,
  Plus,
  RefreshCw,
  Eye,
  Send,
  X,
  AlertCircle,
  Bell,
  TicketX,
  ArrowLeft
} from 'lucide-react';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { useSettings } from '@/hooks/useSettings';
import { ConfirmDialog } from '@/components/ConfirmDialog';

type TicketCategory = 'technical' | 'billing' | 'general' | 'abuse';
type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

interface Ticket {
  id: string;
  userId: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: string;
  created: string;
  updated: string;
  messages?: { userId: string; isStaff?: boolean; isSystem?: boolean; timestamp: string; content: string }[];
}

interface TicketList {
  data: Ticket[];
  pagination: { page: number; totalPages: number; total: number; hasNextPage: boolean; hasPrevPage: boolean };
}

interface CreateTicketForm {
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  description: string;
}

const PriorityBadge = ({ priority }: { priority: string }) => {
  const variants: Record<string, string> = {
    low: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    medium: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    high: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    urgent: "bg-red-500/10 text-red-400 border-red-500/20"
  };

  return (
    <Badge variant="outline" className={variants[priority] ?? ""}>
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </Badge>
  );
};

const StatusBadge = ({ status }: { status: string }) => (
  <Badge
    variant={status === 'open' ? 'default' : 'secondary'}
    className={status === 'open' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-gray-500/20 text-gray-300 border-gray-500/30'}
  >
    {status === 'open' ? 'Open' : 'Closed'}
  </Badge>
);

const CreateTicketDialog = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formData, setFormData] = useState<CreateTicketForm>({
    subject: '',
    category: 'technical',
    priority: 'medium',
    description: ''
  });
  const [error, setError] = useState('');

  const createMutation = useMutation({
    mutationFn: async (data: CreateTicketForm) => unwrapApiResponse(await apiClient.POST('/api/tickets', { body: data })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['ticket-counts'] });
      setFormData({ subject: '', category: 'technical', priority: 'medium', description: '' });
      setError('');
      onClose();
      toast({
        title: "Success",
        description: "Your support ticket has been created.",
      });
    },
    onError: (err) => {
      const message = getApiErrorMessage(err, 'Failed to create ticket');
      setError(message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    }
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (formData.subject.trim().length < 3) {
      setError('Subject must be at least 3 characters');
      return;
    }
    if (formData.description.trim().length < 10) {
      setError('Description must be at least 10 characters');
      return;
    }
    createMutation.mutate(formData);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xl bg-th-panel-2 border-th-line/50 text-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Create New Support Ticket</DialogTitle>
        </DialogHeader>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2 text-red-400 text-sm">
            <AlertCircle className="w-4 h-4" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-th-muted">Subject</label>
            <Input
              value={formData.subject}
              onChange={e => setFormData(prev => ({ ...prev, subject: e.target.value }))}
              placeholder="Brief description of your issue"
              className="bg-th-raised border-th-line/50 text-white placeholder:text-th-muted/50"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-th-muted">Category</label>
              <Select
                value={formData.category}
                onValueChange={value => setFormData(prev => ({ ...prev, category: value as TicketCategory }))}
              >
                <SelectTrigger className="bg-th-raised border-th-line/50 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-th-panel-2 border-th-line/50">
                  <SelectItem value="technical" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Technical Support</SelectItem>
                  <SelectItem value="billing" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Billing</SelectItem>
                  <SelectItem value="general" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">General Inquiry</SelectItem>
                  <SelectItem value="abuse" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Abuse Report</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-th-muted">Priority</label>
              <Select
                value={formData.priority}
                onValueChange={value => setFormData(prev => ({ ...prev, priority: value as TicketPriority }))}
              >
                <SelectTrigger className="bg-th-raised border-th-line/50 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-th-panel-2 border-th-line/50">
                  <SelectItem value="low" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Low</SelectItem>
                  <SelectItem value="medium" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Medium</SelectItem>
                  <SelectItem value="high" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">High</SelectItem>
                  <SelectItem value="urgent" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-th-muted">Description</label>
            <Textarea
              value={formData.description}
              onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Describe your issue in detail..."
              rows={5}
              className="bg-th-raised border-th-line/50 text-white placeholder:text-th-muted/50 resize-none"
              required
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={onClose}
              className="border-th-line/50 text-th-muted hover:bg-th-line hover:text-white hover:border-th-line-soft transition-colors"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending}
              className="bg-blue-500 hover:bg-blue-600 text-white"
            >
              {createMutation.isPending ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Create Ticket
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const ViewTicketDialog = ({ isOpen, onClose, ticketId }: { isOpen: boolean; onClose: () => void; ticketId: string | null }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [replyContent, setReplyContent] = useState('');
  const [lastMessageCount, setLastMessageCount] = useState(0);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const { data: ticket, isLoading } = useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/tickets/{id}', {
      params: { path: { id: ticketId ?? '' } },
    })) as unknown as Ticket,
    enabled: !!ticketId,
    refetchInterval: 5000, // Auto-refresh every 5 seconds when viewing a ticket
    refetchIntervalInBackground: true
  });

  // Detect new messages from staff
  useEffect(() => {
    if (ticket?.messages) {
      const currentCount = ticket.messages.length;
      const lastMessage = ticket.messages[currentCount - 1];

      if (currentCount > lastMessageCount && lastMessageCount > 0) {
        // New message arrived
        if (lastMessage?.isStaff && !lastMessage?.isSystem) {
          setHasNewMessages(true);
          // Auto-scroll to bottom
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
          // Reset notification after 3 seconds
          setTimeout(() => setHasNewMessages(false), 3000);
        }
      }

      setLastMessageCount(currentCount);
    }
  }, [ticket?.messages, lastMessageCount]);

  const replyMutation = useMutation({
    mutationFn: async (content: string) => unwrapApiResponse(await apiClient.POST('/api/tickets/{id}/messages', {
      params: { path: { id: ticketId ?? '' } },
      body: { content },
    })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['user-tickets'] });
      setReplyContent('');
      toast({
        title: "Success",
        description: "Your reply has been sent.",
      });
    },
    onError: (err) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(err, "Failed to send reply."),
        variant: "destructive",
      });
    }
  });

  const closeMutation = useMutation({
    mutationFn: async () => unwrapApiResponse(await apiClient.PATCH('/api/tickets/{id}/status', {
      params: { path: { id: ticketId ?? '' } },
      body: { status: 'closed' },
    })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['user-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['ticket-counts'] });
      toast({
        title: "Success",
        description: "Ticket has been closed.",
      });
    },
    onError: (err) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(err, "Failed to close ticket."),
        variant: "destructive",
      });
    }
  });

  const handleSubmitReply = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!replyContent.trim()) return;
    replyMutation.mutate(replyContent);
  };

  if (isLoading || !ticket) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-2xl bg-th-panel-2 border-th-line/50">
          <div className="flex items-center justify-center py-12">
            <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl bg-th-panel-2 border-th-line/50 text-white max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex justify-between items-start">
            <div>
              <DialogTitle className="text-xl font-semibold">{ticket.subject}</DialogTitle>
              <p className="text-sm text-th-muted mt-1">Ticket #{ticket.id.slice(0, 8)}</p>
            </div>
            <div className="flex gap-2">
              <PriorityBadge priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 my-4">
          {/* New message notification */}
          {hasNewMessages && (
            <div className="bg-blue-500/20 border border-blue-500/30 rounded-lg p-3 flex items-center gap-2 animate-pulse">
              <Bell className="w-4 h-4 text-blue-400" />
              <span className="text-sm text-blue-400 font-medium">New reply from support team!</span>
            </div>
          )}

          <div className="bg-th-raised rounded-lg p-3 text-sm text-th-muted">
            <span className="text-white font-medium">Category:</span> {ticket.category}
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {ticket.messages?.map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-4 ${
                  msg.isSystem
                    ? 'bg-gray-500/10 border border-gray-500/20'
                    : msg.userId === ticket.userId
                    ? 'bg-th-raised border border-th-line/50 mr-4'
                    : msg.isStaff
                    ? 'bg-blue-500/10 border border-blue-500/20 ml-4'
                    : 'bg-th-raised border border-th-line/50 mr-4'
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <Badge
                    variant="outline"
                    className={msg.isSystem
                      ? 'bg-gray-500/20 text-gray-300 border-gray-500/30 font-medium'
                      : msg.userId === ticket.userId
                      ? 'bg-th-line-soft text-white border-th-line-faint font-medium'
                      : msg.isStaff
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/30 font-medium'
                      : 'bg-th-line-soft text-white border-th-line-faint font-medium'
                    }
                  >
                    {msg.isSystem ? 'System' : msg.userId === ticket.userId ? 'You' : msg.isStaff ? 'Support Team' : 'User'}
                  </Badge>
                  <span className="text-xs text-th-muted">
                    {new Date(msg.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-white whitespace-pre-wrap">{msg.content}</p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {ticket.status === 'open' && (
          <form onSubmit={handleSubmitReply} className="space-y-4 border-t border-th-line/50 pt-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-th-muted">Add Reply</label>
              <Textarea
                value={replyContent}
                onChange={e => setReplyContent(e.target.value)}
                placeholder="Type your message..."
                rows={3}
                className="bg-th-raised border-th-line/50 text-white placeholder:text-th-muted/50 resize-none"
                required
              />
            </div>

            <DialogFooter className="gap-2">
              <ConfirmDialog
                title="Close Ticket"
                description="Are you sure you want to close this ticket? You will not be able to send further replies."
                confirmText="Close Ticket"
                variant="destructive"
                onConfirm={() => closeMutation.mutate()}
                trigger={
                  <Button
                    variant="outline"
                    type="button"
                    disabled={closeMutation.isPending}
                    className="border-red-500/30 text-red-400 hover:bg-red-500/20 hover:text-red-300 hover:border-red-500/50 transition-colors"
                  >
                    <X className="w-4 h-4 mr-2" />
                    Close Ticket
                  </Button>
                }
              />
              <Button
                type="submit"
                disabled={replyMutation.isPending || !replyContent.trim()}
                className="bg-blue-500 hover:bg-blue-600 text-white"
              >
                {replyMutation.isPending ? (
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Send Reply
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default function Support() {
  const { settings } = useSettings();
  const isTicketsEnabled = settings?.features?.tickets !== false;
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState('updated');
  const perPage = 10;

  const { data: counts } = useQuery({
    queryKey: ['ticket-counts'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/tickets/count')) as { total: number; open: number; closed: number },
    enabled: isTicketsEnabled,
    refetchInterval: isTicketsEnabled ? 10000 : false // Refresh counts every 10 seconds
  });

  const { data: ticketsData, isLoading } = useQuery({
    queryKey: ['user-tickets', currentPage],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/tickets', {
      params: { query: { page: String(currentPage), per_page: String(perPage) } },
    })) as unknown as TicketList,
    enabled: isTicketsEnabled,
    refetchInterval: isTicketsEnabled ? 10000 : false // Refresh ticket list every 10 seconds
  });

  if (!isTicketsEnabled) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <Card className="bg-th-panel-2 border-th-line/50">
          <CardContent className="flex flex-col items-center text-center py-12 px-6 space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-th-raised border border-th-line text-th-muted">
              <TicketX className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h1 className="text-xl font-semibold text-white">Support Tickets Disabled</h1>
              <p className="text-sm text-th-muted leading-relaxed">
                The support ticket system is currently disabled by the administrator. Please check back later or use an
                alternative support channel.
              </p>
            </div>
            <Button asChild variant="outline" className="mt-2">
              <Link to="/dashboard">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tickets = ticketsData?.data || [];
  const pagination = ticketsData?.pagination || { page: 1, totalPages: 1, total: 0, hasNextPage: false, hasPrevPage: false };

  // Sort tickets
  const sortedTickets = [...tickets].sort((a, b) => {
    switch (sortBy) {
      case 'updated':
        return new Date(b.updated).getTime() - new Date(a.updated).getTime();
      case 'created':
        return new Date(b.created).getTime() - new Date(a.created).getTime();
      case 'priority': {
        const priorityOrder: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
        return (priorityOrder[b.priority] ?? 0) - (priorityOrder[a.priority] ?? 0);
      }
      default:
        return new Date(b.updated).getTime() - new Date(a.updated).getTime();
    }
  });

  const activeTickets = sortedTickets.filter(t => t.status === 'open');
  const closedTickets = sortedTickets.filter(t => t.status === 'closed');

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Support Center</h1>
          <p className="text-th-muted mt-1">Get help from our support team</p>
        </div>
        <div className="flex flex-col items-center gap-4">
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-full sm:w-[180px] bg-th-panel-2 border-th-line/50 text-white">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent className="bg-th-panel-2 border-th-line/50">
              <SelectItem value="updated" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Last Updated</SelectItem>
              <SelectItem value="created" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Date Created</SelectItem>
              <SelectItem value="priority" className="text-white hover:bg-th-line/50 focus:bg-th-line/50 focus:text-white">Priority</SelectItem>
            </SelectContent>
          </Select>
          <Button
            onClick={() => setIsCreateModalOpen(true)}
            className="bg-blue-500 hover:bg-blue-600 text-white"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Ticket
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-th-panel-2 border-th-line/50">
          <CardContent className="pt-6">
            <div className="text-sm text-th-muted">Total Tickets</div>
            <div className="text-3xl font-light text-white mt-2">
              {counts?.total || 0}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-th-panel-2 border-th-line/50">
          <CardContent className="pt-6">
            <div className="text-sm text-th-muted">Open Tickets</div>
            <div className="text-3xl font-light text-emerald-400 mt-2">
              {counts?.open || activeTickets.length}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-th-panel-2 border-th-line/50">
          <CardContent className="pt-6">
            <div className="text-sm text-th-muted">Closed Tickets</div>
            <div className="text-3xl font-light text-gray-400 mt-2">
              {counts?.closed || closedTickets.length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Tickets */}
      <Card className="bg-th-panel-2 border-th-line/50">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            Your Tickets
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-12">
              <MessageSquare className="mx-auto h-12 w-12 text-th-muted" />
              <h3 className="mt-4 text-sm font-medium text-white">No tickets yet</h3>
              <p className="mt-2 text-sm text-th-muted">Create a new ticket to get support.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-th-line/50">
                      <th className="text-left py-3 px-4 text-sm font-medium text-th-muted">Subject</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-th-muted">Category</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-th-muted">Priority</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-th-muted">Last Update</th>
                      <th className="text-center py-3 px-4 text-sm font-medium text-th-muted">Status</th>
                      <th className="text-center py-3 px-4 text-sm font-medium text-th-muted">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map(ticket => (
                      <tr key={ticket.id} className="border-b border-th-line/30 hover:bg-th-raised/50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-white">{ticket.subject}</div>
                          <div className="text-xs text-th-muted">#{ticket.id.slice(0, 8)}</div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="bg-th-raised text-th-muted border-th-line/50">
                            {ticket.category}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <PriorityBadge priority={ticket.priority} />
                        </td>
                        <td className="py-3 px-4 text-sm text-th-muted">
                          {new Date(ticket.updated).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <StatusBadge status={ticket.status} />
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedTicketId(ticket.id)}
                            className="text-th-muted hover:text-white"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                perPage={perPage}
                total={pagination.total}
                hasNextPage={pagination.hasNextPage}
                hasPrevPage={pagination.hasPrevPage}
                onPageChange={setCurrentPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      <CreateTicketDialog
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />

      <ViewTicketDialog
        isOpen={!!selectedTicketId}
        onClose={() => setSelectedTicketId(null)}
        ticketId={selectedTicketId}
      />
    </div>
  );
}
