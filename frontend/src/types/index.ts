export interface TicketFormData {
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