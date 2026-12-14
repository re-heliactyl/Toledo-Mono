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
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { showApiErrorToast } from '@/lib/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/lib/api/client';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import {
  AlertCircle,
  Check,
  Cpu,
  Download,
  Edit,
  Egg,
  Filter,
  HardDrive,
  Layers,
  MemoryStick,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  X
} from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';

import { ConfirmDialog } from '@/components/ConfirmDialog';

interface EggResources {
  ram?: number | null;
  disk?: number | null;
  cpu?: number | null;
}

interface EggFeatureLimits {
  databases?: number;
  backups?: number;
}

interface AdminEgg {
  displayName?: string;
  originalName: string;
  nestName?: string;
  category: string;
  enabled: boolean;
  goldOnly?: boolean;
  nodeId?: string | number | null;
  minimum?: EggResources;
  maximum?: EggResources | null;
  featureLimits?: EggFeatureLimits;
  dockerImage?: string;
  startup?: string;
}

interface SelectedEggState extends AdminEgg {
  id: string;
}

interface EggCategory {
  id: string;
  name: string;
  icon?: string;
}

interface EggsResponse {
  eggs?: Record<string, AdminEgg>;
  categories?: EggCategory[];
  lastSync?: string;
}

interface NodeSummary {
  id: string | number;
  name: string;
  goldOnly?: boolean;
  locationName?: string | null;
}

interface LocationsNodesResponse {
  locations?: Array<{
    name?: string;
    nodes?: NodeSummary[];
  }>;
}

interface SyncEggsResponse {
  syncedCount?: number;
  newCount?: number;
}

interface ToggleEggResponse {
  enabled: boolean;
}

interface ToggleEggGoldResponse {
  goldOnly: boolean;
}

interface PendingDisableEgg {
  id: string;
  name: string;
}

export default function AdminEggs() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedEgg, setSelectedEgg] = useState<SelectedEggState | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false);
  const [isCreateCategoryOpen, setIsCreateCategoryOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<EggCategory>({ id: '', name: '', icon: 'folder' });
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingDisableEgg, setPendingDisableEgg] = useState<PendingDisableEgg | null>(null);

  const normalizeMaximumResources = (maximum: EggResources | null | undefined): EggResources | null => {
    if (!maximum || typeof maximum !== 'object') {
      return null;
    }

    return {
      ram: maximum.ram ?? null,
      disk: maximum.disk ?? null,
      cpu: maximum.cpu ?? null,
    };
  };

  // Fetch locations and nodes for node restriction dropdown
  const { data: locationsNodesData } = useQuery<LocationsNodesResponse>({
    queryKey: ['admin-locations-nodes'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/locations-nodes'), 'Failed to load locations and nodes') as LocationsNodesResponse
  });

  const nodesList = useMemo<NodeSummary[]>(() => {
    if (!locationsNodesData?.locations) return [];
    const list: NodeSummary[] = [];
    for (const loc of locationsNodesData.locations) {
      if (Array.isArray(loc.nodes)) {
        for (const node of loc.nodes) {
          list.push({
            ...node,
            locationName: loc.name || null
          });
        }
      }
    }
    return list;
  }, [locationsNodesData]);

  const nodesMap = useMemo(() => {
    const map = new Map<string, NodeSummary>();
    for (const node of nodesList) {
      map.set(String(node.id), node);
    }
    return map;
  }, [nodesList]);

  // Fetch eggs and categories
  const { data: eggsData, isLoading, error } = useQuery<EggsResponse>({
    queryKey: ['admin-eggs'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/eggs'), 'Failed to load eggs') as EggsResponse
  });

  // Sync mutation
  const syncMutation = useMutation<SyncEggsResponse, unknown, void>({
    mutationFn: async () => {
      setIsSyncing(true);
      return unwrapApiResponse(await apiClient.POST('/api/admin/eggs/sync'), 'Failed to sync eggs') as SyncEggsResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-eggs'] });
      toast({
        title: "Sync Complete",
        description: `Synced ${data.syncedCount} eggs (${data.newCount} new)`,
      });
      setIsSyncing(false);
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to sync eggs', 'Sync Failed');
      setIsSyncing(false);
    }
  });

  // Toggle egg mutation
  const toggleMutation = useMutation<{ eggId: string; enabled: boolean }, unknown, string>({
    mutationFn: async (eggId: string) => {
      const data = unwrapApiResponse(await apiClient.PATCH('/api/admin/eggs/{id}/toggle', {
        params: { path: { id: eggId } },
      }), 'Failed to toggle egg') as unknown as ToggleEggResponse;
      return { eggId, enabled: data.enabled };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-eggs'] });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to toggle egg', 'Toggle Failed');
    }
  });

  // Update egg mutation
  const updateMutation = useMutation<unknown, unknown, { eggId: string; updates: Omit<SelectedEggState, 'id'> }>({
    mutationFn: async ({ eggId, updates }) => {
      return unwrapApiResponse(await apiClient.PATCH('/api/admin/eggs/{id}', {
        params: { path: { id: eggId } },
        body: {
          ...updates,
          nodeId: updates.nodeId == null ? null : String(updates.nodeId),
          minimum: updates.minimum ? { ram: updates.minimum.ram ?? 0, disk: updates.minimum.disk ?? 0, cpu: updates.minimum.cpu ?? 0 } : undefined,
          maximum: updates.maximum ? { ram: updates.maximum.ram ?? null, disk: updates.maximum.disk ?? null, cpu: updates.maximum.cpu ?? null } : null,
          featureLimits: updates.featureLimits ? { databases: updates.featureLimits.databases ?? 0, backups: updates.featureLimits.backups ?? 0 } : undefined,
        } satisfies components['schemas']['eggUpdate'],
      }), 'Failed to update egg');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-eggs'] });
      setIsEditDialogOpen(false);
      toast({
        title: "Egg Updated",
        description: "Egg configuration saved successfully",
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to update egg', 'Update Failed');
    }
  });

  // Toggle egg gold only mutation
  const toggleGoldMutation = useMutation<{ eggId: string; goldOnly: boolean }, unknown, string>({
    mutationFn: async (eggId: string) => {
      const data = unwrapApiResponse(await apiClient.PATCH('/api/admin/eggs/{id}/toggle-gold', {
        params: { path: { id: eggId } },
      }), 'Failed to update God Pack only setting') as unknown as ToggleEggGoldResponse;
      return { eggId, goldOnly: data.goldOnly };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-eggs'] });
      setSelectedEgg((prev) => (prev && prev.id === data.eggId ? { ...prev, goldOnly: data.goldOnly } : prev));
      toast({
        title: data.goldOnly ? 'God Pack Only Enabled' : 'God Pack Only Disabled',
        description: data.goldOnly
          ? 'This egg is now reserved exclusively for God Pack subscribers.'
          : 'This egg is now available to all eligible users.',
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to update God Pack only setting', 'Update Failed');
    }
  });

  // Create category mutation
  const createCategoryMutation = useMutation<unknown, unknown, EggCategory>({
    mutationFn: async (category: EggCategory) => {
      return unwrapApiResponse(await apiClient.POST('/api/admin/eggs/categories', {
        body: category,
      }), 'Failed to create category');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-eggs'] });
      setIsCreateCategoryOpen(false);
      setNewCategory({ id: '', name: '', icon: 'folder' });
      toast({
        title: "Category Created",
        description: "New category added successfully",
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to create category', 'Creation Failed');
    }
  });

  const deleteCategoryMutation = useMutation<EggCategory, unknown, EggCategory>({
    mutationFn: async (category: EggCategory) => {
      unwrapApiResponse(await apiClient.DELETE('/api/admin/eggs/categories/{id}', {
        params: { path: { id: category.id } },
      }), 'Failed to delete category');
      return category;
    },
    onSuccess: (category) => {
      queryClient.invalidateQueries({ queryKey: ['admin-eggs'] });
      setCategoryFilter((current) => current === category.id ? 'all' : current);
      toast({
        title: 'Category Deleted',
        description: `${category.name} was deleted and its eggs were moved to Other.`,
      });
    },
    onError: (err) => {
      showApiErrorToast(toast, err, 'Failed to delete category', 'Deletion Failed');
    }
  });

  // Filter eggs
  const filteredEggs = useMemo(() => {
    if (!eggsData?.eggs) return [];

    return Object.entries(eggsData.eggs).filter(([, egg]) => {
      const matchesSearch = searchQuery === '' ||
        egg.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        egg.originalName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        egg.nestName?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = categoryFilter === 'all' || egg.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [eggsData?.eggs, searchQuery, categoryFilter]);

  // Stats
  const stats = useMemo(() => {
    if (!eggsData?.eggs) return { total: 0, enabled: 0, disabled: 0 };
    const eggs = Object.values(eggsData.eggs);
    return {
      total: eggs.length,
      enabled: eggs.filter(e => e.enabled).length,
      disabled: eggs.filter(e => !e.enabled).length
    };
  }, [eggsData?.eggs]);

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="h-8 w-32 bg-neutral-800 rounded animate-pulse mb-6" />
        <div className="grid gap-6">
          <div className="h-40 bg-neutral-800 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Failed to load eggs: {error instanceof Error ? error.message : 'Unknown error'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950">
      <div className="p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Cargo Management</h1>
            <p className="text-neutral-400 text-sm mt-1">
              Sync and configure server Cargo templates from your Skyport panel
              {eggsData?.lastSync && (
                <span className="text-neutral-500 ml-2">
                  · Last synced {new Date(eggsData.lastSync).toLocaleString()}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setIsManageCategoriesOpen(true)}
            >
              <Layers className="w-4 h-4 mr-2" />
              Manage Categories
            </Button>
            <ConfirmDialog
              title="Sync Cargos from Skyport?"
              description="This will fetch all Cargo templates from your Skyport panel. New cargos will be added and existing ones will be updated."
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
                      <Download className="w-4 h-4 mr-2" />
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
                  <Egg className="w-6 h-6 text-neutral-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-400">Total Eggs</p>
                  <p className="text-2xl font-bold text-white">{stats.total}</p>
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
                  <p className="text-2xl font-bold text-white">{stats.enabled}</p>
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
                  <p className="text-2xl font-bold text-white">{stats.disabled}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-th-raised rounded-lg">
                  <Layers className="w-6 h-6 text-neutral-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-400">Categories</p>
                  <p className="text-2xl font-bold text-white">{eggsData?.categories?.length || 0}</p>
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
                  placeholder="Search eggs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[200px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Filter by category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {eggsData?.categories?.map(cat => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Eggs Table */}
        <Card>
          <CardHeader>
            <CardTitle>Eggs</CardTitle>
            <CardDescription>
              {filteredEggs.length} egg{filteredEggs.length !== 1 ? 's' : ''} found
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[600px]">
              <div className="overflow-x-auto"><Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Source / Author</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Minimum Resources</TableHead>
                    <TableHead>Maximum Resources</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEggs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-neutral-500 py-8">
                        {Object.keys(eggsData?.eggs || {}).length === 0 ? (
                          <div className="space-y-2">
                            <Egg className="w-12 h-12 mx-auto text-neutral-600" />
                            <p>No cargos synced yet</p>
                            <ConfirmDialog
                              title="Sync Cargos from Skyport?"
                              description="This will fetch all Cargo templates from your Skyport panel. New cargos will be added and existing ones will be updated."
                              confirmText="Sync Now"
                              onConfirm={() => syncMutation.mutate()}
                              trigger={
                                <Button
                                  variant="outline"
                                  size="sm"
                                >
                                  <Download className="w-4 h-4 mr-2" />
                                  Sync from Panel
                                </Button>
                              }
                            />
                          </div>
                        ) : (
                          "No eggs match your filters"
                        )}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredEggs.map(([id, egg]) => (
                      <TableRow key={id}>
                        <TableCell>
                          {/*
                            Render Switch directly instead of wrapping in ConfirmDialog.
                            Using onClick for disable (shows confirmation dialog) and onCheckedChange for enable (direct).
                            This avoids Radix data-state collision between Switch and AlertDialogTrigger.
                          */}
                          {egg.enabled ? (
                            <Switch
                              checked={egg.enabled}
                              onClick={(e: MouseEvent<HTMLButtonElement>) => {
                                e.preventDefault();
                                setPendingDisableEgg({ id, name: egg.displayName || egg.originalName });
                              }}
                              disabled={toggleMutation.isPending}
                            />
                          ) : (
                            <Switch
                              checked={egg.enabled}
                              onCheckedChange={() => toggleMutation.mutate(id)}
                              disabled={toggleMutation.isPending}
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-white">
                                {egg.displayName || egg.originalName}
                              </p>
                              {egg.goldOnly && (
                                <Badge variant="outline" className="border-amber-500/40 text-amber-400 text-[10px]">
                                  God Pack Only
                                </Badge>
                              )}
                              {egg.nodeId && (
                                <Badge variant="outline" className="border-blue-500/40 text-blue-400 text-[10px] flex items-center gap-1">
                                  <Server className="w-2.5 h-2.5" />
                                  {nodesMap.get(String(egg.nodeId))?.name || `Node #${egg.nodeId}`}
                                </Badge>
                              )}
                            </div>
                            {egg.displayName && egg.displayName !== egg.originalName && (
                              <p className="text-xs text-neutral-500">
                                Original: {egg.originalName}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-neutral-400">
                            {egg.nestName}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {eggsData?.categories?.find(c => c.id === egg.category)?.name || egg.category}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3 text-xs text-neutral-400">
                            <span className="flex items-center gap-1">
                              <MemoryStick className="w-3 h-3" />
                              {egg.minimum?.ram || 0} MB
                            </span>
                            <span className="flex items-center gap-1">
                              <HardDrive className="w-3 h-3" />
                              {egg.minimum?.disk || 0} MB
                            </span>
                            <span className="flex items-center gap-1">
                              <Cpu className="w-3 h-3" />
                              {egg.minimum?.cpu || 0}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {egg.maximum?.ram || egg.maximum?.disk || egg.maximum?.cpu ? (
                            <div className="flex items-center gap-3 text-xs text-neutral-400">
                              <span className="flex items-center gap-1">
                                <MemoryStick className="w-3 h-3" />
                                {egg.maximum?.ram || '~'} MB
                              </span>
                              <span className="flex items-center gap-1">
                                <HardDrive className="w-3 h-3" />
                                {egg.maximum?.disk || '~'} MB
                              </span>
                              <span className="flex items-center gap-1">
                                <Cpu className="w-3 h-3" />
                                {egg.maximum?.cpu || '~'}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-neutral-500">No limit</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => {
                                setSelectedEgg({ id, ...egg });
                                setIsEditDialogOpen(true);
                              }}>
                                <Edit className="w-4 h-4 mr-2" />
                                Edit Configuration
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => toggleGoldMutation.mutate(id)}>
                                <Sparkles className="w-4 h-4 mr-2 text-amber-400" />
                                {egg.goldOnly ? 'Disable God Pack Only' : 'Enable God Pack Only'}
                              </DropdownMenuItem>
                              {egg.enabled ? (
                                <ConfirmDialog
                                  title="Disable Egg?"
                                  description={`Are you sure you want to disable ${egg.displayName || egg.originalName}? Users will no longer be able to create servers with this egg.`}
                                  onConfirm={() => toggleMutation.mutate(id)}
                                  variant="destructive"
                                  trigger={
                                    <DropdownMenuItem onSelect={(e: Event) => e.preventDefault()}>
                                      <X className="w-4 h-4 mr-2" />
                                      Disable
                                    </DropdownMenuItem>
                                  }
                                />
                              ) : (
                                <DropdownMenuItem onClick={() => toggleMutation.mutate(id)}>
                                  <Check className="w-4 h-4 mr-2" />
                                  Enable
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table></div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Edit Egg Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl bg-[#0a0a0a] border-neutral-800">
          <DialogHeader>
            <DialogTitle className="text-white">Edit Egg Configuration</DialogTitle>
            <DialogDescription>
              Customize this egg's settings for your dashboard
            </DialogDescription>
          </DialogHeader>

          {selectedEgg && (
            <div className="space-y-6">
              <Tabs defaultValue="general">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="general">General</TabsTrigger>
                  <TabsTrigger value="resources">Resources</TabsTrigger>
                  <TabsTrigger value="advanced">Advanced</TabsTrigger>
                </TabsList>

                <TabsContent value="general" className="mt-4 space-y-4 focus-visible:ring-0 focus-visible:ring-offset-0">
                  <div className="space-y-2">
                    <Label>Display Name</Label>
                    <Input
                      value={selectedEgg.displayName || ''}
                      onChange={(e) => setSelectedEgg({
                        ...selectedEgg,
                        displayName: e.target.value
                      })}
                      placeholder={selectedEgg.originalName}
                    />
                    <p className="text-xs text-neutral-500">
                      Original: {selectedEgg.originalName}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Select
                      value={selectedEgg.category}
                      onValueChange={(value: string) => setSelectedEgg({
                        ...selectedEgg,
                        category: value
                      })}
                    >
                      <SelectTrigger className="border-neutral-700 bg-th-card text-white [&>span]:text-white">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent className="border-neutral-800 bg-th-card text-white">
                        {eggsData?.categories?.map(cat => (
                          <SelectItem key={cat.id} value={cat.id} className="text-white focus:bg-neutral-800 focus:text-white">
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Node Restriction</Label>
                      {selectedEgg.nodeId && (
                        <Badge variant="outline" className="border-blue-500/40 text-blue-400 text-[10px]">
                          Restricted
                        </Badge>
                      )}
                    </div>
                    <Select
                      value={selectedEgg.nodeId ? String(selectedEgg.nodeId) : "none"}
                      onValueChange={(value: string) => setSelectedEgg({
                        ...selectedEgg,
                        nodeId: value === "none" ? null : value
                      })}
                    >
                      <SelectTrigger className="border-neutral-700 bg-th-card text-white [&>span]:text-white">
                        <SelectValue placeholder="All Nodes (No restriction)" />
                      </SelectTrigger>
                      <SelectContent className="border-neutral-800 bg-th-card text-white max-h-60">
                        <SelectItem value="none" className="text-white focus:bg-neutral-800 focus:text-white">
                          All Nodes (No restriction)
                        </SelectItem>
                        {nodesList.map(node => (
                          <SelectItem key={node.id} value={String(node.id)} className="text-white focus:bg-neutral-800 focus:text-white">
                            <div className="flex items-center justify-between w-full gap-2">
                              <span>
                                {node.name}
                                {node.locationName && (
                                  <span className="text-neutral-400 text-xs ml-1.5 font-normal">({node.locationName})</span>
                                )}
                              </span>
                              {node.goldOnly && (
                                <span className="text-[10px] text-amber-400 font-mono">(Gold Only)</span>
                              )}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-neutral-500">
                      Optional: Restrict server creation with this software to a specific node only
                    </p>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Enabled</Label>
                      <p className="text-xs text-neutral-500">
                        Allow users to create servers with this egg
                      </p>
                    </div>
                    <Switch
                      checked={selectedEgg.enabled}
                      onCheckedChange={(checked: boolean) => setSelectedEgg({
                        ...selectedEgg,
                        enabled: checked
                      })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Label>God Pack Only</Label>
                        {selectedEgg.goldOnly && (
                          <Badge variant="outline" className="border-amber-500/40 text-amber-400 text-[10px]">
                            God Pack Only
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-neutral-500">
                        Reserve this egg exclusively for God Pack subscribers
                      </p>
                    </div>
                    <Switch
                      checked={Boolean(selectedEgg.goldOnly)}
                      onCheckedChange={(checked: boolean) => setSelectedEgg({
                        ...selectedEgg,
                        goldOnly: checked
                      })}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="resources" className="mt-4 space-y-4 focus-visible:ring-0 focus-visible:ring-offset-0">
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Minimum RAM (MB)</Label>
                      <Input
                        type="number"
                        value={selectedEgg.minimum?.ram || 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          minimum: {
                            ...selectedEgg.minimum,
                            ram: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Minimum Disk (MB)</Label>
                      <Input
                        type="number"
                        value={selectedEgg.minimum?.disk || 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          minimum: {
                            ...selectedEgg.minimum,
                            disk: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Minimum CPU (%)</Label>
                      <Input
                        type="number"
                        value={selectedEgg.minimum?.cpu || 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          minimum: {
                            ...selectedEgg.minimum,
                            cpu: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Maximum RAM (MB)</Label>
                      <Input
                        type="number"
                        value={selectedEgg.maximum?.ram || 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          maximum: {
                            ...selectedEgg.maximum,
                            ram: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Maximum Disk (MB)</Label>
                      <Input
                        type="number"
                        value={selectedEgg.maximum?.disk || 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          maximum: {
                            ...selectedEgg.maximum,
                            disk: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Maximum CPU (%)</Label>
                      <Input
                        type="number"
                        value={selectedEgg.maximum?.cpu || 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          maximum: {
                            ...selectedEgg.maximum,
                            cpu: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-neutral-500">Set to 0 for no limit.</p>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Database Limit</Label>
                      <Input
                        type="number"
                        value={selectedEgg.featureLimits?.databases ?? 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          featureLimits: {
                            ...selectedEgg.featureLimits,
                            databases: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Backup Limit</Label>
                      <Input
                        type="number"
                        value={selectedEgg.featureLimits?.backups ?? 0}
                        onChange={(e) => setSelectedEgg({
                          ...selectedEgg,
                          featureLimits: {
                            ...selectedEgg.featureLimits,
                            backups: parseInt(e.target.value, 10) || 0
                          }
                        })}
                      />
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="advanced" className="mt-4 space-y-4 focus-visible:ring-0 focus-visible:ring-offset-0">
                  <div className="space-y-2">
                    <Label>Docker Image</Label>
                    <Input
                      value={selectedEgg.dockerImage || ''}
                      onChange={(e) => setSelectedEgg({
                        ...selectedEgg,
                        dockerImage: e.target.value
                      })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Startup Command</Label>
                    <Input
                      value={selectedEgg.startup || ''}
                      onChange={(e) => setSelectedEgg({
                        ...selectedEgg,
                        startup: e.target.value
                      })}
                    />
                  </div>

                  <Alert className="bg-neutral-900 border-neutral-800 flex items-center gap-3">
                    <AlertCircle className="h-4 w-4 invert shrink-0" />
                    <AlertDescription className="text-xs text-neutral-300">
                      Advanced settings override the Skyport Cargo configuration. Changes will be preserved on sync.
                    </AlertDescription>
                  </Alert>
                </TabsContent>
              </Tabs>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!selectedEgg) return;
                const { id, ...updates } = selectedEgg;
                const payload = {
                  ...updates,
                  nodeId: updates.nodeId ? String(updates.nodeId) : null,
                  maximum: normalizeMaximumResources(updates.maximum),
                };

                updateMutation.mutate({ eggId: id, updates: payload });
              }}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? (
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

      <Dialog open={isManageCategoriesOpen} onOpenChange={(open: boolean) => {
            setIsManageCategoriesOpen(open);
            if (!open) {
              setIsCreateCategoryOpen(false);
            }
          }}>
        <DialogContent className="bg-[#0a0a0a] border-neutral-800">
          <DialogHeader>
            <DialogTitle className="text-white">Manage Categories</DialogTitle>
            <DialogDescription>
              Create or delete categories. Eggs in a deleted category will automatically move to Other.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Create Category Button */}
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setIsCreateCategoryOpen(!isCreateCategoryOpen)}
            >
              <Plus className="w-4 h-4 mr-2" />
              {isCreateCategoryOpen ? 'Cancel' : 'Create Category'}
            </Button>

            {/* Collapsible Create Category Form */}
            {isCreateCategoryOpen && (
              <div className="rounded-lg border border-neutral-800 bg-th-card p-4 space-y-4 animate-in slide-in-from-top-2 duration-200">
                <div>
                  <h3 className="font-medium text-white">New Category</h3>
                  <p className="text-sm text-neutral-400">Add a new category to organize your eggs.</p>
                </div>

                <div className="space-y-2">
                  <Label>Category ID</Label>
                  <Input
                    value={newCategory.id}
                    onChange={(e) => setNewCategory({
                      ...newCategory,
                      id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                    })}
                    placeholder="e.g. minecraft, bots, web"
                  />
                  <p className="text-xs text-neutral-500">
                    Lowercase letters, numbers and dashes only
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Display Name</Label>
                  <Input
                    value={newCategory.name}
                    onChange={(e) => setNewCategory({
                      ...newCategory,
                      name: e.target.value
                    })}
                    placeholder="e.g. Minecraft Servers"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={() => createCategoryMutation.mutate(newCategory)}
                    disabled={!newCategory.id || !newCategory.name || createCategoryMutation.isPending}
                  >
                    {createCategoryMutation.isPending ? (
                      <>
                        <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4 mr-2" />
                        Create
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Categories List */}
            <div className="space-y-3 max-h-[40vh] overflow-y-auto">
              {eggsData?.categories?.map((category) => {
                const isDefaultOther = category.id === 'other';
                const isDeleting = deleteCategoryMutation.isPending && deleteCategoryMutation.variables?.id === category.id;

                return (
                  <div key={category.id} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-th-card px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-white truncate">{category.name}</p>
                      {isDefaultOther && (
                        <Badge variant="outline" className="border-neutral-700 text-neutral-300">Protected</Badge>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500">ID: {category.id}</p>
                  </div>

                  {isDefaultOther ? (
                    <Button variant="ghost" size="sm" disabled className="text-neutral-500">
                      Cannot Delete
                    </Button>
                  ) : (
                    <ConfirmDialog
                      title="Delete Category"
                      description={`Delete ${category.name}? Eggs in this category will be moved to Other.`}
                      confirmText="Delete"
                      variant="destructive"
                      onConfirm={() => deleteCategoryMutation.mutate(category)}
                      trigger={
                        <Button variant="ghost" size="sm" disabled={isDeleting} className="text-red-400 hover:text-red-300 hover:bg-red-500/10">
                          {isDeleting ? (
                            <>
                              <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                              Deleting...
                            </>
                          ) : (
                            <>
                              <X className="w-4 h-4 mr-2" />
                              Delete
                            </>
                          )}
                        </Button>
                      }
                    />
                  )}
                </div>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsManageCategoriesOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable Egg Confirmation Dialog */}
      <Dialog open={!!pendingDisableEgg} onOpenChange={(open: boolean) => !open && setPendingDisableEgg(null)}>
        <DialogContent className="bg-[#0a0a0a] border-neutral-800">
          <DialogHeader>
            <DialogTitle className="text-white">Disable Egg?</DialogTitle>
            <DialogDescription>
              Are you sure you want to disable {pendingDisableEgg?.name}? Users will no longer be able to create servers with this egg.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDisableEgg(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDisableEgg?.id) {
                  toggleMutation.mutate(pendingDisableEgg.id);
                }
                setPendingDisableEgg(null);
              }}
              disabled={toggleMutation.isPending}
            >
              {toggleMutation.isPending ? 'Disabling...' : 'Disable'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
