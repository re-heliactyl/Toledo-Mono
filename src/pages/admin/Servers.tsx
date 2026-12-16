import { useState, useMemo, type MouseEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/components/Pagination';
import { useSettings } from '@/hooks/useSettings';
import { useToast } from '@/hooks/use-toast';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { ArrowLeftRight, ArrowUpDown, ExternalLink, Loader2, Server, Shield } from 'lucide-react';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';

type SortField = 'id' | 'name' | 'user' | 'node' | 'status';
type SortDirection = 'asc' | 'desc';

interface AdminServerItem {
  attributes: {
    id: number;
    uuid?: string;
    identifier?: string;
    name?: string;
    node_id?: number;
    suspended?: boolean;
    runtimeStatus?: string;
    isOnline?: boolean;
    active_transfer?: {
      id: number;
      status: string;
      progress: number;
      source_node_id: number;
      target_node_id: number;
      target_allocation_id: number;
    } | null;
    relationships?: {
      user?: {
        attributes?: {
          username?: string;
          email?: string;
          root_admin?: boolean;
        };
      };
      node?: {
        attributes?: {
          id?: number;
          name?: string;
        };
      };
    };
  };
}

interface AdminNodeItem {
  attributes: {
    id: number;
    name: string;
    fqdn?: string;
    online?: boolean;
    allocations?: Array<{
      id: number;
      ip: string;
      alias?: string | null;
      port: number;
      assigned?: boolean;
      server_id?: number | null;
    }>;
  };
}

interface ServerTransferStatusResponse {
  transferring: boolean;
  status?: string;
  transfer: {
    id: number;
    status: string;
    progress: number;
    source_node_id: number;
    target_node_id: number;
    target_allocation_id: number;
    error?: string | null;
  } | null;
}

interface ServerStatusInfo {
  label: string;
  variant: 'destructive' | 'secondary' | 'outline';
  sortValue: string;
}

function getServerStatus(server: AdminServerItem): ServerStatusInfo {
  if (server.attributes.runtimeStatus === 'transferring' || Boolean(server.attributes.active_transfer)) {
    return {
      label: 'Transferring',
      variant: 'secondary',
      sortValue: '1-transferring'
    };
  }

  if (server.attributes.suspended) {
    return {
      label: 'Suspended',
      variant: 'destructive',
      sortValue: '0-suspended'
    };
  }

  if (server.attributes.runtimeStatus === 'starting') {
    return {
      label: 'Starting',
      variant: 'secondary',
      sortValue: '1-starting'
    };
  }

  if (server.attributes.runtimeStatus === 'stopping') {
    return {
      label: 'Stopping',
      variant: 'secondary',
      sortValue: '3-stopping'
    };
  }

  if (server.attributes.isOnline) {
    return {
      label: 'Online',
      variant: 'outline',
      sortValue: '2-online'
    };
  }

  if (server.attributes.runtimeStatus === 'unknown') {
    return {
      label: 'Unknown',
      variant: 'secondary',
      sortValue: '5-unknown'
    };
  }

  return {
    label: 'Offline',
    variant: 'secondary',
    sortValue: '4-offline'
  };
}

export default function AdminServersPage() {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState('10');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [transferServer, setTransferServer] = useState<AdminServerItem | null>(null);
  const [targetNodeId, setTargetNodeId] = useState<string>('');
  const [targetAllocationId, setTargetAllocationId] = useState<string>('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const { settings: publicSettings } = useSettings();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch servers list via admin endpoint
  const { data: serversData, isLoading } = useQuery<AdminServerItem[]>({
    queryKey: ['admin_servers'],
    queryFn: async () => {
      // The backend returns an object that typically contains { data: [servers] }
      // This wraps the adapted Skyport Application API server list
      const data = unwrapApiResponse(await apiClient.GET('/api/servers'), 'Failed to load servers') as
        | { data?: AdminServerItem[] }
        | undefined;
      return data?.data || [];
    },
    refetchInterval: 60000
  });

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredAndSortedServers = useMemo(() => {
    if (!serversData) return [];

    let filtered = [...serversData];
    if (search.trim()) {
      const rawTerms = search.toLowerCase().split(',').map(t => t.trim()).filter(Boolean);

      filtered = serversData.filter(server => {
        const pteroId = String(server.attributes.id || '');
        const uuid = (server.attributes.uuid || '').toLowerCase();
        const identifier = (server.attributes.identifier || '').toLowerCase();
        const name = (server.attributes.name || '').toLowerCase();
        const ownerName = (server.attributes.relationships?.user?.attributes?.username || '').toLowerCase();
        const ownerEmail = (server.attributes.relationships?.user?.attributes?.email || '').toLowerCase();
        const nodeName = (server.attributes.relationships?.node?.attributes?.name || '').toLowerCase();

        // For each term in the comma-separated list, it must match AT LEAST ONE of the fields
        return rawTerms.every(term =>
          pteroId === term ||
          uuid.includes(term) ||
          identifier.includes(term) ||
          name.includes(term) ||
          ownerName.includes(term) ||
          ownerEmail.includes(term) ||
          nodeName.includes(term)
        );
      });
    }

    return filtered.sort((a, b) => {
      let aValue = '';
      let bValue = '';

      switch (sortField) {
        case 'id':
          return sortDirection === 'asc'
            ? a.attributes.id - b.attributes.id
            : b.attributes.id - a.attributes.id;
        case 'name':
          aValue = (a.attributes.name || '').toLowerCase();
          bValue = (b.attributes.name || '').toLowerCase();
          break;
        case 'user':
          aValue = (a.attributes.relationships?.user?.attributes?.username || '').toLowerCase();
          bValue = (b.attributes.relationships?.user?.attributes?.username || '').toLowerCase();
          break;
        case 'node':
          aValue = (a.attributes.relationships?.node?.attributes?.name || '').toLowerCase();
          bValue = (b.attributes.relationships?.node?.attributes?.name || '').toLowerCase();
          break;
        case 'status':
          aValue = getServerStatus(a).sortValue;
          bValue = getServerStatus(b).sortValue;
          break;
        default:
          break;
      }

      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [serversData, search, sortField, sortDirection]);

  const perPageNum = parseInt(perPage, 10) || 10;
  const paginatedServers = filteredAndSortedServers.slice(
    (currentPage - 1) * perPageNum,
    currentPage * perPageNum
  );

  const totalPages = Math.ceil(filteredAndSortedServers.length / perPageNum);
  const skeletonRows = Array.from({ length: parseInt(perPage, 10) || 5 }, (_, index) => index + 1);

  const handleRowClick = (server: AdminServerItem) => {
    const panelDomain = publicSettings?.skyport || publicSettings?.panelUrl || publicSettings?.pterodactyl;
    const serverIdentifier = server.attributes?.identifier ?? server.attributes?.id;

    if (!panelDomain || !serverIdentifier) {
      return;
    }

    window.open(`${panelDomain}/server/${serverIdentifier}/console`, '_blank', 'noopener,noreferrer');
  };

  const handlePanelIconClick = (event: MouseEvent<HTMLButtonElement>, server: AdminServerItem) => {
    event.stopPropagation();
    handleRowClick(server);
  };

  const openTransferDialog = (event: MouseEvent<HTMLButtonElement>, server: AdminServerItem) => {
    event.stopPropagation();
    setTransferServer(server);
    setTargetNodeId('');
    setTargetAllocationId('');
    setTransferError(null);
  };

  const { data: nodesData } = useQuery<AdminNodeItem[]>({
    queryKey: ['admin_nodes'],
    enabled: Boolean(transferServer),
    queryFn: async () => {
      const data = unwrapApiResponse(await apiClient.GET('/api/nodes'), 'Failed to load nodes') as
        | { data?: AdminNodeItem[] }
        | undefined;
      return data?.data || [];
    },
  });

  const { data: selectedNodeDetail, isLoading: isLoadingAllocations } = useQuery<AdminNodeItem | null>({
    queryKey: ['admin_node_detail', targetNodeId],
    enabled: Boolean(transferServer && targetNodeId),
    queryFn: async () => {
      const data = unwrapApiResponse(
        await apiClient.GET('/api/nodes/{id}', {
          params: { path: { id: Number(targetNodeId) } },
        }),
        'Failed to load node allocations',
      ) as AdminNodeItem | undefined;
      return data ?? null;
    },
  });

  const { data: transferStatus, isLoading: isLoadingTransfer } = useQuery<ServerTransferStatusResponse | null>({
    queryKey: ['admin_server_transfer', transferServer?.attributes.id],
    enabled: Boolean(transferServer),
    queryFn: async () => {
      if (!transferServer) return null;
      const data = unwrapApiResponse(
        await apiClient.GET('/api/servers/{id}/transfer', {
          params: { path: { id: String(transferServer.attributes.id) } },
        }),
        'Failed to load transfer status',
      ) as ServerTransferStatusResponse | undefined;
      return data ?? null;
    },
    refetchInterval: (query) => (query.state.data?.transferring ? 2000 : false),
  });

  const availableNodes = useMemo(() => {
    if (!nodesData || !transferServer) return [];
    const currentNodeId = transferServer.attributes.node_id ?? transferServer.attributes.relationships?.node?.attributes?.id;
    return nodesData.filter((node) => node.attributes.id !== currentNodeId);
  }, [nodesData, transferServer]);

  const availableAllocations = useMemo(() => {
    const allocations = selectedNodeDetail?.attributes?.allocations ?? [];
    return allocations.filter((alloc) => !alloc.assigned && !alloc.server_id);
  }, [selectedNodeDetail]);

  const startTransferMutation = useMutation({
    mutationFn: async () => {
      if (!transferServer) throw new Error('No server selected');
      return unwrapApiResponse(
        await apiClient.POST('/api/servers/{id}/transfer', {
          params: { path: { id: String(transferServer.attributes.id) } },
          body: {
            target_node_id: Number(targetNodeId),
            target_allocation_id: Number(targetAllocationId),
          },
        }),
        'Failed to start server transfer',
      );
    },
    onSuccess: () => {
      setTransferError(null);
      toast({ title: 'Transfer initiated', description: 'Server transfer has started.' });
      void queryClient.invalidateQueries({ queryKey: ['admin_server_transfer', transferServer?.attributes.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin_servers'] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to start server transfer';
      setTransferError(msg);
      toast({ variant: 'destructive', title: 'Transfer failed', description: msg });
    },
  });

  const cancelTransferMutation = useMutation({
    mutationFn: async () => {
      if (!transferServer) throw new Error('No server selected');
      return unwrapApiResponse(
        await apiClient.POST('/api/servers/{id}/transfer/cancel', {
          params: { path: { id: String(transferServer.attributes.id) } },
        }),
        'Failed to cancel server transfer',
      );
    },
    onSuccess: () => {
      setTransferError(null);
      toast({ title: 'Transfer cancelled', description: 'The active server transfer was cancelled.' });
      void queryClient.invalidateQueries({ queryKey: ['admin_server_transfer', transferServer?.attributes.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin_servers'] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to cancel server transfer';
      setTransferError(msg);
      toast({ variant: 'destructive', title: 'Cancel failed', description: msg });
    },
  });

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Servers</h1>
          <p className="text-sm text-neutral-500">Manage all servers across the panel</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <CardTitle>Servers List</CardTitle>
            <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
              <Input
                placeholder="Search by ID, UUID, Name, Owner, Email, Node..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full sm:w-80"
              />
              <Select value={perPage} onValueChange={(val: string) => { setPerPage(val); setCurrentPage(1); }}>
                <SelectTrigger className="w-full sm:w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 per page</SelectItem>
                  <SelectItem value="25">25 per page</SelectItem>
                  <SelectItem value="50">50 per page</SelectItem>
                  <SelectItem value="100">100 per page</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {isLoading && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
              <Loader2 className="mt-0.5 h-4 w-4 animate-spin text-amber-300" />
              <p>
                The first load can take a little while. Please wait while we fetch the servers and their status.
              </p>
            </div>
          )}
          <div className="min-w-[800px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20 cursor-pointer" onClick={() => handleSort('id')}>
                    <div className="flex items-center">
                      ID <ArrowUpDown className="ml-2 h-4 w-4" />
                    </div>
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('name')}>
                    <div className="flex items-center">
                      Server Details <ArrowUpDown className="ml-2 h-4 w-4" />
                    </div>
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('user')}>
                    <div className="flex items-center">
                      Owner <ArrowUpDown className="ml-2 h-4 w-4" />
                    </div>
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('node')}>
                    <div className="flex items-center">
                      Node <ArrowUpDown className="ml-2 h-4 w-4" />
                    </div>
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => handleSort('status')}>
                    <div className="flex items-center">
                      Status <ArrowUpDown className="ml-2 h-4 w-4" />
                    </div>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  skeletonRows.map((rowNumber) => (
                    <TableRow key={`skeleton-${rowNumber}`}>
                      <TableCell><Skeleton className="h-6 w-8" /></TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-48 mb-2" />
                        <Skeleton className="h-4 w-32" />
                      </TableCell>
                      <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                    </TableRow>
                  ))
                ) : paginatedServers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-neutral-500">
                      No servers found matching your search.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedServers.map(server => {
                    const status = getServerStatus(server);

                    return (
                      <TableRow
                        key={server.attributes.id}
                        className="cursor-pointer transition-colors hover:bg-white/5"
                        onClick={() => handleRowClick(server)}
                      >
                        <TableCell className="font-medium text-neutral-400">
                          #{server.attributes.id}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-col">
                              <span className="font-semibold text-white">{server.attributes.name}</span>
                              <span className="text-xs text-neutral-500 font-mono mt-1">
                                {server.attributes.uuid}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(event) => openTransferDialog(event, server)}
                                className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-neutral-400 transition-colors hover:border-white/20 hover:bg-white/5 hover:text-white"
                                aria-label={`Transfer ${server.attributes.name}`}
                                title="Transfer server"
                              >
                                <ArrowLeftRight className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={(event) => handlePanelIconClick(event, server)}
                                className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-neutral-400 transition-colors hover:border-white/20 hover:bg-white/5 hover:text-white"
                                aria-label={`Open ${server.attributes.name} in Skyport`}
                                title="Open in Skyport"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {server.attributes.relationships?.user?.attributes?.username || 'Unknown'}
                            </span>
                            {server.attributes.relationships?.user?.attributes?.root_admin && (
                              <HoverCard>
                                <HoverCardTrigger>
                                  <Badge variant="default" className="bg-red-500 scale-90">
                                    Admin
                                  </Badge>
                                </HoverCardTrigger>
                                <HoverCardContent>
                                  <div className="flex items-center gap-2">
                                    <Shield className="w-4 h-4 text-red-500" />
                                    <span className="text-sm">Administrator account with full access</span>
                                  </div>
                                </HoverCardContent>
                              </HoverCard>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 text-neutral-300">
                            <Server className="w-4 h-4 text-neutral-500" />
                            {server.attributes.relationships?.node?.attributes?.name || 'Unknown Node'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={status.variant}>
                            {status.label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            perPage={perPageNum}
            total={filteredAndSortedServers.length}
            hasNextPage={currentPage < totalPages}
            hasPrevPage={currentPage > 1}
            onPageChange={setCurrentPage}
          />
        </CardContent>
      </Card>

      <Dialog open={Boolean(transferServer)} onOpenChange={(open) => { if (!open) setTransferServer(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Server</DialogTitle>
            <DialogDescription>
              {transferServer?.attributes.name} (#{transferServer?.attributes.id}) — Current node:{' '}
              {transferServer?.attributes.relationships?.node?.attributes?.name || 'Unknown'}
            </DialogDescription>
          </DialogHeader>

          {transferError && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {transferError}
            </div>
          )}

          {isLoadingTransfer ? (
            <div className="flex items-center gap-2 py-4 text-sm text-neutral-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking transfer status...
            </div>
          ) : transferStatus?.transferring && transferStatus.transfer ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-neutral-300 capitalize">
                  Status: {transferStatus.transfer.status}
                </span>
                <span className="font-mono text-neutral-400">
                  {Math.round(transferStatus.transfer.progress ?? 0)}%
                </span>
              </div>
              <Progress value={transferStatus.transfer.progress ?? 0} className="h-2" />
              <p className="text-xs text-neutral-400">
                Node #{transferStatus.transfer.source_node_id} → Node #{transferStatus.transfer.target_node_id}
              </p>
              <DialogFooter>
                <Button
                  variant="destructive"
                  disabled={cancelTransferMutation.isPending}
                  onClick={() => cancelTransferMutation.mutate()}
                >
                  {cancelTransferMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Cancel Transfer
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="transfer-target-node">Target Node</Label>
                <Select
                  value={targetNodeId}
                  onValueChange={(value) => {
                    setTargetNodeId(value);
                    setTargetAllocationId('');
                    setTransferError(null);
                  }}
                >
                  <SelectTrigger id="transfer-target-node">
                    <SelectValue placeholder="Select a target node" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableNodes.map((node) => (
                      <SelectItem key={node.attributes.id} value={String(node.attributes.id)}>
                        {node.attributes.name} {node.attributes.online ? '' : '(Offline)'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="transfer-target-allocation">Target Allocation</Label>
                <Select
                  value={targetAllocationId}
                  onValueChange={(value) => {
                    setTargetAllocationId(value);
                    setTransferError(null);
                  }}
                  disabled={!targetNodeId || isLoadingAllocations}
                >
                  <SelectTrigger id="transfer-target-allocation">
                    <SelectValue
                      placeholder={
                        !targetNodeId
                          ? 'Select a node first'
                          : isLoadingAllocations
                            ? 'Loading allocations...'
                            : availableAllocations.length === 0
                              ? 'No free allocations'
                              : 'Select a free allocation'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {availableAllocations.map((alloc) => (
                      <SelectItem key={alloc.id} value={String(alloc.id)}>
                        {alloc.alias || alloc.ip}:{alloc.port}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setTransferServer(null)}>
                  Close
                </Button>
                <Button
                  disabled={!targetNodeId || !targetAllocationId || startTransferMutation.isPending}
                  onClick={() => startTransferMutation.mutate()}
                >
                  {startTransferMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Start Transfer
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
