export const MARCH_TABS = ['teams', 'champion', 'trends'] as const;
export type MarchTab = (typeof MARCH_TABS)[number];
