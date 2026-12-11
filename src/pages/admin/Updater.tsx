import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog as RawConfirmDialog } from '@/components/ConfirmDialog';
import {
  Card as RawCard,
  CardContent as RawCardContent,
  CardHeader as RawCardHeader,
  CardTitle as RawCardTitle,
  CardDescription as RawCardDescription,
} from '@/components/ui/card';
import { Button as RawButton } from '@/components/ui/button';
import { Input as RawInput } from '@/components/ui/input';
import { Label as RawLabel } from '@/components/ui/label';
import { Badge as RawBadge } from '@/components/ui/badge';
import { Switch as RawSwitch } from '@/components/ui/switch';
import {
  Tabs as RawTabs,
  TabsContent as RawTabsContent,
  TabsList as RawTabsList,
  TabsTrigger as RawTabsTrigger,
} from '@/components/ui/tabs';
import { Alert as RawAlert, AlertDescription as RawAlertDescription } from '@/components/ui/alert';
import {
  Select as RawSelect,
  SelectContent as RawSelectContent,
  SelectItem as RawSelectItem,
  SelectTrigger as RawSelectTrigger,
  SelectValue as RawSelectValue,
} from '@/components/ui/select';
import {
  Table as RawTable,
  TableBody as RawTableBody,
  TableCell as RawTableCell,
  TableHead as RawTableHead,
  TableHeader as RawTableHeader,
  TableRow as RawTableRow,
} from '@/components/ui/table';
import {
  Dialog as RawDialog,
  DialogContent as RawDialogContent,
  DialogDescription as RawDialogDescription,
  DialogHeader as RawDialogHeader,
  DialogTitle as RawDialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';

// Typed views for legacy .jsx UI primitives (zero `any`)
interface ConfirmDialogProps {
  trigger: React.ReactNode;
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  variant?: 'default' | 'destructive';
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  asChild?: boolean;
}

interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline';
}

interface SwitchProps {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'destructive';
}

const ConfirmDialog = RawConfirmDialog as unknown as React.ComponentType<ConfirmDialogProps>;
const Card = RawCard as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const CardHeader = RawCardHeader as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const CardTitle = RawCardTitle as unknown as React.ComponentType<React.HTMLAttributes<HTMLHeadingElement>>;
const CardDescription = RawCardDescription as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLParagraphElement>
>;
const CardContent = RawCardContent as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const Button = RawButton as unknown as React.ComponentType<ButtonProps>;
const Input = RawInput as unknown as React.ComponentType<React.InputHTMLAttributes<HTMLInputElement>>;
const Label = RawLabel as unknown as React.ComponentType<React.LabelHTMLAttributes<HTMLLabelElement>>;
const Badge = RawBadge as unknown as React.ComponentType<BadgeProps>;
const Switch = RawSwitch as unknown as React.ComponentType<SwitchProps>;
const Tabs = RawTabs as unknown as React.ComponentType<{
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  children?: React.ReactNode;
}>;
const TabsList = RawTabsList as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const TabsTrigger = RawTabsTrigger as unknown as React.ComponentType<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { value: string }
>;
const TabsContent = RawTabsContent as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLDivElement> & { value: string }
>;
const Alert = RawAlert as unknown as React.ComponentType<AlertProps>;
const AlertDescription = RawAlertDescription as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLDivElement>
>;
const Select = RawSelect as unknown as React.ComponentType<{
  value?: string;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
}>;
const SelectTrigger = RawSelectTrigger as unknown as React.ComponentType<
  React.ButtonHTMLAttributes<HTMLButtonElement>
>;
const SelectValue = RawSelectValue as unknown as React.ComponentType<{ placeholder?: string }>;
const SelectContent = RawSelectContent as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const SelectItem = RawSelectItem as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLDivElement> & { value: string }
>;
const Table = RawTable as unknown as React.ComponentType<React.TableHTMLAttributes<HTMLTableElement>>;
const TableHeader = RawTableHeader as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLTableSectionElement>
>;
const TableBody = RawTableBody as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLTableSectionElement>
>;
const TableRow = RawTableRow as unknown as React.ComponentType<React.HTMLAttributes<HTMLTableRowElement>>;
const TableHead = RawTableHead as unknown as React.ComponentType<React.ThHTMLAttributes<HTMLTableCellElement>>;
const TableCell = RawTableCell as unknown as React.ComponentType<React.TdHTMLAttributes<HTMLTableCellElement>>;
const Dialog = RawDialog as unknown as React.ComponentType<{
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}>;
const DialogContent = RawDialogContent as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const DialogHeader = RawDialogHeader as unknown as React.ComponentType<React.HTMLAttributes<HTMLDivElement>>;
const DialogTitle = RawDialogTitle as unknown as React.ComponentType<React.HTMLAttributes<HTMLHeadingElement>>;
const DialogDescription = RawDialogDescription as unknown as React.ComponentType<
  React.HTMLAttributes<HTMLParagraphElement>
>;
import {
  Settings,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Save,
  Eye,
  EyeOff,
  Copy,
  Check,
  Clock,
  Database,
  Download,
  GitBranch,
  GitCommit,
  HardDrive,
  History,
  Package,
  Radio,
  RotateCcw,
  Shield,
  Terminal,
  Trash2,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Cpu,
  KeyRound,
  Sparkles,
  FileText,
  MinusCircle,
} from 'lucide-react';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { useToast } from '@/hooks/use-toast';

// ---------------------------------------------------------------------------
// Types (mirroring server-toledo/modules/updater.ts)
// ---------------------------------------------------------------------------

type UpdaterMode = 'notify_only' | 'auto_apply';
type UpdaterChannel = 'auto' | 'release' | 'git';
type DeploymentMode = 'git' | 'release';
type ProcessRunner = 'pm2' | 'docker' | 'native';
type PipelineStepName =
  | 'backup'
  | 'fetch'
  | 'dependencies'
  | 'prisma'
  | 'build'
  | 'reload';
type PipelineStepStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped';

interface UpdaterConfig {
  enabled: boolean;
  mode: UpdaterMode;
  channel: UpdaterChannel;
  branch: string;
  checkInterval: number;
  maxBackups: number;
  webhookSecret: string;
  requireDigest: boolean;
  requireSignedTag: boolean;
}

interface PendingCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
}

interface UpdateStepRecord {
  name: PipelineStepName;
  status: PipelineStepStatus;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  error: string | null;
}

interface UpdateLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  step: PipelineStepName | 'system';
  message: string;
}

interface UpdateRunRecord {
  id: string;
  type: 'update' | 'rollback';
  status: 'running' | 'success' | 'failed';
  fromVersion: string;
  toVersion: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  steps: UpdateStepRecord[];
  logs: UpdateLogEntry[];
  error: string | null;
}

interface CheckResult {
  currentVersion: string;
  latestVersion: string;
  currentCommit: string | null;
  latestCommit: string | null;
  upToDate: boolean;
  updateAvailable: boolean;
  mode: DeploymentMode;
  releaseUrl: string | null;
  releaseNotes: string | null;
  pendingCommits: PendingCommit[];
  checkedAt: string;
}

interface UpdaterStatusResponse {
  currentVersion: string;
  latestVersion: string;
  latestCommit: string | null;
  upToDate: boolean;
  updateAvailable: boolean;
  updating: boolean;
  releaseUrl: string | null;
  releaseNotes: string | null;
  pendingCommits: PendingCommit[];
  lastCheckedAt: string | null;
  activeRun: UpdateRunRecord | null;
  channel: UpdaterChannel;
  branch: string;
  mode: DeploymentMode;
  gitClean: boolean | null;
  currentCommit: string | null;
  currentBranch: string | null;
  diskFreeBytes: number | null;
  pnpmAvailable: boolean;
  runner: ProcessRunner;
  error?: string;
}

interface BackupEntry {
  id: string;
  version: string | null;
  commit: string | null;
  createdAt: string;
  sizeBytes: number;
  hasServer: boolean;
  hasFrontend: boolean;
}

interface BackupsResponse {
  backups: BackupEntry[];
}

interface HistoryResponse {
  history: UpdateRunRecord[];
}

interface ApplyResponse {
  status: string;
  runId: string;
  backupId?: string;
}

interface RegenerateWebhookResponse {
  webhookSecret: string;
}

interface SseStatusPayload {
  updating: boolean;
  activeRun: UpdateRunRecord | null;
  lastCheck: CheckResult | null;
}

interface SseStepPayload {
  runId: string;
  step: PipelineStepName;
  status: PipelineStepStatus;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  error: string | null;
}

interface SseLogPayload {
  runId: string;
  step: PipelineStepName | 'system';
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
}

interface SseDonePayload {
  runId: string;
  status: 'success';
  run: UpdateRunRecord;
}

interface SseErrorPayload {
  runId: string;
  error: string;
  run: UpdateRunRecord;
}

type SseConnectionState = 'idle' | 'connecting' | 'connected' | 'restarting' | 'error';

interface ConfigFormState {
  enabled: boolean;
  mode: UpdaterMode;
  channel: UpdaterChannel;
  branch: string;
  checkInterval: string;
  maxBackups: string;
  webhookSecret: string;
  requireDigest: boolean;
  requireSignedTag: boolean;
}

// ---------------------------------------------------------------------------
// Constants & Formatting Helpers
// ---------------------------------------------------------------------------

const PIPELINE_STEPS: readonly { key: PipelineStepName; label: string }[] = [
  { key: 'backup', label: 'Backup' },
  { key: 'fetch', label: 'Fetch' },
  { key: 'dependencies', label: 'Dependencies' },
  { key: 'prisma', label: 'Prisma' },
  { key: 'build', label: 'Build' },
  { key: 'reload', label: 'Reload' },
];

const DEFAULT_STEPS: UpdateStepRecord[] = PIPELINE_STEPS.map((s) => ({
  name: s.key,
  status: 'pending',
  startedAt: null,
  finishedAt: null,
  durationMs: null,
  error: null,
}));

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim() !== '') {
    return error.message;
  }
  return fallback;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return 'Unknown';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(Math.abs(bytes)) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return '—';
  }
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.round(totalSec % 60);
  return `${mins}m ${secs}s`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatTimeOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function shortSha(sha: string | null | undefined): string {
  if (!sha) return '';
  return sha.length > 7 ? sha.slice(0, 7) : sha;
}

function parseJsonSafe<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function formatLogsForClipboard(logs: UpdateLogEntry[]): string {
  return logs
    .map((entry) => `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.step}] ${entry.message}`)
    .join('\n');
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ReleaseNotesView({ notes }: { notes: string }) {
  const lines = notes.split(/\r?\n/);

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-foreground/90">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (trimmed === '') {
          return <div key={index} className="h-2" />;
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={index} className="text-sm font-semibold text-foreground pt-2">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={index} className="text-base font-semibold text-foreground pt-2">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={index} className="text-lg font-bold text-foreground pt-2">
              {trimmed.slice(2)}
            </h2>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={index} className="flex items-start gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-th-muted" />
              <span className="text-foreground/85">{trimmed.slice(2)}</span>
            </div>
          );
        }
        return (
          <p key={index} className="text-foreground/85">
            {line}
          </p>
        );
      })}
    </div>
  );
}

function StepStatusIcon({ status }: { status: PipelineStepStatus }) {
  switch (status) {
    case 'running':
      return <Loader2 className="h-4 w-4 animate-spin text-blue-400" />;
    case 'success':
      return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
    case 'failed':
      return <XCircle className="h-4 w-4 text-red-400" />;
    case 'skipped':
      return <MinusCircle className="h-4 w-4 text-th-muted" />;
    default:
      return <Clock className="h-4 w-4 text-th-muted/60" />;
  }
}

function RunStatusBadge({ status }: { status: UpdateRunRecord['status'] }) {
  if (status === 'success') {
    return (
      <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
        Success
      </Badge>
    );
  }
  if (status === 'failed') {
    return (
      <Badge variant="outline" className="border-red-500/40 bg-red-500/10 text-red-400">
        Failed
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-400 animate-pulse">
      Running
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export default function AdminUpdater() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Settings form state
  const [showSecret, setShowSecret] = useState(false);
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [formData, setFormData] = useState<ConfigFormState>({
    enabled: true,
    mode: 'notify_only',
    channel: 'auto',
    branch: 'main',
    checkInterval: '30',
    maxBackups: '3',
    webhookSecret: '',
    requireDigest: false,
    requireSignedTag: false,
  });

  // Live SSE Pipeline state
  const [pipelineOpen, setPipelineOpen] = useState(false);
  const [logsCollapsed, setLogsCollapsed] = useState(false);
  const [sseState, setSseState] = useState<SseConnectionState>('idle');
  const [liveRun, setLiveRun] = useState<UpdateRunRecord | null>(null);
  const [liveSteps, setLiveSteps] = useState<UpdateStepRecord[]>(DEFAULT_STEPS);
  const [liveLogs, setLiveLogs] = useState<UpdateLogEntry[]>([]);
  const [sseRetryNonce, setSseRetryNonce] = useState(0);

  // History log viewer dialog state
  const [selectedHistoryRun, setSelectedHistoryRun] = useState<UpdateRunRecord | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const restartPollRef = useRef<number | null>(null);
  const logsEndRef = useRef<HTMLDivElement | null>(null);
  const liveStepsRef = useRef<UpdateStepRecord[]>(liveSteps);
  const liveRunRef = useRef<UpdateRunRecord | null>(liveRun);

  useEffect(() => {
    liveStepsRef.current = liveSteps;
  }, [liveSteps]);

  useEffect(() => {
    liveRunRef.current = liveRun;
  }, [liveRun]);

  // Copy helper with transient checkmark
  const copyToClipboard = useCallback(
    async (text: string, key: string, label: string) => {
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        toast({
          title: 'Copied',
          description: `${label} copied to clipboard.`,
          variant: 'success',
        });
        window.setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, 2000);
      } catch {
        toast({
          title: 'Copy failed',
          description: 'Unable to access clipboard in this browser context.',
          variant: 'destructive',
        });
      }
    },
    [toast],
  );

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  const {
    data: config,
    isLoading: configLoading,
    error: configError,
  } = useQuery<UpdaterConfig>({
    queryKey: ['admin-updater-config'],
    queryFn: async () => {
      const res = await apiClient.GET('/api/admin/updater/config');
      const data = unwrapApiResponse(res, 'Failed to load updater configuration');
      return data as unknown as UpdaterConfig;
    },
  });

  useEffect(() => {
    if (!config) return;
    setFormData({
      enabled: Boolean(config.enabled),
      mode: config.mode ?? 'notify_only',
      channel: config.channel ?? 'auto',
      branch: config.branch ?? 'main',
      checkInterval: String(config.checkInterval ?? 30),
      maxBackups: String(config.maxBackups ?? 3),
      webhookSecret: config.webhookSecret ?? '',
      requireDigest: Boolean(config.requireDigest),
      requireSignedTag: Boolean(config.requireSignedTag),
    });
  }, [config]);

  const {
    data: status,
    isLoading: statusLoading,
    error: statusError,
  } = useQuery<UpdaterStatusResponse>({
    queryKey: ['admin-updater-status'],
    queryFn: async () => {
      const res = await apiClient.GET('/api/admin/updater/status');
      const data = unwrapApiResponse(res, 'Failed to load updater status');
      return data as unknown as UpdaterStatusResponse;
    },
    refetchInterval: pipelineOpen ? false : 30000,
    retry: 2,
  });

  const {
    data: backupsData,
    isLoading: backupsLoading,
  } = useQuery<BackupsResponse>({
    queryKey: ['admin-updater-backups'],
    queryFn: async () => {
      const res = await apiClient.GET('/api/admin/updater/backups');
      const data = unwrapApiResponse(res, 'Failed to load backups');
      return data as unknown as BackupsResponse;
    },
  });

  const {
    data: historyData,
    isLoading: historyLoading,
  } = useQuery<HistoryResponse>({
    queryKey: ['admin-updater-history'],
    queryFn: async () => {
      const res = await apiClient.GET('/api/admin/updater/history');
      const data = unwrapApiResponse(res, 'Failed to load update history');
      return data as unknown as HistoryResponse;
    },
  });

  const backups = backupsData?.backups ?? [];
  const history = historyData?.history ?? [];

  // Auto-open live pipeline panel if backend reports an active update on load
  useEffect(() => {
    if (status?.updating && !pipelineOpen) {
      if (status.activeRun) {
        setLiveRun(status.activeRun);
        if (status.activeRun.steps.length > 0) {
          setLiveSteps(status.activeRun.steps);
        }
        if (status.activeRun.logs.length > 0) {
          setLiveLogs(status.activeRun.logs);
        }
      }
      setPipelineOpen(true);
    }
  }, [status?.updating, status?.activeRun, pipelineOpen]);

  // Auto-scroll live logs
  useEffect(() => {
    if (!logsCollapsed && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [liveLogs, logsCollapsed]);

  // -------------------------------------------------------------------------
  // SSE Stream + Graceful Restart Polling
  // -------------------------------------------------------------------------

  const clearRestartPoll = useCallback(() => {
    if (restartPollRef.current !== null) {
      window.clearInterval(restartPollRef.current);
      restartPollRef.current = null;
    }
  }, []);

  const closeEventSource = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }, []);

  const startRestartPolling = useCallback(() => {
    clearRestartPoll();
    setSseState('restarting');

    restartPollRef.current = window.setInterval(async () => {
      try {
        const res = await apiClient.GET('/api/admin/updater/status');
        const nextStatus = unwrapApiResponse(res) as unknown as UpdaterStatusResponse | undefined;
        if (!nextStatus) return;

        if (!nextStatus.updating) {
          clearRestartPoll();
          setSseState('idle');
          setLiveSteps((prev) =>
            prev.map((step) =>
              step.name === 'reload' && step.status === 'running'
                ? { ...step, status: 'success', finishedAt: new Date().toISOString() }
                : step,
            ),
          );
          setLiveRun((prev) =>
            prev
              ? { ...prev, status: 'success', finishedAt: new Date().toISOString() }
              : prev,
          );
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-updater-backups'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-updater-history'] }),
          ]);
          toast({
            title: 'Server back online',
            description: `System is now running v${nextStatus.currentVersion}.`,
            variant: 'success',
          });
        }
      } catch {
        // Server is still restarting; keep polling
      }
    }, 2500);
  }, [clearRestartPoll, queryClient, toast]);

  useEffect(() => {
    if (!pipelineOpen) {
      closeEventSource();
      clearRestartPoll();
      setSseState('idle');
      return;
    }

    clearRestartPoll();
    closeEventSource();
    setSseState('connecting');

    const es = new EventSource('/api/admin/updater/stream', { withCredentials: true });
    eventSourceRef.current = es;

    es.onopen = () => {
      setSseState('connected');
    };

    es.addEventListener('status', (event: Event) => {
      const msg = event as MessageEvent<string>;
      const payload = parseJsonSafe<SseStatusPayload>(msg.data);
      if (!payload) return;
      if (payload.activeRun) {
        setLiveRun(payload.activeRun);
        if (payload.activeRun.steps.length > 0) {
          setLiveSteps(payload.activeRun.steps);
        }
        if (payload.activeRun.logs.length > 0) {
          setLiveLogs(payload.activeRun.logs);
        }
      }
    });

    es.addEventListener('step', (event: Event) => {
      const msg = event as MessageEvent<string>;
      const payload = parseJsonSafe<SseStepPayload>(msg.data);
      if (!payload) return;
      setLiveSteps((prev) =>
        prev.map((s) =>
          s.name === payload.step
            ? {
                name: payload.step,
                status: payload.status,
                startedAt: payload.startedAt,
                finishedAt: payload.finishedAt,
                durationMs: payload.durationMs,
                error: payload.error,
              }
            : s,
        ),
      );
    });

    es.addEventListener('log', (event: Event) => {
      const msg = event as MessageEvent<string>;
      const payload = parseJsonSafe<SseLogPayload>(msg.data);
      if (!payload) return;
      setLiveLogs((prev) => {
        const next = [
          ...prev,
          {
            timestamp: payload.timestamp,
            level: payload.level,
            step: payload.step,
            message: payload.message,
          },
        ];
        return next.length > 400 ? next.slice(next.length - 400) : next;
      });
    });

    es.addEventListener('done', (event: Event) => {
      const msg = event as MessageEvent<string>;
      const payload = parseJsonSafe<SseDonePayload>(msg.data);
      if (payload?.run) {
        setLiveRun(payload.run);
        if (payload.run.steps.length > 0) {
          setLiveSteps(payload.run.steps);
        }
      }
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-updater-backups'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-updater-history'] }),
      ]);
      toast({
        title: 'Pipeline completed',
        description:
          payload?.run.type === 'rollback'
            ? 'Rollback completed successfully.'
            : 'Update applied successfully.',
        variant: 'success',
      });
    });

    es.addEventListener('error', (event: Event) => {
      const msg = event as MessageEvent<string>;
      if (typeof msg.data === 'string' && msg.data.trim() !== '') {
        const payload = parseJsonSafe<SseErrorPayload>(msg.data);
        if (payload) {
          if (payload.run) {
            setLiveRun(payload.run);
            if (payload.run.steps.length > 0) {
              setLiveSteps(payload.run.steps);
            }
          }
          void Promise.all([
            queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-updater-backups'] }),
            queryClient.invalidateQueries({ queryKey: ['admin-updater-history'] }),
          ]);
          toast({
            title: 'Update failed',
            description: payload.error || 'The update pipeline encountered an error.',
            variant: 'destructive',
          });
        }
      }
    });

    es.onerror = () => {
      const reloadStep = liveStepsRef.current.find((s) => s.name === 'reload');
      const isReloading =
        reloadStep?.status === 'running' ||
        reloadStep?.status === 'success' ||
        liveRunRef.current?.status === 'running';

      closeEventSource();
      if (isReloading) {
        startRestartPolling();
      } else {
        setSseState('error');
      }
    };

    return () => {
      closeEventSource();
      clearRestartPoll();
    };
  }, [pipelineOpen, sseRetryNonce, closeEventSource, clearRestartPoll, startRestartPolling, queryClient, toast]);

  // -------------------------------------------------------------------------
  // Mutations
  // -------------------------------------------------------------------------

  const checkMutation = useMutation<CheckResult>({
    mutationFn: async () => {
      const res = await apiClient.POST('/api/admin/updater/check');
      const data = unwrapApiResponse(res, 'Failed to check for updates');
      return data as unknown as CheckResult;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] });
      toast({
        title: result.upToDate ? 'System is up to date' : 'Update available',
        description: result.upToDate
          ? `Running latest version v${result.currentVersion}.`
          : `New version ${result.latestVersion} is available.`,
        variant: result.upToDate ? 'success' : 'default',
      });
    },
    onError: (error) => {
      toast({
        title: 'Check failed',
        description: getErrorMessage(error, 'Failed to check for updates'),
        variant: 'destructive',
      });
    },
  });

  const applyMutation = useMutation<ApplyResponse>({
    mutationFn: async () => {
      const res = await apiClient.POST('/api/admin/updater/apply');
      const data = unwrapApiResponse(res, 'Failed to start update');
      return data as unknown as ApplyResponse;
    },
    onSuccess: () => {
      setLiveSteps(DEFAULT_STEPS);
      setLiveLogs([]);
      setLiveRun(null);
      setLogsCollapsed(false);
      setPipelineOpen(true);
      setSseRetryNonce((n) => n + 1);
      void queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] });
      toast({
        title: 'Update started',
        description: 'Connected to live update pipeline.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to start update',
        description: getErrorMessage(error, 'Could not start update pipeline'),
        variant: 'destructive',
      });
    },
  });

  const rollbackMutation = useMutation<ApplyResponse, Error, string>({
    mutationFn: async (backupId) => {
      const res = await apiClient.POST('/api/admin/updater/backups/{id}/rollback', {
        params: { path: { id: backupId } },
      });
      const data = unwrapApiResponse(res, 'Failed to start rollback');
      return data as unknown as ApplyResponse;
    },
    onSuccess: (_, backupId) => {
      setLiveSteps(DEFAULT_STEPS);
      setLiveLogs([]);
      setLiveRun(null);
      setLogsCollapsed(false);
      setPipelineOpen(true);
      setSseRetryNonce((n) => n + 1);
      void queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] });
      toast({
        title: 'Rollback started',
        description: `Restoring backup ${backupId}...`,
      });
    },
    onError: (error) => {
      toast({
        title: 'Rollback failed',
        description: getErrorMessage(error, 'Failed to start rollback'),
        variant: 'destructive',
      });
    },
  });

  const deleteBackupMutation = useMutation<void, Error, string>({
    mutationFn: async (backupId) => {
      const res = await apiClient.DELETE('/api/admin/updater/backups/{id}', {
        params: { path: { id: backupId } },
      });
      unwrapApiResponse(res, 'Failed to delete backup');
    },
    onSuccess: (_, backupId) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-updater-backups'] });
      toast({
        title: 'Backup deleted',
        description: `Removed backup ${backupId}.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Delete failed',
        description: getErrorMessage(error, 'Failed to delete backup'),
        variant: 'destructive',
      });
    },
  });

  const saveConfigMutation = useMutation<void, Error, ConfigFormState>({
    mutationFn: async (draft) => {
      const parsedInterval = Math.max(5, Number.parseInt(draft.checkInterval, 10) || 30);
      const parsedBackups = Math.max(1, Number.parseInt(draft.maxBackups, 10) || 3);

      const res = await apiClient.POST('/api/admin/updater/config', {
        body: {
          enabled: draft.enabled,
          mode: draft.mode,
          channel: draft.channel,
          branch: draft.branch.trim() || 'main',
          checkInterval: parsedInterval,
          maxBackups: parsedBackups,
          webhookSecret: draft.webhookSecret,
          requireDigest: draft.requireDigest,
          requireSignedTag: draft.requireSignedTag,
        },
      });
      unwrapApiResponse(res, 'Failed to save configuration');
    },
    onSuccess: () => {
      setFreshSecret(null);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-updater-config'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-updater-status'] }),
      ]);
      toast({
        title: 'Configuration saved',
        description: 'Updater settings have been updated.',
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Save failed',
        description: getErrorMessage(error, 'Failed to save configuration'),
        variant: 'destructive',
      });
    },
  });

  const regenerateWebhookMutation = useMutation<RegenerateWebhookResponse>({
    mutationFn: async () => {
      const res = await apiClient.POST('/api/admin/updater/webhook/regenerate');
      const data = unwrapApiResponse(res, 'Failed to regenerate webhook secret');
      return data as unknown as RegenerateWebhookResponse;
    },
    onSuccess: (result) => {
      setFreshSecret(result.webhookSecret);
      setShowSecret(true);
      setFormData((prev) => ({ ...prev, webhookSecret: result.webhookSecret }));
      void queryClient.invalidateQueries({ queryKey: ['admin-updater-config'] });
      toast({
        title: 'Webhook secret regenerated',
        description: 'Copy the new secret now — it will be masked after you leave this page.',
        variant: 'success',
      });
    },
    onError: (error) => {
      toast({
        title: 'Regeneration failed',
        description: getErrorMessage(error, 'Failed to regenerate webhook secret'),
        variant: 'destructive',
      });
    },
  });

  // -------------------------------------------------------------------------
  // Derived values
  // -------------------------------------------------------------------------

  const webhookUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/api/webhooks/github';
    return `${window.location.origin}/api/webhooks/github`;
  }, []);

  const isUpdating = Boolean(status?.updating || liveRun?.status === 'running' || sseState === 'restarting');
  const updateAvailable = Boolean(status?.updateAvailable && !status?.upToDate);
  const lowDiskSpace =
    status?.diskFreeBytes !== null &&
    status?.diskFreeBytes !== undefined &&
    status.diskFreeBytes < 1024 * 1024 * 1024;

  // -------------------------------------------------------------------------
  // Loading / Error Gates
  // -------------------------------------------------------------------------

  if (configLoading && statusLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="h-8 w-8 animate-spin text-th-muted" />
        </div>
      </div>
    );
  }

  if (configError && statusError) {
    return (
      <div className="p-6">
        <Alert variant="destructive" className="bg-red-500/10 border-red-500/40">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Failed to load system updater data. Verify your admin permissions and try refreshing.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Page Title */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">System Updater</h1>
          <p className="text-sm text-th-muted mt-0.5">
            Manage hybrid Git &amp; Release updates, live pipelines, backups, and webhook security
          </p>
        </div>
        <div className="flex items-center gap-2 mt-2 sm:mt-0">
          <Button
            variant="outline"
            size="sm"
            className="border-th-line bg-th-card hover:bg-th-panel text-foreground"
            onClick={() => {
              setPipelineOpen((open) => !open);
            }}
          >
            <Radio className={`h-4 w-4 mr-2 ${pipelineOpen ? 'text-emerald-400 animate-pulse' : 'text-th-muted'}`} />
            {pipelineOpen ? 'Hide Live Pipeline' : 'Watch Live Pipeline'}
          </Button>
        </div>
      </div>

      {/* Status Hero Banner */}
      <Card className="bg-th-card border-th-line overflow-hidden">
        <CardContent className="p-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    status?.mode === 'git'
                      ? 'border-purple-500/40 bg-purple-500/10 text-purple-300'
                      : 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                  }
                >
                  {status?.mode === 'git' ? (
                    <GitBranch className="h-3.5 w-3.5 mr-1.5" />
                  ) : (
                    <Package className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {status?.mode === 'git' ? 'Git Mode' : 'Release Mode'}
                </Badge>

                {isUpdating ? (
                  <Badge
                    variant="outline"
                    className="border-blue-500/40 bg-blue-500/10 text-blue-400 animate-pulse"
                  >
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Updating
                  </Badge>
                ) : updateAvailable ? (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-amber-400"
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    Update Available
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                    Up to Date
                  </Badge>
                )}

                {status?.currentBranch && (
                  <Badge variant="outline" className="border-th-line bg-th-panel text-th-muted font-mono text-xs">
                    {status.currentBranch}
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight text-foreground">
                    v{status?.currentVersion || 'Unknown'}
                  </span>
                  {status?.currentCommit && (
                    <span className="font-mono text-sm text-th-muted bg-th-panel border border-th-line px-2 py-0.5 rounded">
                      {shortSha(status.currentCommit)}
                    </span>
                  )}
                </div>

                {updateAvailable && status?.latestVersion && (
                  <div className="flex items-center gap-2 text-sm text-amber-400">
                    <span>→</span>
                    <span className="font-semibold">v{status.latestVersion}</span>
                    {status.latestCommit && (
                      <span className="font-mono text-xs bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded">
                        {shortSha(status.latestCommit)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <p className="text-xs text-th-muted flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Last checked: {formatDateTime(status?.lastCheckedAt)}
                {status?.error && (
                  <span className="ml-2 text-red-400">• {status.error}</span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                className="border-th-line bg-th-panel hover:bg-th-panel-2 text-foreground"
                disabled={checkMutation.isPending || isUpdating}
                onClick={() => checkMutation.mutate()}
              >
                <RefreshCw
                  className={`h-4 w-4 mr-2 ${checkMutation.isPending ? 'animate-spin' : ''}`}
                />
                {checkMutation.isPending ? 'Checking...' : 'Check for Updates'}
              </Button>

              <ConfirmDialog
                trigger={
                  <Button
                    variant={updateAvailable ? 'default' : 'outline'}
                    disabled={
                      applyMutation.isPending ||
                      isUpdating ||
                      (status !== undefined && status.gitClean === null && status.mode === 'git')
                    }
                    className={
                      updateAvailable
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'border-th-line bg-th-panel hover:bg-th-panel-2 text-th-muted hover:text-foreground'
                    }
                  >
                    {applyMutation.isPending || isUpdating ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        {isUpdating ? 'Updating...' : 'Starting...'}
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4 mr-2" />
                        {updateAvailable ? 'Install Update' : 'Reinstall / Sync'}
                      </>
                    )}
                  </Button>
                }
                title="Install System Update"
                description={
                  updateAvailable
                    ? `This will back up the current installation and update from v${status?.currentVersion} to v${status?.latestVersion}. The server will reload briefly during the final step.`
                    : 'No newer version was detected, but you can still run the update pipeline to rebuild and sync. The server will reload briefly.'
                }
                confirmText="Install Update"
                cancelText="Cancel"
                onConfirm={() => applyMutation.mutate()}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live SSE Pipeline Panel */}
      {pipelineOpen && (
        <Card className="bg-th-card border-th-line">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base text-foreground">
                  <Terminal className="h-4 w-4 text-blue-400" />
                  Live Update Pipeline
                  {liveRun && (
                    <span className="font-mono text-xs text-th-muted font-normal">
                      ({liveRun.type === 'rollback' ? 'Rollback' : 'Update'} #{liveRun.id.slice(0, 8)})
                    </span>
                  )}
                </CardTitle>
                <CardDescription className="text-th-muted">
                  Real-time execution progress streamed over Server-Sent Events
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                {sseState === 'connected' && (
                  <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                    <span className="mr-1.5 h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Connected
                  </Badge>
                )}
                {sseState === 'connecting' && (
                  <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-400">
                    <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                    Connecting
                  </Badge>
                )}
                {sseState === 'restarting' && (
                  <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-400">
                    <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                    Server Restarting...
                  </Badge>
                )}
                {sseState === 'error' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                    onClick={() => setSseRetryNonce((n) => n + 1)}
                  >
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    Reconnect
                  </Button>
                )}
                {liveRun && <RunStatusBadge status={liveRun.status} />}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {sseState === 'restarting' && (
              <Alert className="bg-amber-500/10 border-amber-500/30 text-amber-300">
                <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
                <AlertDescription>
                  The server is reloading to apply the new build. Polling automatically until it comes back online...
                </AlertDescription>
              </Alert>
            )}

            {liveRun?.error && (
              <Alert variant="destructive" className="bg-red-500/10 border-red-500/40">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{liveRun.error}</AlertDescription>
              </Alert>
            )}

            {/* 6-Step Visual Stepper */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {PIPELINE_STEPS.map((meta, idx) => {
                const record = liveSteps.find((s) => s.name === meta.key) ?? {
                  name: meta.key,
                  status: 'pending' as PipelineStepStatus,
                  startedAt: null,
                  finishedAt: null,
                  durationMs: null,
                  error: null,
                };

                const borderClass =
                  record.status === 'running'
                    ? 'border-blue-500/50 bg-blue-500/10'
                    : record.status === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : record.status === 'failed'
                        ? 'border-red-500/50 bg-red-500/10'
                        : 'border-th-line bg-th-panel';

                return (
                  <div
                    key={meta.key}
                    className={`rounded-lg border p-3 transition-colors ${borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-mono text-th-muted">0{idx + 1}</span>
                      <StepStatusIcon status={record.status} />
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">{meta.label}</p>
                    <p className="text-xs text-th-muted mt-0.5 truncate">
                      {record.error
                        ? record.error
                        : record.durationMs !== null
                          ? formatDuration(record.durationMs)
                          : record.status === 'running'
                            ? 'In progress...'
                            : record.status === 'skipped'
                              ? 'Skipped'
                              : 'Waiting'}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Collapsible Monospace Log Terminal */}
            <div className="rounded-lg border border-th-line bg-th-deep overflow-hidden">
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-th-line bg-th-panel">
                <button
                  type="button"
                  onClick={() => setLogsCollapsed((c) => !c)}
                  className="flex items-center gap-2 text-xs font-medium text-foreground hover:text-foreground/80"
                >
                  {logsCollapsed ? (
                    <ChevronDown className="h-4 w-4 text-th-muted" />
                  ) : (
                    <ChevronUp className="h-4 w-4 text-th-muted" />
                  )}
                  <Terminal className="h-3.5 w-3.5 text-th-muted" />
                  <span>Pipeline Logs ({liveLogs.length})</span>
                </button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-th-muted hover:text-foreground"
                    disabled={liveLogs.length === 0}
                    onClick={() =>
                      void copyToClipboard(formatLogsForClipboard(liveLogs), 'live-logs', 'Pipeline logs')
                    }
                  >
                    {copiedKey === 'live-logs' ? (
                      <Check className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 mr-1" />
                    )}
                    Copy
                  </Button>
                </div>
              </div>

              {!logsCollapsed && (
                <div className="h-64 overflow-y-auto p-3 font-mono text-xs space-y-1">
                  {liveLogs.length === 0 ? (
                    <p className="text-th-muted italic">
                      Waiting for pipeline output... Trigger an update or rollback to stream live logs.
                    </p>
                  ) : (
                    liveLogs.map((entry, idx) => {
                      const levelClass =
                        entry.level === 'error'
                          ? 'text-red-400'
                          : entry.level === 'warn'
                            ? 'text-amber-400'
                            : 'text-foreground/85';
                      return (
                        <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-th-muted shrink-0 select-none">
                            {formatTimeOnly(entry.timestamp)}
                          </span>
                          <span className="text-sky-400/90 shrink-0 select-none">[{entry.step}]</span>
                          <span className={`${levelClass} break-all whitespace-pre-wrap`}>
                            {entry.message}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={logsEndRef} />
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main 3 Tabs */}
      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="bg-th-card border border-th-line p-1">
          <TabsTrigger value="overview" className="data-[state=active]:bg-th-panel data-[state=active]:text-foreground">
            <FileText className="h-4 w-4 mr-2" />
            Overview &amp; Changelog
          </TabsTrigger>
          <TabsTrigger value="backups" className="data-[state=active]:bg-th-panel data-[state=active]:text-foreground">
            <History className="h-4 w-4 mr-2" />
            Backups &amp; History
          </TabsTrigger>
          <TabsTrigger value="settings" className="data-[state=active]:bg-th-panel data-[state=active]:text-foreground">
            <Settings className="h-4 w-4 mr-2" />
            Settings &amp; Security
          </TabsTrigger>
        </TabsList>

        {/* ================================================================= */}
        {/* TAB 1: Overview & Changelog                                       */}
        {/* ================================================================= */}
        <TabsContent value="overview" className="space-y-6">
          {/* Environment Pre-Checks Grid */}
          <Card className="bg-th-card border-th-line">
            <CardHeader>
              <CardTitle className="text-base text-foreground">Environment Pre-Checks</CardTitle>
              <CardDescription className="text-th-muted">
                Host readiness diagnostics verified before applying updates
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {/* Mode */}
                <div className="rounded-lg border border-th-line bg-th-panel p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-th-muted">
                    <span className="text-xs font-medium uppercase tracking-wider">Mode</span>
                    {status?.mode === 'git' ? (
                      <GitBranch className="h-4 w-4 text-purple-400" />
                    ) : (
                      <Package className="h-4 w-4 text-sky-400" />
                    )}
                  </div>
                  <p className="text-base font-semibold text-foreground capitalize">
                    {status?.mode || 'Unknown'}
                  </p>
                  <p className="text-xs text-th-muted">
                    Channel: <span className="font-mono">{status?.channel || 'auto'}</span>
                  </p>
                </div>

                {/* Git Working Tree */}
                <div className="rounded-lg border border-th-line bg-th-panel p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-th-muted">
                    <span className="text-xs font-medium uppercase tracking-wider">Git Tree</span>
                    {status?.gitClean === true ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : status?.gitClean === false ? (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    ) : (
                      <MinusCircle className="h-4 w-4 text-th-muted" />
                    )}
                  </div>
                  <p className="text-base font-semibold text-foreground">
                    {status?.gitClean === true
                      ? 'Clean'
                      : status?.gitClean === false
                        ? 'Dirty'
                        : 'N/A'}
                  </p>
                  <p className="text-xs text-th-muted">
                    {status?.gitClean === false
                      ? 'Local uncommitted changes'
                      : status?.gitClean === true
                        ? 'Ready for fast-forward'
                        : 'Not a git deployment'}
                  </p>
                </div>

                {/* Disk Space Free */}
                <div className="rounded-lg border border-th-line bg-th-panel p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-th-muted">
                    <span className="text-xs font-medium uppercase tracking-wider">Disk Free</span>
                    <HardDrive
                      className={`h-4 w-4 ${lowDiskSpace ? 'text-amber-400' : 'text-emerald-400'}`}
                    />
                  </div>
                  <p className={`text-base font-semibold ${lowDiskSpace ? 'text-amber-400' : 'text-foreground'}`}>
                    {formatBytes(status?.diskFreeBytes)}
                  </p>
                  <p className="text-xs text-th-muted">
                    {lowDiskSpace ? 'Low space (< 1 GB)' : 'Sufficient for backup & build'}
                  </p>
                </div>

                {/* pnpm Status */}
                <div className="rounded-lg border border-th-line bg-th-panel p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-th-muted">
                    <span className="text-xs font-medium uppercase tracking-wider">pnpm</span>
                    {status?.pnpmAvailable ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-400" />
                    )}
                  </div>
                  <p className="text-base font-semibold text-foreground">
                    {status?.pnpmAvailable ? 'Available' : 'Missing'}
                  </p>
                  <p className="text-xs text-th-muted">
                    {status?.pnpmAvailable ? 'Package manager ready' : 'Fallback to npm'}
                  </p>
                </div>

                {/* Process Runner */}
                <div className="rounded-lg border border-th-line bg-th-panel p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-th-muted">
                    <span className="text-xs font-medium uppercase tracking-wider">Runner</span>
                    <Cpu className="h-4 w-4 text-blue-400" />
                  </div>
                  <p className="text-base font-semibold text-foreground uppercase">
                    {status?.runner || 'native'}
                  </p>
                  <p className="text-xs text-th-muted">
                    {status?.runner === 'pm2'
                      ? 'Managed PM2 reload'
                      : status?.runner === 'docker'
                        ? 'Container restart'
                        : 'Direct process exit'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Changelog / Pending Commits */}
          <Card className="bg-th-card border-th-line">
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base text-foreground">
                    {status?.pendingCommits && status.pendingCommits.length > 0
                      ? `Pending Commits (${status.pendingCommits.length})`
                      : 'Release Notes & Changelog'}
                  </CardTitle>
                  <CardDescription className="text-th-muted">
                    {updateAvailable
                      ? `Changes between v${status?.currentVersion} and v${status?.latestVersion}`
                      : 'Details for the latest available release'}
                  </CardDescription>
                </div>
                {status?.releaseUrl && (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="border-th-line bg-th-panel hover:bg-th-panel-2 text-foreground"
                  >
                    <a href={status.releaseUrl} target="_blank" rel="noreferrer">
                      View on GitHub
                      <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </a>
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {status?.pendingCommits && status.pendingCommits.length > 0 ? (
                <div className="divide-y divide-th-line rounded-lg border border-th-line bg-th-panel overflow-hidden">
                  {status.pendingCommits.map((commit) => (
                    <div
                      key={commit.sha}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 hover:bg-th-panel-2 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <GitCommit className="h-4 w-4 text-purple-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground break-words">
                            {commit.message}
                          </p>
                          <p className="text-xs text-th-muted mt-0.5">
                            {commit.author} • {formatDateTime(commit.date)}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="font-mono text-xs border-th-line bg-th-card text-th-muted shrink-0 self-start sm:self-center"
                      >
                        {shortSha(commit.sha)}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : status?.releaseNotes && status.releaseNotes.trim() !== '' ? (
                <div className="rounded-lg border border-th-line bg-th-panel p-5">
                  <ReleaseNotesView notes={status.releaseNotes} />
                </div>
              ) : (
                <div className="rounded-lg border border-th-line bg-th-panel p-8 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto opacity-80" />
                  <p className="text-sm font-medium text-foreground">
                    {updateAvailable ? 'No changelog provided for this release' : 'Everything is up to date'}
                  </p>
                  <p className="text-xs text-th-muted">
                    Click &ldquo;Check for Updates&rdquo; to query the remote repository for new commits or releases.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 2: Backups & History                                          */}
        {/* ================================================================= */}
        <TabsContent value="backups" className="space-y-6">
          {/* Backups List */}
          <Card className="bg-th-card border-th-line">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-foreground flex items-center gap-2">
                    <Database className="h-4 w-4 text-purple-400" />
                    System Backups ({backups.length})
                  </CardTitle>
                  <CardDescription className="text-th-muted">
                    Automatic snapshots created before each update (retaining last {config?.maxBackups ?? 3})
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {backupsLoading ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-th-muted" />
                </div>
              ) : backups.length === 0 ? (
                <div className="rounded-lg border border-th-line bg-th-panel p-8 text-center space-y-1.5">
                  <Database className="h-7 w-7 text-th-muted mx-auto opacity-60" />
                  <p className="text-sm font-medium text-foreground">No backups yet</p>
                  <p className="text-xs text-th-muted">
                    A backup snapshot is automatically created whenever an update runs.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-th-line overflow-hidden">
                  <Table>
                    <TableHeader className="bg-th-panel">
                      <TableRow className="border-th-line hover:bg-transparent">
                        <TableHead className="text-th-muted">Backup ID</TableHead>
                        <TableHead className="text-th-muted">Version / Commit</TableHead>
                        <TableHead className="text-th-muted">Contents</TableHead>
                        <TableHead className="text-th-muted">Size</TableHead>
                        <TableHead className="text-th-muted">Created</TableHead>
                        <TableHead className="text-right text-th-muted">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {backups.map((backup) => (
                        <TableRow key={backup.id} className="border-th-line hover:bg-th-panel/60">
                          <TableCell className="font-mono text-xs text-foreground">
                            {backup.id}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-foreground">
                                {backup.version ? `v${backup.version}` : 'Unknown'}
                              </span>
                              {backup.commit && (
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[11px] border-th-line bg-th-panel text-th-muted"
                                >
                                  {shortSha(backup.commit)}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              {backup.hasServer && (
                                <Badge variant="outline" className="text-[11px] border-th-line bg-th-panel text-foreground/80">
                                  Server
                                </Badge>
                              )}
                              {backup.hasFrontend && (
                                <Badge variant="outline" className="text-[11px] border-th-line bg-th-panel text-foreground/80">
                                  Frontend
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-th-muted">
                            {formatBytes(backup.sizeBytes)}
                          </TableCell>
                          <TableCell className="text-xs text-th-muted">
                            {formatDateTime(backup.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <ConfirmDialog
                                trigger={
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="border-th-line bg-th-panel hover:bg-th-panel-2 text-foreground"
                                    disabled={rollbackMutation.isPending || isUpdating}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                                    Rollback
                                  </Button>
                                }
                                title="Confirm System Rollback"
                                description={`This will restore snapshot ${backup.id}${backup.version ? ` (v${backup.version})` : ''} and reload the server. Are you sure you want to proceed?`}
                                confirmText="Rollback Now"
                                cancelText="Cancel"
                                variant="destructive"
                                onConfirm={() => rollbackMutation.mutate(backup.id)}
                              />

                              <ConfirmDialog
                                trigger={
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                    disabled={deleteBackupMutation.isPending || isUpdating}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                }
                                title="Delete Backup"
                                description={`Permanently delete backup ${backup.id} (${formatBytes(backup.sizeBytes)})? You will no longer be able to roll back to this snapshot.`}
                                confirmText="Delete Backup"
                                cancelText="Cancel"
                                variant="destructive"
                                onConfirm={() => deleteBackupMutation.mutate(backup.id)}
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Persistent Update History Table */}
          <Card className="bg-th-card border-th-line">
            <CardHeader>
              <CardTitle className="text-base text-foreground flex items-center gap-2">
                <History className="h-4 w-4 text-sky-400" />
                Update History ({history.length})
              </CardTitle>
              <CardDescription className="text-th-muted">
                Persistent log of the last 30 update and rollback runs
              </CardDescription>
            </CardHeader>
            <CardContent>
              {historyLoading ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-th-muted" />
                </div>
              ) : history.length === 0 ? (
                <div className="rounded-lg border border-th-line bg-th-panel p-8 text-center space-y-1.5">
                  <History className="h-7 w-7 text-th-muted mx-auto opacity-60" />
                  <p className="text-sm font-medium text-foreground">No update runs recorded</p>
                  <p className="text-xs text-th-muted">
                    Completed updates and rollbacks will appear here with their full step logs.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-th-line overflow-hidden">
                  <Table>
                    <TableHeader className="bg-th-panel">
                      <TableRow className="border-th-line hover:bg-transparent">
                        <TableHead className="text-th-muted">Type</TableHead>
                        <TableHead className="text-th-muted">Status</TableHead>
                        <TableHead className="text-th-muted">Version Transition</TableHead>
                        <TableHead className="text-th-muted">Duration</TableHead>
                        <TableHead className="text-th-muted">Started</TableHead>
                        <TableHead className="text-right text-th-muted">Logs</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {history.map((run) => (
                        <TableRow key={run.id} className="border-th-line hover:bg-th-panel/60">
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                run.type === 'rollback'
                                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-400 capitalize'
                                  : 'border-sky-500/40 bg-sky-500/10 text-sky-400 capitalize'
                              }
                            >
                              {run.type}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <RunStatusBadge status={run.status} />
                          </TableCell>
                          <TableCell className="font-mono text-xs text-foreground">
                            {run.fromVersion} <span className="text-th-muted">→</span> {run.toVersion}
                          </TableCell>
                          <TableCell className="text-xs text-th-muted">
                            {formatDuration(run.durationMs)}
                          </TableCell>
                          <TableCell className="text-xs text-th-muted">
                            {formatDateTime(run.startedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-th-line bg-th-panel hover:bg-th-panel-2 text-foreground"
                              onClick={() => setSelectedHistoryRun(run)}
                            >
                              <Terminal className="h-3.5 w-3.5 mr-1.5" />
                              View Logs
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================= */}
        {/* TAB 3: Settings & Security                                        */}
        {/* ================================================================= */}
        <TabsContent value="settings" className="space-y-6">
          <Card className="bg-th-card border-th-line">
            <CardHeader>
              <CardTitle className="text-base text-foreground">Updater Configuration</CardTitle>
              <CardDescription className="text-th-muted">
                Configure automatic checks, update channel, retention policy, and verification security
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Automatic Checks Toggle */}
              <div className="flex items-center justify-between p-4 rounded-lg bg-th-panel border border-th-line">
                <div className="space-y-0.5 pr-4">
                  <Label className="text-sm font-medium text-foreground">Scheduled Update Checks</Label>
                  <p className="text-xs text-th-muted">
                    Periodically poll GitHub for new releases or commits in the background
                  </p>
                </div>
                <Switch
                  checked={formData.enabled}
                  onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, enabled: checked }))}
                />
              </div>

              {/* Mode, Channel, Branch */}
              <div className="grid gap-5 md:grid-cols-3">
                <div className="space-y-2">
                  <Label className="text-foreground">Update Mode</Label>
                  <Select
                    value={formData.mode}
                    onValueChange={(value) =>
                      setFormData((prev) => ({ ...prev, mode: value as UpdaterMode }))
                    }
                  >
                    <SelectTrigger className="bg-th-panel border-th-line text-foreground">
                      <SelectValue placeholder="Select mode" />
                    </SelectTrigger>
                    <SelectContent className="bg-th-card border-th-line">
                      <SelectItem value="notify_only">Notify Only (Manual Install)</SelectItem>
                      <SelectItem value="auto_apply">Auto-Apply Updates</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-th-muted">
                    Notify Only checks and alerts admins; Auto-Apply installs automatically
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-foreground">Update Channel</Label>
                  <Select
                    value={formData.channel}
                    onValueChange={(value) =>
                      setFormData((prev) => ({ ...prev, channel: value as UpdaterChannel }))
                    }
                  >
                    <SelectTrigger className="bg-th-panel border-th-line text-foreground">
                      <SelectValue placeholder="Select channel" />
                    </SelectTrigger>
                    <SelectContent className="bg-th-card border-th-line">
                      <SelectItem value="auto">Auto-detect</SelectItem>
                      <SelectItem value="git">
                        Git Repository
                        {status !== undefined && status.gitClean === null
                          ? ' (No .git detected)'
                          : ''}
                      </SelectItem>
                      <SelectItem value="release">GitHub Releases</SelectItem>
                    </SelectContent>
                  </Select>
                  {status !== undefined && status.gitClean === null && formData.channel === 'git' ? (
                    <p className="text-xs text-amber-400">
                      No .git repository detected in this runtime ({status.runner}). Switch to
                      Auto-detect or GitHub Releases.
                    </p>
                  ) : (
                    <p className="text-xs text-th-muted">
                      Auto-detect uses Git if a .git directory exists, otherwise Releases
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-foreground">Git Branch</Label>
                  <Input
                    value={formData.branch}
                    onChange={(e) => setFormData((prev) => ({ ...prev, branch: e.target.value }))}
                    placeholder="main"
                    className="bg-th-panel border-th-line text-foreground font-mono text-sm"
                  />
                  <p className="text-xs text-th-muted">
                    Branch tracked when running in Git mode
                  </p>
                </div>
              </div>

              {/* Interval & Max Backups */}
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-foreground">Check Interval (Minutes)</Label>
                  <Input
                    type="number"
                    min={5}
                    value={formData.checkInterval}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, checkInterval: e.target.value }))
                    }
                    className="bg-th-panel border-th-line text-foreground"
                  />
                  <p className="text-xs text-th-muted">
                    Minimum 5 minutes between background update checks
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-foreground">Max Backups Retained</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.maxBackups}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, maxBackups: e.target.value }))
                    }
                    className="bg-th-panel border-th-line text-foreground"
                  />
                  <p className="text-xs text-th-muted">
                    Older snapshots beyond this count are pruned automatically
                  </p>
                </div>
              </div>

              {/* GitHub Webhook Section */}
              <div className="rounded-lg border border-th-line bg-th-panel p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-sky-400" />
                  <h3 className="text-sm font-semibold text-foreground">GitHub Webhook</h3>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-th-muted">Webhook Endpoint URL</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={webhookUrl}
                      className="bg-th-deep border-th-line font-mono text-xs text-foreground"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-th-line bg-th-card hover:bg-th-panel-2 shrink-0"
                      onClick={() => void copyToClipboard(webhookUrl, 'webhook-url', 'Webhook URL')}
                    >
                      {copiedKey === 'webhook-url' ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-th-muted">Webhook Secret (HMAC-SHA256)</Label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showSecret ? 'text' : 'password'}
                        value={formData.webhookSecret}
                        onChange={(e) => {
                          setFreshSecret(null);
                          setFormData((prev) => ({ ...prev, webhookSecret: e.target.value }));
                        }}
                        placeholder="No secret configured"
                        className="bg-th-deep border-th-line font-mono text-xs text-foreground pr-10"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3 text-th-muted hover:text-foreground hover:bg-transparent"
                        onClick={() => setShowSecret((s) => !s)}
                      >
                        {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-th-line bg-th-card hover:bg-th-panel-2"
                        disabled={!formData.webhookSecret || /^\*+$/.test(formData.webhookSecret)}
                        onClick={() =>
                          void copyToClipboard(
                            freshSecret ?? formData.webhookSecret,
                            'webhook-secret',
                            'Webhook secret',
                          )
                        }
                      >
                        {copiedKey === 'webhook-secret' ? (
                          <Check className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </Button>

                      <ConfirmDialog
                        trigger={
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-th-line bg-th-card hover:bg-th-panel-2 text-foreground"
                            disabled={regenerateWebhookMutation.isPending}
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 mr-1.5 ${regenerateWebhookMutation.isPending ? 'animate-spin' : ''}`}
                            />
                            Regenerate
                          </Button>
                        }
                        title="Regenerate Webhook Secret"
                        description="This immediately replaces the existing GitHub webhook secret with a new 64-character hex token. You will need to update your GitHub repository webhook settings."
                        confirmText="Regenerate Secret"
                        cancelText="Cancel"
                        variant="destructive"
                        onConfirm={() => regenerateWebhookMutation.mutate()}
                      />
                    </div>
                  </div>
                  {freshSecret && (
                    <p className="text-xs text-emerald-400">
                      New secret generated and saved. Copy it now before leaving this page.
                    </p>
                  )}
                </div>
              </div>

              {/* Security Verification Toggles */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-foreground">Artifact &amp; Tag Security</h3>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="flex items-center justify-between p-4 rounded-lg bg-th-panel border border-th-line">
                    <div className="space-y-0.5 pr-4">
                      <Label className="text-sm font-medium text-foreground">Require Digest Verification</Label>
                      <p className="text-xs text-th-muted">
                        Verify SHA-256 checksums on downloaded release archives before extracting
                      </p>
                    </div>
                    <Switch
                      checked={formData.requireDigest}
                      onCheckedChange={(checked) =>
                        setFormData((prev) => ({ ...prev, requireDigest: checked }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-lg bg-th-panel border border-th-line">
                    <div className="space-y-0.5 pr-4">
                      <Label className="text-sm font-medium text-foreground">Require Signed Tags</Label>
                      <p className="text-xs text-th-muted">
                        Reject Git release tags that lack a verified cryptographic signature
                      </p>
                    </div>
                    <Switch
                      checked={formData.requireSignedTag}
                      onCheckedChange={(checked) =>
                        setFormData((prev) => ({ ...prev, requireSignedTag: checked }))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Save Action */}
              <div className="pt-2 flex justify-end">
                <ConfirmDialog
                  trigger={
                    <Button disabled={saveConfigMutation.isPending}>
                      {saveConfigMutation.isPending ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4 mr-2" />
                          Save Configuration
                        </>
                      )}
                    </Button>
                  }
                  title="Save Updater Configuration"
                  description="Apply these updater and security settings immediately?"
                  confirmText="Save Changes"
                  cancelText="Cancel"
                  onConfirm={() => saveConfigMutation.mutate(formData)}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* History Run Log Viewer Dialog */}
      <Dialog
        open={selectedHistoryRun !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedHistoryRun(null);
        }}
      >
        <DialogContent className="max-w-3xl bg-th-card border-th-line text-foreground">
          {selectedHistoryRun && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2 text-foreground">
                  <Terminal className="h-4 w-4 text-sky-400" />
                  <span className="capitalize">{selectedHistoryRun.type}</span> Run
                  <span className="font-mono text-xs text-th-muted font-normal">
                    #{selectedHistoryRun.id.slice(0, 8)}
                  </span>
                  <RunStatusBadge status={selectedHistoryRun.status} />
                </DialogTitle>
                <DialogDescription className="text-th-muted">
                  {selectedHistoryRun.fromVersion} → {selectedHistoryRun.toVersion} • Started{' '}
                  {formatDateTime(selectedHistoryRun.startedAt)} • Duration{' '}
                  {formatDuration(selectedHistoryRun.durationMs)}
                </DialogDescription>
              </DialogHeader>

              {selectedHistoryRun.error && (
                <Alert variant="destructive" className="bg-red-500/10 border-red-500/40">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{selectedHistoryRun.error}</AlertDescription>
                </Alert>
              )}

              {/* Steps Summary */}
              {selectedHistoryRun.steps.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {selectedHistoryRun.steps.map((step) => (
                    <div
                      key={step.name}
                      className="flex items-center justify-between rounded-md border border-th-line bg-th-panel px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <StepStatusIcon status={step.status} />
                        <span className="capitalize font-medium text-foreground">{step.name}</span>
                      </div>
                      <span className="text-th-muted">{formatDuration(step.durationMs)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Log Terminal */}
              <div className="rounded-lg border border-th-line bg-th-deep overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-th-line bg-th-panel">
                  <span className="text-xs font-medium text-th-muted">
                    Execution Output ({selectedHistoryRun.logs.length} lines)
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-th-muted hover:text-foreground"
                    disabled={selectedHistoryRun.logs.length === 0}
                    onClick={() =>
                      void copyToClipboard(
                        formatLogsForClipboard(selectedHistoryRun.logs),
                        `history-${selectedHistoryRun.id}`,
                        'Run logs',
                      )
                    }
                  >
                    {copiedKey === `history-${selectedHistoryRun.id}` ? (
                      <Check className="h-3.5 w-3.5 mr-1 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 mr-1" />
                    )}
                    Copy
                  </Button>
                </div>

                <ScrollArea className="h-72 p-3">
                  <div className="font-mono text-xs space-y-1">
                    {selectedHistoryRun.logs.length === 0 ? (
                      <p className="text-th-muted italic">No logs recorded for this run.</p>
                    ) : (
                      selectedHistoryRun.logs.map((entry, idx) => {
                        const levelClass =
                          entry.level === 'error'
                            ? 'text-red-400'
                            : entry.level === 'warn'
                              ? 'text-amber-400'
                              : 'text-foreground/85';
                        return (
                          <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2 leading-relaxed">
                            <span className="text-th-muted shrink-0 select-none">
                              {formatTimeOnly(entry.timestamp)}
                            </span>
                            <span className="text-sky-400/90 shrink-0 select-none">[{entry.step}]</span>
                            <span className={`${levelClass} break-all whitespace-pre-wrap`}>
                              {entry.message}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </ScrollArea>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
