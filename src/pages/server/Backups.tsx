import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { formatBytes, formatDate } from '@/lib/format';
import { apiClient, unwrapApiResponse, getApiErrorMessage, showApiErrorToast } from '@/lib/api';

interface BackupItem {
  attributes: {
    id?: string | number;
    uuid?: string;
    name?: string;
    status?: string;
    size_bytes?: number;
    bytes?: number;
    is_successful?: boolean;
    created_at?: string;
  };
}

interface BackupsResponse {
  data?: BackupItem[];
  meta?: {
    backup_count?: number;
    backup_limit?: number;
  };
}

type BackupStatusLabel = 'Creating' | 'Restoring' | 'Failed' | 'Completed';

const BackupsPage = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [backupCount, setBackupCount] = useState(0);
  const [backupLimit, setBackupLimit] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newBackupName, setNewBackupName] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  const isEmpty = backupCount === 0 && !loading && !error;
  const isAtLimit = typeof backupLimit === 'number' && backupLimit > 0 && backupCount >= backupLimit;
  const isDisabledByPlan = backupLimit === 0;

  const getBackupKey = (backup: BackupItem): string => String(backup?.attributes?.id ?? backup?.attributes?.uuid ?? '');

  const fetchBackups = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    setError(null);
    if (!silent) {
      setLoading(true);
    }
    try {
      const data = unwrapApiResponse(await apiClient.GET('/api/server/{id}/backups', {
        params: { path: { id } },
      })) as BackupsResponse | undefined;
      const list = Array.isArray(data?.data) ? data.data : [];
      setBackups(list);
      setBackupCount(data?.meta?.backup_count ?? list.length);
      if (typeof data?.meta?.backup_limit === 'number') {
        setBackupLimit(data.meta.backup_limit);
      }
      setLoading(false);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to fetch backups. Please try again later.'));
      setLoading(false);
      console.error(err);
    }
  }, [id]);

  const handleCreateBackup = async () => {
    setCreateLoading(true);
    try {
      const payload = newBackupName.trim() ? { name: newBackupName.trim() } : {};
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/backups', {
        params: { path: { id } },
        body: payload,
      }));
      await fetchBackups({ silent: true });
      setNewBackupName('');
      setIsCreateModalOpen(false);
      toast({
        title: "Success",
        description: "Backup creation has been started.",
      });
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to create backup. Please try again later.');
      console.error(err);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleDeleteBackup = async (backup: BackupItem) => {
    const backupKey = getBackupKey(backup);
    try {
      unwrapApiResponse(await apiClient.DELETE('/api/server/{id}/backups/{backupId}', {
        params: { path: { id, backupId: backupKey } },
      }));
      await fetchBackups({ silent: true });
      toast({
        title: "Success",
        description: "Backup deleted successfully.",
      });
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to delete backup. Please try again later.');
      console.error(err);
    }
  };

  const handleDownloadBackup = async (backup: BackupItem) => {
    const backupKey = getBackupKey(backup);
    try {
      const data = unwrapApiResponse(await apiClient.GET('/api/server/{id}/backups/{backupId}/download', {
        params: { path: { id, backupId: backupKey } },
      })) as { attributes: { url: string } };
      window.open(data.attributes.url, '_blank');
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to generate backup download link.');
      console.error('Failed to generate download link:', err);
    }
  };

  const handleRestoreBackup = async (backup: BackupItem) => {
    const backupKey = getBackupKey(backup);
    try {
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/backups/{backupId}/restore', {
        params: { path: { id, backupId: backupKey } },
      }));
      toast({
        title: "Restore Started",
        description: `Restoring backup "${backup.attributes.name || backupKey}". Your server may restart during restore.`,
      });
      fetchBackups();
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to restore backup. Please try again later.');
      console.error('Failed to restore backup:', err);
    }
  };

  const getBackupStatus = (backup: BackupItem): BackupStatusLabel => {
    const status = String(backup.attributes.status || '').toLowerCase();
    const bytes = backup.attributes.size_bytes ?? backup.attributes.bytes ?? 0;
    if (status === 'creating') return 'Creating';
    if (status === 'restoring') return 'Restoring';
    if (status === 'failed') return 'Failed';
    if (status === 'completed' || backup.attributes.is_successful) return 'Completed';
    if (!backup.attributes.is_successful && bytes === 0) {
      return 'Creating';
    }
    return 'Failed';
  };

  useEffect(() => {
    fetchBackups({ silent: false });
    const interval = setInterval(() => fetchBackups({ silent: true }), 60000);
    return () => clearInterval(interval);
  }, [fetchBackups]);

  useEffect(() => {
    if (!isCreateModalOpen) {
      setCreateLoading(false);
    }
  }, [isCreateModalOpen]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Backups</h1>
          {typeof backupLimit === 'number' && (
            <p className="text-sm text-neutral-400 mt-1">
              {backupCount} / {backupLimit} backup slots used
            </p>
          )}
        </div>
        <Button
          onClick={() => setIsCreateModalOpen(true)}
          disabled={loading || isAtLimit || isDisabledByPlan}
          className={(isAtLimit || isDisabledByPlan) ? "bg-neutral-600 border-neutral-600 text-neutral-400 cursor-not-allowed hover:bg-neutral-600 hover:text-neutral-400" : ""}
        >
          <Plus className="w-4 h-4 mr-2" />
          Create Backup
        </Button>
      </div>

      <Card className="border-neutral-800/50">
        <CardHeader>
          <CardTitle className="text-base">Server backups</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center min-h-[200px]">
              <RefreshCw className="w-6 h-6 text-neutral-400 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-center min-h-[200px] text-red-400">
              {error}
            </div>
          ) : isEmpty ? (
            <div className="flex flex-col items-center justify-center min-h-[200px] text-neutral-400">
              <p className="text-lg mb-2">No backups found</p>
              <p className="text-sm">Create your first backup to protect your server data.</p>
            </div>
          ) : (
            <ScrollArea className="h-[600px]">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {backups.map((backup) => {
                      const statusLabel = getBackupStatus(backup);
                      const bytes = backup.attributes.size_bytes ?? backup.attributes.bytes ?? 0;
                      return (
                        <TableRow key={getBackupKey(backup)}>
                          <TableCell>{backup.attributes.name || 'Backup'}</TableCell>
                          <TableCell>{bytes === 0 ? (statusLabel === 'Failed' ? '0 B' : 'Pending') : formatBytes(bytes)}</TableCell>
                          <TableCell>{formatDate(backup.attributes.created_at, { fallback: 'N/A' })}</TableCell>
                          <TableCell>
                            <div className="flex items-center">
                              {(statusLabel === 'Creating' || statusLabel === 'Restoring') && (
                                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                              )}
                              {statusLabel}
                            </div>
                          </TableCell>
                          <TableCell className="space-x-2 whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleDownloadBackup(backup)}
                              disabled={statusLabel !== 'Completed'}
                            >
                              <Download className="w-4 h-4 mr-2" />
                              Download
                            </Button>
                            <ConfirmDialog
                              title="Restore Backup"
                              description={`Restore "${backup.attributes.name || 'this backup'}"? Existing server files may be overwritten.`}
                              confirmText="Restore"
                              onConfirm={() => handleRestoreBackup(backup)}
                              trigger={
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={statusLabel !== 'Completed'}
                                >
                                  <RotateCcw className="w-4 h-4 mr-2" />
                                  Restore
                                </Button>
                              }
                            />
                            <ConfirmDialog
                              title="Delete Backup"
                              description="Are you sure you want to delete this backup? This action cannot be undone."
                              confirmText="Delete"
                              variant="destructive"
                              onConfirm={() => handleDeleteBackup(backup)}
                              trigger={
                                <Button
                                  size="sm"
                                  variant="destructive"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Delete
                                </Button>
                              }
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Backup</DialogTitle>
            <DialogDescription>
              Create a new Skyport backup archive of your server. This may take some time depending on server disk usage.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input
              placeholder="Optional backup name (e.g. Pre-update snapshot)"
              value={newBackupName}
              onChange={(e) => setNewBackupName(e.target.value)}
              maxLength={255}
            />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setIsCreateModalOpen(false)} className="text-white hover:text-white">
              Cancel
            </Button>
            <Button onClick={handleCreateBackup} disabled={createLoading}>
              {createLoading ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Create Backup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BackupsPage;
