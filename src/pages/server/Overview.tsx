import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/useSettings";
import {
  HighRamPromoBanner,
  RenewalPromoBanner,
  type BundlePromoStatus,
} from "@/components/ContextualPromoBanner";
import { LootLabsEarnCard } from "@/components/ads/LootLabsEarnCard";
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { parseSkyportStats } from '@/lib/skyportStats';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Cpu,
  HardDrive,
  InfoIcon,
  Loader2,
  MemoryStick,
  Network,
  Power,
  RefreshCw,
  RotateCw,
  Server,
  Square,
  Terminal,
  Upload,
  type LucideIcon
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType, type FormEvent, type KeyboardEvent, type UIEvent } from 'react';
import { useParams } from 'react-router-dom';
import {
  Area, AreaChart,
  Line,
  LineChart,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  XAxis, YAxis
} from 'recharts';
import ConnectionOverlay from '../../components/ConnectionOverlay';

const RETRY_COUNT = 5;
const RETRY_DELAY = 5000;
const MAX_HISTORY_POINTS = 50;
const CHART_COLORS = {
  cpu: '#3B82F6',
  memory: '#3B82F6',
  disk: '#A855F7',
  network: '#F59E0B'
};

interface ResourcePoint {
  time: string;
  value: number;
}

interface NetworkPoint {
  time: string;
  up: number;
  down: number;
}

interface ResourceChartProps {
  data: (ResourcePoint | NetworkPoint)[];
  dataKey: string;
  color: string;
  label: string;
  unit?: string;
  domain?: [number | 'auto', number | 'auto'];
}

interface NetworkChartProps {
  data: (ResourcePoint | NetworkPoint)[];
}

interface ResourceStatProps {
  icon: LucideIcon;
  title: string;
  value: string;
  secondaryValue?: string;
  chartData: (ResourcePoint | NetworkPoint)[];
  dataKey: string;
  color: string;
  unit?: string;
  domain?: [number | 'auto', number | 'auto'];
  Chart?: ComponentType<ResourceChartProps> | ComponentType<NetworkChartProps>;
}

interface ConsoleLine {
  id: number;
  content: string;
}

interface InstallationProgress {
  status?: string;
  message: string;
}

interface ServerStatsState {
  cpu: string;
  memory: string;
  disk: string;
  network: {
    up: string;
    down: string;
  };
  uptime: string | number;
}

interface UserMeResponse {
  user?: {
    Email?: string;
    Username?: string;
  };
}

interface ServerAllocationAttr {
  ip?: string;
  ip_alias?: string | null;
  port?: number;
}

interface ServerOverviewResponse {
  attributes?: {
    id?: string | number;
    identifier?: string;
    name?: string;
    node?: string;
    is_suspended?: boolean;
    limits?: {
      cpu?: number;
      memory?: number;
      disk?: number;
    };
    sftp_details?: {
      ip?: string;
      port?: number;
    };
    relationships?: {
      allocations?: {
        data?: Array<{ attributes?: ServerAllocationAttr }>;
      };
    };
  };
  meta?: {
    isOwner?: boolean;
  };
}

interface RenewalStatusResponse {
  nextRenewalAt?: string | null;
  autoDeleteAt?: string | null;
  renewalCount?: number;
  config: {
    enabled?: boolean;
    renewalWindowHours?: number;
    autoDeleteEnabled?: boolean;
    autoDeleteAfterDays?: number;
  };
}

const ResourceChart = ({ data, dataKey, color, label, unit = "", domain }: ResourceChartProps) => (
  <div className="h-36">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
        <defs>
          <linearGradient id={`gradient-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="time"
          tick={{ fontSize: 10, fill: '#6B7280' }}
          stroke="#374151"
          interval="preserveStart"
        />
        <YAxis
          domain={domain || [0, 'auto']}
          tick={{ fontSize: 10, fill: '#6B7280' }}
          stroke="#374151"
          width={40}
        />
        <RechartsTooltip
          content={({ active, payload }) => {
            if (active && payload?.[0]) {
              const numericVal = Number(payload[0].value ?? 0);
              const pointPayload = payload[0].payload as { time?: string } | undefined;
              return (
                <div className="bg-th-raised border border-neutral-800 p-2 rounded-lg shadow-lg">
                  <p className="text-sm text-neutral-300">
                    {`${label}: ${numericVal.toFixed(1)}${unit}`}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {pointPayload?.time}
                  </p>
                </div>
              );
            }
            return null;
          }}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          fill={`url(#gradient-${dataKey})`}
          strokeWidth={2}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  </div>
);

const formatNetworkSpeed = (kbps: number): string => {
  if (kbps >= 1099511627776) {
    return `${(kbps / 1099511627776).toFixed(2)} PB/s`;
  } else if (kbps >= 1073741824) {
    return `${(kbps / 1073741824).toFixed(2)} TB/s`;
  } else if (kbps >= 1048576) {
    return `${(kbps / 1048576).toFixed(2)} GB/s`;
  } else if (kbps >= 1024) {
    return `${(kbps / 1024).toFixed(2)} MB/s`;
  }
  return `${kbps.toFixed(2)} KB/s`;
};

const stripAnsiRegex = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

const formatCompactDuration = (ms: number | null | undefined): string => {
  if (ms === null || ms === undefined) {
    return 'N/A';
  }

  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
};

const NetworkChart = ({ data }: NetworkChartProps) => (
  <div className="h-36">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
        <XAxis
          dataKey="time"
          tick={{ fontSize: 10, fill: '#6B7280' }}
          stroke="#374151"
          interval="preserveStart"
        />
        <YAxis
          tick={{ fontSize: 10, fill: '#6B7280' }}
          stroke="#374151"
          width={40}
          tickFormatter={(value: number) => {
            if (value >= 1099511627776) return `${(value / 1099511627776).toFixed(1)}P`;
            if (value >= 1073741824) return `${(value / 1073741824).toFixed(1)}T`;
            if (value >= 1048576) return `${(value / 1048576).toFixed(1)}G`;
            if (value >= 1024) return `${(value / 1024).toFixed(1)}M`;
            return `${value.toFixed(0)}K`;
          }}
        />
        <RechartsTooltip
          content={({ active, payload }) => {
            if (active && payload?.length) {
              const upVal = Number(payload[0]?.value ?? 0);
              const downVal = Number(payload[1]?.value ?? 0);
              const pointPayload = payload[0]?.payload as { time?: string } | undefined;
              return (
                <div className="bg-th-raised border border-neutral-800 p-2 rounded-lg shadow-lg">
                  <p className="text-sm text-neutral-300">
                    {`↑ Upload: ${formatNetworkSpeed(upVal)}`}
                  </p>
                  <p className="text-sm text-neutral-300">
                    {`↓ Download: ${formatNetworkSpeed(downVal)}`}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {pointPayload?.time}
                  </p>
                </div>
              );
            }
            return null;
          }}
        />
        <Line
          type="monotone"
          dataKey="up"
          stroke={CHART_COLORS.network}
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="down"
          stroke="#60A5FA"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

const ResourceStat = ({
  icon: Icon,
  title,
  value,
  secondaryValue,
  chartData,
  dataKey,
  color,
  unit,
  domain,
  Chart = ResourceChart
}: ResourceStatProps) => (
  <Card className="overflow-hidden">
    <CardHeader className="p-4 pb-0">
      <div className="flex items-center gap-3">
        <div className="bg-white/5 p-2.5 rounded-lg">
          <Icon className="w-5 h-5 text-neutral-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-neutral-400">{title}</p>
          <div className="flex items-baseline gap-2">
            <p className="text-lg font-semibold text-white truncate">{value}</p>
            {secondaryValue && (
              <p className="text-sm text-neutral-500 truncate">{secondaryValue}</p>
            )}
          </div>
        </div>
      </div>
    </CardHeader>
    <CardContent className="p-4 pt-2">
      {chartData?.length > 0 && (
        <Chart
          data={chartData}
          dataKey={dataKey}
          color={color}
          label={title}
          unit={unit}
          domain={domain}
        />
      )}
    </CardContent>
  </Card>
);

const formatConsoleOutput = (line: string): string => {
  return String(line || '')
    .replace(/\[m/g, '')
    .replace(/You need to agree to the EULA in order to run the server/gi, 'You need to agree to the EULA to run the server. Please check the dialog above.')
    .replace(stripAnsiRegex, '')
    .replace(/\[0;39m/g, '')
    .trimEnd();
};

const getConsoleLineClassName = (line: string): string => {
  const normalized = String(line || '').toLowerCase();

  if (normalized.includes('error')) {
    return 'text-red-300';
  }

  if (normalized.includes('warn')) {
    return 'text-yellow-300';
  }

  if (normalized.includes('info')) {
    return 'text-blue-300';
  }

  if (normalized.includes('debug')) {
    return 'text-neutral-400';
  }

  return 'text-neutral-200';
};

export default function ConsolePage() {
  const { id = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const socketRef = useRef<WebSocket | null>(null);
  const { toast } = useToast();
  const [serverState, setServerState] = useState("offline");
  const [isInstalling, setIsInstalling] = useState(false);
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  const consoleLineId = useRef(0);
  const [command, setCommand] = useState("");
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [, setHistoryIndex] = useState(-1);
  const [showEulaDialog, setShowEulaDialog] = useState(false);
  const [installationProgress, setInstallationProgress] = useState<InstallationProgress | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copySuccess, setCopySuccess] = useState(false);
  const [copiedIp, setCopiedIp] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [resourceHistory, setResourceHistory] = useState<{
    cpu: ResourcePoint[];
    memory: ResourcePoint[];
    disk: ResourcePoint[];
    network: NetworkPoint[];
  }>({
    cpu: [],
    memory: [],
    disk: [],
    network: []
  });
  const [stats, setStats] = useState<ServerStatsState>({
    cpu: "0",
    memory: "0",
    disk: "0",
    network: { up: "0", down: "0" },
    uptime: "0h 00m 0s"
  });
  const [isConnecting, setIsConnecting] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const mounted = useRef(true);
  const retryCountRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentionalCloseRef = useRef(false);
  const connectionInFlightRef = useRef(false);
  const isSuspendedRef = useRef(false);
  const prevNetRef = useRef<{ txBytes: number; rxBytes: number; timestamp: number } | null>(null);
  const connectWebSocketRef = useRef<(() => Promise<void>) | null>(null);

  const { data: userData } = useQuery<UserMeResponse | undefined>({
    queryKey: queryKeys.user.root,
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/remote/user')) as UserMeResponse | undefined
  });

  const { data: serverData, error: serverError, isLoading: isLoadingServer } = useQuery<ServerOverviewResponse | undefined>({
    queryKey: queryKeys.servers.detail(id),
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/v5/server/{id}', {
      params: { path: { id } },
    })) as ServerOverviewResponse | undefined
  });

  const { settings } = useSettings();
  const { data: bundleStatus } = useQuery<BundlePromoStatus | null>({
    queryKey: queryKeys.economy.bundles,
    queryFn: async () => {
      try {
        return unwrapApiResponse(await apiClient.GET('/api/bundles/status')) as unknown as BundlePromoStatus;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const server = serverData?.attributes ?? null;
  const isOwner = !isLoadingServer && (serverData?.meta?.isOwner ?? false);

  const { data: renewalStatus, error: renewalError, isLoading: isRenewalLoading } = useQuery<RenewalStatusResponse | null>({
    queryKey: queryKeys.servers.renewal(id),
    queryFn: async () => {
      const result = await apiClient.GET('/api/server/{id}/renewal/status', {
        params: { path: { id } },
      });
      if (result.response.status === 404) {
        return null;
      }
      const data = unwrapApiResponse(result);
      if (!data || typeof data.config !== 'object' || data.config === null) {
        throw new Error('Received invalid renewal status from the server.');
      }
      return { ...data, config: data.config as RenewalStatusResponse['config'] };
    },
    refetchInterval: 30000,
    retry: 1,
    enabled: Boolean(id)
  });

  const renewServer = useMutation<{ restarted?: boolean }, unknown, void>({
    mutationFn: async () => unwrapApiResponse(await apiClient.POST('/api/server/{id}/renewal/renew', {
      params: { path: { id } },
    })) as { restarted?: boolean },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.servers.renewal(id) });
      toast({
        title: 'Renewal complete',
        description: data?.restarted
          ? 'Server renewed and restarted.'
          : 'Server renewed successfully.'
      });
    },
    onError: (error) => {
      toast({
        title: 'Renewal failed',
        description: getApiErrorMessage(error, 'Unable to renew this server right now.'),
        variant: 'destructive'
      });
    }
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    isSuspendedRef.current = server?.is_suspended || false;
    if (server?.is_suspended) {
      intentionalCloseRef.current = true;
      setIsConnecting(false);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    }
  }, [server?.is_suspended]);

  const renewalNextAt = renewalStatus?.nextRenewalAt ? new Date(renewalStatus.nextRenewalAt).getTime() : null;
  const renewalMsRemaining = renewalNextAt === null ? null : renewalNextAt - now;
  const renewalWindowMs = (renewalStatus?.config?.renewalWindowHours || 0) * 60 * 60 * 1000;
  const renewalExpired = renewalMsRemaining !== null && renewalMsRemaining <= 0;
  const renewalCanRenew = Boolean(
    renewalStatus?.config?.enabled &&
    renewalMsRemaining !== null &&
    renewalMsRemaining <= renewalWindowMs
  );
  const renewalStatusBadge = !renewalStatus?.config?.enabled
    ? { label: 'Disabled', className: 'bg-neutral-700/40 text-neutral-200 border-neutral-600/60' }
    : renewalExpired
      ? { label: 'Expired', className: 'bg-red-500/15 text-red-200 border-red-500/30' }
      : renewalCanRenew
        ? { label: 'Renew now', className: 'bg-amber-500/15 text-amber-200 border-amber-500/30' }
        : { label: 'Active', className: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30' };
  const showRenewalCard = isRenewalLoading || Boolean(renewalStatus) || Boolean(renewalError);
  const memoryLimitMb = server?.limits?.memory ?? 0;
  const memoryUsageMb = Number.parseFloat(stats.memory) || 0;
  const ramUsagePercent =
    memoryLimitMb > 0 && serverState !== 'offline' ? (memoryUsageMb / memoryLimitMb) * 100 : 0;

  const writeFile = async (path: string, content: string): Promise<boolean> => {
    try {
      const cleanPath = String(path || '').replace(/\/+/g, '/').replace(/\/+$/, '');
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/files/write', {
        params: { path: { id }, query: { file: cleanPath } },
        body: content,
        headers: { 'Content-Type': 'text/plain' },
        bodySerializer: (body) => String(body ?? ''),
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      toast({ title: "Error", description: `Failed to write to ${path}: ${msg}`, variant: "destructive" });
      return false;
    }
  };

  const sendPowerAction = async (action: 'start' | 'stop' | 'restart' | 'kill') => {
    try {
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/power', {
        params: { path: { id } },
        body: { signal: action },
      }));
    } catch (error) {
      toast({
        title: 'Action failed',
        description: getApiErrorMessage(error, 'Failed to update server power state.'),
        variant: 'destructive'
      });
    }
  };

  const handleAcceptEula = async () => {
    if (await writeFile('eula.txt', 'eula=true')) {
      toast({ title: "Success", description: "EULA accepted successfully" });
      setShowEulaDialog(false);
      await sendPowerAction('restart');
    }
  };

  const refreshToken = useCallback(async () => {
    try {
      const data = unwrapApiResponse(await apiClient.GET('/api/server/{id}/websocket', {
        params: { path: { id } },
      })) as { data: { token: string } };
      socketRef.current?.send(JSON.stringify({
        event: "auth",
        args: [data.data.token]
      }));
    } catch {
      toast({ title: "Connection Error", description: "Failed to refresh connection token", variant: "destructive" });
    }
  }, [id, toast]);

  const handleWebSocketMessage = useCallback((event: MessageEvent<string>) => {
    if (!mounted.current) return;

    try {
      const message = JSON.parse(event.data) as {
        event?: string;
        args?: unknown[];
      };

      switch (message.event) {
        case 'auth success':
          setConnectionError(null);
          setIsConnecting(false);
          retryCountRef.current = 0;
          socketRef.current?.send(JSON.stringify({ event: 'send logs', args: [] }));
          socketRef.current?.send(JSON.stringify({ event: 'send stats', args: [] }));
          break;

        case 'console output':
        case 'daemon message': {
          const line = String(message.args?.[0] ?? '');
          setConsoleLines(prev => [
            ...prev.slice(-1000),
            {
              id: consoleLineId.current++,
              content: line
            }
          ]);
          if (line.toLowerCase().includes('agree to the eula')) {
            setShowEulaDialog(true);
          }
          break;
        }

        case 'stats': {
          const parsed = parseSkyportStats(message.args?.[0]);
          if (!parsed || !mounted.current) return;

          if (parsed.state) {
            setServerState(parsed.state);
          }

          const currentTime = Date.now();
          let upKbps = 0;
          let downKbps = 0;
          const prevNet = prevNetRef.current;
          if (prevNet && currentTime > prevNet.timestamp) {
            const elapsedSec = Math.max((currentTime - prevNet.timestamp) / 1000, 0.25);
            if (parsed.txBytes >= prevNet.txBytes) {
              upKbps = (parsed.txBytes - prevNet.txBytes) / 1024 / elapsedSec;
            }
            if (parsed.rxBytes >= prevNet.rxBytes) {
              downKbps = (parsed.rxBytes - prevNet.rxBytes) / 1024 / elapsedSec;
            }
          }
          prevNetRef.current = { txBytes: parsed.txBytes, rxBytes: parsed.rxBytes, timestamp: currentTime };

          setStats(prev => ({
            ...prev,
            cpu: parsed.cpuPercent.toFixed(1),
            memory: (parsed.memoryBytes / 1024 / 1024).toFixed(0),
            disk: (parsed.diskBytes / 1024 / 1024).toFixed(0),
            network: {
              up: upKbps.toFixed(2),
              down: downKbps.toFixed(2)
            },
            uptime: parsed.uptime ?? prev.uptime ?? "0h 00m 0s"
          }));
          break;
        }

        case 'status': {
          const newState = message.args?.[0];
          if (typeof newState === 'string' && newState) {
            setServerState(newState);
          }
          const metaArg = message.args?.[1] as { is_installing?: boolean } | undefined;
          setIsInstalling(Boolean(metaArg?.is_installing));
          break;
        }

        case 'install started':
          setInstallationProgress({ status: 'started', message: 'Installation started...' });
          toast({ title: "Info", description: "Server installation started" });
          break;

        case 'install output':
          setInstallationProgress(prev => ({
            ...prev,
            message: String(message.args?.[0] ?? '')
          }));
          break;

        case 'install completed':
          setInstallationProgress({ status: 'completed', message: 'Installation completed successfully' });
          toast({ title: "Success", description: "Server installation completed successfully" });
          setIsInstalling(false);
          break;

        case 'token expired':
          toast({ title: "Session Expired", description: "Your session has expired. Reconnecting...", variant: "destructive" });
          break;

        case 'token expiring':
          refreshToken();
          break;

        case 'daemon error':
          toast({ title: "Daemon Error", description: String(message.args?.[0] ?? 'Daemon error'), variant: "destructive" });
          break;

        case 'jwt error': {
          const errorMessage = String(message.args?.[0] ?? 'Authentication failed.');
          setIsConnecting(false);
          setConnectionError(`WebSocket authentication failed: ${errorMessage}`);
          if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
            reconnectTimeoutRef.current = null;
          }
          intentionalCloseRef.current = true;
          if (socketRef.current) {
            const socket = socketRef.current;
            socketRef.current = null;
            socket.close();
          }
          toast({ title: "Authentication Error", description: errorMessage, variant: "destructive" });
          break;
        }
      }
    } catch {
      // Silently ignore WebSocket errors to avoid console spam
    }
  }, [refreshToken, toast]);

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  const handleCopyIp = async () => {
    const primaryAlloc = server?.relationships?.allocations?.data?.[0]?.attributes;
    const ipToCopy = primaryAlloc
      ? `${primaryAlloc.ip_alias || primaryAlloc.ip}:${primaryAlloc.port}`
      : '';
    if (!ipToCopy) return;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(ipToCopy);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = ipToCopy;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedIp(true);
      toast({
        title: "Copied to clipboard",
        description: `IP address ${ipToCopy} copied.`,
      });
      setTimeout(() => setCopiedIp(false), 2000);
    } catch (err) {
      console.error('Failed to copy IP:', err);
      toast({
        title: "Error",
        description: "Failed to copy IP address to clipboard.",
        variant: "destructive",
      });
    }
  };

  // Update resource history when stats change
  useEffect(() => {
    if (!mounted.current) return;

    const timestamp = new Date().toLocaleTimeString();
    setResourceHistory(prev => ({
      cpu: [...prev.cpu.slice(-MAX_HISTORY_POINTS), { time: timestamp, value: parseFloat(stats.cpu) || 0 }],
      memory: [...prev.memory.slice(-MAX_HISTORY_POINTS), { time: timestamp, value: parseFloat(stats.memory) || 0 }],
      disk: [...prev.disk.slice(-MAX_HISTORY_POINTS), { time: timestamp, value: parseFloat(stats.disk) || 0 }],
      network: [...prev.network.slice(-MAX_HISTORY_POINTS), {
        time: timestamp,
        up: parseFloat(stats.network.up) || 0,
        down: parseFloat(stats.network.down) || 0
      }]
    }));
  }, [stats]);

  useEffect(() => {
    mounted.current = true;
    intentionalCloseRef.current = false;
    prevNetRef.current = null;
    retryCountRef.current = 0;
    setConnectionError(null);
    setIsConnecting(true);

    const clearReconnectTimeout = () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };

    const scheduleReconnect = (delay = RETRY_DELAY, failureMessage = "Unable to connect to the server console.") => {
      if (
        !mounted.current ||
        intentionalCloseRef.current ||
        isSuspendedRef.current
      ) {
        setIsConnecting(false);
        return;
      }

      if (reconnectTimeoutRef.current) {
        return;
      }

      if (retryCountRef.current >= RETRY_COUNT) {
        setIsConnecting(false);
        setConnectionError((prev) => prev || failureMessage);
        return;
      }

      setIsConnecting(true);
      retryCountRef.current += 1;
      reconnectTimeoutRef.current = setTimeout(() => {
        reconnectTimeoutRef.current = null;

        if (!mounted.current || intentionalCloseRef.current) {
          return;
        }

        connectWebSocket();
      }, delay);
    };

    const connectWebSocket = async () => {
      const existingSocket = socketRef.current;

      if (
        !mounted.current ||
        intentionalCloseRef.current ||
        connectionInFlightRef.current ||
        isSuspendedRef.current ||
        (existingSocket && (
          existingSocket.readyState === WebSocket.OPEN ||
          existingSocket.readyState === WebSocket.CONNECTING
        ))
      ) {
        return;
      }

      try {
        if (!mounted.current) return;

        connectionInFlightRef.current = true;

        // Show connecting state while fetching websocket URL
        setConnectionError(null);
        setIsConnecting(true);

        const data = unwrapApiResponse(await apiClient.GET('/api/server/{id}/websocket', {
          params: { path: { id } },
        })) as { data: { socket: string; token: string } };

        if (!mounted.current || intentionalCloseRef.current) {
          connectionInFlightRef.current = false;
          return;
        }

        const ws = new WebSocket(data.data.socket);
        socketRef.current = ws;

        ws.onopen = () => {
          if (!mounted.current || intentionalCloseRef.current || socketRef.current !== ws) {
            ws.close();
            return;
          }

          clearReconnectTimeout();
          retryCountRef.current = 0;
          connectionInFlightRef.current = false;
          setConnectionError(null);
          setIsConnecting(false);

          ws.send(JSON.stringify({
            event: "auth",
            args: [data.data.token]
          }));
        };

        ws.onmessage = (event: MessageEvent<string>) => {
          if (socketRef.current !== ws) {
            return;
          }

          handleWebSocketMessage(event);
        };

        ws.onclose = (event) => {
          if (socketRef.current !== ws) {
            return;
          }

          socketRef.current = null;
          connectionInFlightRef.current = false;

          if (!mounted.current || intentionalCloseRef.current) {
            setIsConnecting(false);
            return;
          }

          // Close code 4004 = token expired/invalid, reconnect with backoff cap
          if (event.code === 4004) {
            scheduleReconnect(1000, "WebSocket authentication failed (code 4004). Please retry.");
            return;
          }

          scheduleReconnect();
        };

        ws.onerror = () => {
          if (socketRef.current !== ws) {
            return;
          }

          // Let onclose handle retry/error state without forcing a permanent spinner
        };
      } catch {
        connectionInFlightRef.current = false;
        toast({ title: "Connection Error", description: "Failed to connect to server", variant: "destructive" });
        scheduleReconnect(RETRY_DELAY, "Failed to connect to the server console.");
      }
    };

    connectWebSocketRef.current = connectWebSocket;
    connectWebSocket();

    return () => {
      mounted.current = false;
      intentionalCloseRef.current = true;
      connectionInFlightRef.current = false;
      connectWebSocketRef.current = null;
      prevNetRef.current = null;

      clearReconnectTimeout();

      if (socketRef.current) {
        const socket = socketRef.current;
        socketRef.current = null;
        socket.close();
      }
    };
  }, [id, handleWebSocketMessage, toast]);

  const handleRetryConnection = useCallback(() => {
    if (isSuspendedRef.current) {
      return;
    }

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    intentionalCloseRef.current = false;
    retryCountRef.current = 0;
    setConnectionError(null);
    setIsConnecting(true);
    connectWebSocketRef.current?.();
  }, []);

  // Auto-scroll effect
  useEffect(() => {
    if (!consoleLines.length) {
      return;
    }

    if (autoScroll && scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollContainer) {
        setTimeout(() => {
          scrollContainer.scrollTo({
            top: scrollContainer.scrollHeight,
            behavior: 'instant'
          });
        }, 0);
      }
    }
  }, [consoleLines.length, autoScroll]);

  const handleScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const container = event.currentTarget;
    const isAtBottom = Math.abs(
      (container.scrollHeight - container.clientHeight) - container.scrollTop
    ) < 50;
    setAutoScroll(isAtBottom);
  }, []);

  const sendCommand = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    if (!command.trim()) return;

    try {
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/command', {
        params: { path: { id } },
        body: { command },
      }));
      setCommandHistory(prev => [command, ...prev.slice(0, 99)]);
      setCommand("");
      setHistoryIndex(-1);
    } catch (error) {
      toast({
        title: 'Command failed',
        description: getApiErrorMessage(error, 'Failed to send command to the server.'),
        variant: 'destructive'
      });
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHistoryIndex(prev => {
        if (prev < commandHistory.length - 1) {
          const newIndex = prev + 1;
          setCommand(commandHistory[newIndex] ?? '');
          return newIndex;
        }
        return prev;
      });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHistoryIndex(prev => {
        if (prev > -1) {
          const newIndex = prev - 1;
          setCommand(newIndex === -1 ? '' : (commandHistory[newIndex] ?? ''));
          return newIndex;
        }
        return prev;
      });
    }
  };

  const formatUptime = (uptime: string | number): string => {
    if (typeof uptime === 'string' && (uptime.includes('h') || uptime.includes('m'))) {
      return uptime;
    }

    let seconds = 0;

    if (typeof uptime === 'string') {
      const parsed = parseInt(uptime, 10);
      if (!isNaN(parsed)) {
        seconds = parsed;
      }
    } else if (typeof uptime === 'number') {
      seconds = uptime;
    }

    if (seconds > 1000) {
      seconds = Math.round(seconds / 1000);
    } else if (seconds > 100) {
      seconds = Math.round(seconds / 10);
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    return `${hours}h ${minutes.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
  };

  if (!server) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-2">
        <RefreshCw className="w-6 h-6 text-neutral-400 animate-spin" />
        <p className="text-white/50 uppercase tracking-widest text-xs mt-2">
          Connecting to server...
        </p>
        <p className="text-white text-md mt-8 font-medium">Is this taking a while?</p>
        <p className="text-white/70 text-xs">We may be experiencing high demand, which can cause high API latency and connection issues.</p>
      </div>
    );
  }

  if (serverError) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-red-400">
        Failed to load server data
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Server Header with updated status badge */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold text-white">{server?.name}</h1>
          <Badge
            variant="secondary"
            className="rounded-md font-normal flex items-center gap-1.5 px-2.5 py-0.5"
          >
            <div
              className={`h-1.5 w-1.5 rounded-full ${serverState === 'running'
                ? 'bg-emerald-500/80'
                : serverState === 'starting'
                  ? 'bg-amber-500/80'
                  : 'bg-neutral-400/80'
                }`}
            />
            {serverState.charAt(0).toUpperCase() + serverState.slice(1)}
          </Badge>
        </div>

        <TooltipProvider>
          <div className="flex gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => sendPowerAction('start')}
                  disabled={['starting', 'running'].includes(serverState) || isInstalling}
                >
                  <Power className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Start Server</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => sendPowerAction('restart')}
                  disabled={!['running'].includes(serverState) || isInstalling}
                >
                  <RotateCw className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Restart Server</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    const action = ['starting', 'stopping'].includes(serverState) ? 'kill' : 'stop';
                    sendPowerAction(action);
                  }}
                  disabled={['offline'].includes(serverState) || isInstalling}
                >
                  <Square className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {['starting', 'stopping'].includes(serverState) ? 'Kill Server' : 'Stop Server'}
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>
      {isConnecting && <ConnectionOverlay />}

      {!isConnecting && connectionError && (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-200">Console connection failed</p>
                <p className="text-xs text-red-200/70 mt-0.5">{connectionError}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRetryConnection}
              className="border-red-500/30 text-red-200 hover:bg-red-500/10 shrink-0"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {server?.is_suspended && (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="flex items-center gap-4 p-4">
            <div className="flex-shrink-0">
              <AlertTriangle className="h-5 w-5 text-red-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-red-200">This server is suspended</p>
              <p className="text-xs text-red-200/60 mt-0.5">
                Your server has been suspended and is currently inaccessible. If you believe this is an error, please contact support.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {isOwner && (
        <HighRamPromoBanner
          ramPercent={ramUsagePercent}
          serverName={server?.name}
          serverId={id}
          bundleStatus={bundleStatus}
          bannerConfig={settings?.promotions?.banners}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 rounded-lg border border-white/5">
        <div className="flex items-center gap-2 min-w-0">
          <Server className="w-4 h-4 text-neutral-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-neutral-500">Node</p>
            <p className="text-sm text-white font-medium truncate">{server?.node}</p>
          </div>
        </div>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                role="button"
                tabIndex={0}
                onClick={handleCopyIp}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCopyIp();
                  }
                }}
                className="flex items-center gap-2 min-w-0 cursor-pointer group hover:bg-white/[0.04] px-2 py-1 -mx-2 -my-1 rounded-md transition-colors select-none"
              >
                <Network className="w-4 h-4 text-neutral-400 group-hover:text-neutral-200 transition-colors shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-neutral-500 group-hover:text-neutral-400 transition-colors">IP Address</p>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm text-white font-medium truncate group-hover:text-neutral-200 transition-colors">
                      {server?.relationships?.allocations?.data?.[0]?.attributes
                        ? `${server.relationships.allocations.data[0].attributes.ip_alias || server.relationships.allocations.data[0].attributes.ip}:${server.relationships.allocations.data[0].attributes.port}`
                        : '—'}
                    </p>
                    {copiedIp ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-300 transition-colors shrink-0" />
                    )}
                  </div>
                </div>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>{copiedIp ? 'Copied!' : 'Click to copy'}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <Popover>
          <PopoverTrigger asChild>
            <div className="flex items-center gap-2 cursor-pointer group min-w-0">
              <Upload className="w-4 h-4 text-neutral-400 shrink-0" />
              <div className="flex items-center gap-1 min-w-0">
                <div className="min-w-0">
                  <p className="text-xs text-neutral-500">SFTP</p>
                  <p className="text-sm text-white font-medium truncate max-w-[180px] sm:max-w-[240px]">
                    {userData?.user?.Email || userData?.user?.Username}.{server?.identifier || server?.id}
                  </p>
                </div>
                <ChevronDown className="h-4 w-4 text-neutral-500 group-hover:text-neutral-300 transition-colors shrink-0" />
              </div>
            </div>
          </PopoverTrigger>
          <PopoverContent className="w-[90vw] md:w-72 p-4">
            <div className="space-y-3">
              <h4 className="font-medium text-sm">SFTP Details</h4>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <p className="text-xs text-neutral-500">Host</p>
                  <p className="text-xs text-black">{server?.sftp_details?.ip}</p>
                </div>

                <div className="flex justify-between">
                  <p className="text-xs text-neutral-500">Port</p>
                  <p className="text-xs text-black">{server?.sftp_details?.port}</p>
                </div>

                <div className="flex justify-between">
                  <p className="text-xs text-neutral-500">Username</p>
                  <div className="flex items-center gap-1">
                    <p className="text-xs text-black truncate max-w-[160px]">
                      {userData?.user?.Email || userData?.user?.Username}.{server?.identifier || server?.id}
                    </p>
                    <TooltipProvider>
                      <Tooltip open={copySuccess}>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 hover:bg-neutral-800/50"
                            onClick={() => copyToClipboard(`${userData?.user?.Email || userData?.user?.Username}.${server?.identifier || server?.id}`)}
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>{copySuccess ? 'Copied!' : 'Copy to clipboard'}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>
              </div>

              <div className="p-2 rounded bg-blue-100 border border-blue-200/20">
                <div className="flex gap-2">
                  <InfoIcon className="h-4 w-4 text-blue-800 shrink-0 mt-0.5" />
                  <p className="text-xs text-blue-800">
                    Use your Skyport SFTP password from the Account Settings page when connecting.
                  </p>
                </div>
              </div>

              {(() => {
                const sftpIp = server?.sftp_details?.ip;
                const sftpPort = server?.sftp_details?.port;
                const sftpIdentity = userData?.user?.Email || userData?.user?.Username;
                const serverKey = server?.identifier || server?.id;
                const sftpUsername = sftpIdentity && serverKey
                  ? `${sftpIdentity}.${serverKey}`
                  : null;
                const canConnect = Boolean(sftpIp && sftpPort && sftpUsername);

                const handleOpenSftp = () => {
                  if (!canConnect || !sftpUsername) return;
                  const url = `sftp://${encodeURIComponent(sftpUsername)}@${sftpIp}:${sftpPort}`;
                  window.location.href = url;
                };

                return (
                  <Button
                    variant="default"
                    size="sm"
                    className="w-full mt-2"
                    disabled={!canConnect}
                    onClick={handleOpenSftp}
                  >
                    Open in SFTP Client
                  </Button>
                );
              })()}
            </div>
          </PopoverContent>
        </Popover>

        <div className="flex items-center gap-2 ml-auto">
          <Clock className="w-4 h-4 text-neutral-400" />
          <div>
            <p className="text-xs text-neutral-500">Uptime</p>
            <p className="text-sm text-white font-medium">{formatUptime(stats.uptime) || "Offline"}</p>
          </div>
        </div>
      </div>

      <div>
        <Card>
          <CardContent className="p-0">
            <ScrollArea
              ref={scrollAreaRef}
              className="h-[440px] font-mono text-sm bg-transparent"
              onScroll={handleScroll}
            >
              {consoleLines.length > 0 ? (
                <div className="p-4">
                  {consoleLines.map((line) => (
                    <div
                      key={line.id}
                      className={`py-0.5 font-mono whitespace-pre-wrap break-words ${getConsoleLineClassName(line.content)}`}
                    >
                      {formatConsoleOutput(line.content)}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-full flex items-center justify-center">
                  <div className="flex flex-col items-center justify-center text-center p-6">
                    <div className="bg-white/5 p-4 rounded-full mb-4 mt-8">
                      <Terminal className="h-8 w-8 text-neutral-400" />
                    </div>
                    <h3 className="text-lg font-medium text-white mb-2">Hm... there's nothing here</h3>
                    <p className="text-neutral-400 max-w-md">
                      {serverState === 'offline'
                        ? 'Start your server to see console output here'
                        : 'Waiting for console output...'}
                    </p>
                    {serverState === 'offline' && (
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() => sendPowerAction('start')}
                        disabled={isInstalling}
                      >
                        <Power className="w-4 h-4 mr-2" />
                        Start server
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </ScrollArea>
            <div className="p-4 border-t border-white/10">
              <form onSubmit={sendCommand} className="flex gap-2">
                <Input
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={isInstalling ? "Console commands are disabled during installation..." : "Type a command..."}
                  className="flex-1 bg-transparent border-white/10"
                  disabled={isInstalling || serverState === 'offline'}
                />
                <Button
                  type="submit"
                  disabled={isInstalling || !command.trim() || serverState === 'offline'}
                >
                  Send
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      </div>

      {showRenewalCard ? <Card className="overflow-hidden border-neutral-800 bg-gradient-to-br from-th-card via-th-card to-[#171717]">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-neutral-400" />
                <CardTitle>Server renewal</CardTitle>
              </div>
              <CardDescription>
                Track the next renewal and avoid automatic deletion after expiry.
              </CardDescription>
            </div>
            <Badge variant="outline" className={renewalStatusBadge.className}>
              {renewalStatusBadge.label}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isRenewalLoading ? (
            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-4 text-sm text-neutral-300">
              <RefreshCw className="h-4 w-4 animate-spin text-neutral-400" />
              Loading renewal status...
            </div>
          ) : renewalError ? (
            <div className="flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Unable to load renewal status.</p>
                <p className="mt-1 text-red-100/80">
                  {getApiErrorMessage(renewalError, 'Renewal status is temporarily unavailable.')}
                </p>
              </div>
            </div>
          ) : renewalStatus ? (
            <>
              <div className="flex flex-col gap-3 rounded-lg border border-white/8 bg-black/20 p-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-white">
                    {renewalStatus.nextRenewalAt
                      ? `Next renewal: ${new Date(renewalStatus.nextRenewalAt).toLocaleString()}`
                      : 'Next renewal: not scheduled'}
                  </p>
                  <p className="text-sm text-neutral-400">
                    {renewalExpired
                      ? `Expired for ${formatCompactDuration(Math.abs(renewalMsRemaining || 0))}`
                      : `Time left: ${formatCompactDuration(renewalMsRemaining)}`} · Auto delete {renewalStatus.config.autoDeleteEnabled
                      ? `after ${renewalStatus.config.autoDeleteAfterDays} days`
                      : 'disabled'} · Renew count {renewalStatus.renewalCount || 0}
                  </p>
                </div>

                <Button
                  onClick={() => renewServer.mutate()}
                  disabled={!renewalCanRenew || renewServer.isPending || !isOwner}
                  className="min-w-[180px]"
                >
                  {renewServer.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Renewing...
                    </>
                  ) : (
                    <>
                      <RotateCw className="h-4 w-4" />
                      Renew server
                    </>
                  )}
                </Button>
                {!isOwner && (
                  <p className="text-xs text-neutral-500 text-center mt-2">
                    Only the server owner can renew this server.
                  </p>
                )}
              </div>
              {isOwner && (
                <LootLabsEarnCard variant="renewal" serverId={id} />
              )}
              {isOwner && (
                <RenewalPromoBanner
                  needsRenewal={renewalCanRenew || renewalExpired}
                  isExpired={renewalExpired}
                  serverId={id}
                  bundleStatus={bundleStatus}
                  bannerConfig={settings?.promotions?.banners}
                />
              )}
            </>
          ) : null}
        </CardContent>
      </Card> : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <ResourceStat
          icon={Cpu}
          title="CPU Usage"
          value={`${stats?.cpu || 0} %`}
          secondaryValue={`${server?.limits?.cpu || 0} % Limit`}
          chartData={resourceHistory.cpu}
          dataKey="value"
          color={CHART_COLORS.cpu}
          unit="%"
          domain={[0, 100]}
        />
        <ResourceStat
          icon={MemoryStick}
          title="Memory Usage"
          value={`${stats.memory || 0} MB`}
          secondaryValue={`${server?.limits?.memory || 0} MB Limit`}
          chartData={resourceHistory.memory}
          dataKey="value"
          color={CHART_COLORS.memory}
          unit=" MB"
          domain={[0, server?.limits?.memory ?? 'auto']}
        />
        <ResourceStat
          icon={HardDrive}
          title="Storage Usage"
          value={`${stats.disk || 0} MB`}
          secondaryValue={`${server?.limits?.disk === 0 ? '∞' : (server?.limits?.disk ? `${server.limits.disk} MB` : '0')} Limit`}
          chartData={resourceHistory.disk}
          dataKey="value"
          color={CHART_COLORS.disk}
          unit=" MB"
          domain={server?.limits?.disk ? [0, server.limits.disk] : undefined}
        />
        <ResourceStat
          icon={Network}
          title="Network Traffic"
          value={`↑${formatNetworkSpeed(parseFloat(stats.network.up) || 0)}`}
          secondaryValue={`↓${formatNetworkSpeed(parseFloat(stats.network.down) || 0)}`}
          chartData={resourceHistory.network}
          dataKey="up"
          color={CHART_COLORS.network}
          Chart={NetworkChart}
        />
      </div>

      <Dialog open={showEulaDialog} onOpenChange={setShowEulaDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Minecraft EULA Required</DialogTitle>
            <DialogDescription className="space-y-4">
              <p>
                You need to agree to the Minecraft End User License Agreement (EULA) to run the server.
              </p>
              <p>
                By clicking Accept, you agree to the{' '}
                <a
                  href="https://www.minecraft.net/en-us/eula"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:underline"
                >
                  Minecraft EULA
                </a>
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEulaDialog(false)}>
              Decline
            </Button>
            <Button onClick={handleAcceptEula}>
              Accept EULA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isInstalling && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <Card className="w-full max-w-[400px]">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-8 w-8 animate-spin" />
                <div className="text-center">
                  <h3 className="font-medium mb-1">Installation in Progress</h3>
                  <p className="text-sm text-muted-foreground">
                    {installationProgress?.message || 'Please wait while the server is being installed...'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
