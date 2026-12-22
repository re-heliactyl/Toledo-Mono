import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import {
  UserPlus,
  MoreVertical,
  Trash,
  Edit,
  AlertCircle,
  HardDrive,
  Cpu,
  MemoryStick,
  RefreshCw,
  Save,
  Ban,
  Shield,
  ShieldAlert,
  Info,
  type LucideIcon,
} from 'lucide-react';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { useToast } from "@/hooks/use-toast";
import { Pagination } from '@/components/Pagination';
import { showApiErrorToast } from '@/lib/api';
import { AltConflictDialog } from '@/components/admin/AltConflictDialog';

interface UserResources {
  ram: number;
  disk: number;
  cpu: number;
  servers: number;
}

interface UserBanStatus {
  isBanned: boolean;
  reason?: string | null;
  bannedAt?: string | null;
  bannedByUsername?: string | null;
}

interface AdminUserItem {
  attributes: {
    id: number;
    email: string;
    username: string;
    first_name: string;
    last_name: string;
    root_admin: boolean;
  };
}

interface AdminUserWithDetails extends AdminUserItem {
  coins: number | null;
  resources: UserResources | null;
  ban: UserBanStatus;
}

interface UserDetailsEntry {
  coins: number;
  resources: UserResources;
  ban: UserBanStatus;
}

interface UserFormData {
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  password: string;
  coins: number;
  ram: number;
  disk: number;
  cpu: number;
  servers: number;
  admin: boolean;
}

interface AllowlistAudit {
  id: string;
  action: string;
  createdAt: string;
  actorUsername?: string;
  actorIpAddress?: string;
  newValue?: {
    reason?: string;
  };
}

interface AllowlistEntry {
  id: string;
  ipAddress: string;
  reason: string;
  createdByUsername?: string;
  createdAt: string;
  users?: unknown[];
  audits?: AllowlistAudit[];
}

interface AllowlistResponse {
  entries?: AllowlistEntry[];
}

interface ResourceInfoProps {
  label: string;
  icon: LucideIcon;
  total: number;
  unit: string;
}

// Resource Info Component
function ResourceInfo({ label, icon: Icon, total, unit }: ResourceInfoProps) {
  return (
    <div className="space-y-1 w-48">
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2 text-neutral-400">
          <Icon className="w-4 h-4" />
          {label}
        </div>
        <span>
          {(total || 0).toLocaleString()}{unit}
        </span>
      </div>
    </div>
  );
}

interface UserFormProps {
  user?: AdminUserWithDetails | null;
  onSubmit: (data: UserFormData | null) => void;
  isSubmitting: boolean;
}

// User Form Component
function UserForm({ user, onSubmit, isSubmitting }: UserFormProps) {
  const [formData, setFormData] = useState<UserFormData>({
    email: '',
    username: '',
    first_name: '',
    last_name: '',
    password: '',
    coins: 0,
    ram: 0,
    disk: 0,
    cpu: 0,
    servers: 0,
    admin: false
  });

  useEffect(() => {
    if (user) {
      setFormData({
        email: user.attributes.email || '',
        username: user.attributes.username || '',
        first_name: user.attributes.first_name || '',
        last_name: user.attributes.last_name || '',
        password: '',
        coins: user.coins || 0,
        ram: user.resources?.ram || 0,
        disk: user.resources?.disk || 0,
        cpu: user.resources?.cpu || 0,
        servers: user.resources?.servers || 0,
        admin: user.attributes.root_admin || false
      });
    }
  }, [user]);

  return (
    <div className="grid gap-6 py-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="user-form-email" className="text-sm font-medium">Email</label>
          <Input
            id="user-form-email"
            value={formData.email}
            onChange={e => setFormData({ ...formData, email: e.target.value })}
            placeholder="user@example.com"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="user-form-username" className="text-sm font-medium">Username</label>
          <Input
            id="user-form-username"
            value={formData.username}
            onChange={e => setFormData({ ...formData, username: e.target.value })}
            placeholder="username"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="user-form-first-name" className="text-sm font-medium">First Name</label>
          <Input
            id="user-form-first-name"
            value={formData.first_name}
            onChange={e => setFormData({ ...formData, first_name: e.target.value })}
            placeholder="John"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="user-form-last-name" className="text-sm font-medium">Last Name</label>
          <Input
            id="user-form-last-name"
            value={formData.last_name}
            onChange={e => setFormData({ ...formData, last_name: e.target.value })}
            placeholder="Doe"
          />
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="user-form-password" className="text-sm font-medium">
          {user ? 'New Password (leave empty to keep unchanged)' : 'Password'}
        </label>
        <Input
          id="user-form-password"
          type="password"
          value={formData.password}
          onChange={e => setFormData({ ...formData, password: e.target.value })}
          placeholder="••••••••"
        />
      </div>

      <Tabs defaultValue="resources">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-transparent p-0">
          <TabsTrigger value="resources">Resources</TabsTrigger>
          <TabsTrigger value="permissions">Permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="resources" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="user-form-coins" className="text-sm font-medium">Coins</label>
              <Input
                id="user-form-coins"
                type="number"
                value={formData.coins}
                onChange={e => setFormData({ ...formData, coins: parseInt(e.target.value, 10) || 0 })}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="user-form-servers" className="text-sm font-medium">Server Limit</label>
              <Input
                id="user-form-servers"
                type="number"
                value={formData.servers}
                onChange={e => setFormData({ ...formData, servers: parseInt(e.target.value, 10) || 0 })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label htmlFor="user-form-ram" className="text-sm font-medium">RAM (MB)</label>
              <Input
                id="user-form-ram"
                type="number"
                value={formData.ram}
                onChange={e => setFormData({ ...formData, ram: parseInt(e.target.value, 10) || 0 })}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="user-form-disk" className="text-sm font-medium">Disk (MB)</label>
              <Input
                id="user-form-disk"
                type="number"
                value={formData.disk}
                onChange={e => setFormData({ ...formData, disk: parseInt(e.target.value, 10) || 0 })}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="user-form-cpu" className="text-sm font-medium">CPU (%)</label>
              <Input
                id="user-form-cpu"
                type="number"
                value={formData.cpu}
                onChange={e => setFormData({ ...formData, cpu: parseInt(e.target.value, 10) || 0 })}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="permissions">
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="admin"
                checked={formData.admin}
                onChange={e => setFormData({ ...formData, admin: e.target.checked })}
                className="rounded border-neutral-300"
              />
              <label htmlFor="admin" className="text-sm font-medium">
                Administrator Access
              </label>
            </div>
            {formData.admin && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  This user will have full administrative access to the panel.
                </AlertDescription>
              </Alert>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <div className="flex justify-end space-x-2">
        <Button variant="outline" onClick={() => onSubmit(null)}>
          Cancel
        </Button>
        <Button onClick={() => onSubmit(formData)} disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              Saving Changes...
            </>
          ) : (
            <>
              <Save className="w-4 h-4 mr-2" />
              Save Changes
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

// Main Component
export default function UsersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState('10');
  const [currentPage, setCurrentPage] = useState(1);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isBanDialogOpen, setIsBanDialogOpen] = useState(false);
  const [isAllowlistDialogOpen, setIsAllowlistDialogOpen] = useState(false);
  const [isAltResolverOpen, setIsAltResolverOpen] = useState(false);
  const [altResolverInitialQuery, setAltResolverInitialQuery] = useState<string | undefined>(undefined);
  const [selectedUser, setSelectedUser] = useState<AdminUserWithDetails | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [allowlistForm, setAllowlistForm] = useState({ ipAddress: '', reason: '' });

  // Fetch basic user list only (no coins/resources - those are fetched per-page)
  const { data: users, isLoading: loadingUsers } = useQuery<AdminUserItem[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const usersData = unwrapApiResponse(await apiClient.GET('/api/users'), 'Failed to load users') as { data: AdminUserItem[] };
      return usersData.data;
    },
    refetchInterval: 30000 // Refresh every 30 seconds
  });

  // Fetch discord ID map for search
  const { data: discordIdMap } = useQuery<Record<string, string>>({
    queryKey: ['discordIds'],
    queryFn: async () => {
      const data = unwrapApiResponse(await apiClient.GET('/api/users/bulk/discord-ids'), 'Failed to load Discord IDs') as Record<string, string>;
      return data;
    },
    refetchInterval: 30000
  });

  // Filter and sort users
  const filteredUsers = useMemo(() => {
    if (!users) return [];

    return users.filter(user => {
      const term = search.toLowerCase();
      const discordId = discordIdMap?.[String(user.attributes.id)] || '';
      return (
        user.attributes.username.toLowerCase().includes(term) ||
        user.attributes.email.toLowerCase().includes(term) ||
        user.attributes.first_name.toLowerCase().includes(term) ||
        user.attributes.last_name.toLowerCase().includes(term) ||
        discordId.toLowerCase().includes(term)
      );
    }).sort((a, b) => {
      // Sort by admin status first, then by username
      if (a.attributes.root_admin !== b.attributes.root_admin) {
        return b.attributes.root_admin ? 1 : -1;
      }
      return a.attributes.username.localeCompare(b.attributes.username);
    });
  }, [users, search, discordIdMap]);

  const perPageNum = parseInt(perPage, 10) || 10;
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * perPageNum,
    currentPage * perPageNum
  );

  const totalPages = Math.ceil(filteredUsers.length / perPageNum);

  const currentPageUserIds = useMemo(() =>
    paginatedUsers.map(u => u.attributes.id),
    [paginatedUsers]
  );

  const { data: userDetails } = useQuery<Record<number, UserDetailsEntry>>({
    queryKey: ['userDetails', currentPageUserIds],
    queryFn: async () => {
      if (currentPageUserIds.length === 0) return {};

      const idsParam = currentPageUserIds.join(',');
      const [coinsRes, resourcesRes, banRes] = await Promise.all([
        apiClient.GET('/api/users/bulk/coins', { params: { query: { ids: idsParam } } }).then((res) => unwrapApiResponse(res, 'Failed to load bulk coins') as Record<string, number>),
        apiClient.GET('/api/users/bulk/resources', { params: { query: { ids: idsParam } } }).then((res) => unwrapApiResponse(res, 'Failed to load bulk resources') as Record<string, UserResources>),
        apiClient.GET('/api/users/bulk/ban-status', { params: { query: { ids: idsParam } } }).then((res) => unwrapApiResponse(res, 'Failed to load bulk ban status') as Record<string, UserBanStatus>)
      ]);

      const details: Record<number, UserDetailsEntry> = {};
      currentPageUserIds.forEach(userId => {
        const key = String(userId);
        details[userId] = {
          coins: coinsRes[key] || 0,
          resources: resourcesRes[key] || { ram: 0, disk: 0, cpu: 0, servers: 0 },
          ban: banRes[key] || { isBanned: false, reason: null, bannedAt: null, bannedByUsername: null }
        };
      });
      return details;
    },
    enabled: currentPageUserIds.length > 0,
    staleTime: 30000
  });

  const usersWithDetails = useMemo<AdminUserWithDetails[]>(() => {
    return paginatedUsers.map(user => ({
      ...user,
      coins: userDetails?.[user.attributes.id]?.coins ?? null,
      resources: userDetails?.[user.attributes.id]?.resources ?? null,
      ban: userDetails?.[user.attributes.id]?.ban ?? { isBanned: false, reason: null, bannedAt: null, bannedByUsername: null }
    }));
  }, [paginatedUsers, userDetails]);

  const { data: allowlistData, isLoading: loadingAllowlist } = useQuery<AllowlistResponse>({
    queryKey: ['antiVpnAllowlist', selectedUser?.attributes?.id],
    queryFn: async () => {
      const data = unwrapApiResponse(await apiClient.GET('/api/users/{id}/anti-vpn-allowlist', {
        params: { path: { id: String(selectedUser?.attributes.id ?? '') } },
      }), 'Failed to load anti-VPN allowlist') as AllowlistResponse;
      return data;
    },
    enabled: isAllowlistDialogOpen && Boolean(selectedUser?.attributes?.id),
  });

  const invalidateUserQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
    queryClient.invalidateQueries({ queryKey: ['userDetails'] });
  };

  const handleEditClick = async (user: AdminUserWithDetails) => {
    setSelectedUser(user);
    setIsEditModalOpen(true);

    if (user.coins == null || user.resources == null) {
      const userId = String(user.attributes.id);
      try {
        const [coinsRes, resourcesRes] = await Promise.all([
          apiClient.GET('/api/users/{id}/coins', { params: { path: { id: userId } } }).then((res) => unwrapApiResponse(res, 'Failed to load user coins') as { coins?: number }),
          apiClient.GET('/api/users/{id}/resources', { params: { path: { id: userId } } }).then((res) => unwrapApiResponse(res, 'Failed to load user resources') as unknown as UserResources)
        ]);
        setSelectedUser({
          ...user,
          coins: coinsRes.coins || 0,
          resources: resourcesRes || { ram: 0, disk: 0, cpu: 0, servers: 0 }
        });
      } catch (error) {
        console.error('Error fetching user details:', error);
        setSelectedUser({
          ...user,
          coins: 0,
          resources: { ram: 0, disk: 0, cpu: 0, servers: 0 }
        });
      }
    }
  };

  const handleCreateUser = async (formData: UserFormData | null) => {
    if (!formData) {
      setIsCreateModalOpen(false);
      return;
    }

    try {
      setIsSubmitting(true);

      const userData = unwrapApiResponse(await apiClient.POST('/api/users', {
        body: {
          email: formData.email,
          username: formData.username,
          first_name: formData.first_name,
          last_name: formData.last_name,
          password: formData.password,
          root_admin: formData.admin
        },
      }), 'Failed to create user') as { data: { attributes: { id: number | string } } };

      // Wait for user creation to complete
      await new Promise(resolve => setTimeout(resolve, 1000));

      const createdUserId = String(userData.data.attributes.id);

      // Update resources and coins
      await Promise.all([
        apiClient.PATCH('/api/users/{id}/resources', {
          params: { path: { id: createdUserId } },
          body: {
            ram: formData.ram,
            disk: formData.disk,
            cpu: formData.cpu,
            servers: formData.servers
          },
        }).then((res) => unwrapApiResponse(res, 'Failed to update user resources')),
        apiClient.PATCH('/api/users/{id}/coins', {
          params: { path: { id: createdUserId } },
          body: {
            coins: formData.coins
          },
        }).then((res) => unwrapApiResponse(res, 'Failed to update user coins'))
      ]);

      setIsCreateModalOpen(false);
      invalidateUserQueries();

      // Show success message
      toast({
        title: "Success",
        description: "User created successfully",
      });

    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to create user');

    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditUser = async (formData: UserFormData | null) => {
    if (!formData || !selectedUser) {
      setIsEditModalOpen(false);
      setSelectedUser(null);
      return;
    }

    const userId = String(selectedUser.attributes.id);

    try {
      setIsSubmitting(true);

      const updateData: {
        email: string;
        username: string;
        first_name: string;
        last_name: string;
        root_admin: boolean;
        password?: string;
      } = {
        email: formData.email,
        username: formData.username,
        first_name: formData.first_name,
        last_name: formData.last_name,
        root_admin: formData.admin
      };

      if (formData.password) {
        updateData.password = formData.password;
      }

      // Update user info
      unwrapApiResponse(await apiClient.PATCH('/api/users/{id}', {
        params: { path: { id: userId } },
        body: updateData,
      }), 'Failed to update user');

      // Update resources and coins
      await Promise.all([
        apiClient.PATCH('/api/users/{id}/resources', {
          params: { path: { id: userId } },
          body: {
            ram: formData.ram,
            disk: formData.disk,
            cpu: formData.cpu,
            servers: formData.servers
          },
        }).then((res) => unwrapApiResponse(res, 'Failed to update user resources')),
        apiClient.PATCH('/api/users/{id}/coins', {
          params: { path: { id: userId } },
          body: {
            coins: formData.coins
          },
        }).then((res) => unwrapApiResponse(res, 'Failed to update user coins'))
      ]);

      setIsEditModalOpen(false);
      setSelectedUser(null);
      invalidateUserQueries();

      // Show success message
      toast({
        title: "Success",
        description: "User updated successfully",
      });

    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to update user');

    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    try {
      unwrapApiResponse(await apiClient.DELETE('/api/users/{id}', {
        params: { path: { id: String(selectedUser.attributes.id) } },
      }), 'Failed to delete user');
      setIsDeleteDialogOpen(false);
      setSelectedUser(null);
      invalidateUserQueries();
      toast({
        title: "Success",
        description: "User deleted successfully",
      });

    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to delete user');

    }
  };

  const handleBanClick = (user: AdminUserWithDetails) => {
    setSelectedUser(user);
    setBanReason(user.ban?.reason || '');
    setIsBanDialogOpen(true);
  };

  const handleAllowlistClick = (user: AdminUserWithDetails) => {
    setSelectedUser(user);
    setAllowlistForm({ ipAddress: '', reason: '' });
    setIsAllowlistDialogOpen(true);
  };

  const handleOpenAltResolver = (initialQuery?: string) => {
    setAltResolverInitialQuery(initialQuery);
    setIsAltResolverOpen(true);
  };

  const handleAddAllowlistEntry = async () => {
    if (!selectedUser) {
      return;
    }

    try {
      setIsSubmitting(true);
      unwrapApiResponse(await apiClient.POST('/api/users/{id}/anti-vpn-allowlist', {
        params: { path: { id: String(selectedUser.attributes.id) } },
        body: allowlistForm,
      }), 'Failed to save anti-VPN exception');
      setAllowlistForm({ ipAddress: '', reason: '' });
      queryClient.invalidateQueries({ queryKey: ['antiVpnAllowlist', selectedUser.attributes.id] });
      toast({
        title: 'Success',
        description: 'Anti-VPN exception saved',
      });
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to save anti-VPN exception');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveAllowlistEntry = async (entryId: string) => {
    if (!selectedUser) {
      return;
    }

    try {
      setIsSubmitting(true);
      unwrapApiResponse(await apiClient.DELETE('/api/users/{id}/anti-vpn-allowlist/{entryId}', {
        params: { path: { id: String(selectedUser.attributes.id), entryId } },
      }), 'Failed to remove anti-VPN exception');
      queryClient.invalidateQueries({ queryKey: ['antiVpnAllowlist', selectedUser.attributes.id] });
      toast({
        title: 'Success',
        description: 'Anti-VPN exception removed',
      });
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to remove anti-VPN exception');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBanUser = async () => {
    if (!selectedUser) {
      return;
    }

    try {
      setIsSubmitting(true);
      unwrapApiResponse(await apiClient.POST('/api/users/{id}/ban', {
        params: { path: { id: String(selectedUser.attributes.id) } },
        body: {
          reason: banReason,
        },
      }), 'Failed to ban user');

      setIsBanDialogOpen(false);
      setSelectedUser(null);
      setBanReason('');
      invalidateUserQueries();
      toast({
        title: 'Success',
        description: 'User banned successfully',
      });
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to ban user');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnbanUser = async (user: AdminUserWithDetails) => {
    try {
      setIsSubmitting(true);
      unwrapApiResponse(await apiClient.DELETE('/api/users/{id}/ban', {
        params: { path: { id: String(user.attributes.id) } },
      }), 'Failed to unban user');
      invalidateUserQueries();
      toast({
        title: 'Success',
        description: 'User unbanned successfully',
      });
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to unban user');
    } finally {
      setIsSubmitting(false);
    }
  };

  const allowlistEntries = allowlistData?.entries || [];
  const allowlistAudits = allowlistEntries.flatMap((entry) => entry.audits || []);

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Users</h1>
          <p className="text-sm text-neutral-500">Manage user accounts and permissions</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => handleOpenAltResolver(undefined)}>
            <ShieldAlert className="w-4 h-4 mr-2 text-amber-400" />
            Resolve Alt / IP Ban
          </Button>
          <Button onClick={() => setIsCreateModalOpen(true)}>
            <UserPlus className="w-4 h-4 mr-2" />
            New User
          </Button>
        </div>
      </div>


      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Users</CardTitle>
            <div className="flex gap-4">
              <Input
                placeholder="Search users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64"
              />
              <Select value={perPage} onValueChange={setPerPage}>
                <SelectTrigger className="w-36">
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
          <div className="min-w-[800px]">
            <div className="overflow-x-auto"><Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Purchased Resources</TableHead>
                  <TableHead>Coins</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingUsers ? (
                  [...Array(5)].map((_, i) => (
                    <TableRow key={`user-skeleton-${i + 1}`}>
                      <TableCell><Skeleton className="h-6 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-48" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-64" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                    </TableRow>
                  ))
                ) : (
                  usersWithDetails.map(user => (
                    <TableRow key={user.attributes.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback>
                              {user.attributes.username.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium flex items-center gap-2">
                              {user.attributes.username}
                              {user.attributes.root_admin && (
                                <HoverCard>
                                  <HoverCardTrigger>
                                    <Badge variant="default" className="bg-red-500">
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
                            <div className="text-sm text-neutral-500">
                              {user.attributes.first_name} {user.attributes.last_name}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{user.attributes.email}</div>
                      </TableCell>
                      <TableCell>
                        {user.resources == null ? (
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-36" />
                            <Skeleton className="h-4 w-36" />
                            <Skeleton className="h-4 w-36" />
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <ResourceInfo
                              label="Memory"
                              icon={MemoryStick}
                              total={user.resources?.ram || 0}
                              unit="MB"
                            />
                            <ResourceInfo
                              label="Storage"
                              icon={HardDrive}
                              total={user.resources?.disk || 0}
                              unit="MB"
                            />
                            <ResourceInfo
                              label="CPU"
                              icon={Cpu}
                              total={user.resources?.cpu || 0}
                              unit="%"
                            />
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <div className="text-sm text-neutral-500">
                            {user.coins == null ? (
                              <Skeleton className="h-4 w-20" />
                            ) : (
                              `${(user.coins || 0).toFixed(2)} coins`
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-2">
                          <Badge variant={user.ban?.isBanned ? "destructive" : user.attributes.root_admin ? "destructive" : "outline"}>
                            {user.ban?.isBanned ? "Banned" : user.attributes.root_admin ? "Administrator" : "User"}
                          </Badge>
                          {user.ban?.isBanned && (
                            <div className="max-w-[220px] text-xs text-neutral-500">
                              By {user.ban?.bannedByUsername || 'Unknown staff'}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuLabel>
                                User Actions
                              </DropdownMenuLabel>
                              <DropdownMenuItem onClick={() => handleEditClick(user)}>
                                <Edit className="w-4 h-4 mr-2" />
                                Edit User
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleAllowlistClick(user)}>
                                <Shield className="w-4 h-4 mr-2 text-sky-400" />
                                Anti-VPN Allowlist
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleOpenAltResolver(String(user.attributes.id))}>
                                <ShieldAlert className="w-4 h-4 mr-2 text-amber-400" />
                                {user.ban?.isBanned ? 'Resolve Alt & Unban' : 'Resolve Alt / IP Conflict'}
                              </DropdownMenuItem>
                              {user.ban?.isBanned ? (
                                <DropdownMenuItem onClick={() => handleUnbanUser(user)}>
                                  <Shield className="w-4 h-4 mr-2 text-emerald-500" />
                                  Unban User
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onClick={() => handleBanClick(user)}>
                                  <Ban className="w-4 h-4 mr-2 text-amber-500" />
                                  Ban User
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => {
                                setSelectedUser(user);
                                setIsDeleteDialogOpen(true);
                              }}>
                                <Trash className="w-4 h-4 mr-2 text-red-500" />
                                Delete User
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table></div>
          </div>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            perPage={perPageNum}
            total={filteredUsers.length}
            hasNextPage={currentPage < totalPages}
            hasPrevPage={currentPage > 1}
            onPageChange={setCurrentPage}
          />
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New User</DialogTitle>
            <DialogDescription>
              Create a new user account with specified permissions and resources.
            </DialogDescription>
          </DialogHeader>
          <UserForm
            onSubmit={handleCreateUser}
            isSubmitting={isSubmitting}
          />
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User - {selectedUser?.attributes?.username}</DialogTitle>
            <DialogDescription>
              Modify user account settings, permissions, and resources.
            </DialogDescription>
          </DialogHeader>
          <UserForm
            user={selectedUser}
            onSubmit={handleEditUser}
            isSubmitting={isSubmitting}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={isBanDialogOpen} onOpenChange={setIsBanDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ban User - {selectedUser?.attributes?.username}</DialogTitle>
            <DialogDescription>
              This blocks every protected request and redirects the user to the dedicated ban page.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="ban-reason" className="text-sm font-medium">Ban reason</label>
              <Textarea
                id="ban-reason"
                value={banReason}
                onChange={(event) => setBanReason(event.target.value)}
                placeholder="Explain why this account is banned"
                rows={6}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsBanDialogOpen(false);
                  setSelectedUser(null);
                  setBanReason('');
                }}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleBanUser}
                disabled={isSubmitting || banReason.trim().length < 3}
              >
                <Ban className="w-4 h-4 mr-2" />
                {isSubmitting ? 'Applying ban...' : 'Confirm Ban'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAllowlistDialogOpen} onOpenChange={setIsAllowlistDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Anti-VPN Allowlist - {selectedUser?.attributes?.username}</DialogTitle>
            <DialogDescription>
              Allow one exact IP address for this user during login checks only. A reason is required and every change is audited.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-[180px_1fr]">
              <div className="space-y-2">
                <label htmlFor="anti-vpn-ip" className="text-sm font-medium">IP address</label>
                <Input
                  id="anti-vpn-ip"
                  value={allowlistForm.ipAddress}
                  onChange={(event) => setAllowlistForm({ ...allowlistForm, ipAddress: event.target.value })}
                  placeholder="203.0.113.10"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="anti-vpn-reason" className="text-sm font-medium">Reason</label>
                <Textarea
                  id="anti-vpn-reason"
                  value={allowlistForm.reason}
                  onChange={(event) => setAllowlistForm({ ...allowlistForm, reason: event.target.value })}
                  placeholder="False positive confirmed by support ticket..."
                  rows={3}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={handleAddAllowlistEntry}
                disabled={isSubmitting || allowlistForm.ipAddress.trim().length === 0 || allowlistForm.reason.trim().length < 3}
              >
                <Shield className="w-4 h-4 mr-2" />
                {isSubmitting ? 'Saving...' : 'Save Exception'}
              </Button>
            </div>

            <Tabs defaultValue="entries">
              <TabsList className="flex flex-wrap h-auto gap-1 bg-transparent p-0">
                <TabsTrigger value="entries">Allowed IPs</TabsTrigger>
                <TabsTrigger value="audit">Audit History</TabsTrigger>
              </TabsList>

              <TabsContent value="entries" className="space-y-3">
                {loadingAllowlist ? (
                  <Skeleton className="h-24 w-full" />
                ) : allowlistEntries.length > 0 ? (
                  allowlistEntries.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-neutral-800 bg-neutral-950/40 p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="font-mono text-xs border border-neutral-700/80 select-all">{entry.ipAddress}</Badge>
                            <span className="text-xs text-neutral-500">{entry.users?.length || 0} linked user(s)</span>
                          </div>
                          <p className="text-sm text-neutral-300">{entry.reason}</p>
                          <p className="text-xs text-neutral-500">
                            Created by {entry.createdByUsername || 'Unknown'} on {new Date(entry.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleRemoveAllowlistEntry(entry.id)}
                          disabled={isSubmitting}
                        >
                          <Trash className="w-4 h-4 mr-2" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <Alert>
                    <Info className="h-4 w-4" />
                    <AlertDescription>No anti-VPN exceptions are linked to this user.</AlertDescription>
                  </Alert>
                )}
              </TabsContent>

              <TabsContent value="audit">
                <ScrollArea className="h-64 rounded-lg border border-neutral-800 p-3">
                  <div className="space-y-3">
                    {allowlistAudits.length > 0 ? (
                      allowlistAudits.map((audit) => (
                        <div key={audit.id} className="rounded-md bg-neutral-950/50 p-3 text-sm">
                          <div className="flex items-center justify-between gap-3">
                            <Badge variant="outline">{audit.action}</Badge>
                            <span className="text-xs text-neutral-500">{new Date(audit.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="mt-2 text-neutral-300">
                            {audit.actorUsername || 'Unknown staff'} from <span className="font-mono text-neutral-200">{audit.actorIpAddress || 'unknown IP'}</span>
                          </p>
                          {audit.newValue?.reason && (
                            <p className="mt-1 text-xs text-neutral-500">Reason: {audit.newValue.reason}</p>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-neutral-500">No audit events yet.</p>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {selectedUser?.attributes?.username}? This action cannot be undone,
              and all associated servers will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteUser} className="bg-red-500 hover:bg-red-600">
              Delete User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AltConflictDialog
        open={isAltResolverOpen}
        onOpenChange={setIsAltResolverOpen}
        initialQuery={altResolverInitialQuery}
        onResolved={invalidateUserQueries}
      />
    </div>
  );
}
