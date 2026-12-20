// Shared (client + server) shapes for the AI features of Ask HireFlow.

export interface ParsedJobDetails {
  company_name: string | null;
  job_title: string | null;
  location: string | null;
  salary: string | null;
  employment_type: string | null;
  /** YYYY-MM-DD */
  closing_date: string | null;
  apply_email: string | null;
  job_url: string | null;
  required_skills: string[];
  nice_to_have_skills: string[];
  summary: string;
}

export interface CvMatchResult {
  /** 0-100 */
  score: number;
  /** 0-100: share of the posting's keywords found in the CV (free mode) */
  ats_score?: number;
  verdict: string;
  matched_skills: string[];
  missing_skills: string[];
  tips: string[];
}

export interface AssistantJobResult {
  details: ParsedJobDetails;
  /** null when the user has not saved a CV yet */
  match: CvMatchResult | null;
  hasCv: boolean;
}
