// Modified by netbird-control on 2026-12-03. See NOTICE.md.
export interface ActivityEvent {
  id: string;
  timestamp: string;
  activity: string;
  activity_code: string;
  initiator_id: string;
  initiator_email: string;
  initiator_name: string;
  target_id: string;
  meta: { [key: string]: string };
}
