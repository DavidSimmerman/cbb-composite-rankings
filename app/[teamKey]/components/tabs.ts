export const TABS = ['overview', 'stats', 'schedule', 'history', 'ap', 'march'] as const;
export type Tab = (typeof TABS)[number];
