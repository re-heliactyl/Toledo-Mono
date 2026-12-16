import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Tabs, TabsContent, TabsList, TabsTrigger,
} from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiClient, unwrapApiResponse, showApiErrorToast } from '@/lib/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import {
  Alert, AlertDescription,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  AlertTriangle,
  ArrowRightLeft,
  Loader2,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Terminal,
  Trash2,
  Variable,
  Gamepad2,
  Link2,
  Pencil,
  Shield,
  Users,
  XCircle,
  type LucideIcon
} from 'lucide-react';
import { useState, useEffect, useMemo, useRef, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

interface ServerDetailResponse {
  attributes?: {
    identifier?: string;
    name?: string;
    invocation?: string;
    docker_image?: string;
    startup_command_override?: string | null;
    node?: string;
    node_details?: {
      id?: number;
      name?: string;
    } | null;
  };
  meta?: {
    isOwner?: boolean;
  };
}

interface TransferStatusResponse {
  transferring: boolean;
  transfer: {
    id?: number;
    state?: string;
    progress_percent?: number;
    bytes_transferred?: number;
    total_bytes?: number;
    target_node_id?: number;
    source_node_id?: number;
    error_message?: string | null;
  } | null;
  status?: string;
}

interface NodeListItem {
  id: string;
  skyportNodeId?: number;
  name: string;
  locationId: string;
  online: boolean;
  goldOnly?: boolean;
  serverCount?: number;
  maxServers?: number | null;
}

interface StartupVariableItem {
  attributes: {
    env_variable: string;
    name: string;
    description?: string;
    server_value?: string | null;
    default_value?: string;
    is_editable?: boolean;
  };
}

interface StartupDataResponse {
  data?: StartupVariableItem[];
  meta?: {
    raw_startup_command?: string;
    startup_command?: string;
    startup_command_override?: string | null;
    docker_images?: Record<string, string>;
  };
}

interface MinecraftSettingsData {
  isMinecraft: boolean;
  properties: Record<string, string>;
  spigot: Record<string, string>;
}

interface StartupUpdateConfig {
  updateCommand: boolean;
  startup_command: string | null;
  updateImage: boolean;
  docker_image: string;
}

const SettingsPage = () => {
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [serverName, setServerName] = useState('');
  const [editedVariables, setEditedVariables] = useState<Record<string, string>>({});
  const [editedStartup, setEditedStartup] = useState({
    command: '',
    image: ''
  });
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [targetNodeId, setTargetNodeId] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const wasTransferringRef = useRef(false);

  // Fetch server details
  const { data: serverData, isLoading: isLoadingServer } = useQuery<ServerDetailResponse | undefined>({
    queryKey: queryKeys.servers.detail(id),
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/v5/server/{id}', {
      params: { path: { id } },
    })) as ServerDetailResponse | undefined
  });

  const isOwner = !isLoadingServer && (serverData?.meta?.isOwner ?? false);

  // Fetch startup variables
  const { data: startupData, isLoading: isLoadingStartup } = useQuery<StartupDataResponse | undefined>({
    queryKey: queryKeys.servers.startup(id),
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/server/{id}/variables', {
      params: { path: { id } },
    })) as StartupDataResponse | undefined
  });

  const rawStartupCommand = startupData?.meta?.raw_startup_command || '';
  const currentStartupCommand =
    startupData?.meta?.startup_command ?? serverData?.attributes?.invocation ?? '';
  const currentDockerImage = serverData?.attributes?.docker_image || '';
  const hasStartupOverride = Boolean(
    startupData?.meta?.startup_command_override ?? serverData?.attributes?.startup_command_override
  );

  useEffect(() => {
    if (serverData?.attributes?.name) {
      setServerName(serverData.attributes.name);
    }
  }, [serverData?.attributes?.name]);

  useEffect(() => {
    setEditedStartup({
      command: currentStartupCommand,
      image: currentDockerImage,
    });
  }, [currentStartupCommand, currentDockerImage]);

  // Update variables mutation
  const updateVariables = useMutation<void, unknown, Record<string, string>>({
    mutationFn: async (variables) => {
      const updates = Object.entries(variables).map(([key, value]) =>
        apiClient.PUT('/api/server/{id}/variables', {
          params: { path: { id } },
          body: { key, value },
        }).then((res) => unwrapApiResponse(res))
      );
      await Promise.all(updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers.startup(id) });
      toast({ title: "Success", description: "Variables updated successfully" });
      setEditedVariables({});
    },
    onError: (error) => {
      showApiErrorToast(toast, error, 'Failed to update variables');
    }
  });

  const [editedMinecraftProperties, setEditedMinecraftProperties] = useState<Record<string, string>>({});
  const [editedMinecraftSpigot, setEditedMinecraftSpigot] = useState<Record<string, string>>({});

  // Fetch Minecraft settings (disabled: backend route /api/server/:id/minecraft/settings is not implemented)
  const { data: minecraftData, isLoading: isLoadingMinecraft } = useQuery<MinecraftSettingsData>({
    queryKey: ['server', id, 'minecraft-settings'],
    enabled: false,
    queryFn: async () => ({ isMinecraft: false, properties: {}, spigot: {} })
  });

  // Update Minecraft settings mutation
  const updateMinecraftSettings = useMutation<
    void,
    unknown,
    { properties: Record<string, string>; spigot: Record<string, string> }
  >({
    mutationFn: async () => {
      throw new Error('Minecraft settings endpoint is not available');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['server', id, 'minecraft-settings'] });
      toast({ title: "Success", description: "Minecraft settings updated successfully" });
      setEditedMinecraftProperties({});
      setEditedMinecraftSpigot({});
    },
    onError: (error) => {
      showApiErrorToast(toast, error, 'Failed to update Minecraft settings');
    }
  });

  const handleMinecraftPropertyChange = (key: string, value: string) => {
    setEditedMinecraftProperties(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleMinecraftSpigotChange = (key: string, value: string) => {
    setEditedMinecraftSpigot(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const renderToggleBox = (label: string, propertyKey: string, configStringKey: string, inverted = false) => {
    const rawVal = editedMinecraftProperties[propertyKey] !== undefined
      ? editedMinecraftProperties[propertyKey]
      : (minecraftData?.properties?.[propertyKey] || 'false');

    const value = inverted ? rawVal === 'false' : rawVal === 'true';

    const handleChange = (newVal: boolean) => {
      const stringVal = inverted ? (newVal ? 'false' : 'true') : (newVal ? 'true' : 'false');
      handleMinecraftPropertyChange(propertyKey, stringVal);
    };

    const displayRawValue = editedMinecraftProperties[propertyKey] !== undefined
      ? editedMinecraftProperties[propertyKey]
      : (minecraftData?.properties?.[propertyKey] || 'false');

    return (
      <div className="rounded-lg overflow-hidden border border-white/5 flex flex-col bg-th-deep-3">
        <div className="bg-white text-neutral-900 p-3 flex items-center justify-between h-14">
          <span className="font-semibold text-sm">{label}</span>
          <button
            type="button"
            onClick={() => handleChange(!value)}
            className="w-12 h-7 bg-th-surface-2 border border-white/10 rounded flex items-center p-0.5 relative overflow-hidden focus:outline-none"
          >
            <div
              className={`w-1/2 h-full rounded flex items-center justify-center transition-all duration-200 ${
                value
                  ? 'translate-x-full bg-emerald-500'
                  : 'translate-x-0 bg-rose-500'
              }`}
            >
              {value ? (
                <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
            </div>
          </button>
        </div>
        <div className="bg-th-deep-2 px-3 py-1.5 text-[10px] font-mono text-neutral-400 border-t border-white/5">
          {configStringKey}={displayRawValue}
        </div>
      </div>
    );
  };

  const renderSpigotToggleBox = (label: string, spigotKey: string, configStringKey: string) => {
    const rawVal = editedMinecraftSpigot[spigotKey] !== undefined
      ? editedMinecraftSpigot[spigotKey]
      : (minecraftData?.spigot?.[spigotKey] || 'false');

    const value = rawVal === 'true';

    const handleChange = (newVal: boolean) => {
      handleMinecraftSpigotChange(spigotKey, newVal ? 'true' : 'false');
    };

    return (
      <div className="rounded-lg overflow-hidden border border-white/5 flex flex-col bg-th-deep-3">
        <div className="bg-white text-neutral-900 p-3 flex items-center justify-between h-14">
          <span className="font-semibold text-sm">{label}</span>
          <button
            type="button"
            onClick={() => handleChange(!value)}
            className="w-12 h-7 bg-th-surface-2 border border-white/10 rounded flex items-center p-0.5 relative overflow-hidden focus:outline-none"
          >
            <div
              className={`w-1/2 h-full rounded flex items-center justify-center transition-all duration-200 ${
                value
                  ? 'translate-x-full bg-emerald-500'
                  : 'translate-x-0 bg-rose-500'
              }`}
            >
              {value ? (
                <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
            </div>
          </button>
        </div>
        <div className="bg-th-deep-2 px-3 py-1.5 text-[10px] font-mono text-neutral-400 border-t border-white/5">
          {configStringKey}={rawVal}
        </div>
      </div>
    );
  };

  const renderNumberBox = (label: string, propertyKey: string, configStringKey: string, Icon: LucideIcon, min = 0) => {
    const value = editedMinecraftProperties[propertyKey] !== undefined
      ? editedMinecraftProperties[propertyKey]
      : (minecraftData?.properties?.[propertyKey] || '0');

    const numValue = parseInt(value, 10) || 0;

    const handleChangeVal = (newVal: string) => {
      handleMinecraftPropertyChange(propertyKey, newVal);
    };

    return (
      <div className="rounded-lg overflow-hidden border border-white/5 flex flex-col bg-th-deep-3">
        <div className="bg-white text-neutral-900 p-3 flex items-center justify-between h-14">
          <span className="font-semibold text-sm">{label}</span>
          <div className="flex items-center bg-th-surface-2 rounded border border-white/10 overflow-hidden text-white">
            <div className="p-1.5 text-neutral-400">
              <Icon className="w-4 h-4" />
            </div>
            <input
              type="number"
              value={value}
              onChange={(e) => handleChangeVal(e.target.value)}
              className="w-12 bg-transparent text-center text-sm font-semibold border-none outline-none py-1 focus:ring-0 focus:outline-none"
              min={min}
            />
            <div className="flex flex-col border-l border-white/10 text-xs select-none">
              <button
                type="button"
                onClick={() => handleChangeVal(String(Math.max(min, numValue + 1)))}
                className="px-1.5 py-0.5 hover:bg-white/10 text-neutral-400 border-b border-white/10 text-[9px] font-bold focus:outline-none"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => handleChangeVal(String(Math.max(min, numValue - 1)))}
                className="px-1.5 py-0.5 hover:bg-white/10 text-neutral-400 text-[9px] font-bold focus:outline-none"
              >
                -
              </button>
            </div>
          </div>
        </div>
        <div className="bg-th-deep-2 px-3 py-1.5 text-[10px] font-mono text-neutral-400 border-t border-white/5">
          {configStringKey}={value}
        </div>
      </div>
    );
  };

  const renderSelectBox = (
    label: string,
    propertyKey: string,
    configStringKey: string,
    options: Array<{ label: string; value: string }>
  ) => {
    const value = editedMinecraftProperties[propertyKey] !== undefined
      ? editedMinecraftProperties[propertyKey]
      : (minecraftData?.properties?.[propertyKey] || options[0]?.value || '');

    const handleChange = (newVal: string) => {
      handleMinecraftPropertyChange(propertyKey, newVal);
    };

    return (
      <div className="rounded-lg overflow-hidden border border-white/5 flex flex-col bg-th-deep-3">
        <div className="bg-white text-neutral-900 p-3 flex items-center justify-between h-14 gap-2">
          <span className="font-semibold text-sm truncate">{label}</span>
          <Select value={value} onValueChange={handleChange}>
            <SelectTrigger className="w-32 bg-th-surface-2 text-white border-white/10 h-8 text-xs font-semibold focus:ring-0 focus:outline-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-th-surface-2 text-white border-white/10">
              {options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs hover:bg-white/10 cursor-pointer">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="bg-th-deep-2 px-3 py-1.5 text-[10px] font-mono text-neutral-400 border-t border-white/5">
          {configStringKey}={value}
        </div>
      </div>
    );
  };

  const renderTextBox = (
    label: string,
    propertyKey: string,
    configStringKey: string,
    placeholder: string,
    Icon?: LucideIcon
  ) => {
    const value = editedMinecraftProperties[propertyKey] !== undefined
      ? editedMinecraftProperties[propertyKey]
      : (minecraftData?.properties?.[propertyKey] || '');

    const handleChange = (newVal: string) => {
      handleMinecraftPropertyChange(propertyKey, newVal);
    };

    return (
      <div className="rounded-lg overflow-hidden border border-white/5 flex flex-col bg-th-deep-3 w-full">
        <div className="bg-white text-neutral-900 p-3 flex items-center justify-between h-14 gap-4">
          <span className="font-semibold text-sm truncate shrink-0">{label}</span>
          <div className="flex items-center bg-th-surface-2 rounded border border-white/10 overflow-hidden text-white flex-1 max-w-[500px]">
            {Icon && (
              <div className="pl-2 text-neutral-400">
                <Icon className="w-3.5 h-3.5" />
              </div>
            )}
            <input
              type="text"
              value={value}
              onChange={(e) => handleChange(e.target.value)}
              placeholder={placeholder}
              className="w-full bg-transparent px-3 py-1 text-xs font-medium border-none outline-none focus:ring-0 focus:outline-none"
            />
          </div>
        </div>
        <div className="bg-th-deep-2 px-3 py-1.5 text-[10px] font-mono text-neutral-400 border-t border-white/5">
          {configStringKey}="{value}"
        </div>
      </div>
    );
  };

  // Update startup command and/or Cargo Docker image
  const updateStartup = useMutation<void, unknown, StartupUpdateConfig>({
    mutationFn: async (config) => {
      const tasks: Array<{ label: string; promise: Promise<unknown> }> = [];
      if (config.updateCommand) {
        tasks.push({
          label: 'startup command',
          promise: apiClient.PATCH('/api/server/{id}/startup-command', {
            params: { path: { id } },
            body: { startup_command: config.startup_command },
          }).then((res) => unwrapApiResponse(res)),
        });
      }
      if (config.updateImage) {
        tasks.push({
          label: 'Docker image',
          promise: apiClient.PATCH('/api/server/{id}/docker-image', {
            params: { path: { id } },
            body: { docker_image: config.docker_image },
          }).then((res) => unwrapApiResponse(res)),
        });
      }
      const results = await Promise.allSettled(tasks.map((t) => t.promise));
      const failed = results
        .map((res, idx) => (res.status === 'rejected' ? { label: tasks[idx]!.label, reason: res.reason as unknown } : null))
        .filter((item): item is { label: string; reason: unknown } => item !== null);
      if (failed.length > 0) {
        const succeeded = tasks.filter((_, idx) => results[idx]?.status === 'fulfilled').map((t) => t.label);
        const firstError = failed[0]!.reason as { response?: { data?: { error?: string } }; message?: string } | undefined;
        const baseMsg = firstError?.response?.data?.error || firstError?.message || `Failed to update ${failed.map((f) => f.label).join(' and ')}`;
        const detailMsg = succeeded.length > 0
          ? `${succeeded.join(', ')} updated, but failed to update ${failed.map((f) => f.label).join(' and ')}: ${baseMsg}`
          : baseMsg;
        const err = new Error(detailMsg) as Error & { response?: unknown };
        err.response = firstError?.response;
        throw err;
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.servers.startup(id) });
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Startup configuration updated successfully. Restart your server to apply the change.",
      });
    },
    onError: (error) => {
      showApiErrorToast(toast, error, 'Failed to update startup configuration');
    }
  });

  // Reinstall server mutation
  const reinstallServer = useMutation<void, unknown, void>({
    mutationFn: async () => {
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/reinstall', {
        params: { path: { id } },
      }));
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Server reinstallation initiated" });
    },
    onError: (error) => {
      showApiErrorToast(toast, error, 'Failed to reinstall server');
    }
  });

  // Delete server mutation
  const deleteServer = useMutation<void, unknown, void>({
    mutationFn: async () => {
      const serverId = serverData?.attributes?.identifier || id;
      unwrapApiResponse(await apiClient.DELETE('/api/v5/servers/{idOrIdentifier}', {
        params: { path: { idOrIdentifier: serverId } },
      }));
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Server deleted successfully" });
      navigate('/dashboard'); // Redirect to dashboard after deletion
    },
    onError: (error) => {
      showApiErrorToast(toast, error, 'Failed to delete server');
    }
  });

  // Rename server mutation
  const renameServer = useMutation<void, unknown, string>({
    mutationFn: async (name) => {
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/rename', {
        params: { path: { id } },
        body: { name },
      }));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.servers.detail(id) });
      toast({ title: "Success", description: "Server renamed successfully" });
    },
    onError: (error) => {
      showApiErrorToast(toast, error, 'Failed to rename server');
    }
  });

  const { data: nodesData } = useQuery<NodeListItem[]>({
    queryKey: queryKeys.infrastructure.nodes,
    enabled: isOwner,
    queryFn: async () => {
      const data = unwrapApiResponse(await apiClient.GET('/api/v5/nodes'));
      return (Array.isArray(data) ? data : []) as unknown as NodeListItem[];
    },
  });

  const { data: transferStatus, isLoading: isLoadingTransfer } = useQuery<TransferStatusResponse | null>({
    queryKey: ['server', id, 'transfer'],
    enabled: isOwner && Boolean(id),
    queryFn: async () => {
      const data = unwrapApiResponse(
        await apiClient.GET('/api/server/{id}/transfer', {
          params: { path: { id } },
        }),
        'Failed to load transfer status',
      );
      return (data ?? null) as TransferStatusResponse | null;
    },
    refetchInterval: (query) => (query.state.data?.transferring ? 2000 : false),
  });

  useEffect(() => {
    const isTransferring = Boolean(transferStatus?.transferring);
    if (wasTransferringRef.current && !isTransferring) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.servers.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.servers.all });
      toast({ title: "Transfer complete", description: "Your server has been moved to the new node." });
    }
    wasTransferringRef.current = isTransferring;
  }, [transferStatus?.transferring, id, queryClient, toast]);

  const currentNodeId = serverData?.attributes?.node_details?.id ?? null;

  const eligibleNodes = useMemo(() => {
    if (!nodesData) return [];
    return nodesData.filter((node) => {
      const nodeSkyportId = Number(node.skyportNodeId || node.id);
      if (currentNodeId !== null && nodeSkyportId === currentNodeId) return false;
      return node.online !== false;
    });
  }, [nodesData, currentNodeId]);

  const startTransferMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      return unwrapApiResponse(
        await apiClient.POST('/api/server/{id}/transfer', {
          params: { path: { id } },
          body: { target_node_id: Number(nodeId) },
        }),
        'Failed to start server transfer',
      );
    },
    onSuccess: () => {
      setTransferError(null);
      toast({ title: "Transfer initiated", description: "Your server transfer has started." });
      void queryClient.invalidateQueries({ queryKey: ['server', id, 'transfer'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.servers.detail(id) });
    },
    onError: (error) => {
      const msg = error instanceof Error ? error.message : 'Failed to start server transfer';
      setTransferError(msg);
      showApiErrorToast(toast, error, 'Failed to start server transfer');
    },
  });

  const cancelTransferMutation = useMutation({
    mutationFn: async () => {
      return unwrapApiResponse(
        await apiClient.POST('/api/server/{id}/transfer/cancel', {
          params: { path: { id } },
        }),
        'Failed to cancel server transfer',
      );
    },
    onSuccess: () => {
      setTransferError(null);
      toast({ title: "Transfer cancelled", description: "The active server transfer was cancelled." });
      void queryClient.invalidateQueries({ queryKey: ['server', id, 'transfer'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.servers.detail(id) });
    },
    onError: (error) => {
      const msg = error instanceof Error ? error.message : 'Failed to cancel server transfer';
      setTransferError(msg);
      showApiErrorToast(toast, error, 'Failed to cancel server transfer');
    },
  });

  if (isLoadingServer || isLoadingStartup) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <RefreshCw className="w-6 h-6 text-neutral-400 animate-spin" />
      </div>
    );
  }

  const server = serverData?.attributes ?? null;
  const currentServerName = server?.name || '';
  const variables = startupData?.data || [];
  const dockerImages = startupData?.meta?.docker_images || {};

  const handleVariableChange = (key: string, value: string) => {
    setEditedVariables(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleSaveVariables = () => {
    if (Object.keys(editedVariables).length > 0) {
      updateVariables.mutate(editedVariables);
    }
  };

  const trimmedEditedCommand = editedStartup.command.trim();
  const trimmedCurrentCommand = currentStartupCommand.trim();
  const hasCommandChanges =
    isOwner &&
    (trimmedEditedCommand !== trimmedCurrentCommand ||
      (hasStartupOverride && trimmedEditedCommand === rawStartupCommand.trim()));
  const hasImageChanges =
    isOwner && Boolean(editedStartup.image) && editedStartup.image !== currentDockerImage;
  const hasStartupChanges = hasCommandChanges || hasImageChanges;

  const handleSaveStartup = () => {
    if (!hasStartupChanges) return;
    const isResetToDefault =
      trimmedEditedCommand.length === 0 ||
      (rawStartupCommand.trim().length > 0 && trimmedEditedCommand === rawStartupCommand.trim());

    updateStartup.mutate({
      updateCommand: hasCommandChanges,
      startup_command: isResetToDefault ? null : trimmedEditedCommand,
      updateImage: hasImageChanges,
      docker_image: editedStartup.image,
    });
  };

  const handleRename = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (serverName.trim() && serverName !== currentServerName) {
      renameServer.mutate(serverName);
    }
  };

  const canConfirmDelete = Boolean(currentServerName) && deleteConfirmation === currentServerName;

  const handleDeleteConfirm = () => {
    if (canConfirmDelete) {
      deleteServer.mutate();
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-sm text-neutral-400">
            Manage your server configuration and variables
          </p>
        </div>
      </div>

      <Tabs defaultValue="general">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-transparent p-0">
          <TabsTrigger value="general" className="flex items-center gap-2">
            <Settings className="w-4 h-4" />
            General
          </TabsTrigger>
          <TabsTrigger value="startup" className="flex items-center gap-2">
            <Terminal className="w-4 h-4" />
            Startup
          </TabsTrigger>
          <TabsTrigger value="variables" className="flex items-center gap-2">
            <Variable className="w-4 h-4" />
            Variables
          </TabsTrigger>
          {!isLoadingMinecraft && minecraftData?.isMinecraft && (
            <TabsTrigger value="minecraft" className="flex items-center gap-2">
              <Gamepad2 className="w-4 h-4" />
              Minecraft
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="general" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Server Details</CardTitle>
              <CardDescription>
                View and modify basic server settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleRename} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Server Name</Label>
                  <div className="flex gap-2">
                    <Input
                      id="name"
                      value={serverName}
                      onChange={(e) => setServerName(e.target.value)}
                      placeholder="Enter server name"
                    />
                    <Button
                      type="submit"
                      disabled={!serverName.trim() || serverName === currentServerName || renameServer.isPending}
                    >
                      {renameServer.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4 mr-2" />
                      )}
                      Save
                    </Button>
                  </div>
                </div>
              </form>

              <div className="pt-4 space-y-4">
                <div className="flex flex-col space-y-4">
                  <Separator className="bg-white/5" />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <h4 className="font-medium">Reinstall Server</h4>
                      <p className="text-sm text-neutral-400">
                        This will reinstall the server with default settings, but may preserve some files.
                      </p>
                      <ConfirmDialog
                        title="Are you absolutely sure?"
                        description="This action will reinstall your server. All data will be lost and cannot be recovered."
                        confirmText="Reinstall Server"
                        variant="destructive"
                        onConfirm={() => reinstallServer.mutate()}
                        trigger={
                          <Button
                            variant="destructive"
                            disabled={reinstallServer.isPending}
                            className="mt-2"
                          >
                            {reinstallServer.isPending ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                              <PowerOff className="w-4 h-4 mr-2" />
                            )}
                            Reinstall Server
                          </Button>
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-medium">Delete Server</h4>
                      <p className="text-sm text-neutral-400">
                        This will permanently delete your server and all its data. Your allocated resources will be returned.
                      </p>
                      <Button
                        variant="destructive"
                        onClick={() => setShowDeleteDialog(true)}
                        disabled={deleteServer.isPending || !isOwner}
                        className="mt-2"
                      >
                        {deleteServer.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4 mr-2" />
                        )}
                        Delete Server
                      </Button>
                      {!isOwner && (
                        <p className="text-xs text-neutral-500 mt-2">
                          Only the server owner can delete this server.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4" />
                    Transfer Server
                  </CardTitle>
                  <CardDescription>
                    Move your server to another node. Current node:{' '}
                    <span className="font-medium text-neutral-200">{server?.node || 'Unknown'}</span>
                  </CardDescription>
                </div>
                {transferStatus?.transferring && (
                  <Badge variant="secondary" className="bg-amber-500/15 text-amber-300 border-amber-500/30">
                    Transferring
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isOwner ? (
                <p className="text-sm text-neutral-400">
                  Only the server owner can transfer this server to another node.
                </p>
              ) : isLoadingTransfer ? (
                <div className="flex items-center gap-2 text-sm text-neutral-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Checking transfer status...
                </div>
              ) : transferStatus?.transferring ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-300">
                      State:{' '}
                      <span className="font-medium text-white capitalize">
                        {transferStatus.transfer?.state || 'transferring'}
                      </span>
                    </span>
                    <span className="text-neutral-400">
                      {Math.round(transferStatus.transfer?.progress_percent ?? 0)}%
                    </span>
                  </div>
                  <Progress value={transferStatus.transfer?.progress_percent ?? 0} className="h-2" />
                  {transferStatus.transfer?.error_message && (
                    <Alert variant="destructive">
                      <AlertDescription>{transferStatus.transfer.error_message}</AlertDescription>
                    </Alert>
                  )}
                  <ConfirmDialog
                    title="Cancel active transfer?"
                    description="This will abort the ongoing transfer and keep your server on its current node."
                    confirmText="Cancel Transfer"
                    variant="destructive"
                    onConfirm={() => cancelTransferMutation.mutate()}
                    trigger={
                      <Button
                        variant="destructive"
                        disabled={cancelTransferMutation.isPending}
                      >
                        {cancelTransferMutation.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <XCircle className="w-4 h-4 mr-2" />
                        )}
                        Cancel Transfer
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {transferError && (
                    <Alert variant="destructive">
                      <AlertDescription>{transferError}</AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="target-node">Target Node</Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Select
                        value={targetNodeId}
                        onValueChange={(value) => {
                          setTargetNodeId(value);
                          setTransferError(null);
                        }}
                      >
                        <SelectTrigger id="target-node" className="sm:max-w-sm">
                          <SelectValue placeholder={eligibleNodes.length > 0 ? 'Select a target node' : 'No eligible nodes available'} />
                        </SelectTrigger>
                        <SelectContent>
                          {eligibleNodes.map((node) => {
                            const value = String(node.skyportNodeId || node.id);
                            return (
                              <SelectItem key={node.id} value={value}>
                                {node.name}
                                {node.goldOnly ? ' (God Pack)' : ''}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <ConfirmDialog
                        title="Transfer server to another node?"
                        description="Your server will be stopped during the transfer and its primary IP/port allocation will change to an available allocation on the target node."
                        confirmText="Start Transfer"
                        onConfirm={() => {
                          if (targetNodeId) {
                            startTransferMutation.mutate(targetNodeId);
                          }
                        }}
                        trigger={
                          <Button
                            disabled={!targetNodeId || eligibleNodes.length === 0 || startTransferMutation.isPending}
                          >
                            {startTransferMutation.isPending ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                              <ArrowRightLeft className="w-4 h-4 mr-2" />
                            )}
                            Transfer Server
                          </Button>
                        }
                      />
                    </div>
                    <p className="text-xs text-neutral-500">
                      A free port allocation on the target node will be assigned automatically.
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="startup" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Startup Configuration</CardTitle>
              <CardDescription>
                View and modify server startup parameters
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="startup-command">Startup Command</Label>
                    {isOwner &&
                      rawStartupCommand &&
                      (editedStartup.command !== rawStartupCommand || hasStartupOverride) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-neutral-400 hover:text-white"
                          onClick={() =>
                            setEditedStartup((prev) => ({ ...prev, command: rawStartupCommand }))
                          }
                          disabled={updateStartup.isPending}
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1" />
                          Reset to Default
                        </Button>
                      )}
                  </div>
                  <Input
                    id="startup-command"
                    value={editedStartup.command}
                    onChange={(e) =>
                      setEditedStartup((prev) => ({ ...prev, command: e.target.value }))
                    }
                    readOnly={!isOwner}
                    disabled={!isOwner}
                    maxLength={1000}
                    className={`font-mono text-xs ${!isOwner ? 'opacity-75 cursor-not-allowed' : ''}`}
                    placeholder={rawStartupCommand || 'Enter startup command'}
                  />
                  <p className="text-xs text-neutral-500">
                    {isOwner
                      ? 'Customize the startup command for this server. Leave empty or reset to restore the Cargo template default.'
                      : 'Only the server owner can modify the startup command.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Docker Image</Label>
                  <Select
                    value={editedStartup.image}
                    onValueChange={(value) => setEditedStartup(prev => ({ ...prev, image: value }))}
                    disabled={!isOwner}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Docker image" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(dockerImages).map(([name, image]) => (
                        <SelectItem key={image} value={image}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex justify-end mt-4">
                  <ConfirmDialog
                    title="Save Startup Changes?"
                    description="Updating startup configuration might require a restart. Proceed?"
                    confirmText="Save Changes"
                    onConfirm={handleSaveStartup}
                    trigger={
                      <Button
                        disabled={!hasStartupChanges || updateStartup.isPending}
                      >
                        {updateStartup.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4 mr-2" />
                        )}
                        Save Changes
                      </Button>
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4" />
                    Transfer Server
                  </CardTitle>
                  <CardDescription>
                    Move your server to another node. Current node:{' '}
                    <span className="font-medium text-neutral-200">{server?.node || 'Unknown'}</span>
                  </CardDescription>
                </div>
                {transferStatus?.transferring && (
                  <Badge variant="secondary" className="bg-amber-500/15 text-amber-300 border-amber-500/30">
                    Transferring
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isOwner ? (
                <p className="text-sm text-neutral-400">
                  Only the server owner can transfer this server to another node.
                </p>
              ) : isLoadingTransfer ? (
                <div className="flex items-center gap-2 text-sm text-neutral-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Checking transfer status...
                </div>
              ) : transferStatus?.transferring ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-300">
                      State:{' '}
                      <span className="font-medium text-white capitalize">
                        {transferStatus.transfer?.state || 'transferring'}
                      </span>
                    </span>
                    <span className="text-neutral-400">
                      {Math.round(transferStatus.transfer?.progress_percent ?? 0)}%
                    </span>
                  </div>
                  <Progress value={transferStatus.transfer?.progress_percent ?? 0} className="h-2" />
                  {transferStatus.transfer?.error_message && (
                    <Alert variant="destructive">
                      <AlertDescription>{transferStatus.transfer.error_message}</AlertDescription>
                    </Alert>
                  )}
                  <ConfirmDialog
                    title="Cancel active transfer?"
                    description="This will abort the ongoing transfer and keep your server on its current node."
                    confirmText="Cancel Transfer"
                    variant="destructive"
                    onConfirm={() => cancelTransferMutation.mutate()}
                    trigger={
                      <Button
                        variant="destructive"
                        disabled={cancelTransferMutation.isPending}
                      >
                        {cancelTransferMutation.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <XCircle className="w-4 h-4 mr-2" />
                        )}
                        Cancel Transfer
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {transferError && (
                    <Alert variant="destructive">
                      <AlertDescription>{transferError}</AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="target-node">Target Node</Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Select
                        value={targetNodeId}
                        onValueChange={(value) => {
                          setTargetNodeId(value);
                          setTransferError(null);
                        }}
                      >
                        <SelectTrigger id="target-node" className="sm:max-w-sm">
                          <SelectValue placeholder={eligibleNodes.length > 0 ? 'Select a target node' : 'No eligible nodes available'} />
                        </SelectTrigger>
                        <SelectContent>
                          {eligibleNodes.map((node) => {
                            const value = String(node.skyportNodeId || node.id);
                            return (
                              <SelectItem key={node.id} value={value}>
                                {node.name}
                                {node.goldOnly ? ' (God Pack)' : ''}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <ConfirmDialog
                        title="Transfer server to another node?"
                        description="Your server will be stopped during the transfer and its primary IP/port allocation will change to an available allocation on the target node."
                        confirmText="Start Transfer"
                        onConfirm={() => {
                          if (targetNodeId) {
                            startTransferMutation.mutate(targetNodeId);
                          }
                        }}
                        trigger={
                          <Button
                            disabled={!targetNodeId || eligibleNodes.length === 0 || startTransferMutation.isPending}
                          >
                            {startTransferMutation.isPending ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                              <ArrowRightLeft className="w-4 h-4 mr-2" />
                            )}
                            Transfer Server
                          </Button>
                        }
                      />
                    </div>
                    <p className="text-xs text-neutral-500">
                      A free port allocation on the target node will be assigned automatically.
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="variables" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Environment Variables</CardTitle>
                <CardDescription>
                  Configure environment-specific settings
                </CardDescription>
              </div>
              <Button
                onClick={handleSaveVariables}
                disabled={Object.keys(editedVariables).length === 0 || updateVariables.isPending}
              >
                {updateVariables.isPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Save Changes
              </Button>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[400px] pr-4">
                <div className="space-y-4">
                  {variables.map((variable) => {
                    const isEdited = editedVariables[variable.attributes.env_variable] !== undefined;
                    return (
                      <div key={variable.attributes.env_variable} className="space-y-2">
                        <Label htmlFor={variable.attributes.env_variable}>
                          {variable.attributes.name}
                          {variable.attributes.description && (
                            <span className="block text-xs text-neutral-400 mt-1">
                              {variable.attributes.description}
                            </span>
                          )}
                        </Label>
                        <Input
                          id={variable.attributes.env_variable}
                          defaultValue={variable.attributes.server_value || variable.attributes.default_value || ''}
                          disabled={!variable.attributes.is_editable}
                          className={isEdited ? "border-blue-500" : ""}
                          onChange={(e) => handleVariableChange(
                            variable.attributes.env_variable,
                            e.target.value
                          )}
                        />
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4" />
                    Transfer Server
                  </CardTitle>
                  <CardDescription>
                    Move your server to another node. Current node:{' '}
                    <span className="font-medium text-neutral-200">{server?.node || 'Unknown'}</span>
                  </CardDescription>
                </div>
                {transferStatus?.transferring && (
                  <Badge variant="secondary" className="bg-amber-500/15 text-amber-300 border-amber-500/30">
                    Transferring
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isOwner ? (
                <p className="text-sm text-neutral-400">
                  Only the server owner can transfer this server to another node.
                </p>
              ) : isLoadingTransfer ? (
                <div className="flex items-center gap-2 text-sm text-neutral-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Checking transfer status...
                </div>
              ) : transferStatus?.transferring ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-300">
                      State:{' '}
                      <span className="font-medium text-white capitalize">
                        {transferStatus.transfer?.state || 'transferring'}
                      </span>
                    </span>
                    <span className="text-neutral-400">
                      {Math.round(transferStatus.transfer?.progress_percent ?? 0)}%
                    </span>
                  </div>
                  <Progress value={transferStatus.transfer?.progress_percent ?? 0} className="h-2" />
                  {transferStatus.transfer?.error_message && (
                    <Alert variant="destructive">
                      <AlertDescription>{transferStatus.transfer.error_message}</AlertDescription>
                    </Alert>
                  )}
                  <ConfirmDialog
                    title="Cancel active transfer?"
                    description="This will abort the ongoing transfer and keep your server on its current node."
                    confirmText="Cancel Transfer"
                    variant="destructive"
                    onConfirm={() => cancelTransferMutation.mutate()}
                    trigger={
                      <Button
                        variant="destructive"
                        disabled={cancelTransferMutation.isPending}
                      >
                        {cancelTransferMutation.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <XCircle className="w-4 h-4 mr-2" />
                        )}
                        Cancel Transfer
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {transferError && (
                    <Alert variant="destructive">
                      <AlertDescription>{transferError}</AlertDescription>
                    </Alert>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="target-node">Target Node</Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Select
                        value={targetNodeId}
                        onValueChange={(value) => {
                          setTargetNodeId(value);
                          setTransferError(null);
                        }}
                      >
                        <SelectTrigger id="target-node" className="sm:max-w-sm">
                          <SelectValue placeholder={eligibleNodes.length > 0 ? 'Select a target node' : 'No eligible nodes available'} />
                        </SelectTrigger>
                        <SelectContent>
                          {eligibleNodes.map((node) => {
                            const value = String(node.skyportNodeId || node.id);
                            return (
                              <SelectItem key={node.id} value={value}>
                                {node.name}
                                {node.goldOnly ? ' (God Pack)' : ''}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <ConfirmDialog
                        title="Transfer server to another node?"
                        description="Your server will be stopped during the transfer and its primary IP/port allocation will change to an available allocation on the target node."
                        confirmText="Start Transfer"
                        onConfirm={() => {
                          if (targetNodeId) {
                            startTransferMutation.mutate(targetNodeId);
                          }
                        }}
                        trigger={
                          <Button
                            disabled={!targetNodeId || eligibleNodes.length === 0 || startTransferMutation.isPending}
                          >
                            {startTransferMutation.isPending ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                              <ArrowRightLeft className="w-4 h-4 mr-2" />
                            )}
                            Transfer Server
                          </Button>
                        }
                      />
                    </div>
                    <p className="text-xs text-neutral-500">
                      A free port allocation on the target node will be assigned automatically.
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Minecraft Settings Tab */}
        {!isLoadingMinecraft && minecraftData?.isMinecraft && (
          <TabsContent value="minecraft" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Minecraft Settings</h2>
                <p className="text-sm text-neutral-400">Configure your server.properties and spigot.yml</p>
              </div>
              <Button
                onClick={() => updateMinecraftSettings.mutate({ properties: editedMinecraftProperties, spigot: editedMinecraftSpigot })}
                disabled={(Object.keys(editedMinecraftProperties).length === 0 && Object.keys(editedMinecraftSpigot).length === 0) || updateMinecraftSettings.isPending}
              >
                {updateMinecraftSettings.isPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>

            {/* server.properties label */}
            <div className="flex items-center gap-2 text-xs text-neutral-500 font-mono">
              <span className="px-2 py-0.5 bg-white/5 rounded text-neutral-400">server.properties</span>
            </div>

            {/* Row 1: Slots, Gamemode, Difficulty */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {renderNumberBox('Slots', 'max-players', 'max-players', Users, 1)}
              {renderSelectBox('Gamemode', 'gamemode', 'gamemode', [
                { label: 'Survival', value: 'survival' },
                { label: 'Creative', value: 'creative' },
                { label: 'Adventure', value: 'adventure' },
                { label: 'Spectator', value: 'spectator' },
              ])}
              {renderSelectBox('Difficulty', 'difficulty', 'difficulty', [
                { label: 'Easy', value: 'easy' },
                { label: 'Normal', value: 'normal' },
                { label: 'Hard', value: 'hard' },
                { label: 'Peaceful', value: 'peaceful' },
              ])}
            </div>

            {/* Row 2: Toggles */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {renderToggleBox('Whitelist', 'white-list', 'white-list')}
              {renderToggleBox('Cracked', 'online-mode', 'online-mode', true)}
              {renderToggleBox('Fly', 'allow-flight', 'allow-flight')}
              {renderToggleBox('Force Gamemode', 'force-gamemode', 'force-gamemode')}
              {renderNumberBox('Spawn Protection', 'spawn-protection', 'spawn-protection', Shield, 0)}
              {renderToggleBox('Resource pack required', 'require-resource-pack', 'require-resource-pack')}
            </div>

            {/* Row 3: Text fields */}
            <div className="space-y-3">
              {renderTextBox('Resource pack', 'resource-pack', 'resource-pack', 'https://example.com/resource-pack.zip', Link2)}
              {renderTextBox('Resource pack prompt', 'resource-pack-prompt', 'resource-pack-prompt', 'Download the server resource pack?', Pencil)}
            </div>

            {/* spigot.yml section */}
                <div className="flex items-center gap-2 text-xs text-neutral-500 font-mono">
                  <span className="px-2 py-0.5 bg-white/5 rounded text-neutral-400">spigot.yml</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {renderSpigotToggleBox('BungeeCord', 'bungeecord', 'bungeecord')}
                </div>
          </TabsContent>
        )}
      </Tabs>

      {/* Delete Server Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={(open) => {
        setShowDeleteDialog(open);
        if (!open) setDeleteConfirmation('');
      }}>
        <AlertDialogContent className="bg-neutral-950 border border-neutral-800">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              Delete Server Permanently
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-4 text-neutral-400">
              <p>
                This action <span className="font-bold text-white">cannot be undone</span>. This will permanently delete your server and all associated data, including worlds, configs, and plugins.
              </p>

              <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-md text-blue-400 text-sm">
                <p className="font-medium text-blue-300">What happens when you delete a server:</p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>All server files and data will be permanently deleted</li>
                  <li>All allocated resources (RAM, CPU, Disk) will be returned</li>
                  <li>You can create a new server with the reclaimed resources</li>
                </ul>
              </div>

              <div className="pt-2">
                <Label htmlFor="confirm" className="mb-2 block text-neutral-300">
                  Type <span className="font-bold text-white">{currentServerName}</span> to confirm:
                </Label>
                <Input
                  id="confirm"
                  value={deleteConfirmation}
                  onChange={(e) => setDeleteConfirmation(e.target.value)}
                  className="bg-neutral-900 border-neutral-800 text-white"
                  placeholder={currentServerName}
                />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-transparent text-white border-neutral-700 hover:bg-neutral-800">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={!canConfirmDelete || deleteServer.isPending}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleteServer.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4 mr-2" />
              )}
              Delete Server
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SettingsPage;
