import { apiClient, unwrapApiResponse } from '@/lib/api/client';

// Function to get Minecraft server status
export const fetchServerStatus = async (serverAddress) => {
  try {
    const response = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(serverAddress)}`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Error fetching Minecraft server status:', error);
    return {
      online: false,
      ip: '',
      port: 0
    };
  }
};

// Helper function to get player head URL from UUID
export const getPlayerHeadUrl = (uuid) => {
  // Remove hyphens from UUID for Minecraft API
  const cleanUuid = uuid.replace(/-/g, '');
  return `https://crafatar.com/avatars/${cleanUuid}?size=64&overlay`;
};

// Execute server command
export const executeServerCommand = async (serverId, command) => {
  try {
    unwrapApiResponse(await apiClient.POST('/api/server/{id}/command', {
      params: { path: { id: serverId } },
      body: { command },
    }));
    return true;
  } catch (error) {
    console.error('Error executing server command:', error);
    return false;
  }
};