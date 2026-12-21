/** Lightweight session metadata kept separate from persistent world data. */
export interface SessionContext {
  id: string;
  title: string;
  number?: number;
  date?: string;
  placeId?: string;
  notes?: string;
}
