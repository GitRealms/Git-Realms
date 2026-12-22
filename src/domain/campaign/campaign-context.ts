import type { Campaign } from '../types.ts';
import type { SessionContext } from '../session/types.ts';

/** Returns the canonical active session, including migration support for schema 2 files. */
export function currentSession(campaign: Campaign): SessionContext | undefined {
  if (campaign.sessions?.length) {
    return (
      campaign.sessions.find((item) => item.id === campaign.activeSessionId) ||
      campaign.sessions.at(-1)
    );
  }
  return campaign.session;
}

/** Selects an existing session without duplicating the object in campaign metadata. */
export function selectSession(campaign: Campaign, id: string): boolean {
  const session = campaign.sessions?.find((item) => item.id === id);
  if (!session) return false;
  campaign.activeSessionId = session.id;
  campaign.session = session;
  return true;
}

/** Inserts or replaces a session and makes it active. */
export function upsertSession(campaign: Campaign, session: SessionContext) {
  campaign.sessions = [
    ...(campaign.sessions || []).filter((item) => item.id !== session.id),
    session,
  ];
  campaign.activeSessionId = session.id;
  campaign.session = session;
}
