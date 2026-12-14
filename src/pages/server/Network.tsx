import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Trash2, RefreshCw, Copy, Check } from 'lucide-react';
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface AllocationItem {
  id: number;
  ip: string;
  alias?: string | null;
  port: number;
  is_primary?: boolean;
}

function getAllocationErrorDetail(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null || !('data' in err)) {
    return undefined;
  }
  const data = (err as { data?: { details?: { errors?: Array<{ detail?: string }> } } }).data;
  return data?.details?.errors?.[0]?.detail;
}

const AllocationsPage = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [allocations, setAllocations] = useState<AllocationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createLoading, setCreateLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [primaryLoading, setPrimaryLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const fetchAllocations = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = unwrapApiResponse(await apiClient.GET('/api/server/{id}/allocations', {
        params: { path: { id } },
      })) as AllocationItem[] | undefined;
      setAllocations(data ?? []);
    } catch (err) {
      setError('Failed to fetch allocations. Please try again later.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyAddress = async (address: string, allocId: number) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(address);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = address;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedId(allocId);
      toast({
        title: "Copied to clipboard",
        description: `Address ${address} copied.`,
      });
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy address:', err);
    }
  };

  const handleAddAllocation = async () => {
    setCreateLoading(true);
    try {
      const data = unwrapApiResponse(await apiClient.POST('/api/server/{id}/allocations', {
        params: { path: { id } },

      }));
      if (!data || typeof data.id !== 'number' || typeof data.ip !== 'string' || typeof data.port !== 'number') {
        throw new Error('Received an invalid allocation from the server.');
      }
      const allocation: AllocationItem = {
        ...data,
        id: data.id,
        ip: data.ip,
        port: data.port,
        alias: typeof data.alias === 'string' ? data.alias : null,
        is_primary: data.is_primary === true,
      };
      setAllocations((prev) => [...prev, allocation]);
      toast({ title: "Success", description: "Allocation created successfully." });
    } catch (err) {
      const errorDetail = getAllocationErrorDetail(err);
      toast({
        variant: "destructive",
        title: "Error",
        description: errorDetail || 'Failed to create allocation. Please try again later.'
      });
      console.error(err);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleDeleteAllocation = async (allocation: AllocationItem) => {
    setDeleteLoading(true);
    try {
      unwrapApiResponse(await apiClient.DELETE('/api/server/{id}/allocations/{allocationId}', {
        params: { path: { id, allocationId: allocation.id } },
      }));
      setAllocations((prev) => prev.filter(a => a.id !== allocation.id));
      toast({ title: "Success", description: "Allocation deleted successfully." });
    } catch (err) {
      const errorDetail = getAllocationErrorDetail(err);
      toast({
        variant: "destructive",
        title: "Error",
        description: errorDetail || 'Failed to delete allocation. Please try again later.'
      });
      console.error(err);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleSetPrimary = async (allocation: AllocationItem) => {
    setPrimaryLoading(true);
    try {
      unwrapApiResponse(await apiClient.POST('/api/server/{id}/allocations/{allocationId}/set-primary', {
        params: { path: { id, allocationId: allocation.id } },
      }));
      setAllocations((prev) => prev.map(a => ({
        ...a,
        is_primary: a.id === allocation.id
      })));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.servers.detail(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.servers.list() }),
      ]);
      toast({ title: "Success", description: "Primary allocation updated." });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to set primary allocation."
      });
      console.error(err);
    } finally {
      setPrimaryLoading(false);
    }
  };

  useEffect(() => {
    fetchAllocations();
  }, [id]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-white">Network</h1>
          <p className="text-sm text-neutral-400 mt-1">Manage IP and port allocations for this server.</p>
        </div>
        <ConfirmDialog
          trigger={
            <Button className="bg-white text-black hover:bg-neutral-200" disabled={createLoading}>
              {createLoading ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : null}
              New allocation
            </Button>
          }
          title="Add Allocation"
          description="A new allocation with a random port will be added to the server."
          confirmText="Add Allocation"
          onConfirm={handleAddAllocation}
        />
      </div>
      <Card className="bg-transparent border-none shadow-none">
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center min-h-[200px]">
              <RefreshCw className="w-6 h-6 text-neutral-400 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-center min-h-[200px] text-red-400">
              {error}
            </div>
          ) : (
            <ScrollArea className="h-[600px]">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-neutral-800">
                      <TableHead className="text-[10px] uppercase text-neutral-500 font-bold tracking-wider">Address</TableHead>
                      <TableHead className="text-[10px] uppercase text-neutral-500 font-bold tracking-wider">Host</TableHead>
                      <TableHead className="text-[10px] uppercase text-neutral-500 font-bold tracking-wider">Port</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allocations.map((allocation) => (
                      <TableRow key={allocation.id} className="hover:bg-neutral-900/50 border-neutral-800">
                        <TableCell>
                          <div className="flex items-center space-x-2 py-1">
                            <button
                              type="button"
                              onClick={() => handleCopyAddress(`${allocation.alias || allocation.ip}:${allocation.port}`, allocation.id)}
                              className="inline-flex items-center gap-1.5 font-bold text-white text-sm hover:text-neutral-200 group transition-colors select-none"
                              title="Click to copy address"
                            >
                              {allocation.alias || allocation.ip}:{allocation.port}
                              {copiedId === allocation.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-300 transition-colors shrink-0" />
                              )}
                            </button>
                            {allocation.is_primary && (
                              <Badge className="bg-emerald-500/10 text-emerald-400 border-none hover:bg-emerald-500/10 py-0 px-1.5 text-[9px] font-bold h-4">
                                PRIMARY
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-neutral-400 text-sm">{allocation.alias || allocation.ip}</TableCell>
                        <TableCell className="text-neutral-400 text-sm">{allocation.port}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end items-center space-x-6">
                            {!allocation.is_primary && (
                              <button
                                onClick={() => handleSetPrimary(allocation)}
                                disabled={primaryLoading}
                                className="text-sm text-neutral-400 hover:text-white transition-colors disabled:opacity-50"
                              >
                                Set primary
                              </button>
                            )}
                            <ConfirmDialog
                              trigger={
                                <button
                                  disabled={allocation.is_primary || deleteLoading}
                                  className="text-sm text-red-400/80 hover:text-red-400 transition-colors disabled:opacity-50 flex items-center"
                                >
                                  {deleteLoading ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                                  Delete
                                </button>
                              }
                              title="Delete Allocation"
                              description="Are you sure you want to delete this allocation?"
                              confirmText="Delete"
                              variant="destructive"
                              onConfirm={() => handleDeleteAllocation(allocation)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AllocationsPage;
