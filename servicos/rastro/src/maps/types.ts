export type MapsLead = { companyName: string; phone?: string; website?: string; address?: string; rating?: number; reviewsCount?: number; externalId?: string; mapsUrl: string; latitude?: number; longitude?: number; category?: string; operational?: boolean };

export class MapsActionRequired extends Error {
  constructor(public readonly reason: string) { super("A busca precisa de intervenção manual."); this.name = "MapsActionRequired"; }
}
