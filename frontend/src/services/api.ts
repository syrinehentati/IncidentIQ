import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import {
  AddToKnowledgeBasePayload,
  CreateUserPayload,
  DemoPersona,
  DirectoryUser,
  Group,
  User,
  KnowledgeBaseEntry,
  ResolveTicketPayload,
  Ticket,
  TicketStatus,
  TicketFormData,
} from '../types';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL,
  // Send the httpOnly session cookie with every request.
  withCredentials: true,
  // Required by the API on state-changing requests (CSRF protection).
  headers: { 'X-Requested-With': 'IncidentIQ' },
});

// ─── global network-error event ──────────────────────────────────────────────
// Components can listen to 'app:network-error' on window to show a banner.
// We deduplicate so one outage doesn't fire dozens of events.
let networkErrorPending = false;

api.interceptors.response.use(
  (response) => {
    // backend is reachable again — clear the flag and notify
    if (networkErrorPending) {
      networkErrorPending = false;
      window.dispatchEvent(new CustomEvent('app:network-recover'));
    }
    return response;
  },
  async (error: AxiosError) => {
    // Rate limited: wait as long as the server asks, then retry (up to 3 times)
    // so long-running flows like bulk analysis slow down instead of failing.
    const config = error.config as
      | (InternalAxiosRequestConfig & { __retries?: number })
      | undefined;
    if (error.response?.status === 429 && config && (config.__retries ?? 0) < 3) {
      config.__retries = (config.__retries ?? 0) + 1;
      const retryAfter = Number(error.response.headers['retry-after']);
      const waitSeconds = Math.min(
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10,
        60
      );
      await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
      return api(config);
    }

    // Session missing or expired: let the app return to the login screen.
    if (error.response?.status === 401 && !config?.url?.startsWith('/auth/')) {
      window.dispatchEvent(new CustomEvent('app:unauthorized'));
    }

    if (!error.response && !networkErrorPending) {
      // no response = backend unreachable
      networkErrorPending = true;
      window.dispatchEvent(new CustomEvent('app:network-error'));
    }
    return Promise.reject(error);
  }
);

// ─── error helper ─────────────────────────────────────────────────────────────

function handleApiError(err: unknown): never {
  if (err instanceof AxiosError) {
    const message = err.response?.data?.message;
    if (Array.isArray(message)) throw new Error(message.join(', '));
    if (typeof message === 'string') throw new Error(message);
    throw new Error(err.message);
  }
  throw new Error('An unexpected error occurred');
}

// ─── endpoints ────────────────────────────────────────────────────────────────

export const analyzeTicket = async (data: TicketFormData): Promise<Ticket> => {
  try {
    const response = await api.post<Ticket>('/tickets', data);
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const getAllTickets = async (): Promise<Ticket[]> => {
  try {
    const response = await api.get<Ticket[]>('/tickets');
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const bulkAnalyze = async (tickets?: Ticket[]): Promise<Ticket[]> => {
  try {
    const response = await api.post<Ticket[]>(
      '/tickets/bulk-analyze',
      tickets ? { tickets } : {}
    );
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const resolveTicket = async (
  ticketId: string,
  payload: ResolveTicketPayload
): Promise<Ticket> => {
  try {
    const response = await api.post<Ticket>(
      `/tickets/${encodeURIComponent(ticketId)}/resolve`,
      payload
    );
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const updateTicketStatus = async (
  ticketId: string,
  status: Exclude<TicketStatus, 'resolved'>
): Promise<Ticket> => {
  try {
    const response = await api.patch<Ticket>(
      `/tickets/${encodeURIComponent(ticketId)}/status`,
      { status }
    );
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

// ─── knowledge base ───────────────────────────────────────────────────────────

export const getKnowledgeBase = async (): Promise<KnowledgeBaseEntry[]> => {
  try {
    const response = await api.get<KnowledgeBaseEntry[]>('/knowledge-base');
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const addToKnowledgeBase = async (
  data: AddToKnowledgeBasePayload
): Promise<KnowledgeBaseEntry> => {
  try {
    const response = await api.post<KnowledgeBaseEntry>(
      '/knowledge-base',
      data
    );
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const deleteTicket = async (
  ticketId: string
): Promise<{ deleted: boolean }> => {
  try {
    const response = await api.delete<{ deleted: boolean }>(
      `/tickets/${encodeURIComponent(ticketId)}`
    );
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

export const deleteKnowledgeBaseEntry = async (
  ticketId: string
): Promise<{ deleted: boolean }> => {
  try {
    const response = await api.delete<{ deleted: boolean }>(
      `/knowledge-base/${encodeURIComponent(ticketId)}`
    );
    return response.data;
  } catch (err) {
    throw handleApiError(err);
  }
};

// ─── auth & accounts ─────────────────────────────────────────────────────────

/** Small wrapper so every call maps errors the same way. */
async function call<T>(fn: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw handleApiError(err);
  }
}

/** Resolves to null when not signed in. */
export const getMe = async (): Promise<User | null> => {
  try {
    return (await api.get<User>('/auth/me')).data;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 401) return null;
    throw handleApiError(err);
  }
};

export const login = (email: string, password: string) =>
  call<User>(() => api.post<User>('/auth/login', { email, password }));

export const logout = () => call<{ ok: boolean }>(() => api.post<{ ok: boolean }>('/auth/logout'));

export const getDemoPersonas = () =>
  call<DemoPersona[]>(() => api.get<DemoPersona[]>('/auth/demo'));

export const demoLogin = (persona: string) =>
  call<User>(() => api.post<User>(`/auth/demo/${encodeURIComponent(persona)}`));

export const getGroups = () => call<Group[]>(() => api.get<Group[]>('/groups'));

export const createGroup = (name: string, description: string) =>
  call<Group>(() => api.post<Group>('/groups', { name, description }));

export const deleteGroup = (id: string) =>
  call<{ deleted: boolean }>(() => api.delete<{ deleted: boolean }>(`/groups/${id}`));

export const getDirectory = () =>
  call<DirectoryUser[]>(() => api.get<DirectoryUser[]>('/users/directory'));

export const getUsers = () => call<User[]>(() => api.get<User[]>('/users'));

export const createUser = (payload: CreateUserPayload) =>
  call<User>(() => api.post<User>('/users', payload));

export const updateUser = (
  id: string,
  payload: Partial<Omit<CreateUserPayload, 'email'>>
) => call<User>(() => api.patch<User>(`/users/${id}`, payload));

export const deleteUser = (id: string) =>
  call<{ deleted: boolean }>(() => api.delete<{ deleted: boolean }>(`/users/${id}`));

export const assignTicket = (
  ticketId: string,
  payload: { assigned_group_id?: string | null; assignee_id?: string | null }
) =>
  call<Ticket>(() =>
    api.patch<Ticket>(
      `/tickets/${encodeURIComponent(ticketId)}/assignment`,
      payload
    )
  );
