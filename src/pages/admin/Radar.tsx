import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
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
  Plus,
  Trash,
  RefreshCw,
  Server,
  Activity,
  Shield,
  Info
} from 'lucide-react';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';

interface RadarNodeStats {
  total_detections?: number;
  recent_detections?: number;
  detection_types?: Record<string, number>;
}

interface RadarNode {
  id: string;
  name: string;
  fqdn: string;
  port: string | number;
  webhookUrl?: string;
  status?: string;
  stats?: RadarNodeStats;
}

interface RadarNodeFormData {
  name: string;
  fqdn: string;
  port: string;
  webhookUrl: string;
}

interface NodeFormProps {
  node?: RadarNode | null;
  onSubmit: (data: RadarNodeFormData | null) => void;
  isSubmitting: boolean;
}

interface NodeDetailsProps {
  node: RadarNode | null;
  onClose: () => void;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

// Node Form Component
function NodeForm({ node, onSubmit, isSubmitting }: NodeFormProps) {
  const [formData, setFormData] = useState<RadarNodeFormData>({
    name: node?.name || '',
    fqdn: node?.fqdn || '',
    port: node?.port !== undefined ? String(node.port) : '',
    webhookUrl: node?.webhookUrl || ''
  });

  return (
    <div className="grid gap-6 py-4">
      <div className="grid gap-4">
        <div className="space-y-2">
          <label className="text-sm font-medium text-white">Node Name</label>
          <Input
            value={formData.name}
            onChange={e => setFormData({ ...formData, name: e.target.value })}
            placeholder="Production Node 1"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium text-white">FQDN / IP Address</label>
          <Input
            value={formData.fqdn}
            onChange={e => setFormData({ ...formData, fqdn: e.target.value })}
            placeholder="radar.example.com"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium text-white">Port</label>
          <Input
            type="number"
            value={formData.port}
            onChange={e => setFormData({ ...formData, port: e.target.value })}
            placeholder="8080"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium text-white">Webhook URL (Optional)</label>
          <Input
            value={formData.webhookUrl}
            onChange={e => setFormData({ ...formData, webhookUrl: e.target.value })}
            placeholder="https://discord.com/api/webhooks/..."
          />
        </div>
      </div>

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
            <>Save Changes</>
          )}
        </Button>
      </div>
    </div>
  );
}

// Node Details Component
function NodeDetails({ node, onClose }: NodeDetailsProps) {
  const { data: nodeDetails } = useQuery<RadarNode>({
    queryKey: ['node', node?.id],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/radar/nodes/{id}', {
      params: { path: { id: node?.id ?? '' } },
    }), 'Failed to load node details') as unknown as RadarNode,
    enabled: !!node?.id,
    refetchInterval: 30000
  });

  return (
    <Dialog open={!!node} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Server className="w-5 h-5" />
            Node Details - {node?.name}
          </DialogTitle>
          <DialogDescription>
            View detailed information and statistics for this Radar node
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Basic Information */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Node Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-sm font-medium text-neutral-500">Status</div>
                  <Badge variant={nodeDetails?.status === 'online' ? 'outline' : 'destructive'}>
                    {nodeDetails?.status || 'Unknown'}
                  </Badge>
                </div>
                <div>
                  <div className="text-sm font-medium text-neutral-500">Address</div>
                  <div>{node?.fqdn}:{node?.port}</div>
                </div>
                {node?.webhookUrl && (
                  <div className="col-span-2">
                    <div className="text-sm font-medium text-neutral-500">Webhook URL</div>
                    <div className="font-mono text-sm truncate">{node?.webhookUrl}</div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Statistics */}
          {nodeDetails?.status === 'online' && nodeDetails?.stats && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Detection Statistics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <div className="text-sm font-medium text-neutral-500">Total Detections</div>
                    <div className="text-2xl font-bold">
                      {nodeDetails.stats.total_detections?.toLocaleString() || 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-neutral-500">Recent Detections</div>
                    <div className="text-2xl font-bold">
                      {nodeDetails.stats.recent_detections?.toLocaleString() || 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-neutral-500">Detection Types</div>
                    <div className="text-2xl font-bold">
                      {Object.keys(nodeDetails.stats.detection_types || {}).length}
                    </div>
                  </div>
                </div>

                {nodeDetails.stats.detection_types && (
                  <div className="mt-6">
                    <div className="text-sm font-medium text-neutral-500 mb-2">Detection Breakdown</div>
                    <ScrollArea className="h-48">
                      <div className="space-y-2">
                        {Object.entries(nodeDetails.stats.detection_types).map(([type, count]) => (
                          <div key={type} className="flex justify-between items-center">
                            <span className="font-mono text-sm">{type}</span>
                            <Badge variant="secondary">{count.toLocaleString()}</Badge>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Main Component
export default function RadarPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedNode, setSelectedNode] = useState<RadarNode | null>(null);
  const [viewingNode, setViewingNode] = useState<RadarNode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: nodes, isLoading } = useQuery<RadarNode[]>({
    queryKey: ['radar-nodes'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/radar/nodes'), 'Failed to load Radar nodes') as unknown as RadarNode[],
    refetchInterval: 30000
  });

  const handleCreateNode = async (formData: RadarNodeFormData | null) => {
    if (!formData) {
      setIsCreateModalOpen(false);
      return;
    }

    try {
      setIsSubmitting(true);

      unwrapApiResponse(await apiClient.POST('/api/radar/nodes', {
        body: {
          name: formData.name,
          fqdn: formData.fqdn,
          port: Number(formData.port),
          ...(formData.webhookUrl ? { webhookUrl: formData.webhookUrl } : {}),
        },
      }), 'Failed to create node');

      setIsCreateModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['radar-nodes'] });
      toast({ title: 'Success', description: 'Node created successfully' });
    } catch (err) {
      toast({ title: 'Error', description: getErrorMessage(err, 'Failed to create node'), variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteNode = async () => {
    if (!selectedNode) return;
    try {
      unwrapApiResponse(await apiClient.DELETE('/api/radar/nodes/{id}', {
        params: { path: { id: selectedNode.id } },
      }), 'Failed to delete node');
      setIsDeleteDialogOpen(false);
      setSelectedNode(null);
      queryClient.invalidateQueries({ queryKey: ['radar-nodes'] });
      toast({ title: 'Success', description: 'Node deleted successfully' });
    } catch (err) {
      toast({ title: 'Error', description: getErrorMessage(err, 'Failed to delete node'), variant: 'destructive' });
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Radar</h1>
          <p className="text-sm text-neutral-500">Manage and monitor your Radar 6 nodes</p>
        </div>
        <Button onClick={() => setIsCreateModalOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Add Node
        </Button>
      </div>


      {/* Nodes List */}
      <Card>
        <CardHeader>
          <CardTitle>Radar Nodes</CardTitle>
          <CardDescription>
            Active detection nodes in your network
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto"><Table>
            <TableHeader>
              <TableRow>
                <TableHead>Node</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Total Detections</TableHead>
                <TableHead>Recent Activity</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                [...Array(3)].map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-6 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                  </TableRow>
                ))
              ) : !Array.isArray(nodes) || nodes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-neutral-500 py-8">
                    <div className="flex flex-col items-center gap-2">
                      <Shield className="w-8 h-8 text-neutral-400" />
                      <div>No Radar nodes found</div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsCreateModalOpen(true)}
                      >
                        Add Your First Node
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                Array.isArray(nodes) && nodes.map(node => (
                  <TableRow key={node.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{node.name}</div>
                        <div className="text-sm text-neutral-500">
                          {node.fqdn}:{node.port}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={node.status === 'online' ? 'outline' : 'destructive'}
                        className="capitalize"
                      >
                        {node.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {node.status === 'online' ? (
                        node.stats?.total_detections?.toLocaleString() || '0'
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell>
                      {node.status === 'online' ? (
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-green-500" />
                          {node.stats?.recent_detections || 0} recent
                        </div>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingNode(node)}
                        >
                          <Info className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedNode(node);
                            setIsDeleteDialogOpen(true);
                          }}
                        >
                          <Trash className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table></div>
        </CardContent>
      </Card>

      {/* Create Node Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Radar Node</DialogTitle>
            <DialogDescription>
              Add a new Radar detection node to your network
            </DialogDescription>
          </DialogHeader>
          <NodeForm
            onSubmit={handleCreateNode}
            isSubmitting={isSubmitting}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Node</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {selectedNode?.name}? This action cannot be undone,
              and all historical detection data will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteNode} className="bg-red-500 hover:bg-red-600">
              Delete Node
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Node Details Modal */}
      <NodeDetails
        node={viewingNode}
        onClose={() => setViewingNode(null)}
      />
    </div>
  );
}
