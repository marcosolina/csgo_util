/**
 * The demos the tests rely on, each with why the suite needs it. Nothing large is committed: the setup
 * downloads each one the local stack's demo folder (LOCAL_DEM_FOLDER, one subfolder per night) lacks
 * from the live dem-manager into its night (lib/demoDownloads.ts), then checks that dem-manager lists
 * every one. A demo filed under another night than its name is made by its own test (a scratch copy):
 * the live dem-manager looks a download up by the date in the name, so it does not give such a file.
 */
export interface IDemo {
  /** The night's folder, yyyy-MM-dd, on the NAS and in the local folder. */
  night: string
  /** The file name, as dem-manager lists it. */
  file: string
  /** The map name in the demo's header. */
  map: string
  /** CS2 (has a replay) or CSGO (refused with 422). */
  game: 'cs2' | 'csgo'
  /** What the suite uses it for. */
  why: string
  /**
   * The radars.json entry the page draws it on (ADR-006), for the checks that measure its radar without
   * a browser; written here so that the suite does not copy the page's choice.
   */
  radar?: string
}

function demo(night: string, file: string, map: string, why: string, game: IDemo['game'] = 'cs2', radar?: string): IDemo {
  return radar === undefined ? { night, file, map, game, why } : { night, file, map, game, why, radar }
}

export const DEMOS = {
  quickInferno: demo('2026-12-07', 'auto-20261207-1933-de_inferno-Counter-Strike_2.dem', 'de_inferno', 'the quick one (10 MB, 3 minutes): page states, controls, broken inputs', 'cs2', 'de_inferno'),
  longInferno: demo('2025-11-03', 'auto-20251103-1929-de_inferno-Counter-Strike_2.dem', 'de_inferno', 'headshot kills, a stopped plant, smokes and fires on the mesh; restarted after 3 rounds'),
  mirageExplosion: demo('2024-08-05', 'auto-20240805-1910-de_mirage-Counter-Strike_2.dem', 'de_mirage', 'the only explosion (round 4) and a stopped defuse; the largest replay'),
  lakeOld: demo('2026-04-13', 'auto-20260413-1932-de_lake-Counter-Strike_2.dem', 'de_lake', 'the older Lake item (3070563536): its own radar, de_lake@3070563536 (ADR-006)', 'cs2', 'de_lake@3070563536'),
  lakeNew: demo('2026-12-07', 'auto-20261207-2012-de_lake-Counter-Strike_2.dem', 'de_lake', 'the newer Lake item (3219506727): the radar de_lake', 'cs2', 'de_lake'),
  rush: demo('2026-04-20', 'auto-20260420-1934-cs_rush_d_prefab-Counter-Strike_2.dem', 'cs_rush_d_prefab', 'a map name that reaches its radar through an alias', 'cs2', 'cs_rush_d_prefab'),
  chalice: demo('2026-10-05', 'auto-20261005-1912-de_chalice-Counter-Strike_2.dem', 'de_chalice', 'corrected radar numbers; the only radar without a mesh', 'cs2', 'de_chalice'),
  dogtown: demo('2025-05-12', 'auto-20250512-1919-de_dogtown-Counter-Strike_2.dem', 'de_dogtown', 'radar numbers fitted to the mesh', 'cs2', 'de_dogtown'),
  nuke: demo('2026-12-14', 'auto-20261214-2023-de_nuke-Counter-Strike_2.dem', 'de_nuke', 'the map fit (a dark floor and a frame ring on the picture)'),
  dust2: demo('2026-12-14', 'auto-20261214-2003-de_dust2-Counter-Strike_2.dem', 'de_dust2', 'the map fit (players at the picture top edge)'),
  bank: demo('2026-12-14', 'auto-20261214-1952-de_bank-Counter-Strike_2.dem', 'de_bank', 'the map fit on a Workshop radar'),
  mirageFit: demo('2025-12-15', 'auto-20251215-2029-de_mirage-Counter-Strike_2.dem', 'de_mirage', 'the map fit'),
  cobblestoneCsgo: demo('2025-06-30', 'auto-20250630-1833-de_cbble_csgo-Counter-Strike_2.dem', 'de_cbble_csgo', 'no radar: the walked area and its note'),
  onePosition: demo('2024-12-16', 'auto-20241216-2054-de_inferno-Counter-Strike_2.dem', 'de_inferno', 'one player who never moves: the fit must not zoom into one point'),
  vertigo: demo('2026-01-05', 'auto-20260105-1952-de_vertigo-Counter-Strike_2.dem', 'de_vertigo', 'two floors, players on both most of the time', 'cs2', 'de_vertigo'),
  palais: demo('2025-09-01', 'auto-20250901-1914-de_palais-Counter-Strike_2.dem', 'de_palais', 'three floors, stairs between them', 'cs2', 'de_palais'),
  train: demo('2026-12-07', 'auto-20261207-1956-de_train-Counter-Strike_2.dem', 'de_train', 'two floors drawn alike nearly everywhere', 'cs2', 'de_train'),
  csgoMirage: demo('2020-08-24', 'auto0-20200824-194807-729935008-de_mirage-IXI-GO__Monday_Nights.dem', 'de_mirage', 'a CSGO demo: no Watch button, 422 DEM0011', 'csgo'),
} as const satisfies Record<string, IDemo>

export type DemoKey = keyof typeof DEMOS

/** Every named demo, in the order above. */
export const ALL_DEMOS: readonly IDemo[] = Object.values(DEMOS)

/** Games for the replay's checks alone: those of the Stats pages, whose tables and saved pictures hold the named games, leave them out. */
export const REPLAY_DEMOS = {
  nukeBox: demo('2026-04-27', 'auto-20260427-1924-de_nuke-Counter-Strike_2.dem', 'de_nuke', 'players on boxes and rails over the other floor, a bomb planted on one: where the mesh has no ground of their floor'),
  museum: demo('2026-10-19', 'auto-20261019-1909-cs_museum_d-Counter-Strike_2.dem', 'cs_museum_d', 'the floors of one building, both drawn by us (IX-138): the gallery round the hall over the ground floor'),
  safehouse: demo('2026-09-14', 'auto-20260914-1923-de_safehouse-Counter-Strike_2.dem', 'de_safehouse', 'the floors of one house (IX-138): upstairs drawn by us, the rooms as the radar shows them'),
  westwood: demo('2026-04-06', 'auto-20260406-1856-de_westwood-Counter-Strike_2.dem', 'de_westwood', 'floors all over the map (IX-138): the roofs as the radar shows them, the inside of the houses drawn by us'),
} as const satisfies Record<string, IDemo>

/** Every demo the suite plays: what the setup downloads and has built. */
export const PLAYED_DEMOS: readonly IDemo[] = [...ALL_DEMOS, ...Object.values(REPLAY_DEMOS)]
