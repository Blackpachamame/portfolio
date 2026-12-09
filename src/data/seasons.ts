export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const seasonName: Record<Season, string> = {
  spring: 'Primavera',
  summer: 'Verano',
  autumn: 'Otoño',
  winter: 'Invierno',
};
export function isSeason(value: unknown): value is Season {
  return typeof value === 'string' && Object.hasOwn(seasonName, value);
}

// Conventional southern-hemisphere start dates, encoded as month * 100 + day.
export const seasonCalendar = [
  [321, 'autumn'],
  [621, 'winter'],
  [921, 'spring'],
  [1221, 'summer'],
] as const satisfies readonly (readonly [number, Season])[];

export const treeMedia = '(min-width: 1024px) and (min-height: 560px)';
export const watercolorDesktopMedia = '(min-width: 64rem)';
