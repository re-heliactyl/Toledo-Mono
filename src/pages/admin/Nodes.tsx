import { useMemo, useState, type MouseEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { showApiErrorToast } from '@/lib/api';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Globe,
  HardDrive,
  MapPin,
  MemoryStick,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  X
} from 'lucide-react';

interface AdminNodeItem {
  id: string;
  name: string;
  fqdn?: string;
  enabled: boolean;
  goldOnly?: boolean;
  serverCount?: number;
  maxServers?: number | null;
  locationId?: string | number;
  locationName?: string;
  skyportNodeId?: number | string;
  pterodactylNodeId?: number | string;
  lastSyncedAt?: string;
  allocated_resources?: {
    memory?: number;
    disk?: number;
  };
}

interface AdminLocationItem {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  nodes?: AdminNodeItem[];
}

interface LocationsNodesResponse {
  locations?: AdminLocationItem[];
  lastSync?: string;
}

interface PendingDisableTarget {
  id: string;
  name: string;
}

interface SyncResponse {
  locationCount?: number;
  nodeCount?: number;
}

interface ToggleResponse {
  enabled: boolean;
}

interface ToggleGoldResponse {
  goldOnly: boolean;
}

interface UpdateNodeResponse {
  maxServers?: number | null;
  serverCount?: number;
}

export default function AdminNodes() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingDisableLocation, setPendingDisableLocation] = useState<PendingDisableTarget | null>(null);
  const [pendingDisableNode, setPendingDisableNode] = useState<PendingDisableTarget | null>(null);
  const [expandedLocations, setExpandedLocations] = useState<Record<string, boolean>>({});
  const [selectedLocation, setSelectedLocation] = useState<AdminLocationItem | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedNode, setSelectedNode] = useState<AdminNodeItem | null>(null);
  const [isNodeDetailsOpen, setIsNodeDetailsOpen] = useState(false);
  const [maxServersInput, setMaxServersInput] = useState('');

  const formatResourceValue = (value: number | undefined): string => {
    const numericValue = Number(value || 0);

    if (numericValue >= 1024) {
      return `${(numericValue / 1024).toFixed(numericValue % 1024 === 0 ? 0 : 1)} GB`;
    }

    return `${numericValue} MB`;
  };

  // Fetch locations and nodes data
  const { data: locationsNodesData, isLoading, error } = useQuery<LocationsNodesResponse>({
    queryKey: ['admin-locations-nodes'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/locations-nodes'), 'Failed to load locations and nodes') as LocationsNodesResponse
  });

  // Sync mutation
  const syncMutation = useMutation<SyncResponse, unknown, void>({
    mutationFn: async () => {
      setIsSyncing(true);
      return unwrapApiResponse(await apiClient.POST('/api/admin/locations-nodes/sync'), 'Failed to sync from Skyport') as SyncResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-locations-nodes'] });
      toast({
        title: 'Sync Complete',
        description: `Synced ${data.locationCount} locations and ${data.nodeCount} nodes from Skyport.`,
      });
      setIsSyncing(false);
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to sync from Skyport', 'Sync Failed');
      setIsSyncing(false);
    }
  });

  // Toggle location mutation
  const toggleLocationMutation = useMutation<{ locationId: string; enabled: boolean }, unknown, string>({
    mutationFn: async (locationId: string) => {
      const data = unwrapApiResponse(await apiClient.PATCH('/api/admin/locations/{id}/toggle', {
        params: { path: { id: locationId } },
      }), 'Failed to toggle location') as unknown as ToggleResponse;
      return { locationId, enabled: data.enabled };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-locations-nodes'] });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to toggle location', 'Toggle Failed');
    }
  });

  // Toggle node mutation
  const toggleNodeMutation = useMutation<{ nodeId: string; enabled: boolean }, unknown, string>({
    mutationFn: async (nodeId: string) => {
      const data = unwrapApiResponse(await apiClient.PATCH('/api/admin/nodes/{id}/toggle', {
        params: { path: { id: nodeId } },
      }), 'Failed to toggle node') as unknown as ToggleResponse;
      return { nodeId, enabled: data.enabled };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-locations-nodes'] });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to toggle node', 'Toggle Failed');
    }
  });

  // Toggle node gold only mutation
  const toggleNodeGoldMutation = useMutation<{ nodeId: string; goldOnly: boolean }, unknown, string>({
    mutationFn: async (nodeId: string) => {
      const data = unwrapApiResponse(await apiClient.PATCH('/api/admin/nodes/{id}/toggle-gold', {
        params: { path: { id: nodeId } },
      }), 'Failed to update Gold only setting') as unknown as ToggleGoldResponse;
      return { nodeId, goldOnly: data.goldOnly };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-locations-nodes'] });
      setSelectedNode((prev) => (prev && prev.id === data.nodeId ? { ...prev, goldOnly: data.goldOnly } : prev));
      toast({
        title: data.goldOnly ? 'Gold Only Enabled' : 'Gold Only Disabled',
        description: data.goldOnly
          ? 'This node is now reserved exclusively for God Pack subscribers.'
          : 'This node is now available to all eligible users.',
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to update Gold only setting', 'Update Failed');
    }
  });

  // Update node server limit mutation
  const updateNodeMutation = useMutation<
    { nodeId: string } & UpdateNodeResponse,
    unknown,
    { nodeId: string; updates: { maxServers: number | null } }
  >({
    mutationFn: async ({ nodeId, updates }) => {
      const data = unwrapApiResponse(await apiClient.PATCH('/api/admin/nodes/{id}', {
        params: { path: { id: nodeId } },
        body: updates,
      }), 'Failed to update node server limit') as UpdateNodeResponse;
      return { nodeId, ...data };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-locations-nodes'] });
      setSelectedNode((prev) => {
        if (!prev || prev.id !== data.nodeId) return prev;
        setMaxServersInput(data.maxServers !== null && data.maxServers !== undefined ? String(data.maxServers) : '');
        return { ...prev, maxServers: data.maxServers ?? null, serverCount: data.serverCount ?? prev.serverCount };
      });
      toast({
        title: 'Server Limit Updated',
        description: data.maxServers !== null && data.maxServers !== undefined
          ? `Node capped at ${data.maxServers} servers. Changes persist across Skyport syncs.`
          : 'Node server limit set to unlimited. Changes persist across Skyport syncs.',
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to update node server limit', 'Update Failed');
    }
  });

  // Toggle location mutation for edit dialog
  const updateLocationMutation = useMutation<
    unknown,
    unknown,
    { locationId: string; updates: { name: string; description?: string; enabled: boolean } }
  >({
    mutationFn: async ({ locationId, updates }) => {
      return unwrapApiResponse(await apiClient.PATCH('/api/admin/locations/{id}', {
        params: { path: { id: locationId } },
        body: updates,
      }), 'Failed to update location');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-locations-nodes'] });
      setIsEditDialogOpen(false);
      toast({
        title: 'Location Updated',
        description: 'Location configuration saved successfully.',
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to update location', 'Update Failed');
    }
  });

  // Filter locations based on search
  const filteredLocations = useMemo(() => {
    if (!locationsNodesData?.locations) return [];

    return locationsNodesData.locations.filter(location => {
      const matchesSearch = searchQuery === '' ||
        location.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        location.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        location.nodes?.some(node =>
          node.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          node.fqdn?.toLowerCase().includes(searchQuery.toLowerCase())
        );

      return matchesSearch;
    });
  }, [locationsNodesData?.locations, searchQuery]);

  // Stats
  const stats = useMemo(() => {
    if (!locationsNodesData?.locations) return { locations: 0, nodes: 0, enabledLocations: 0, enabledNodes: 0 };

    const locations = locationsNodesData.locations;
    let totalNodes = 0;
    let enabledNodes = 0;
    let enabledLocations = 0;

    locations.forEach(loc => {
      totalNodes += loc.nodes?.length || 0;
      if (loc.enabled) enabledLocations++;
      loc.nodes?.forEach(node => {
        if (node.enabled) enabledNodes++;
      });
    });

    return {
      locations: locations.length,
      nodes: totalNodes,
      enabledLocations,
      enabledNodes
    };
  }, [locationsNodesData?.locations]);

  // Toggle location expansion
  const toggleLocationExpanded = (locationId: string) => {
    setExpandedLocations(prev => ({
      ...prev,
      [locationId]: !prev[locationId]
    }));
  };

  const selectedServerCount = Number(selectedNode?.serverCount || 0);
  const selectedMaxServers = selectedNode?.maxServers ? Number(selectedNode.maxServers) : null;
  const selectedServerPercentage =
    selectedMaxServers && selectedMaxServers > 0
      ? Math.min((selectedServerCount / selectedMaxServers) * 100, 100)
      : 0;

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-neutral-950">
        <div className="p-6">
          <div className="h-8 w-48 bg-neutral-800 rounded animate-pulse mb-6" />
          <div className="grid gap-6">
            <div className="grid grid-cols-4 gap-4">
              {['locations', 'nodes', 'enabled', 'disabled'].map((key) => (
                <div key={key} className="h-24 bg-neutral-800 rounded animate-pulse" />
              ))}
            </div>
            <div className="h-96 bg-neutral-800 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-neutral-950">
        <div className="p-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Failed to load locations and nodes: {error instanceof Error ? error.message : 'Unknown error'}
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950">
      <div className="p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Locations & Nodes</h1>
            <p className="text-neutral-400 text-sm mt-1">
              Manage deployment locations and their associated nodes
              {locationsNodesData?.lastSync && (
                <span className="text-neutral-500 ml-2">
                  · Last synced {new Date(locationsNodesData.lastSync).toLocaleString()}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ConfirmDialog
              title="Sync from Skyport?"
              description="This will fetch all locations and nodes from your Skyport panel. New items will be added and existing ones will be updated."
              confirmText="Sync Now"
              onConfirm={() => syncMutation.mutate()}
              trigger={
                <Button disabled={isSyncing}>
                  {isSyncing ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Syncing...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Sync from Panel
                    </>
                  )}
                </Button>
              }
            />
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-th-raised rounded-lg">
                  <MapPin className="w-6 h-6 text-neutral-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-400">Locations</p>
                  <p className="text-2xl font-bold text-white">{stats.locations}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-th-raised rounded-lg">
                  <Server className="w-6 h-6 text-neutral-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-400">Nodes</p>
                  <p className="text-2xl font-bold text-white">{stats.nodes}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-green-500/10 rounded-lg">
                  <Check className="w-6 h-6 text-green-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-400">Enabled</p>
                  <p className="text-2xl font-bold text-white">{stats.enabledLocations}L / {stats.enabledNodes}N</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-red-500/10 rounded-lg">
                  <X className="w-6 h-6 text-red-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-400">Disabled</p>
                  <p className="text-2xl font-bold text-white">{stats.locations - stats.enabledLocations}L / {stats.nodes - stats.enabledNodes}N</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <Input
                  placeholder="Search locations or nodes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <p className="text-sm text-neutral-500">
                {filteredLocations.length} location{filteredLocations.length !== 1 ? 's' : ''} found
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Locations & Nodes List */}
        <Card>
          <CardHeader>
            <CardTitle>Locations & Nodes</CardTitle>
            <CardDescription>
              Toggle locations or nodes to control what users can select during server creation
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredLocations.length === 0 ? (
              <div className="text-center text-neutral-500 py-12">
                {locationsNodesData?.locations?.length === 0 ? (
                  <div className="space-y-4">
                    <Globe className="w-16 h-16 mx-auto text-neutral-600" />
                    <p className="text-lg font-medium">No locations synced yet</p>
                    <p className="text-sm">Sync from Skyport to see your locations and nodes here.</p>
                    <ConfirmDialog
                      title="Sync from Skyport?"
                      description="This will fetch all locations and nodes from your Skyport panel."
                      confirmText="Sync Now"
                      onConfirm={() => syncMutation.mutate()}
                      trigger={
                        <Button variant="outline" size="sm">
                          <RefreshCw className="w-4 h-4 mr-2" />
                          Sync from Panel
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Search className="w-12 h-12 mx-auto text-neutral-600" />
                    <p>No locations match your search</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredLocations.map((location) => (
                  <div
                    key={location.id}
                    className={`border border-neutral-800 rounded-lg overflow-hidden ${
                      !location.enabled ? 'opacity-60' : ''
                    }`}
                  >
                    {/* Location Header */}
                    <div
                      className={`flex items-center justify-between p-4 bg-th-card ${
                        expandedLocations[location.id] ? 'border-b border-neutral-800' : ''
                      }`}
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleLocationExpanded(location.id)}
                          className="p-1 hover:bg-white/5 rounded transition-colors"
                        >
                          {expandedLocations[location.id] ? (
                            <ChevronDown className="w-4 h-4 text-neutral-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-neutral-400" />
                          )}
                        </button>
                        <div className="flex items-center gap-3">
                          <div className={`w-2 h-2 rounded-full ${
                            location.enabled ? 'bg-green-500' : 'bg-red-500'
                          }`} />
                          <div>
                            <p className="font-medium text-white">
                              {location.name}
                              {!location.enabled && (
                                <Badge variant="outline" className="ml-2 border-red-500/50 text-red-400">
                                  Disabled
                                </Badge>
                              )}
                            </p>
                            {location.description && (
                              <p className="text-sm text-neutral-500">{location.description}</p>
                            )}
                          </div>
                        </div>
                        <Badge variant="secondary" className="ml-2">
                          <Server className="w-3 h-3 mr-1" />
                          {location.nodes?.length || 0} node{location.nodes?.length !== 1 ? 's' : ''}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedLocation(location);
                            setIsEditDialogOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        {location.enabled ? (
                          <Switch
                            checked={location.enabled}
                            onClick={(e: MouseEvent<HTMLButtonElement>) => {
                              e.preventDefault();
                              setPendingDisableLocation({ id: location.id, name: location.name });
                            }}
                            disabled={toggleLocationMutation.isPending}
                          />
                        ) : (
                          <Switch
                            checked={location.enabled}
                            onCheckedChange={() => toggleLocationMutation.mutate(location.id)}
                            disabled={toggleLocationMutation.isPending}
                          />
                        )}
                      </div>
                    </div>

                    {/* Nodes List */}
                    {expandedLocations[location.id] && (location.nodes?.length ?? 0) > 0 && (
                      <div className="bg-[#0a0a0a]">
                        <Table>
                          <TableHeader>
                            <TableRow className="border-neutral-800 hover:bg-transparent">
                              <TableHead className="text-neutral-500 text-center">Status</TableHead>
                              <TableHead className="text-neutral-500">Node</TableHead>
                              <TableHead className="text-neutral-500">FQDN</TableHead>
                              <TableHead className="text-neutral-500">Servers</TableHead>
                              <TableHead className="text-neutral-500">Allocated</TableHead>
                              <TableHead className="text-neutral-500 text-right">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {location.nodes?.map((node) => {
                              const nodeServers = Number(node.serverCount || 0);
                              const nodeLimit = node.maxServers ? Number(node.maxServers) : null;
                              const isNodeFull = Boolean(nodeLimit && nodeServers >= nodeLimit);

                              return (
                              <TableRow key={node.id} className="border-neutral-800/50 hover:bg-white/5">
                                <TableCell className="align-middle">
                                  <div className={`w-2 h-2 rounded-full mx-auto ${
                                    node.enabled ? 'bg-green-500' : 'bg-red-500'
                                  }`} />
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <span className={node.enabled ? 'text-white' : 'text-neutral-500'}>
                                      {node.name}
                                    </span>
                                    {node.goldOnly && (
                                      <Badge variant="outline" className="border-amber-500/50 bg-amber-500/10 text-amber-400 text-xs flex items-center gap-1 font-medium">
                                        <Sparkles className="w-3 h-3 text-amber-400" />
                                        Gold only
                                      </Badge>
                                    )}
                                    {isNodeFull && (
                                      <Badge variant="outline" className="border-amber-500/50 text-amber-400 text-xs">
                                        Full
                                      </Badge>
                                    )}
                                    {!node.enabled && (
                                      <Badge variant="outline" className="border-red-500/50 text-red-400 text-xs">
                                        Disabled
                                      </Badge>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <span className="text-neutral-400 text-sm">{node.fqdn}</span>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1.5 text-xs text-neutral-300">
                                    <Server className="w-3 h-3 text-neutral-400" />
                                    <span>
                                      {nodeServers} / {nodeLimit ?? '∞'}
                                    </span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-4 text-xs text-neutral-400">
                                    <span className="flex items-center gap-1">
                                      <MemoryStick className="w-3 h-3" />
                                      {formatResourceValue(node.allocated_resources?.memory || 0)}
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <HardDrive className="w-3 h-3" />
                                      {formatResourceValue(node.allocated_resources?.disk || 0)}
                                    </span>
                                  </div>
                                </TableCell>
                                <TableCell className="text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        setSelectedNode(node);
                                        setMaxServersInput(node.maxServers ? String(node.maxServers) : '');
                                        setIsNodeDetailsOpen(true);
                                      }}
                                    >
                                      Details
                                    </Button>
                                    {node.enabled ? (
                                      <Switch
                                        checked={node.enabled}
                                        onClick={(e: MouseEvent<HTMLButtonElement>) => {
                                          e.preventDefault();
                                          setPendingDisableNode({ id: node.id, name: node.name });
                                        }}
                                        disabled={toggleNodeMutation.isPending}
                                      />
                                    ) : (
                                      <Switch
                                        checked={node.enabled}
                                        onCheckedChange={() => toggleNodeMutation.mutate(node.id)}
                                        disabled={toggleNodeMutation.isPending}
                                      />
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}

                    {/* Empty nodes state */}
                    {expandedLocations[location.id] && (!location.nodes || location.nodes.length === 0) && (
                      <div className="p-8 text-center text-neutral-500 bg-[#0a0a0a]">
                        <Server className="w-8 h-8 mx-auto mb-2 text-neutral-600" />
                        <p>No nodes in this location</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Location Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-md bg-[#0a0a0a] border-neutral-800">
          <DialogHeader>
            <DialogTitle className="text-white">Edit Location</DialogTitle>
            <DialogDescription>
              Configure this location's settings
            </DialogDescription>
          </DialogHeader>

          {selectedLocation && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label>Display Name</Label>
                <Input
                  value={selectedLocation.name || ''}
                  onChange={(e) => setSelectedLocation({
                    ...selectedLocation,
                    name: e.target.value
                  })}
                  placeholder="Location name"
                />
              </div>

              <div className="space-y-2">
                <Label>Description</Label>
                <Input
                  value={selectedLocation.description || ''}
                  onChange={(e) => setSelectedLocation({
                    ...selectedLocation,
                    description: e.target.value
                  })}
                  placeholder="Short description"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Enabled</Label>
                  <p className="text-xs text-neutral-500">
                    Allow users to select this location during server creation
                  </p>
                </div>
                <Switch
                  checked={selectedLocation.enabled}
                  onCheckedChange={(checked: boolean) => setSelectedLocation({
                    ...selectedLocation,
                    enabled: checked
                  })}
                />
              </div>

              <Alert className="bg-neutral-900 border-neutral-800 flex items-center gap-3">
                <AlertCircle className="h-4 w-4 invert shrink-0" />
                <AlertDescription className="text-xs text-neutral-300">
                  Changes will be preserved on the next Skyport sync.
                </AlertDescription>
              </Alert>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!selectedLocation) return;
                updateLocationMutation.mutate({
                  locationId: selectedLocation.id,
                  updates: {
                    name: selectedLocation.name,
                    description: selectedLocation.description,
                    enabled: selectedLocation.enabled
                  }
                });
              }}
              disabled={updateLocationMutation.isPending}
            >
              {updateLocationMutation.isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Node Details Dialog */}
      <Dialog open={isNodeDetailsOpen} onOpenChange={setIsNodeDetailsOpen}>
        <DialogContent className="w-[min(98vw,1280px)] max-w-[1280px] bg-[#0a0a0a] border-neutral-800 max-h-[90vh] overflow-y-auto">
          <DialogHeader className="sr-only">
            <DialogTitle className="text-white flex items-center gap-2">
              <Server className="w-5 h-5" />
              {selectedNode?.name}
            </DialogTitle>
            <DialogDescription>
              Node details and resource allocation
            </DialogDescription>
          </DialogHeader>

          {selectedNode && (
            <div className="space-y-5">
              {/* Header row - visible title for non-screen-reader users */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <Server className="w-5 h-5 text-neutral-400 shrink-0" />
                  <h2 className="text-lg font-semibold text-white truncate">{selectedNode.name}</h2>
                  {selectedNode.goldOnly && (
                    <Badge variant="outline" className="border-amber-500/50 bg-amber-500/10 text-amber-400 text-xs shrink-0 flex items-center gap-1 font-medium">
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      Gold only
                    </Badge>
                  )}
                </div>
                <Badge
                  variant="outline"
                        className="shrink-0 border-neutral-700 text-neutral-200"
                >
                  {selectedNode.enabled ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>

              {/* Top section: Overview + Availability */}
              <div className="grid gap-4">
                {/* Access Policy Card with Gold only switch */}
                <Card className="bg-th-card border-neutral-800">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-400" />
                        <CardTitle className="text-sm font-semibold text-white">Access Policy</CardTitle>
                      </div>
                      {selectedNode.goldOnly && (
                        <Badge variant="outline" className="border-amber-500/50 bg-amber-500/10 text-amber-400 text-xs font-medium">
                          Gold Only Active
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-xs">
                      Configure server deployment access permissions for this node.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3.5 flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Label className="text-sm font-medium text-white cursor-pointer">Gold only</Label>
                          {selectedNode.goldOnly && (
                            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                              God Pack Only
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-400">
                          When enabled, only users with an active God Pack can create a server on this node. Non-subscribers cannot deploy servers here.
                        </p>
                      </div>
                      <Switch
                        checked={Boolean(selectedNode.goldOnly)}
                        onCheckedChange={() => toggleNodeGoldMutation.mutate(selectedNode.id)}
                        disabled={toggleNodeGoldMutation.isPending}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-th-card border-neutral-800">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold">Overview</CardTitle>
                    <CardDescription className="text-xs">
                      Quick state and identification for this node.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{selectedNode.fqdn}</p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-neutral-500">Location</p>
                        <p className="mt-1 text-sm font-medium text-white truncate" title={selectedNode.locationName || 'Unknown'}>
                          {selectedNode.locationName || 'Unknown'}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500">#{selectedNode.locationId}</p>
                      </div>
                      <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-neutral-500">Skyport</p>
                        <p className="mt-1 text-sm font-medium text-white">Node #{selectedNode.skyportNodeId ?? selectedNode.pterodactylNodeId}</p>
                        <p className="mt-0.5 text-xs text-neutral-500 truncate" title={selectedNode.lastSyncedAt ? new Date(selectedNode.lastSyncedAt).toLocaleString() : 'Unknown'}>
                          {selectedNode.lastSyncedAt ? new Date(selectedNode.lastSyncedAt).toLocaleString() : 'Unknown'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-th-card border-neutral-800">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold">Allocated Resources</CardTitle>
                    <CardDescription className="text-xs">
                      Real resources currently allocated to active servers on this Skyport node.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-3">
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-neutral-500/10 p-1.5">
                          <Server className="h-3.5 w-3.5 text-neutral-300" />
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Active Servers</p>
                          <p className="text-lg font-semibold text-white">
                            {selectedServerCount} {selectedMaxServers ? `/ ${selectedMaxServers}` : '/ ∞'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-blue-500/10 p-1.5">
                          <MemoryStick className="h-3.5 w-3.5 text-neutral-300" />
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Allocated Memory</p>
                          <p className="text-lg font-semibold text-white">
                            {formatResourceValue(selectedNode.allocated_resources?.memory || 0)}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-emerald-500/10 p-1.5">
                          <HardDrive className="h-3.5 w-3.5 text-neutral-300" />
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Allocated Disk</p>
                          <p className="text-lg font-semibold text-white">
                            {formatResourceValue(selectedNode.allocated_resources?.disk || 0)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Server Limit Configuration */}
              <Card className="bg-th-card border-neutral-800">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm font-semibold">Server Limit</CardTitle>
                      <CardDescription className="text-xs">
                        Restrict the maximum number of servers allowed on this node. Leave empty or 0 for unlimited.
                      </CardDescription>
                    </div>
                    {selectedMaxServers && (
                      <Badge variant="outline" className="border-neutral-700 text-neutral-200 text-xs shrink-0">
                        {selectedServerCount} / {selectedMaxServers} used
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {selectedMaxServers && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-800">
                        <div
                          className={`h-full rounded-full transition-all ${
                            selectedServerCount >= selectedMaxServers
                              ? 'bg-red-500'
                              : selectedServerPercentage >= 85
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                          }`}
                          style={{ width: `${selectedServerPercentage}%` }}
                        />
                      </div>
                      <p className="text-xs text-neutral-500">
                        {selectedServerPercentage.toFixed(1)}% of server slots used ({Math.max(selectedMaxServers - selectedServerCount, 0)} remaining)
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor="node-max-servers" className="text-xs text-neutral-300">
                        Max Servers
                      </Label>
                      <Input
                        id="node-max-servers"
                        type="number"
                        min={0}
                        step={1}
                        value={maxServersInput}
                        disabled={updateNodeMutation.isPending}
                        onChange={(e) => setMaxServersInput(e.target.value)}
                        placeholder="Unlimited (empty or 0)"
                      />
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        const trimmed = maxServersInput.trim();
                        if (trimmed === '') {
                          updateNodeMutation.mutate({
                            nodeId: selectedNode.id,
                            updates: { maxServers: null },
                          });
                          return;
                        }
                        if (!/^\d+$/.test(trimmed)) {
                          toast({
                            title: 'Invalid limit',
                            description: 'Enter a whole number >= 0, or leave empty for unlimited.',
                            variant: 'destructive',
                          });
                          return;
                        }
                        const parsed = Number.parseInt(trimmed, 10);
                        updateNodeMutation.mutate({
                          nodeId: selectedNode.id,
                          updates: { maxServers: parsed > 0 ? parsed : null },
                        });
                      }}
                      disabled={updateNodeMutation.isPending}
                    >
                      {updateNodeMutation.isPending ? (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        'Save Limit'
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Raw Metadata */}
              <Card className="bg-th-card border-neutral-800">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Raw Node Metadata</CardTitle>
                  <CardDescription className="text-xs">
                    Useful values for debugging and capacity checks.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500">Node ID</p>
                      <p className="mt-1 text-sm font-semibold text-white truncate">{selectedNode.id}</p>
                    </div>
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500">Location ID</p>
                      <p className="mt-1 text-sm font-semibold text-white truncate">{selectedNode.locationId}</p>
                    </div>
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500">Allocated Memory</p>
                      <p className="mt-1 text-sm font-semibold text-white truncate">{selectedNode.allocated_resources?.memory || 0} MB</p>
                    </div>
                    <div className="rounded-xl border border-neutral-800 bg-[#0d0d0d] p-3 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-500">Allocated Disk</p>
                      <p className="mt-1 text-sm font-semibold text-white truncate">{selectedNode.allocated_resources?.disk || 0} MB</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          <DialogFooter className="bg-[#0a0a0a] border-t border-neutral-800 pt-4 pb-1 mt-2">
            <Button variant="outline" onClick={() => setIsNodeDetailsOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable Location Confirmation */}
      <Dialog open={!!pendingDisableLocation} onOpenChange={(open: boolean) => !open && setPendingDisableLocation(null)}>
        <DialogContent className="bg-[#0a0a0a] border-neutral-800">
          <DialogHeader>
            <DialogTitle className="text-white">Disable Location?</DialogTitle>
            <DialogDescription>
              Are you sure you want to disable {pendingDisableLocation?.name}? Users will no longer be able to create servers with nodes in this location.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDisableLocation(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDisableLocation?.id) {
                  toggleLocationMutation.mutate(pendingDisableLocation.id);
                }
                setPendingDisableLocation(null);
              }}
              disabled={toggleLocationMutation.isPending}
            >
              {toggleLocationMutation.isPending ? 'Disabling...' : 'Disable'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable Node Confirmation */}
      <Dialog open={!!pendingDisableNode} onOpenChange={(open: boolean) => !open && setPendingDisableNode(null)}>
        <DialogContent className="bg-[#0a0a0a] border-neutral-800">
          <DialogHeader>
            <DialogTitle className="text-white">Disable Node?</DialogTitle>
            <DialogDescription>
              Are you sure you want to disable {pendingDisableNode?.name}? Users will no longer be able to create servers on this node.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDisableNode(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDisableNode?.id) {
                  toggleNodeMutation.mutate(pendingDisableNode.id);
                }
                setPendingDisableNode(null);
              }}
              disabled={toggleNodeMutation.isPending}
            >
              {toggleNodeMutation.isPending ? 'Disabling...' : 'Disable'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
