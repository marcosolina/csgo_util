# Draft: issue for demoparser2 (fire cells and smoke voxels)

For Marco to post, if he likes it, at `https://github.com/LaihoE/demoparser/issues/new` (decided 2026-12-15, iteration 4). Written in English for the repository's author. Nothing below has been posted.

**Title:** Expose inferno fire cells (`CInferno`) and the full smoke voxel array

**Body:**

Hi, thanks for demoparser, we use the Node binding (0.42.3) to build 2D replays of our CS2 games.

We would like to draw molotov/incendiary fires and smokes with their real shapes, and the data seems to be in the demos, but we could not find a way to get it out:

1. **Inferno fire cells.** `listUpdatedFields` shows `CInferno` entities updating `m_firePositions`, `m_fireCount` and `m_bFireIsBurning`, but no function returns them: `parseGrenades` does not output `CInferno` entities (requested as extra fields they come back null, with `grenades` true or false), `parseTicks` reads players only, and `parseWeapons` returns nothing for them. Could `parseGrenades` (or a new function) return the infernos with their burning cell positions per tick, like the projectiles?

2. **Smoke voxels.** For `CSmokeGrenadeProjectile`, `m_VoxelFrameData` requested as an extra field in `parseGrenades` returns a single byte per tick, while `m_nVoxelFrameDataSize` grows from about 750 to 920 bytes over the smoke's life. Could the whole array be returned (for example as a byte array or base64), together with `m_nVoxelFrameDataSize` and `m_nVoxelUpdate`?

Seen on CS2 demos of patches 14119 and 14201 (December 2026) with `@laihoe/demoparser2` 0.42.3. For reference, demoinfocs-golang v4.5.1 returns both on demos up to patch 14119 but cannot read 14201 demos.

Happy to test a build on our demos. Thanks!

**Notes for Marco:** the facts come from [IX-034](../research/IX-034-map-events.md) (sections 5 and 6) and [IX-036](../research/IX-036-fire-cells.md). If the author adds it, iteration 4's fill over the floor ([ADR-005](../decisions/ADR-005-smokes-fires-on-nav-mesh.md)) can be replaced by the real shapes without changing the replay format: a new optional field.
