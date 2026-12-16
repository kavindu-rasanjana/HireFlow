import "server-only";

import { GoogleOAuthError } from "./oauth";

const GMAIL_MESSAGES_ENDPOINT =
  "https://gmail.googleapis.com/gmail/v1/users/me/messages";
const GMAIL_THREADS_ENDPOINT =
  "https://gmail.googleapis.com/gmail/v1/users/me/threads";

const MESSAGE_METADATA_FIELDS =
  "id,threadId,internalDate,snippet,payload(headers,mimeType,filename,parts(filename,mimeType,parts(filename,mimeType,parts(filename,mimeType))))";
const THREAD_METADATA_FIELDS =
  "id,messages(id,threadId,labelIds,internalDate,snippet,payload(headers))";

const MAX_RETRIES = 2;

export interface GmailListMessageRef {
  id: string;
  threadId: string;
}

export interface GmailListResponse {
  messages: GmailListMessageRef[];
  nextPageToken: string | null;
  resultSizeEstimate: number;
}

export interface GmailHeader {
  name?: string;
  value?: string;
}

export interface GmailMessagePart {
  filename?: string;
  mimeType?: string;
  headers?: GmailHeader[];
  parts?: GmailMessagePart[];
}

export interface GmailMessageMetadata {
  id: string;
  threadId: string;
  internalDate?: string;
  snippet?: string;
  payload?: GmailMessagePart;
}

export interface GmailThreadMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  internalDate?: string;
  snippet?: string;
  payload?: {
    headers?: GmailHeader[];
  };
}

export interface GmailThreadMetadata {
  id: string;
  messages?: GmailThreadMessage[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryDelayMs(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 10_000);
    }
  }
  return Math.min(400 * 2 ** attempt + Math.floor(Math.random() * 150), 5000);
}

async function gmailFetchJson<T>(
  url: string,
  accessToken: string,
): Promise<T> {
  let lastError: GoogleOAuthError | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (response.ok) {
      return (await response.json()) as T;
    }

    const errorPayload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; status?: string };
    };
    const apiMessage = errorPayload.error?.message;
    const apiStatus = errorPayload.error?.status;

    if (response.status === 401 || response.status === 403) {
      throw new GoogleOAuthError(
        apiMessage ||
          "Gmail access authorization expired or was revoked. Please reconnect this account.",
        {
          code: apiStatus || `http_${response.status}`,
          requiresReconnect: true,
        },
      );
    }

    const isRetryable =
      response.status === 429 ||
      (response.status >= 500 && response.status <= 599);

    lastError = new GoogleOAuthError(
      response.status === 429
        ? "Gmail API rate limit reached. Please wait a moment and sync again."
        : apiMessage || `Gmail API request failed (${response.status}).`,
      {
        code: apiStatus || `http_${response.status}`,
        requiresReconnect: false,
      },
    );

    if (!isRetryable || attempt === MAX_RETRIES) {
      throw lastError;
    }

    await sleep(parseRetryDelayMs(response, attempt));
  }

  throw lastError ?? new GoogleOAuthError("Gmail API request failed.");
}

export async function listSentMessagesPage(
  accessToken: string,
  options?: {
    pageToken?: string | null;
    maxResults?: number;
  },
): Promise<GmailListResponse> {
  const maxResults = Math.min(Math.max(options?.maxResults ?? 50, 1), 100);
  const params = new URLSearchParams({
    q: "in:sent",
    maxResults: String(maxResults),
    fields: "messages(id,threadId),nextPageToken,resultSizeEstimate",
  });

  if (options?.pageToken) {
    params.set("pageToken", options.pageToken);
  }

  const data = await gmailFetchJson<{
    messages?: GmailListMessageRef[];
    nextPageToken?: string;
    resultSizeEstimate?: number;
  }>(`${GMAIL_MESSAGES_ENDPOINT}?${params.toString()}`, accessToken);

  return {
    messages: data.messages ?? [],
    nextPageToken: data.nextPageToken ?? null,
    resultSizeEstimate:
      typeof data.resultSizeEstimate === "number" ? data.resultSizeEstimate : 0,
  };
}

export async function fetchSentMessageMetadata(
  accessToken: string,
  messageId: string,
): Promise<GmailMessageMetadata> {
  const params = new URLSearchParams({
    format: "full",
    fields: MESSAGE_METADATA_FIELDS,
  });

  return gmailFetchJson<GmailMessageMetadata>(
    `${GMAIL_MESSAGES_ENDPOINT}/${encodeURIComponent(messageId)}?${params.toString()}`,
    accessToken,
  );
}

export async function fetchGmailThreadMetadata(
  accessToken: string,
  threadId: string,
): Promise<GmailThreadMetadata | null> {
  const params = new URLSearchParams({
    format: "metadata",
    fields: THREAD_METADATA_FIELDS,
  });

  try {
    return await gmailFetchJson<GmailThreadMetadata>(
      `${GMAIL_THREADS_ENDPOINT}/${encodeURIComponent(threadId)}?${params.toString()}`,
      accessToken,
    );
  } catch (err) {
    if (err instanceof GoogleOAuthError && err.code === "http_404") {
      return null;
    }
    throw err;
  }
}
