package com.ixigo.rconapi.rcon;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class AddressMaskTest {

	@Test
	void masksThePlayersAndTheServersAddressesInStatus() {
		String status = String.join("\n",
				"udp/ip   : 0.0.0.0:27015 (public 203.0.113.45:27015)",
				"version  : 1.42.0.2/14202 10955 secure  public",
				"  id     time ping loss      state   rate adr name",
				"   2    12:01   21    0     active 786432 198.51.100.20:27005 'Player One'",
				"   3    11:40   35    0     active 786432 10.0.0.7:27006 'Player Two'",
				"   4      BOT    0    0     active      0 'Bot'");
		String expected = String.join("\n",
				"udp/ip   : x.x.x.x:27015 (public x.x.x.x:27015)",
				"version  : 1.42.0.2/14202 10955 secure  public",
				"  id     time ping loss      state   rate adr name",
				"   2    12:01   21    0     active 786432 x.x.x.x:27005 'Player One'",
				"   3    11:40   35    0     active 786432 x.x.x.x:27006 'Player Two'",
				"   4      BOT    0    0     active      0 'Bot'");
		assertEquals(expected, AddressMask.mask(status));
	}

	@Test
	void masksAnAddressAnywhereButAfterTheWordVersion() {
		assertEquals("net_public_adr : x.x.x.x : sv", AddressMask.mask("net_public_adr : 203.0.113.45 : sv"));
		assertEquals("it is x.x.x.x.", AddressMask.mask("it is 192.168.1.24."));
		assertEquals("Exe version 1.42.0.2 (csgo)", AddressMask.mask("Exe version 1.42.0.2 (csgo)"));
		assertEquals("VERSION: 1.42.0.2/14202", AddressMask.mask("VERSION: 1.42.0.2/14202"));
		assertEquals("x.x.x.x.5 and x.x.x.x and 12.34.56", AddressMask.mask("1.2.3.4.5 and 256.1.1.1 and 12.34.56"));
		assertEquals("conx.x.x.x is not conversion x.x.x.x nor subversion: x.x.x.x",
				AddressMask.mask("con10.0.0.5 is not conversion 10.0.0.5 nor subversion: 10.0.0.6"));
		assertEquals("", AddressMask.mask(""));
	}

	@Test
	void masksTheFormsAnAddressCanTakeAroundOtherText() {
		assertEquals("x.x.x.x/24 and x.x.x.x/ab", AddressMask.mask("10.0.0.1/24 and 10.0.0.1/ab"));
		assertEquals("fromx.x.x.x x.x.x.xabc ax.x.x.x x.x.x.x_5", AddressMask.mask("from10.0.0.3 10.0.0.4abc a1.2.3.4 1.2.3.4_5"));
		assertEquals("x.x.x.x and x.x.x.x", AddressMask.mask("192.168.001.010 and 01.02.03.04"));
		assertEquals("x.x.x.x.27015 and [x.x.x.x]:27015", AddressMask.mask("10.0.0.1.27015 and [10.0.0.1]:27015"));
		assertEquals("ip=x.x.x.x, ::ffff:x.x.x.x", AddressMask.mask("ip=198.51.100.20, ::ffff:10.0.0.1"));
		assertEquals("x.x.x.x.1 and x.x.x.x.1 and x.x.x.x", AddressMask.mask("1234.10.0.0.1 and 27015.192.0.2.1 and 0010.0.0.1"));
		assertEquals("x.x.x.x.x.x.x.x and x.x.x.x.x.x.x.x", AddressMask.mask("1.2.3.4.5.6.7.8 and 198.51.100.7.203.0.113.9"));
	}
}
