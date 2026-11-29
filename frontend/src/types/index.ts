export interface TicketFormData {
  /** Leave empty to let the AI route the ticket. */
  assigned_group_id?: string | null;
  ticket_id: string;
  title: string;
  description: string;
  severity: string;
  logs: string[];
}

export interface SimilarIncident {
  ticket_id: string;
  title: string;
  similarity: number;
  category: string;
  /** true when the past fix was confirmed by an engineer */
  verified?: boolean;
  /** true when the match is close enough to be the same issue recurring */
  recurring?: boolean;
}

export interface TicketAnalysis {
  /** Name of the group the AI suggested, when groups exist. */
  suggested_group?: string | null;
  summary: string;
  detected_language: string;
  root_cause: string;
  resolution: string[];
  category: string;
  severity: string;
  similar_tickets: SimilarIncident[];
  recurring_incident?: SimilarIncident | null;
}
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

/**
 * accepted: the AI's steps worked as suggested
 * edited:   right track, but the steps needed changes
 * rejected: the AI's suggestion was wrong
 */
export type ResolutionOutcome = 'accepted' | 'edited' | 'rejected';

export interface Ticket extends TicketFormData {
  analysis?: TicketAnalysis;
  analyzed_at?: string;
  status?: TicketStatus;
  resolution_outcome?: ResolutionOutcome | null;
  verified_resolution?: string[] | null;
  verified_root_cause?: string | null;
  resolved_at?: string | null;
  assigned_group_id?: string | null;
  suggested_group_id?: string | null;
  assignee_id?: string | null;
  created_by_id?: string | null;
  resolved_by_id?: string | null;
}

export interface ResolveTicketPayload {
  resolution: string[];
  root_cause?: string;
  category?: string;
  outcome?: ResolutionOutcome;
  add_to_knowledge_base?: boolean;
}
export interface KnowledgeBaseEntry {
  id: string;
  ticket_id: string;
  title: string;
  description: string;
  logs: string[];
  resolution: string[];
  category: string;
  severity: string;
  detected_language: string;
  /** confirmed by an engineer resolving the ticket, vs. saved from AI output */
  verified: boolean;
  verified_by?: string | null;
  created_at: string;
}

export interface AddToKnowledgeBasePayload {
  ticket_id: string;
  title: string;
  description: string;
  logs: string[];
  resolution: string[];
  category: string;
  severity: string;
  detected_language: string;
}
// ─── accounts ────────────────────────────────────────────────────────────────

export type Role = 'admin' | 'agent';

export interface Group {
  id: string;
  name: string;
  description: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  groups: { id: string; name: string }[];
  created_at: string;
}

/** Public view of a colleague, used to pick an assignee. */
export interface DirectoryUser {
  id: string;
  name: string;
  group_ids: string[];
}

export interface DemoPersona {
  key: string;
  name: string;
  role: Role;
  groups: string[];
  blurb: string;
}

export interface CreateUserPayload {
  email: string;
  name: string;
  password: string;
  role: Role;
  group_ids: string[];
}
