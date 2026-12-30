package com.ixigo.demmanager.misc;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** A name that comes from outside becomes a path, so what is taken for a name matters */
class DemFileNamesTest {
	@Test
	void takesOurDemos() {
		for (String name : new String[] { "auto-20261221-1932-de_assembly-Counter-Strike_2.dem", "auto0-20201130-201522-1430842002-de_dust2-IXI-GO__Monday_Nights.dem", "auto-20240229-1900-de_lake.dem", "auto-20261221-0000-de_lake.dem", "auto0-20201130-235959-1430842002-de_dust2.dem" }) {
			assertTrue(DemFileNames.isOfANight(name) && DemFileNames.isADemos(name), name);
		}
	}

	@Test
	void refusesWhatLeadsElsewhere() {
		for (String name : new String[] { "../../../x-20261221-1932-a.dem", "..\\x-20261221-1932-a.dem", "/tmp/x-20261221-1932-a.dem", "C:\\x-20261221-1932-a.dem", "x-20261221-/../../a.dem", "x-20261221-1932-a..dem", ".x-20261221-1932-a.dem", "x-20261221-1932-a.dem/", "x-20261221-1932-a.dem\u0000.ts", "x-20261221-1932-a b.dem", "x-20261221-1932-a%2e.dem", "x-20261221-1932-a\n.dem" }) {
			assertFalse(DemFileNames.isPlain(name), name);
		}
	}

	@Test
	void refusesWhatIsNoDemo() {
		for (String name : new String[] { null, "", ".dem", "a.dem", "auto-20261221-1932-a.ts", "auto-20261321-1932-a.dem", "auto-20230229-1932-a.dem", "auto-2026-12-21-a.dem", "auto-20261221.dem", "auto-20261221-" + "a".repeat(200) + ".dem" }) {
			assertFalse(DemFileNames.isOfANight(name), String.valueOf(name));
			assertFalse(DemFileNames.isADemos(name), String.valueOf(name));
		}
	}

	/** None may come in, but one that is there can be downloaded and taken off the queue */
	@Test
	void takesNoneWithoutATimeOfTheClock() {
		for (String name : new String[] { "auto-20261221-de_lake.dem", "auto-20261221-1932.dem", "auto-20261221-2500-a.dem", "auto-20261221-2400-a.dem", "auto-20261221-1960-a.dem", "auto-20261221-193260-a.dem", "auto-20261221-193-a.dem", "auto-20261221-19322-a.dem", "auto-20261221--a.dem" }) {
			assertFalse(DemFileNames.isADemos(name), name);
			assertTrue(DemFileNames.isOfANight(name), name);
		}
	}
}
