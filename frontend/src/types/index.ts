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
export interface Ticket extends TicketFormData {
  analysis?: TicketAnalysis;
  analyzed_at?: string;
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