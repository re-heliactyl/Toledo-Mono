import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { formatDate as formatDateBase } from '@/lib/format';
import {
  BadgePercent,
  CalendarClock,
  Check,
  Download,
  Euro,
  Infinity as InfinityIcon,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Users,
  Wand2,
  Coins,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Pagination } from '@/components/Pagination';
import { useToast } from '@/hooks/use-toast';

type ProductId = 'auto_renew' | 'upgraded_pack' | 'god_pack' | 'coins';
type BillingTab = 'invoices' | 'subscribers' | 'discounts';
type DiscountState = 'active' | 'scheduled' | 'expired' | 'exhausted' | 'disabled';

interface ProductDefinition {
  id: ProductId;
  label: string;
  icon: LucideIcon;
  color: string;
}

const PRODUCTS: ProductDefinition[] = [
  { id: 'auto_renew', label: 'Auto Renew', icon: InfinityIcon, color: 'text-blue-400' },
  { id: 'upgraded_pack', label: 'Upgraded Pack', icon: Star, color: 'text-purple-400' },
  { id: 'god_pack', label: 'God Pack', icon: Shield, color: 'text-amber-400' },
  { id: 'coins', label: 'Coins', icon: Coins, color: 'text-emerald-400' },
];
const PRODUCT_BY_ID: Record<string, ProductDefinition> = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

const STATE_STYLES: Record<DiscountState, string> = {
  active: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  scheduled: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  expired: 'bg-th-raised text-th-muted border-th-line',
  exhausted: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  disabled: 'bg-th-raised text-th-muted border-th-line',
};

interface BillingInvoice {
  id: string;
  user?: {
    username?: string;
    email?: string;
  } | null;
  description?: string;
  discount?: {
    code?: string | null;
    name?: string;
    saved: number;
  } | null;
  paymentMethod?: string | null;
  date: string;
  currency: string;
  amount: number;
}

interface BillingPagination {
  page: number;
  totalPages: number;
  perPage: number;
  total: number;
}

interface InvoicesResponse {
  invoices?: BillingInvoice[];
  pagination?: BillingPagination;
}

interface SubscriberPack {
  type: string;
  autoRenewing?: boolean;
}

interface BillingSubscriber {
  user: {
    id: string;
    username: string;
    email: string;
  };
  packs: SubscriberPack[];
  since: string;
  nextRenewal: string;
  totalSpent: number;
}

interface SubscribersResponse {
  subscribers?: BillingSubscriber[];
}

interface BillingDiscount {
  id: string;
  name: string;
  type: 'percent' | 'fixed';
  value: number;
  newUsersOnly?: boolean;
  showPublicly?: boolean;
  stripeCheckout?: boolean;
  stripePromotionCodeLive?: boolean;
  totalSaved: number;
  code?: string | null;
  targets: string[];
  usedCount: number;
  maxUses?: number | null;
  expiresAt?: string | null;
  state: DiscountState;
  isActive: boolean;
}

interface DiscountsResponse {
  discounts?: BillingDiscount[];
}

interface BillingOverviewResponse {
  lastPayment?: {
    amount: number;
    date: string;
    user?: {
      username?: string;
    } | null;
  } | null;
  activeCustomers?: number;
  activeSubscriptions?: {
    god_pack?: number;
    upgraded_pack?: number;
    auto_renew?: number;
  };
  totalReceived?: number;
  receivedLast30Days?: number;
  activeDiscounts?: number;
  redemptions?: number;
  totalDiscounted?: number;
}

interface DiscountFormState {
  mode: 'code' | 'auto';
  name: string;
  description: string;
  code: string;
  type: 'percent' | 'fixed';
  value: string;
  targets: ProductId[];
  expiresAt: string;
  maxUses: string;
  newUsersOnly: boolean;
  showPublicly: boolean;
  stripeCheckout: boolean;
}

interface CreateDiscountPayload {
  name: string;
  description: string | null;
  code: string | null;
  type: 'percent' | 'fixed';
  value: number;
  targets: ProductId[];
  maxUses: number | null;
  newUsersOnly: boolean;
  showPublicly: boolean;
  stripeCheckout: boolean;
  expiresAt: string | null;
}

interface CreateDiscountResponse {
  stripeSyncError?: string;
}

function getApiError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeResponse = (err as { response?: { data?: { details?: Array<{ message?: string }>; error?: string } } }).response;
    const data = maybeResponse?.data;
    if (data?.details?.[0]?.message) return data.details[0].message;
    if (data?.error) return data.error;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const eur = (value: number | undefined | null): string => `${Number(value || 0).toFixed(2)} €`;
const formatDate = (iso: string | undefined | null): string =>
  iso ? formatDateBase(iso, { locale: 'en-GB', format: { year: 'numeric', month: 'short', day: 'numeric' } }) : '—';

function timeAgo(iso: string | undefined | null): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  loading: boolean;
}

function StatCard({ icon: Icon, label, value, hint, loading }: StatCardProps) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-th-raised rounded-lg">
            <Icon className="w-6 h-6 text-neutral-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-neutral-400">{label}</p>
            {loading ? (
              <Skeleton className="h-8 w-24 mt-1" />
            ) : (
              <p className="text-2xl font-bold text-white truncate">{value}</p>
            )}
            {!loading && hint && <p className="text-xs text-th-muted mt-0.5">{hint}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ProductChips({ targets }: { targets: string[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {targets.map((t) => {
        const product = PRODUCT_BY_ID[t];
        if (!product) return null;
        const Icon = product.icon;
        return (
          <span key={t} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-th-raised border border-white/10 text-white">
            <Icon className={`w-3 h-3 ${product.color}`} />
            {product.label}
          </span>
        );
      })}
    </div>
  );
}

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: LucideIcon;
  children: ReactNode;
  count?: number;
}

function TabButton({ active, onClick, icon: Icon, children, count }: TabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${active
        ? 'border-white text-white'
        : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
      }`}
    >
      <Icon className="w-4 h-4" />
      {children}
      {typeof count === 'number' && (
        <span className="text-xs px-1.5 py-0.5 rounded bg-th-raised border border-white/10 text-th-muted">{count}</span>
      )}
    </button>
  );
}

// ── Invoices ─────────────────────────────────────────────────────────────

function InvoicesTab() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const perPage = 15;

  useEffect(() => {
    const id = setTimeout(() => { setDebounced(search); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const { data, isLoading, isError } = useQuery<InvoicesResponse>({
    queryKey: ['admin_billing_invoices', page, debounced],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/billing/invoices', {
      params: { query: { page, perPage, search: debounced || undefined } },
    }), 'Failed to load invoices') as InvoicesResponse,
    placeholderData: keepPreviousData,
  });

  const invoices = data?.invoices || [];
  const pagination = data?.pagination;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <CardTitle>Invoices</CardTitle>
          <Input
            placeholder="Search by customer, email, description or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-80"
          />
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(5)].map((_, i) => (
                <TableRow key={`inv-skel-${i}`}>
                  {[24, 32, 48, 24, 24, 16, 8].map((w, j) => (
                    <TableCell key={j}><Skeleton className="h-5" style={{ width: `${w * 4}px` }} /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-red-400">Failed to load invoices</TableCell>
              </TableRow>
            ) : invoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-th-muted">No invoices found</TableCell>
              </TableRow>
            ) : (
              invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono text-xs text-white/70">{inv.id.substring(0, 13).toUpperCase()}</TableCell>
                  <TableCell>
                    <div className="font-medium">{inv.user?.username || 'Deleted user'}</div>
                    <div className="text-xs text-neutral-500">{inv.user?.email}</div>
                  </TableCell>
                  <TableCell>
                    <div>{inv.description}</div>
                    {inv.discount && (
                      <div className="text-xs text-emerald-400 flex items-center gap-1 mt-0.5">
                        <BadgePercent className="w-3 h-3" />
                        {inv.discount.code || inv.discount.name} · −{eur(inv.discount.saved)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-th-muted text-sm">{inv.paymentMethod || '—'}</TableCell>
                  <TableCell className="text-th-muted text-sm whitespace-nowrap">{formatDate(inv.date)}</TableCell>
                  <TableCell className="text-right font-medium whitespace-nowrap">
                    {inv.currency === 'EUR' ? eur(inv.amount) : `${Number(inv.amount).toFixed(2)} ${inv.currency}`}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="ghost" size="icon" className="h-8 w-8" title="Download invoice">
                      <a href={`/api/admin/billing/invoices/${inv.id}/download`} download>
                        <Download className="w-4 h-4" />
                      </a>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {pagination && (
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            perPage={pagination.perPage}
            total={pagination.total}
            hasNextPage={pagination.page < pagination.totalPages}
            hasPrevPage={pagination.page > 1}
            onPageChange={setPage}
          />
        )}
      </CardContent>
    </Card>
  );
}

// ── Subscribers ──────────────────────────────────────────────────────────

function SubscribersTab({ subscribers, isLoading }: { subscribers: BillingSubscriber[]; isLoading: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Active subscribers</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Subscriptions</TableHead>
              <TableHead>Customer since</TableHead>
              <TableHead>Next renewal</TableHead>
              <TableHead className="text-right">Total spent</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(4)].map((_, i) => (
                <TableRow key={`sub-skel-${i}`}>
                  {[32, 48, 24, 24, 16].map((w, j) => (
                    <TableCell key={j}><Skeleton className="h-5" style={{ width: `${w * 4}px` }} /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : subscribers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-10 text-th-muted">No active subscriptions yet</TableCell>
              </TableRow>
            ) : (
              subscribers.map((s) => (
                <TableRow key={s.user.id}>
                  <TableCell>
                    <div className="font-medium">{s.user.username}</div>
                    <div className="text-xs text-neutral-500">{s.user.email}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.packs.map((p) => {
                        const product = PRODUCT_BY_ID[p.type];
                        const Icon = product?.icon || Sparkles;
                        return (
                          <span key={p.type} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-th-raised border border-white/10">
                            <Icon className={`w-3 h-3 ${product?.color || ''}`} />
                            {product?.label || p.type}
                            {p.autoRenewing && <RefreshCw className="w-3 h-3 text-th-muted" aria-label="Renews automatically" />}
                          </span>
                        );
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="text-th-muted text-sm">{formatDate(s.since)}</TableCell>
                  <TableCell className="text-th-muted text-sm">{formatDate(s.nextRenewal)}</TableCell>
                  <TableCell className="text-right font-medium">{eur(s.totalSpent)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ── Discounts ────────────────────────────────────────────────────────────

function UsageBar({ used, max }: { used: number; max?: number | null }) {
  if (!max) {
    return <span className="text-sm">{used} <span className="text-th-muted">/ ∞</span></span>;
  }
  const pct = Math.min(100, Math.round((used / max) * 100));
  return (
    <div className="w-28">
      <div className="text-sm">{used} <span className="text-th-muted">/ {max}</span></div>
      <div className="h-1 mt-1 rounded-full bg-th-raised overflow-hidden">
        <div className="h-full bg-white/70" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function DiscountsTab({ discounts, isLoading, onCreate }: { discounts: BillingDiscount[]; isLoading: boolean; onCreate: () => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin_billing_discounts'] });
    queryClient.invalidateQueries({ queryKey: ['admin_billing_overview'] });
  };

  const toggle = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => unwrapApiResponse(await apiClient.PATCH('/api/admin/billing/discounts/{id}', {
      params: { path: { id } },
      body: { isActive },
    }), 'Failed to update discount'),
    onSuccess: refresh,
    onError: (err: unknown) => toast({ variant: 'destructive', title: 'Error', description: getApiError(err, 'Failed to update discount') }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => unwrapApiResponse(await apiClient.DELETE('/api/admin/billing/discounts/{id}', {
      params: { path: { id } },
    }), 'Failed to delete discount'),
    onSuccess: () => { refresh(); toast({ title: 'Discount deleted' }); },
    onError: (err: unknown) => toast({ variant: 'destructive', title: 'Error', description: getApiError(err, 'Failed to delete discount') }),
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Discounts & promo codes</CardTitle>
          <Button size="sm" onClick={onCreate}>
            <Plus className="w-4 h-4 mr-1" /> New discount
          </Button>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="min-w-[900px]">
          <TableHeader>
            <TableRow>
              <TableHead>Discount</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Products</TableHead>
              <TableHead>Usage</TableHead>
              <TableHead>Valid until</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Enabled</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(3)].map((_, i) => (
                <TableRow key={`disc-skel-${i}`}>
                  {[40, 24, 40, 20, 24, 16, 10, 6].map((w, j) => (
                    <TableCell key={j}><Skeleton className="h-5" style={{ width: `${w * 4}px` }} /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : discounts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-12">
                  <div className="flex flex-col items-center gap-3 text-center">
                    <BadgePercent className="w-8 h-8 text-th-muted" />
                    <div>
                      <p className="font-medium">No discounts yet</p>
                      <p className="text-sm text-th-muted">Create a promo code or an automatic promotion for your store.</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={onCreate}><Plus className="w-4 h-4 mr-1" /> New discount</Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              discounts.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{d.name}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-white text-black font-semibold">
                        {d.type === 'fixed' ? `−${eur(d.value)}` : `−${d.value}%`}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-500 flex items-center gap-2 mt-0.5">
                      {d.newUsersOnly ? 'New customers only' : 'All customers'}
                      {!d.showPublicly && <span>· Hidden from store</span>}
                      {d.stripeCheckout && (
                        <span className={d.stripePromotionCodeLive ? 'text-indigo-300' : ''} title={d.stripePromotionCodeLive ? 'Live on the Stripe payment page' : 'Not synced with Stripe'}>
                          · Stripe{d.stripePromotionCodeLive ? '' : ' (not synced)'}
                        </span>
                      )}
                      {d.totalSaved > 0 && <span>· {eur(d.totalSaved)} discounted</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    {d.code ? (
                      <span className="font-mono text-xs px-2 py-1 rounded bg-th-raised border border-white/10">{d.code}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-th-muted"><Wand2 className="w-3 h-3" /> Automatic</span>
                    )}
                  </TableCell>
                  <TableCell><ProductChips targets={d.targets} /></TableCell>
                  <TableCell><UsageBar used={d.usedCount} max={d.maxUses} /></TableCell>
                  <TableCell className="text-sm text-th-muted whitespace-nowrap">{d.expiresAt ? formatDate(d.expiresAt) : 'No end date'}</TableCell>
                  <TableCell>
                    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium border capitalize ${STATE_STYLES[d.state] || STATE_STYLES.disabled}`}>
                      {d.state}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={d.isActive}
                      disabled={toggle.isPending}
                      onCheckedChange={(checked: boolean) => toggle.mutate({ id: d.id, isActive: checked })}
                      aria-label={`Enable ${d.name}`}
                    />
                  </TableCell>
                  <TableCell>
                    <ConfirmDialog
                      trigger={
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-th-muted hover:text-red-400" title="Delete discount">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      }
                      title={`Delete "${d.name}"?`}
                      description="Customers will no longer be able to use it. Past invoices keep the applied discount."
                      confirmText="Delete"
                      variant="destructive"
                      onConfirm={() => remove.mutate(d.id)}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ── Create discount dialog ───────────────────────────────────────────────

const EMPTY_FORM: DiscountFormState = {
  mode: 'code',
  name: '',
  description: '',
  code: '',
  type: 'percent',
  value: '',
  targets: ['auto_renew', 'upgraded_pack', 'god_pack', 'coins'],
  expiresAt: '',
  maxUses: '',
  newUsersOnly: false,
  showPublicly: true,
  stripeCheckout: false,
};

function randomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
}) {
  return (
    <div className="grid gap-1 p-1 rounded-lg bg-th-raised border border-th-line" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex items-center justify-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition ${value === o.value ? 'bg-white text-black' : 'text-th-muted hover:text-white'}`}
        >
          {o.icon && <o.icon className="w-4 h-4" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function CreateDiscountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [form, setForm] = useState<DiscountFormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const dialogSessionRef = useRef(0);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    dialogSessionRef.current += 1;
    if (open) { setForm(EMPTY_FORM); setError(''); }
  }, [open]);

  const set = <K extends keyof DiscountFormState>(key: K, value: DiscountFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleTarget = (id: ProductId) => setForm((f) => ({
    ...f,
    targets: f.targets.includes(id) ? f.targets.filter((t) => t !== id) : [...f.targets, id],
  }));

  // Stripe can enforce expiry, usage limit and products, but not "new customers only".
  const stripeEligible = form.mode === 'code' && !form.newUsersOnly && form.targets.some((t) => t !== 'coins');

  const create = useMutation({
    mutationFn: async ({ payload }: { session: number; payload: CreateDiscountPayload }) =>
      unwrapApiResponse(await apiClient.POST('/api/admin/billing/discounts', {
        body: payload,
      }), 'Failed to create discount') as CreateDiscountResponse,
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin_billing_discounts'] });
      queryClient.invalidateQueries({ queryKey: ['admin_billing_overview'] });
      if (data?.stripeSyncError) {
        toast({ variant: 'destructive', title: 'Discount created, Stripe not updated', description: `The code works on the dashboard but not on the Stripe page yet: ${data.stripeSyncError}` });
      } else {
        toast({ title: 'Discount created', description: form.mode === 'code' ? `Code ${variables.payload.code || ''} is now live.`.replace('  ', ' ') : 'The promotion is applied automatically.' });
      }
      if (variables.session === dialogSessionRef.current) {
        onOpenChange(false);
      }
    },
    onError: (err: unknown, variables) => {
      if (variables.session !== dialogSessionRef.current) return;
      setError(getApiError(err, 'Failed to create discount'));
    },
  });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const rawValue = String(form.value ?? '').trim().replace(',', '.');
    if (!form.name.trim()) return setError('Give the discount a name');
    if (form.mode === 'code' && form.code.trim().length < 3) return setError('Promo code must be at least 3 characters');
    if (!/^\d+(?:\.\d+)?$/.test(rawValue)) return setError('Enter a valid numeric discount value');
    const value = Number(rawValue);
    if (!Number.isFinite(value) || value <= 0) return setError('Enter a discount value greater than 0');
    if (form.type === 'percent' && value > 100) return setError('A percentage cannot exceed 100');
    if (form.targets.length === 0) return setError('Select at least one product');
    create.mutate({
      session: dialogSessionRef.current,
      payload: {
        name: form.name.trim(),
        description: form.description.trim() || null,
        code: form.mode === 'code' ? form.code.trim().toUpperCase() : null,
        type: form.type,
        value,
        targets: form.targets,
        maxUses: form.maxUses ? parseInt(form.maxUses, 10) : null,
        newUsersOnly: form.newUsersOnly,
        showPublicly: form.showPublicly,
        stripeCheckout: stripeEligible && form.stripeCheckout,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New discount</DialogTitle>
          <DialogDescription>Create a promo code customers enter at checkout, or a promotion applied automatically.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-5">
          <SegmentedControl
            value={form.mode}
            onChange={(v) => set('mode', v)}
            options={[
              { value: 'code', label: 'Promo code', icon: Ticket },
              { value: 'auto', label: 'Automatic', icon: Wand2 },
            ]}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="discount-name">Name</Label>
              <Input id="discount-name" placeholder="Black Friday" value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
            </div>

            {form.mode === 'code' && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="discount-code">Promo code</Label>
                <div className="flex gap-2">
                  <Input
                    id="discount-code"
                    placeholder="BLACKFRIDAY"
                    value={form.code}
                    onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    maxLength={32}
                    className="font-mono"
                  />
                  <Button type="button" variant="outline" onClick={() => set('code', randomCode())}>Generate</Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Discount type</Label>
              <SegmentedControl
                value={form.type}
                onChange={(v) => set('type', v)}
                options={[{ value: 'percent', label: 'Percent' }, { value: 'fixed', label: 'Amount (€)' }]}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="discount-value">{form.type === 'percent' ? 'Percentage off' : 'Amount off (€)'}</Label>
              <Input
                id="discount-value"
                inputMode="decimal"
                placeholder={form.type === 'percent' ? '20' : '1.00'}
                value={form.value}
                onChange={(e) => set('value', e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Applies to</Label>
            <div className="grid grid-cols-2 gap-2">
              {PRODUCTS.map((p) => {
                const selected = form.targets.includes(p.id);
                const Icon = p.icon;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => toggleTarget(p.id)}
                    aria-pressed={selected}
                    className={`flex items-center gap-2 p-3 rounded-lg border text-sm text-left transition ${selected ? 'border-white/60 bg-th-raised text-white' : 'border-th-line text-th-muted opacity-60 hover:opacity-100'}`}
                  >
                    <Icon className={`w-4 h-4 ${p.color}`} />
                    <span className="flex-1">{p.label}</span>
                    <span className={`flex items-center justify-center w-4 h-4 rounded border ${selected ? 'bg-white border-white' : 'border-white/30'}`}>
                      {selected && <Check className="w-3 h-3 text-black" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="discount-expires">Valid until</Label>
              <Input id="discount-expires" type="datetime-local" value={form.expiresAt} onChange={(e) => set('expiresAt', e.target.value)} />
              <p className="text-xs text-th-muted">Leave empty for no end date.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="discount-max">Maximum customers</Label>
              <Input id="discount-max" type="number" min="1" placeholder="Unlimited" value={form.maxUses} onChange={(e) => set('maxUses', e.target.value)} />
              <p className="text-xs text-th-muted">Each customer can use it once.</p>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-th-line p-4">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="discount-new-users" className="cursor-pointer">
                <span className="block text-sm font-medium">New customers only</span>
                <span className="block text-xs text-th-muted font-normal mt-0.5">Only customers who never bought a pack or coins.</span>
              </Label>
              <Switch id="discount-new-users" checked={form.newUsersOnly} onCheckedChange={(v: boolean) => set('newUsersOnly', v)} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="discount-public" className="cursor-pointer">
                <span className="block text-sm font-medium">Show on the store</span>
                <span className="block text-xs text-th-muted font-normal mt-0.5">Display it as a banner on the store and in the public API.</span>
              </Label>
              <Switch id="discount-public" checked={form.showPublicly} onCheckedChange={(v: boolean) => set('showPublicly', v)} />
            </div>
            <div className={`flex items-center justify-between gap-4 ${stripeEligible ? '' : 'opacity-50'}`}>
              <Label htmlFor="discount-stripe" className={stripeEligible ? 'cursor-pointer' : ''}>
                <span className="block text-sm font-medium">Accept on the Stripe payment page</span>
                <span className="block text-xs text-th-muted font-normal mt-0.5">
                  {stripeEligible
                    ? 'Customers can also type it on Stripe when subscribing. There, the limit of one use per customer is not enforced.'
                    : 'Only for promo codes on subscription packs that are open to all customers.'}
                </span>
              </Label>
              <Switch
                id="discount-stripe"
                disabled={!stripeEligible}
                checked={stripeEligible && form.stripeCheckout}
                onCheckedChange={(v: boolean) => set('stripeCheckout', v)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="discount-description">Description <span className="text-th-muted font-normal">(optional)</span></Label>
            <Textarea id="discount-description" rows={2} placeholder="Shown to customers on the store" value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={280} />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Create discount
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────

export default function AdminBillingPage() {
  const [tab, setTab] = useState<BillingTab>('invoices');
  const [createOpen, setCreateOpen] = useState(false);

  const { data: overview, isLoading: loadingOverview } = useQuery<BillingOverviewResponse>({
    queryKey: ['admin_billing_overview'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/billing/overview'), 'Failed to load billing overview') as BillingOverviewResponse,
    refetchInterval: 60000,
  });
  const { data: subscribersData, isLoading: loadingSubscribers } = useQuery<SubscribersResponse>({
    queryKey: ['admin_billing_subscribers'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/billing/subscribers'), 'Failed to load subscribers') as SubscribersResponse,
  });
  const { data: discountsData, isLoading: loadingDiscounts } = useQuery<DiscountsResponse>({
    queryKey: ['admin_billing_discounts'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/billing/discounts'), 'Failed to load discounts') as DiscountsResponse,
  });

  const subscribers = subscribersData?.subscribers || [];
  const discounts = discountsData?.discounts || [];
  const last = overview?.lastPayment;
  const subs = overview?.activeSubscriptions || {};

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Billing</h1>
          <p className="text-sm text-neutral-500">Revenue, invoices, subscribers and promotions</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-1" /> New discount
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          icon={Receipt}
          label="Last payment received"
          loading={loadingOverview}
          value={last ? eur(last.amount) : '—'}
          hint={last ? `${last.user?.username || 'Unknown'} · ${timeAgo(last.date)}` : 'No payment yet'}
        />
        <StatCard
          icon={Users}
          label="Active customers"
          loading={loadingOverview}
          value={(overview?.activeCustomers || 0).toLocaleString()}
          hint={`${subs.god_pack || 0} God · ${subs.upgraded_pack || 0} Upgraded · ${subs.auto_renew || 0} Auto Renew`}
        />
        <StatCard
          icon={Euro}
          label="Total received"
          loading={loadingOverview}
          value={eur(overview?.totalReceived)}
          hint={`${eur(overview?.receivedLast30Days)} in the last 30 days`}
        />
        <StatCard
          icon={BadgePercent}
          label="Active discounts"
          loading={loadingOverview}
          value={(overview?.activeDiscounts || 0).toLocaleString()}
          hint={`${overview?.redemptions || 0} uses · ${eur(overview?.totalDiscounted)} discounted`}
        />
      </div>

      <div className="border-b border-th-line overflow-x-auto">
        <div className="flex space-x-2 w-max pb-px">
          <TabButton active={tab === 'invoices'} onClick={() => setTab('invoices')} icon={Receipt}>Invoices</TabButton>
          <TabButton active={tab === 'subscribers'} onClick={() => setTab('subscribers')} icon={CalendarClock} count={subscribers.length}>Subscribers</TabButton>
          <TabButton active={tab === 'discounts'} onClick={() => setTab('discounts')} icon={BadgePercent} count={discounts.length}>Discounts</TabButton>
        </div>
      </div>

      {tab === 'invoices' && <InvoicesTab />}
      {tab === 'subscribers' && <SubscribersTab subscribers={subscribers} isLoading={loadingSubscribers} />}
      {tab === 'discounts' && <DiscountsTab discounts={discounts} isLoading={loadingDiscounts} onCreate={() => setCreateOpen(true)} />}

      <CreateDiscountDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
