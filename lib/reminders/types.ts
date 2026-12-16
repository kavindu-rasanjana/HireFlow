export const REMINDER_TYPES = [
  "deadline",
  "follow_up",
  "interview",
  "assessment",
] as const;

export type ReminderType = (typeof REMINDER_TYPES)[number];

export const REMINDER_TYPE_LABELS: Record<ReminderType, string> = {
  deadline: "Application Deadline",
  follow_up: "Follow-Up",
  interview: "Interview",
  assessment: "Assessment / Test",
};

export interface Reminder {
  id: string;
  user_id: string;
  application_id: string | null;
  saved_job_id: string | null;
  reminder_type: ReminderType;
  title: string;
  due_at: string;
  is_completed: boolean;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreferences {
  in_app_enabled: boolean;
  email_digest_enabled: boolean;
  deadline_lead_hours: number;
  follow_up_default_days: number;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  in_app_enabled: true,
  email_digest_enabled: false,
  deadline_lead_hours: 48,
  follow_up_default_days: 7,
};
