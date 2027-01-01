package com.ixigo.demmanager.realmaps;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

/** The maps' names: what the page asks for, and what the demos' headers say */
class RealMapNameTest {
	@Test
	void readsAMapAndItsWorkshopItem() {
		RealMapName lake = RealMapName.of("de_lake@3219506727").get();
		assertEquals("de_lake", lake.getMap());
		assertEquals("3219506727", lake.getWorkshopId());
		assertEquals("de_lake", lake.official().toString());
		assertNull(RealMapName.of("de_nuke").get().getWorkshopId());
	}

	@Test
	void refusesWhatCouldLeaveTheMapsFolder() {
		for (String name : new String[] { null, "", "..", "../de_nuke", "de_nuke/..", "de nuke", "de_nuke@", "de_nuke@12a", "de_nuke@1@2", "@1", "-map", "a".repeat(65) }) {
			assertFalse(RealMapName.of(name).isPresent(), String.valueOf(name));
		}
	}

	@Test
	void takesTheItemOfADemosHeaderOnlyWhenItIsOne() {
		assertEquals("de_bank@3070581293", RealMapName.ofDemo("de_bank", "3070581293").get().toString());
		assertEquals("de_bank@3070581293", RealMapName.ofDemo("de_bank", "3070581293,99").get().toString());
		assertEquals("de_dogtown", RealMapName.ofDemo("de_dogtown", "de_dogtown").get().toString());
		assertEquals("de_nuke", RealMapName.ofDemo("de_nuke", "").get().toString());
		assertFalse(RealMapName.ofDemo("", "3070581293").isPresent());
	}

	@Test
	void passesOverTheQuakeSoundsItem() {
		// As the demos of the trial said it (2026-12-31): alone on a map of the game, second on a Workshop map
		assertEquals("de_dust2", RealMapName.ofDemo("de_dust2", "3461824328").get().toString());
		assertEquals("cs_assault@3070594412", RealMapName.ofDemo("cs_assault", "3070594412,3461824328").get().toString());
		assertEquals("cs_assault@3070594412", RealMapName.ofDemo("cs_assault", "3461824328, 3070594412").get().toString());
	}
}
