/**
 * Centralized Error Catalog for Toledo (Heliactyl Next)
 * Defines error codes, human titles, probable root causes, and troubleshooting tips.
 */

export interface ErrorCatalogEntry {
  code: string;
  title: string;
  cause: string;
  suggestion: string;
}

export interface ErrorContext {
  url?: string;
  method?: string;
  feature?: string;
}

export interface ErrorRawDetails {
  code: string;
  status: number | string;
  message: string;
  url: string;
  method: string;
  timestamp: string;
  responsePayload: unknown;
}

export interface ResolvedErrorDetails {
  code: string;
  title: string;
  message: string;
  cause: string;
  suggestion: string;
  status: number | null;
  rawDetails: ErrorRawDetails;
}

export const ERROR_CATALOG: Record<string, ErrorCatalogEntry> = {
  // --- SERVER CREATION & MANAGEMENT ERRORS ---
  'ERR-SRV-401': {
    code: 'ERR-SRV-401',
    title: 'Server Creation Failed (Node Error)',
    cause: 'The target node is offline, rebooting, or experiencing skyportd daemon connectivity issues. This issue is isolated to the selected node rather than a global system failure.',
    suggestion: 'Try selecting a different node/location, or wait a few minutes for the node daemon to reconnect.',
  },
  'ERR-SRV-LIMIT': {
    code: 'ERR-SRV-LIMIT',
    title: 'Server Limit Exceeded',
    cause: 'You have reached the maximum number of servers allowed by your current package.',
    suggestion: 'Delete an unused server or upgrade your account package/resources in the Store.',
  },
  'ERR-SRV-RAM': {
    code: 'ERR-SRV-RAM',
    title: 'Insufficient RAM Allocation',
    cause: 'Your account does not have enough free RAM available to create or modify this server.',
    suggestion: 'Reduce the server RAM allocation or purchase additional RAM from the Store.',
  },
  'ERR-SRV-DISK': {
    code: 'ERR-SRV-DISK',
    title: 'Insufficient Disk Space',
    cause: 'Your account does not have enough free disk space remaining for this server configuration.',
    suggestion: 'Reduce requested disk size or add more disk space from the Store.',
  },
  'ERR-SRV-CPU': {
    code: 'ERR-SRV-CPU',
    title: 'Insufficient CPU Limit',
    cause: 'Your account does not have enough unallocated CPU limit remaining.',
    suggestion: 'Reduce CPU percentage or purchase additional CPU resources.',
  },
  'ERR-SRV-NO-ALLOC': {
    code: 'ERR-SRV-NO-ALLOC',
    title: 'No Available Allocation',
    cause: 'The selected node has no free port allocations available for server deployment.',
    suggestion: 'Select a different node/location or open a support ticket to request allocations.',
  },
  'ERR-SRV-EGG': {
    code: 'ERR-SRV-EGG',
    title: 'Invalid or Disabled Cargo Template',
    cause: 'The selected server Cargo template is currently disabled or unavailable on this system.',
    suggestion: 'Choose a different server template or contact staff if it should be available.',
  },

  // --- FILE MANAGER ERRORS ---
  'ERR-FILE-SAVE': {
    code: 'ERR-FILE-SAVE',
    title: 'Failed to Save File',
    cause: 'Disk write operation failed. The server disk space may be full, permissions denied, or daemon connection timed out.',
    suggestion: 'Verify server storage limit, check file permissions, or refresh the file manager.',
  },
  'ERR-FILE-READ': {
    code: 'ERR-FILE-READ',
    title: 'Failed to Read File',
    cause: 'Unable to open or stream file contents from the server node daemon.',
    suggestion: 'Ensure the file exists, is not corrupt or locked by another process.',
  },
  'ERR-FILE-DELETE': {
    code: 'ERR-FILE-DELETE',
    title: 'Failed to Delete File',
    cause: 'File/folder deletion rejected by daemon or operating system permissions.',
    suggestion: 'Check if the server process is currently locking the file.',
  },

  // --- HTTP & API NETWORK ERRORS ---
  'ERR-HTTP-400': {
    code: 'ERR-HTTP-400',
    title: 'Bad Request',
    cause: 'The server rejected the request parameters or request body format.',
    suggestion: 'Double-check your input values and try again.',
  },
  'ERR-HTTP-401': {
    code: 'ERR-HTTP-401',
    title: 'Unauthorized / Session Expired',
    cause: 'Your session has expired, token is invalid, or login credentials are required.',
    suggestion: 'Re-authenticate or refresh your session login.',
  },
  'ERR-HTTP-403': {
    code: 'ERR-HTTP-403',
    title: 'Access Forbidden',
    cause: 'You do not have permission or ownership required to execute this operation.',
    suggestion: 'Check your permissions or contact server administrator.',
  },
  'ERR-HTTP-404': {
    code: 'ERR-HTTP-404',
    title: 'Resource Not Found',
    cause: 'The target API endpoint, server, user, or object could not be found.',
    suggestion: 'Verify the ID or link and refresh the page.',
  },
  'ERR-HTTP-408': {
    code: 'ERR-HTTP-408',
    title: 'Request Timeout',
    cause: 'The server or background worker took too long to complete your request.',
    suggestion: 'Check your internet connection or try again shortly.',
  },
  'ERR-HTTP-429': {
    code: 'ERR-HTTP-429',
    title: 'Rate Limit Exceeded',
    cause: 'You have sent too many requests in a short time frame.',
    suggestion: 'Please slow down and wait a few seconds before trying again.',
  },
  'ERR-HTTP-500': {
    code: 'ERR-HTTP-500',
    title: 'Internal Server Error',
    cause: 'An unhandled server-side exception occurred on Toledo backend.',
    suggestion: 'Copy diagnostic details and report to the technical support team.',
  },
  'ERR-HTTP-502': {
    code: 'ERR-HTTP-502',
    title: 'Bad Gateway (Node Offline)',
    cause: 'Toledo backend could not establish communication with the Skyport Panel or remote skyportd node daemon.',
    suggestion: 'The remote node may be restarting or offline.',
  },
  'ERR-HTTP-503': {
    code: 'ERR-HTTP-503',
    title: 'Service Temporarily Unavailable',
    cause: 'The system or background service is temporarily undergoing maintenance or overloaded.',
    suggestion: 'Please try again in a few minutes.',
  },
  'ERR-HTTP-504': {
    code: 'ERR-HTTP-504',
    title: 'Gateway Timeout (Node Timeout)',
    cause: 'Remote node daemon did not return a response within the expected time limit.',
    suggestion: 'Node may be under heavy load or restarting.',
  },

  // --- COINS & STORE ERRORS ---
  'ERR-COINS-INSUFFICIENT': {
    code: 'ERR-COINS-INSUFFICIENT',
    title: 'Insufficient Coin Balance',
    cause: 'You do not have enough coins in your wallet to complete this transaction.',
    suggestion: 'Earn more coins via AFK, daily rewards, or linkvertise tasks.',
  },

  // --- DEFAULT FALLBACK ---
  'ERR-UNKNOWN': {
    code: 'ERR-UNKNOWN',
    title: 'Unexpected Error',
    cause: 'An unexpected issue occurred while processing your action.',
    suggestion: 'Retry the action or check console log for details.',
  }
};

const getNonEmptyString = (val: unknown): string | null =>
  typeof val === 'string' && val.trim() !== '' ? val : null;

const asRecord = (val: unknown): Record<string, unknown> | null =>
  typeof val === 'object' && val !== null ? (val as Record<string, unknown>) : null;

/**
 * Resolves specific error code and diagnostic information based on error object and request context.
 */
export function resolveErrorDetails(
  error: unknown,
  fallback = 'Something went wrong',
  context: ErrorContext = {}
): ResolvedErrorDetails {
  const errObj = asRecord(error);
  const response = asRecord(errObj?.response);
  const config = asRecord(errObj?.config);

  const rawStatus = response?.status ?? errObj?.status;
  const status = typeof rawStatus === 'number' && rawStatus > 0 ? rawStatus : null;
  const url =
    getNonEmptyString(config?.url) ??
    getNonEmptyString(errObj?.url) ??
    context.url ??
    '';
  const data = response?.data ?? errObj?.data ?? null;
  const dataRecord = asRecord(data);

  const detailsArray = Array.isArray(dataRecord?.details) ? dataRecord.details : null;
  const validationDetails =
    (!dataRecord?.error || dataRecord.error === 'Validation failed') &&
    detailsArray &&
    detailsArray.length > 0
      ? detailsArray
          .map((d) => getNonEmptyString(asRecord(d)?.message))
          .filter((msg): msg is string => msg !== null)
          .join(' • ')
      : null;

  const nestedError = asRecord(dataRecord?.error);
  const errorsList = Array.isArray(dataRecord?.errors) ? dataRecord.errors : null;
  const firstArrayError = errorsList ? asRecord(errorsList[0]) : null;

  const rawText =
    getNonEmptyString(validationDetails) ||
    getNonEmptyString(dataRecord?.error) ||
    getNonEmptyString(nestedError?.message) ||
    getNonEmptyString(dataRecord?.message) ||
    getNonEmptyString(firstArrayError?.detail) ||
    getNonEmptyString(firstArrayError?.code) ||
    getNonEmptyString(typeof data === 'string' ? data : null) ||
    getNonEmptyString(errObj?.message) ||
    fallback;

  const serverErrorText = rawText;
  const lowerText = serverErrorText.toLowerCase();

  const isServerCreate = url.includes('/servers') || url.includes('/api/v5/servers');
  const isFileManager = url.includes('/files') || context.feature === 'file-manager';

  let matchedCatalogKey: string | null = null;

  // 1. Check Server creation specifics
  if (isServerCreate) {
    if (lowerText.includes('server limit')) {
      matchedCatalogKey = 'ERR-SRV-LIMIT';
    } else if (lowerText.includes('ram')) {
      matchedCatalogKey = 'ERR-SRV-RAM';
    } else if (lowerText.includes('disk')) {
      matchedCatalogKey = 'ERR-SRV-DISK';
    } else if (lowerText.includes('cpu')) {
      matchedCatalogKey = 'ERR-SRV-CPU';
    } else if (lowerText.includes('allocation')) {
      matchedCatalogKey = 'ERR-SRV-NO-ALLOC';
    } else if (lowerText.includes('egg') || lowerText.includes('cargo') || lowerText.includes('software template')) {
      matchedCatalogKey = 'ERR-SRV-EGG';
    } else {
      const isDaemonOrNodeError =
        lowerText.includes('failed to create a server') ||
        lowerText.includes('daemon') ||
        lowerText.includes('skyportd') ||
        lowerText.includes('this node is not available') ||
        lowerText.includes('this node is currently offline') ||
        status === 502 ||
        status === 504;

      if (isDaemonOrNodeError) {
        matchedCatalogKey = 'ERR-SRV-401';
      }
    }
  }

  // 2. Check File Manager specifics
  if (!matchedCatalogKey && isFileManager) {
    if (lowerText.includes('save') || lowerText.includes('write')) {
      matchedCatalogKey = 'ERR-FILE-SAVE';
    } else if (lowerText.includes('read') || lowerText.includes('open')) {
      matchedCatalogKey = 'ERR-FILE-READ';
    } else if (lowerText.includes('delete') || lowerText.includes('remove')) {
      matchedCatalogKey = 'ERR-FILE-DELETE';
    }
  }

  // 3. Coins / Wallet check
  if (!matchedCatalogKey && lowerText.includes('insufficient coins')) {
    matchedCatalogKey = 'ERR-COINS-INSUFFICIENT';
  }

  // 4. HTTP Status Code map
  if (!matchedCatalogKey && status !== null) {
    const statusKey = `ERR-HTTP-${status}`;
    if (ERROR_CATALOG[statusKey]) {
      matchedCatalogKey = statusKey;
    }
  }

  // 5. Fallback to Catalog entry or generic HTTP code
  const entry: ErrorCatalogEntry = (matchedCatalogKey ? ERROR_CATALOG[matchedCatalogKey] : undefined) || {
    code: status !== null ? `ERR-${status}` : 'ERR-GENERIC',
    title: 'Operation Error',
    cause: 'An issue occurred during the server request execution.',
    suggestion: 'Review input data or try again shortly.',
  };

  const configMethod = getNonEmptyString(config?.method) ?? getNonEmptyString(errObj?.method);
  const rawDetails: ErrorRawDetails = {
    code: entry.code,
    status: status ?? 'N/A',
    message: serverErrorText,
    url,
    method: configMethod?.toUpperCase() || context.method || 'REQUEST',
    timestamp: new Date().toISOString(),
    responsePayload: data,
  };

  return {
    code: entry.code,
    title: entry.title,
    message: serverErrorText,
    cause: entry.cause,
    suggestion: entry.suggestion,
    status,
    rawDetails,
  };
}
