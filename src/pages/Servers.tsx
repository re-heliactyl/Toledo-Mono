import { getApiErrorObject } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { parseSkyportStats } from '@/lib/skyportStats';
import { queryKeys } from '@/lib/queryKeys';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Users
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '@/hooks/useSettings';
import { isAdsConfigBlocked as checkAdsConfigBlocked, useAds } from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';
import { AdBlockNotice } from '@/components/ads/AdBlockNotice';
import { AdSlot } from '@/components/ads/AdSlot';
import { HighRamPromoBanner, type BundlePromoStatus } from '@/components/ContextualPromoBanner';

interface EggItem {
  id: string;
  name: string;
  goldOnly?: boolean;
  nodeId?: string | number;
  minimum: {
    ram: number;
    disk: number;
    cpu: number;
  };
  maximum?: {
    ram?: number;
    disk?: number;
    cpu?: number;
  };
}

interface LocationItem {
  id: string;
  name: string;
}

interface NodeItem {
  id: string | number;
  name: string;
  locationId: string;
  fqdn?: string;
  online?: boolean;
  goldOnly?: boolean;
  serverCount?: number;
  maxServers?: number;
  allocated_resources?: {
    memory?: number;
    disk?: number;
  };
}

interface UserResources {
  remaining?: {
    ram?: number;
    disk?: number;
    cpu?: number;
  };
}

interface ServerStatsEntry {
  cpu: number;
  memory: number;
  disk: number;
}

interface OwnedServer {
  attributes: {
    id: string | number;
    identifier: string;
    name: string;
    suspended?: boolean;
    limits?: {
      memory?: number;
      cpu?: number;
      disk?: number;
    };
  };
}

interface SubuserServer {
  id: string;
  name: string;
}

interface WebSocketIncomingMessage {
  event?: string;
  args?: unknown[];
}

function CreateServerModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [egg, setEgg] = useState('');
  const [location, setLocation] = useState('');
  const [selectedNode, setSelectedNode] = useState('');
  const [ram, setRam] = useState('');
  const [disk, setDisk] = useState('');
  const [cpu, setCpu] = useState('');
  const [error, setError] = useState<{ message: string } | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [animationClass, setAnimationClass] = useState('');

  const [showEggDropdown, setShowEggDropdown] = useState(false);
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);

  const eggDropdownRef = useRef<HTMLDivElement | null>(null);
  const locationDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true);
      setTimeout(() => setAnimationClass('opacity-100'), 10);
    } else {
      setAnimationClass('opacity-0');
      setTimeout(() => {
        setIsVisible(false);
        setStep(1); // Reset step when closing
      }, 300);
    }
  }, [isOpen]);

  const { data: eggsData } = useQuery({
    queryKey: ['eggs'],
    queryFn: async () => {
      const data = unwrapApiResponse(await apiClient.GET('/api/eggs')) as unknown as { eggs?: EggItem[] } | EggItem[];
      return (Array.isArray(data) ? data : data?.eggs) ?? [];
    }
  });

  const { data: locations } = useQuery({
    queryKey: queryKeys.infrastructure.locations,
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/v5/locations')) as unknown as LocationItem[];
    }
  });

  const { data: nodes } = useQuery({
    queryKey: queryKeys.infrastructure.nodes,
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/v5/nodes')) as unknown as NodeItem[];
    },
    enabled: isOpen
  });

  const { data: userResources } = useQuery({
    queryKey: ['user-resources'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/v5/resources')) as unknown as UserResources;
    },
    enabled: isOpen
  });

  const { data: bundleStatus } = useQuery({
    queryKey: queryKeys.economy.bundles,
    queryFn: async () => {
      try {
        return unwrapApiResponse(await apiClient.GET('/api/bundles/status'));
      } catch {
        return null;
      }
    },
    enabled: isOpen
  });

  const hasGodPack = Boolean(bundleStatus?.hasGodPack);

  const selectedEgg = Array.isArray(eggsData) ? eggsData.find(e => e.id === egg) : null;

  // Optional node restriction applied seamlessly
  const eggRestrictedNode = (selectedEgg?.nodeId && Array.isArray(nodes))
    ? nodes.find(n => n.id?.toString() === selectedEgg.nodeId?.toString())
    : null;

  const availableLocations = Array.isArray(locations)
    ? locations.filter(l => {
        if (!eggRestrictedNode) return true;
        return l.id?.toString() === eggRestrictedNode.locationId?.toString();
      })
    : [];

  const selectedLocation = availableLocations.find(l => l.id === location) || null;
  const filteredNodes = Array.isArray(nodes)
    ? nodes.filter((n) => {
        if (n.locationId?.toString() !== selectedLocation?.id?.toString()) return false;
        if (eggRestrictedNode) return n.id?.toString() === eggRestrictedNode.id?.toString();
        return true;
      })
    : [];

  // Compute the max usable resources: remaining user quota, capped by egg maximum if set
  const remaining = userResources?.remaining ?? {};
  const eggMax = selectedEgg?.maximum ?? {};
  const maxRam  = eggMax?.ram  ? Math.min(remaining.ram  ?? 0, eggMax.ram)  : (remaining.ram  ?? 0);
  const maxDisk = eggMax?.disk ? Math.min(remaining.disk ?? 0, eggMax.disk) : (remaining.disk ?? 0);
  const maxCpu  = eggMax?.cpu  ? Math.min(remaining.cpu  ?? 0, eggMax.cpu)  : (remaining.cpu  ?? 0);

  // Handle clicks outside dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (!(event.target instanceof Node)) return;
      if (eggDropdownRef.current && !eggDropdownRef.current.contains(event.target)) {
        setShowEggDropdown(false);
      }
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(event.target)) {
        setShowLocationDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleNext = () => {
    if (step === 1) {
      const trimmedName = name.trim();
      if (!trimmedName) return setError({ message: 'Server name is required' });
      if (trimmedName.length > 100) return setError({ message: 'Server name cannot exceed 100 characters' });
      if (!/^[a-zA-Z0-9\s\-_.]+$/.test(trimmedName)) {
        return setError({ message: 'Server name can only contain letters, numbers, spaces, hyphens, underscores, and periods' });
      }
      if (!egg) return setError({ message: 'Software selection is required' });
      if (selectedEgg?.goldOnly && !hasGodPack) {
        return setError({ message: 'This software is reserved for God Pack subscribers only. Please choose another software or acquire the God Pack.' });
      }
      if (eggRestrictedNode) {
        setLocation(eggRestrictedNode.locationId);
        setSelectedNode(eggRestrictedNode.id?.toString());
      }
    }
    if (step === 2) {
      if (!location) return setError({ message: 'Location is required' });
      if (!selectedNode) return setError({ message: 'Node selection is required' });
      if (selectedEgg?.nodeId && selectedNode?.toString() !== selectedEgg.nodeId?.toString()) {
        return setError({ message: 'The selected node is not available for this software.' });
      }
      const targetNode = Array.isArray(nodes) ? nodes.find(n => n.id?.toString() === selectedNode?.toString()) : null;
      if (targetNode?.goldOnly && !hasGodPack) {
        return setError({ message: 'This node is reserved for God Pack subscribers only. Please choose another node or acquire the God Pack.' });
      }
      if (targetNode?.maxServers && Number(targetNode.serverCount || 0) >= Number(targetNode.maxServers)) {
        return setError({ message: `This node has reached its maximum server limit (${targetNode.serverCount}/${targetNode.maxServers}). Please choose another node.` });
      }
    }
    if (step === 3) {
      if (!ram || !disk || !cpu) return setError({ message: 'Resource values are required' });
      if (selectedEgg) {
        if (parseInt(ram) < selectedEgg.minimum.ram) return setError({ message: `Minimum RAM required is ${selectedEgg.minimum.ram}MB` });
        if (parseInt(disk) < selectedEgg.minimum.disk) return setError({ message: `Minimum Disk required is ${selectedEgg.minimum.disk}MB` });
        if (parseInt(cpu) < selectedEgg.minimum.cpu) return setError({ message: `Minimum CPU required is ${selectedEgg.minimum.cpu}%` });
      }
    }
    setError(null);
    setStep(step + 1);
  };

  const handleBack = () => {
    setError(null);
    setStep(step - 1);
  };

  const handleLocationSelect = (nextLocation: string) => {
    setLocation(nextLocation);
    setSelectedNode('');
    setShowLocationDropdown(false);
  };

  const handleCreate = async () => {
    try {
      setError(null);
      if (selectedEgg?.goldOnly && !hasGodPack) {
        return setError({ message: 'This software is reserved for God Pack subscribers only. Please choose another software or acquire the God Pack.' });
      }
      if (selectedEgg?.nodeId && selectedNode?.toString() !== selectedEgg.nodeId?.toString()) {
        return setError({ message: 'The selected node is not available for this software.' });
      }
      setIsCreating(true);

      unwrapApiResponse(await apiClient.POST('/api/v5/servers', {
        body: {
          name: name.trim(),
          egg,
          nodeId: parseInt(selectedNode),
          ram: parseInt(ram),
          disk: parseInt(disk),
          cpu: parseInt(cpu)
        }
      }));

      onClose();
      window.location.reload();
    } catch (err) {
      const errObj = getApiErrorObject(err, 'Failed to create a server', { url: '/api/v5/servers' });
      setError(errObj);
    } finally {
      setIsCreating(false);
    }
  };

  if (!isOpen && !isVisible) return null;

  const steps = [
    { id: 1, name: 'Name & Software' },
    { id: 2, name: 'Node' },
    { id: 3, name: 'Resources' },
    { id: 4, name: 'Review' }
  ];

  return (
    <div className={`fixed inset-0 flex items-center justify-center z-50 transition-opacity duration-300 ${animationClass}`}>
      <div className="fixed inset-0 bg-[#0a0a0a]/90 backdrop-blur-sm" onClick={onClose}></div>
      <div className="relative w-full max-w-2xl p-8 bg-transparent text-white">

        {/* Progress Bar Header */}
        <div className="mb-10 relative">
          <div className="h-[2px] w-full bg-[#333] flex mb-4">
            {steps.map((s) => (
              <div
                key={s.id}
                className={`h-full transition-all duration-500 ${step >= s.id ? 'bg-[#00A3FF]' : 'bg-transparent'}`}
                style={{ width: '25%' }}
              />
            ))}
          </div>
          <div className="grid grid-cols-4 gap-4">
            {steps.map((s) => (
              <div key={s.id} className="space-y-1 text-left">
                <p className={`text-xs font-bold ${step >= s.id ? 'text-[#00A3FF]' : 'text-neutral-500'}`}>
                  Step {s.id}
                </p>
                <p className={`text-sm font-semibold ${step >= s.id ? 'text-white' : 'text-neutral-300'}`}>
                  {s.name}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="min-h-[250px]">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <label className="text-sm text-neutral-400 block font-medium">Server Name</label>
                  <input
                    placeholder="My Server"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full bg-[#1c1c1c] border border-[#333] focus:border-white focus:ring-1 focus:ring-white rounded-lg p-3 text-sm transition-all outline-none text-white placeholder:text-neutral-500"
                  />
                  <p className="text-[11px] text-neutral-500">Choose a descriptive name for your server</p>
                </div>

                <div className="space-y-2" ref={eggDropdownRef}>
                  <label className="text-sm text-neutral-400 block font-medium">Software</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowEggDropdown(!showEggDropdown)}
                      className="w-full bg-[#1c1c1c] border border-[#333] hover:border-neutral-500 rounded-lg p-3 text-left flex justify-between items-center transition-all text-sm"
                    >
                      <span className={egg ? "text-white flex items-center gap-2" : "text-neutral-500"}>
                        {selectedEgg ? selectedEgg.name : "Select a software type"}
                        {selectedEgg?.goldOnly && (
                          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            God Pack Only
                          </span>
                        )}
                      </span>
                      <ChevronRight className={`w-4 h-4 text-neutral-500 transition-transform duration-200 ${showEggDropdown ? 'rotate-90' : ''}`} />
                    </button>
                    {showEggDropdown && (
                      <div className="absolute z-20 mt-1 w-full bg-[#1c1c1c] border border-[#333] rounded-lg shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                        {Array.isArray(eggsData) && eggsData.map(e => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => {
                              if (e.goldOnly && !hasGodPack) {
                                setError({ message: 'This software is reserved for God Pack subscribers only. Please choose another software or acquire the God Pack.' });
                                return;
                              }
                              setError(null);
                              setEgg(e.id);
                              setShowEggDropdown(false);
                              if (e.nodeId) {
                                const target = Array.isArray(nodes) ? nodes.find(n => n.id?.toString() === e.nodeId?.toString()) : null;
                                if (target) {
                                  setLocation(target.locationId);
                                  setSelectedNode(target.id?.toString());
                                }
                              } else if (selectedEgg?.nodeId) {
                                setLocation('');
                                setSelectedNode('');
                              }
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-white/5 transition-colors flex justify-between items-center group ${egg === e.id ? 'bg-white/5' : ''}`}
                          >
                            <span className="text-sm text-neutral-200 group-hover:text-white flex items-center gap-2">
                              {e.name}
                              {e.goldOnly && (
                                <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                  God Pack Only
                                </span>
                              )}
                            </span>
                            {egg === e.id && <Check className="w-4 h-4 text-neutral-400" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-500">Select the software type you want to run on your server</p>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                <div className="space-y-2" ref={locationDropdownRef}>
                  <label className="text-sm text-neutral-400 block font-medium">Location</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowLocationDropdown(!showLocationDropdown)}
                      className="w-full bg-[#1c1c1c] border border-[#333] hover:border-neutral-500 rounded-lg p-3 text-left flex justify-between items-center transition-all text-sm"
                    >
                      <span className={location ? "text-white" : "text-neutral-500"}>
                        {selectedLocation ? selectedLocation.name : "Select a location"}
                      </span>
                      <ChevronRight className={`w-4 h-4 text-neutral-500 transition-transform duration-200 ${showLocationDropdown ? 'rotate-90' : ''}`} />
                    </button>
                    {showLocationDropdown && (
                      <div className="absolute z-20 mt-1 w-full bg-[#1c1c1c] border border-[#333] rounded-lg shadow-xl overflow-hidden">
                        <div className="p-2 border-b border-[#333]">
                          <p className="text-xs text-neutral-400 px-2">Select a location</p>
                        </div>
                         {Array.isArray(availableLocations) && availableLocations.map(l => (
                           <button
                             key={l.id}
                             onClick={() => handleLocationSelect(l.id)}
                             className={`w-full text-left px-4 py-3 hover:bg-white/5 transition-colors flex justify-between items-center ${location === l.id ? 'bg-white/5' : ''}`}
                           >
                            <span className="text-sm text-neutral-200">{l.name}</span>
                            {location === l.id && <Check className="w-4 h-4 text-neutral-400" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                   <p className="text-[11px] text-neutral-500">Choose a location, then select the exact node for your server</p>
                </div>

                {location && (
                  <div className="space-y-3 pt-2">
                     <p className="text-sm font-medium text-white">Select a node in this location</p>
                    <div className="flex gap-3 flex-wrap">
                      {filteredNodes.length > 0 ? filteredNodes.map(node => {
                        const serverCount = Number(node.serverCount || 0);
                        const maxServers = node.maxServers ? Number(node.maxServers) : null;
                        const isFull = Boolean(maxServers && serverCount >= maxServers);
                        const memUsed = node.allocated_resources?.memory || 0;
                        const diskUsed = node.allocated_resources?.disk || 0;

                        let dotColor = node.online === false || isFull ? 'bg-red-500' : 'bg-emerald-500';
                        let loadText = node.online === false ? 'Offline' : isFull ? 'Full' : 'Online';
                        if (node.online !== false && maxServers && !isFull) {
                          const usagePercent = (serverCount / maxServers) * 100;
                          if (usagePercent >= 85) {
                            dotColor = 'bg-[#f59e0b]';
                            loadText = 'Almost full';
                          }
                        }

                        const isGold = Boolean(node.goldOnly);
                        const isOffline = node.online === false;
                        const isLockedForUser = (isGold && !hasGodPack) || isFull || isOffline;

                        return (
                          <div
                            key={node.id}
                            onClick={() => {
                              if (isGold && !hasGodPack) {
                                setError({ message: `Node "${node.name}" is reserved for God Pack subscribers only.` });
                                return;
                              }
                              if (isOffline) {
                                setError({ message: `Node "${node.name}" is currently offline.` });
                                return;
                              }
                              if (isFull) {
                                setError({ message: `Node "${node.name}" has reached its server limit (${serverCount}/${maxServers}).` });
                                return;
                              }
                              setError(null);
                              setSelectedNode(node.id.toString());
                            }}
                            className={`bg-[#242424] border rounded-lg p-3 min-w-[80px] flex flex-col items-center justify-center relative transition-all group ${
                              isLockedForUser ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
                            } ${
                              selectedNode === node.id.toString()
                                ? (isGold ? 'border-amber-400 ring-1 ring-amber-400 bg-amber-500/10' : 'border-[#00A3FF] ring-1 ring-[#00A3FF]')
                                : isGold
                                  ? 'border-amber-500/40 hover:border-amber-400 bg-amber-500/[0.04]'
                                  : 'border-[#333] hover:border-neutral-500'
                            }`}
                          >
                            {isGold && (
                              <div className="absolute -top-2 left-1/2 -translate-x-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[9px] font-bold shadow-md uppercase tracking-wider whitespace-nowrap z-10">
                                {isGold && !hasGodPack ? <Lock className="w-2.5 h-2.5 text-black" /> : <Sparkles className="w-2.5 h-2.5 text-black" />}
                                Gold
                              </div>
                            )}
                            <p className="text-xs text-neutral-400 pointer-events-none mt-1">{node.name.split(' ')[0]}</p>
                            <p className="text-sm font-bold text-white pointer-events-none">{node.name.split(' ')[1] || node.id}</p>

                            {/* The status dot (using provided code) */}
                            <div
                              className={`absolute bottom-0 right-0 w-2.5 h-2.5 ${dotColor} transition-colors rounded-tl rounded-br-lg`}
                              style={{
                                backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 1px, rgba(0, 0, 0, 0.1) 1px, rgba(0, 0, 0, 0.1) 2px), repeating-linear-gradient(-45deg, transparent, transparent 1px, rgba(255, 255, 255, 0.1) 1px, rgba(255, 255, 255, 0.1) 2px)'
                              }}
                            ></div>

                            {/* Tooltip */}
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 hidden group-hover:block w-56 bg-[#f4f4f5] text-black p-4 rounded-xl shadow-2xl text-xs z-50 text-left cursor-default pointer-events-none">
                              <p className="font-bold text-sm text-black">{node.name}</p>
                              {node.fqdn && <p className="text-neutral-500 mb-2 truncate">{node.fqdn}</p>}

                              <div className="border-t border-neutral-300 my-2"></div>

                              <p className="text-neutral-500 mb-0.5">Servers</p>
                              <p className="font-bold text-black">
                                {serverCount} {maxServers ? `/ ${maxServers}` : '(Unlimited)'}
                              </p>

                              <div className="border-t border-neutral-300 my-2"></div>

                              <p className="text-neutral-500 mb-0.5">Allocated Memory</p>
                              <p className="font-bold text-black">
                                {memUsed ? formatBytes(memUsed * 1024 * 1024) : '0 B'}
                              </p>

                              <div className="border-t border-neutral-300 my-2"></div>

                              <p className="text-neutral-500 mb-0.5">Allocated Disk</p>
                              <p className="font-bold text-black">
                                {diskUsed ? formatBytes(diskUsed * 1024 * 1024) : '0 B'}
                              </p>

                              {isGold && (
                                <>
                                  <div className="border-t border-neutral-300 my-2"></div>
                                  <div className="flex items-center gap-1.5 text-amber-800 font-bold text-[11px]">
                                    <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    <span>Gold Only (God Pack)</span>
                                  </div>
                                  <p className="text-[10px] text-neutral-600 mt-0.5">
                                    {!hasGodPack ? 'This node is reserved for God Pack subscribers only.' : 'Unlocked with your God Pack!'}
                                  </p>
                                </>
                              )}

                              <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#f4f4f5] rotate-45"></div>

                              {/* Status Badge */}
                              <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-white px-2 py-1 rounded shadow-md text-[10px] font-bold whitespace-nowrap text-black border border-neutral-200">
                                {loadText}
                              </div>
                            </div>
                          </div>
                        );
                      }) : (
                        <p className="text-sm text-neutral-500 italic">No nodes found.</p>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm text-neutral-400 block font-medium">Memory (MiB)</label>
                    <input
                      type="number"
                      placeholder={maxRam ? String(maxRam) : '0'}
                      value={ram}
                      onChange={e => setRam(e.target.value)}
                      className="w-full bg-[#1c1c1c] border border-[#333] focus:border-white focus:ring-1 focus:ring-white rounded-lg p-3 text-sm transition-all outline-none text-white font-medium"
                    />
                    <p className="text-[11px] text-neutral-500">RAM allocation</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-neutral-400 block font-medium">Disk (MiB)</label>
                    <input
                      type="number"
                      placeholder={maxDisk ? String(maxDisk) : '0'}
                      value={disk}
                      onChange={e => setDisk(e.target.value)}
                      className="w-full bg-[#1c1c1c] border border-[#333] focus:border-white focus:ring-1 focus:ring-white rounded-lg p-3 text-sm transition-all outline-none text-white font-medium"
                    />
                    <p className="text-[11px] text-neutral-500">Storage/disk space</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-neutral-400 block font-medium">CPU (%)</label>
                    <input
                      type="number"
                      placeholder={maxCpu ? String(maxCpu) : '0'}
                      value={cpu}
                      onChange={e => setCpu(e.target.value)}
                      className="w-full bg-[#1c1c1c] border border-[#333] focus:border-white focus:ring-1 focus:ring-white rounded-lg p-3 text-sm transition-all outline-none text-white font-medium"
                    />
                    <p className="text-[11px] text-neutral-500">CPU percentage (100% = 1 core)</p>
                  </div>
                </div>

                {selectedEgg && (
                  <div className="bg-[#1c1c1c] border border-[#333] rounded-lg p-4 flex flex-col gap-1">
                    <p className="text-xs text-neutral-400">
                      Minimum requirements: {selectedEgg.minimum.ram}MB RAM, {selectedEgg.minimum.disk}MB Disk, {selectedEgg.minimum.cpu}% CPU.
                    </p>
                  </div>
                )}
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                <div className="bg-[#141414] rounded-xl p-6 space-y-6 border border-[#222]">
                  <div className="grid grid-cols-1 gap-5">
                    <div>
                      <p className="text-sm text-neutral-400 font-medium mb-1">Server Name</p>
                      <p className="text-base font-bold text-white">{name}</p>
                    </div>
                    <div>
                      <p className="text-sm text-neutral-400 font-medium mb-1">Software</p>
                      <div className="flex items-center gap-2">
                        <p className="text-base font-bold text-white">{selectedEgg?.name}</p>
                        {selectedEgg?.goldOnly && (
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            God Pack Only
                          </span>
                        )}
                      </div>
                    </div>
                     <div>
                        <p className="text-sm text-neutral-400 font-medium mb-1">Location</p>
                        <p className="text-base font-bold text-white">{selectedLocation?.name}</p>
                     </div>
                     <div>
                       <p className="text-sm text-neutral-400 font-medium mb-1">Node</p>
                       <p className="text-base font-bold text-white">{filteredNodes.find((node) => node.id?.toString() === selectedNode)?.name || 'Not selected'}</p>
                     </div>
                    <div className="grid grid-cols-3 pt-4 border-t border-[#333]">
                      <div>
                        <p className="text-sm text-neutral-400 font-medium mb-1">Memory</p>
                        <p className="text-base font-bold text-white">{ram} MiB</p>
                      </div>
                      <div>
                        <p className="text-sm text-neutral-400 font-medium mb-1">Disk</p>
                        <p className="text-base font-bold text-white">{disk} MiB</p>
                      </div>
                      <div>
                        <p className="text-sm text-neutral-400 font-medium mb-1">CPU</p>
                        <p className="text-base font-bold text-white">{cpu}%</p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="mt-8 flex justify-between items-center pt-6">
          {step === 1 ? (
            <button
              onClick={onClose}
              className="flex items-center text-neutral-400 hover:text-white transition-colors text-sm font-medium"
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
              Cancel
            </button>
          ) : (
            <button
              onClick={handleBack}
              className="flex items-center text-neutral-400 hover:text-white transition-colors text-sm font-medium"
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
              Back
            </button>
          )}

          <div className="flex items-center gap-4">
            {error?.message && <p className="text-red-400 text-xs font-medium max-w-sm text-right leading-tight">{error.message}</p>}

            {step < 4 ? (
              <button
                onClick={handleNext}
                className="bg-white text-black hover:bg-neutral-200 rounded-full px-6 py-2 font-semibold text-sm flex items-center transition-all"
              >
                Next
                <ChevronRight className="w-4 h-4 ml-1" />
              </button>
            ) : (
              <button
                onClick={handleCreate}
                disabled={isCreating}
                className="bg-white text-black hover:bg-neutral-200 rounded-full px-6 py-2 font-bold text-sm flex items-center transition-all ring-2 ring-white ring-offset-2 ring-offset-black disabled:opacity-50"
              >
                {isCreating ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  'Create Server'
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ServerCard({
  server,
  wsStatus,
  stats,
}: {
  server: OwnedServer | SubuserServer;
  wsStatus: Record<string, string>;
  stats: Record<string, ServerStatsEntry>;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const statusColors: Record<string, string> = {
    running: 'bg-emerald-500',
    starting: 'bg-amber-500',
    stopping: 'bg-amber-500',
    offline: 'bg-neutral-500'
  };

  const owned = 'attributes' in server ? server.attributes : null;
  const limits = owned?.limits ?? {};

  const globalIdentifier = 'attributes' in server ? server.attributes.identifier : server.id;
  const globalName = 'attributes' in server ? server.attributes.name : server.name;

  const status = wsStatus?.[globalIdentifier] || 'offline';
  const serverStats = stats?.[globalIdentifier] || { cpu: 0, memory: 0, disk: 0 };
  const isSuspended = owned?.suspended;

  const handlePrefetch = () => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.servers.detail(globalIdentifier),
      queryFn: async () => {
        return unwrapApiResponse(await apiClient.GET('/api/v5/server/{id}', { params: { path: { id: globalIdentifier } } }));
      },
      staleTime: 30_000,
    }).catch(() => {});
  };

  const handleCardClick = () => {
    navigate(`/server/${globalIdentifier}/overview`);
  };

  return (
    <div
      className={`border rounded-lg bg-transparent transition duration-200 cursor-pointer relative group ${isSuspended ? 'border-red-500/30 hover:border-red-500/50' : 'border-th-line/50 hover:scale-[1.01] hover:border-th-line hover:border-white/10'}`}
      onMouseEnter={handlePrefetch}
      onClick={handleCardClick}
    >
      <div className="p-4 pb-3 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-th-raised border border-white/5 group-hover:border-white/10 transition-colors">
            <Server className="w-5 h-5 text-th-muted" />
          </div>
          <div>
            <h3 className="font-medium text-sm">{globalName || 'Unnamed Server'}</h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className={`h-1.5 w-1.5 rounded-full ${isSuspended ? 'bg-red-500' : (statusColors[status] ?? 'bg-neutral-500')}`}></div>
              <p className={`text-xs ${isSuspended ? 'text-red-400' : 'text-th-muted'}`}>
                {isSuspended ? 'Suspended' : status.charAt(0).toUpperCase() + status.slice(1)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 pt-2 pb-3 space-y-4">
        <div>
          <div className="flex justify-between text-xs text-th-muted mb-1.5">
            <span>Memory</span>
            <span>{serverStats.memory?.toFixed(0) || 0} / {limits.memory || 0} MB</span>
          </div>
          <div className="h-1 bg-th-raised rounded-full overflow-hidden">
            <div
              className="h-full bg-neutral-300 rounded-full"
              style={{ width: `${limits.memory ? Math.min((serverStats.memory / limits.memory) * 100, 100) : 0}%` }}
            ></div>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs text-th-muted mb-1.5">
            <span>CPU</span>
            <span>{serverStats.cpu?.toFixed(1) || 0} / {limits.cpu || 0}%</span>
          </div>
          <div className="h-1 bg-th-raised rounded-full overflow-hidden">
            <div
              className="h-full bg-neutral-300 rounded-full"
              style={{ width: `${limits.cpu ? Math.min((serverStats.cpu / limits.cpu) * 100, 100) : 0}%` }}
            ></div>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs text-th-muted mb-1.5">
            <span>Disk</span>
            <span>{formatBytes(serverStats.disk || 0)} / {formatBytes((limits.disk || 0) * 1024 * 1024)}</span>
          </div>
          <div className="h-1 bg-th-raised rounded-full overflow-hidden">
            <div
              className="h-full bg-neutral-300 rounded-full"
              style={{ width: `${limits.disk ? Math.min((serverStats.disk / (limits.disk * 1024 * 1024)) * 100, 100) : 0}%` }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-8 p-6 max-w-screen-2xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="h-8 w-32 bg-th-raised rounded-md animate-pulse" />
          <div className="h-4 w-72 bg-th-raised rounded animate-pulse mt-2" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-9 w-64 bg-th-raised rounded-md animate-pulse" />
          <div className="h-9 w-32 bg-th-raised rounded-md animate-pulse" />
        </div>
      </div>

      {/* Section label */}
      <div className="space-y-4">
        <div className="h-4 w-28 bg-th-raised rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="border border-th-line/50 rounded-lg">
              {/* Card header with icon + name */}
              <div className="p-4 pb-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-th-raised animate-pulse" />
                <div>
                  <div className="h-4 w-28 bg-th-raised rounded animate-pulse" />
                  <div className="h-3 w-16 bg-th-raised rounded animate-pulse mt-1.5" />
                </div>
              </div>
              {/* Resource bars */}
              <div className="p-4 pt-2 pb-3 space-y-4">
                {['Memory', 'CPU', 'Disk'].map((label) => (
                  <div key={label}>
                    <div className="flex justify-between mb-1.5">
                      <div className="h-3 w-12 bg-th-raised rounded animate-pulse" />
                      <div className="h-3 w-24 bg-th-raised rounded animate-pulse" />
                    </div>
                    <div className="h-1 w-full bg-th-raised rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ServersPage() {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [serverStatus, setServerStatus] = useState<Record<string, string>>({});
  const [serverStats, setServerStats] = useState<Record<string, ServerStatsEntry>>({});
  const socketsRef = useRef<Record<string, WebSocket>>({});
  const connectingRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);
  const reconnectTimeoutRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const safeSend = (ws: WebSocket | undefined, payload: Record<string, unknown>) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const { settings } = useSettings();
  const { adsConfig, isError: adsConfigError, isNetworkError: adsConfigNetworkError, refetchAdsConfig } = useAds();
  const {
    adBlockDetected,
    isChecking: isCheckingAdBlock,
    recheck: recheckAdBlock,
  } = useAdBlockDetector(adsConfig);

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

  const { data: servers, isLoading: loadingServers } = useQuery({
    queryKey: queryKeys.servers.list(),
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/v5/servers')) as unknown as OwnedServer[];
    }
  });

  const { data: subuserServers, isLoading: loadingSubuserServers } = useQuery({
    queryKey: queryKeys.servers.subusers(),
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/subuser-servers')) as unknown as SubuserServer[];
    }
  });

  useEffect(() => {
    if (!servers && !subuserServers) return;
    mountedRef.current = true;

    // Connect WebSockets for owned servers
    if (Array.isArray(servers)) {
      servers.forEach(server => {
        const id = server?.attributes?.identifier;
        if (id && !server?.attributes?.suspended && !socketsRef.current[id] && !connectingRef.current.has(id)) {
          connectWebSocket(server);
        }
      });
    }

    // Connect WebSockets for subuser servers
    if (Array.isArray(subuserServers)) {
      subuserServers.forEach(server => {
        const id = server?.id;
        if (id && !socketsRef.current[id] && !connectingRef.current.has(id)) {
          connectWebSocket(server);
        }
      });
    }

    return () => {
      mountedRef.current = false;
      Object.values(reconnectTimeoutRef.current).forEach(t => clearTimeout(t));
      reconnectTimeoutRef.current = {};
      connectingRef.current.clear();
      Object.values(socketsRef.current).forEach(ws => {
        if (!ws) return;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      });
      socketsRef.current = {};
    };
  }, [servers, subuserServers]);

  const connectWebSocket = async (server: OwnedServer | SubuserServer) => {
    const serverId = 'attributes' in server ? server.attributes?.identifier : server?.id;
    if (!serverId || !mountedRef.current || connectingRef.current.has(serverId) || socketsRef.current[serverId]) {
      return;
    }

    connectingRef.current.add(serverId);
    try {
      const wsData = unwrapApiResponse(await apiClient.GET('/api/server/{id}/websocket', { params: { path: { id: serverId } } })) as { data?: { socket: string; token: string } };
      if (!mountedRef.current || !wsData?.data?.socket) return;

      const socketData = wsData.data;
      const ws = new WebSocket(socketData.socket);
      socketsRef.current[serverId] = ws;

      ws.onopen = () => {
        if (!mountedRef.current || socketsRef.current[serverId] !== ws) {
          ws.close();
          return;
        }
        safeSend(ws, {
          event: "auth",
          args: [socketData.token]
        });
      };

      ws.onmessage = (event: MessageEvent<string>) => {
        if (!mountedRef.current || socketsRef.current[serverId] !== ws) return;
        let message: WebSocketIncomingMessage;
        try {
          message = JSON.parse(event.data) as WebSocketIncomingMessage;
        } catch {
          return;
        }
        handleWebSocketMessage(message, serverId, ws);
      };

      ws.onclose = () => {
        if (socketsRef.current[serverId] === ws) {
          delete socketsRef.current[serverId];
        }
        // Reconnect after 5 seconds with fresh credentials
        if (mountedRef.current) {
          const tid = setTimeout(() => {
            delete reconnectTimeoutRef.current[serverId];
            if (mountedRef.current) {
              connectWebSocket(server);
            }
          }, 5000);
          reconnectTimeoutRef.current[serverId] = tid;
        }
      };
    } catch (error: unknown) {
      const errObj = error as { response?: { status?: number } };
      if (errObj?.response?.status !== 403) {
        console.error(`WebSocket connection error for ${serverId}:`, error);
      }
    } finally {
      connectingRef.current.delete(serverId);
    }
  };

  const handleWebSocketMessage = (message: WebSocketIncomingMessage, serverId: string, ws: WebSocket) => {
    switch (message.event) {
      case 'auth success':
        safeSend(ws ?? socketsRef.current[serverId], {
          event: 'send stats',
          args: []
        });
        break;

      case 'stats': {
        const parsed = parseSkyportStats(message.args?.[0] as string);
        if (!parsed) return;

        const state = parsed.state;
        if (state) {
          setServerStatus(prev => ({
            ...prev,
            [serverId]: state
          }));
        }

        setServerStats(prev => ({
          ...prev,
          [serverId]: {
            cpu: parsed.cpuPercent,
            memory: parsed.memoryBytes / 1024 / 1024,
            disk: parsed.diskBytes
          }
        }));
        break;
      }

      case 'status': {
        const newState = message.args?.[0];
        if (typeof newState === 'string' && newState) {
          setServerStatus(prev => ({
            ...prev,
            [serverId]: newState
          }));
        }
        break;
      }
    }
  };

  // Filter servers
  const filteredOwnedServers = Array.isArray(servers)
    ? servers.filter(s => s.attributes.name.toLowerCase().includes(searchTerm.toLowerCase()))
    : [];

  const filteredSubuserServers = Array.isArray(subuserServers)
    ? subuserServers.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()))
    : [];

  if (loadingServers || loadingSubuserServers) {
    return <LoadingSkeleton />;
  }

  const hasSubuserServers = filteredSubuserServers.length > 0;
  const isAdsConfigBlocked = checkAdsConfigBlocked(adsConfigError, !adsConfig, {
    isNetworkError: adsConfigNetworkError,
    adsEnabledHint: settings ? Boolean(settings.features?.adsEnabled) : undefined,
  });
  const shouldGateServers = Boolean(
    (adsConfig?.enabled &&
      !adsConfig.adFree &&
      adsConfig.antiAdblock?.enabled &&
      adsConfig.antiAdblock?.blockServersIfAdblock &&
      adBlockDetected) ||
      isAdsConfigBlocked,
  );

  // Find the owned server with the highest live RAM utilization for contextual upgrade banner
  const highestRamServer = Array.isArray(servers)
    ? servers.reduce<{ id: string; name: string; pct: number } | null>((best, srv) => {
        const srvId = srv.attributes.identifier;
        const limitMb = srv.attributes.limits?.memory ?? 0;
        const usedMb = serverStats[srvId]?.memory ?? 0;
        const state = serverStatus[srvId];
        if (!srvId || limitMb <= 0 || state === 'offline') return best;
        const pct = (usedMb / limitMb) * 100;
        if (!best || pct > best.pct) {
          return { id: srvId, name: srv.attributes.name, pct };
        }
        return best;
      }, null)
    : null;

  return (
    <div className="space-y-8 p-6 max-w-screen-2xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Servers</h1>
          <p className="text-th-muted">Manage your instances and access subuser servers</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-muted" />
            <input
              type="text"
              placeholder="Search servers..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-th-panel border border-th-line rounded-md text-sm focus:outline-none focus:border-white/10 w-full sm:w-64"
            />
          </div>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            disabled={shouldGateServers}
            className="px-4 py-2 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95 flex items-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            New Server
          </button>
        </div>
      </div>

      <div className="space-y-8">
        {shouldGateServers ? (
          <AdBlockNotice
            title="Server management blocked"
            description="An ad blocker was detected on this page. Non-intrusive ads help keep free servers online — disable your ad blocker here to view and manage your servers."
            showUpgradeCta={adsConfig?.antiAdblock?.showUpgradeCta !== false}
            exemptions={adsConfig?.exemptions}
            isChecking={isCheckingAdBlock}
            onRecheck={() => {
              if (adsConfigError) {
                void refetchAdsConfig();
              }
              void recheckAdBlock({ manual: true });
            }}
          />
        ) : (
          <>
            {highestRamServer && (
              <HighRamPromoBanner
                ramPercent={highestRamServer.pct}
                serverName={highestRamServer.name}
                serverId={highestRamServer.id}
                bundleStatus={bundleStatus}
                bannerConfig={settings?.promotions?.banners}
              />
            )}

            {/* Owned Servers Section */}
            <div className="space-y-4">
              <h2 className="text-lg font-medium flex items-center gap-2 text-th-muted uppercase text-xs tracking-wider">
                <Server className="w-4 h-4" />
                Your Servers
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOwnedServers.map(server => (
                  <ServerCard
                    key={server.attributes.id}
                    server={server}
                    wsStatus={serverStatus}
                    stats={serverStats}
                  />
                ))}

                {filteredOwnedServers.length === 0 && (
                  <div className="col-span-full flex flex-col items-center justify-center p-12 text-center border border-th-line border-dashed rounded-lg bg-th-raised/20">
                    <Server className="w-8 h-8 text-th-line mb-2" />
                    <p className="text-sm text-th-muted">
                      {searchTerm ? 'No servers match your search.' : 'You don\'t have any servers yet.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Subuser Servers Section */}
            {hasSubuserServers && (
              <div className="space-y-4">
                <h2 className="text-lg font-medium flex items-center gap-2 text-th-muted uppercase text-xs tracking-wider">
                  <Users className="w-4 h-4" />
                  Shared With You
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredSubuserServers.map(server => (
                    <ServerCard
                      key={server.id}
                      server={server}
                      wsStatus={serverStatus}
                      stats={serverStats}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Non-intrusive ad slot on /servers for non-exempt users */}
            <AdSlot slot="dashboard_store_bottom" className="w-full" />
          </>
        )}
      </div>

      <CreateServerModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </div>
  );
}
