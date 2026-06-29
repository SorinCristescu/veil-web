export type WizardIdentity = {
  legalName: string;
  vatId: string;
  contactEmail: string;
  contactPhone: string;
};

export type WizardVenue = {
  id: string;
  name: string;
  address: string;
  coords: [number, number]; // [lat, lng]
  radiusM: number;
  category: string;
  blurb: string;
  languages: string[];
};
