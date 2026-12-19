package com.ixigo.rconapi.rcon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class SecretMaskTest {
	// made up for the test
	private static final String RCON = "0123456789abcdef0123456789abcdef";

	@Test
	void masksThePasswordsInCvarlistAsCs2PrintsIt() {
		String cvarlist = String.join("\n",
				"cvar list",
				"--------------",
				"rcon_password                            : " + RCON + " : norecord, release, server_cant_query : remote console password.",
				"sv_password                              : joinword1 : prot, nf, norecord, release : Server password for entry into multiplayer games",
				"tv_password                              :                  : release              : GOTV password for all clients",
				"sv_cheats                                : false            : notify, rep, release : Allow cheats on server",
				"--------------");
		String masked = SecretMask.mask(cvarlist, RCON);
		assertFalse(masked.contains(RCON));
		assertFalse(masked.contains("joinword1"));
		assertEquals("sv_cheats                                : false            : notify, rep, release : Allow cheats on server",
				masked.split("\n")[5]);
		assertEquals("sv_password                              : ******** : prot, nf, norecord, release : Server password for entry into multiplayer games",
				masked.split("\n")[3]);
	}

	@Test
	void masksAPasswordCvarQueriedOrDescribed() {
		assertEquals("sv_password = ********", SecretMask.mask("sv_password = joinword1", RCON));
		assertEquals("\"sv_password\" = \"********\" ( def. \"\" )", SecretMask.mask("\"sv_password\" = \"joinword1\" ( def. \"\" )", RCON));
		assertEquals("SV_PASSWORD : ********\r\nnext", SecretMask.mask("SV_PASSWORD : joinword1\r\nnext", RCON));
	}

	@Test
	void masksAPasswordInFindsTableAsCs2PrintsIt() {
		String find = String.join("\n",
				"name                   value                            default  flags   help text",
				"password               0                                         archive Current server access password",
				"sv_password            joinword1                        0        notify  Server password for entry into multiplayer games",
				"tv_password            two words                        0        notify  SourceTV password for all clients of CSTV[0]",
				"tv_advertise_watchable false                                     notify  clients watching via UI will not need to type password");
		String[] masked = SecretMask.mask(find, RCON).split("\n");
		assertEquals("sv_password            ********                        0        notify  Server password for entry into multiplayer games", masked[2]);
		assertEquals("tv_password            ********                        0        notify  SourceTV password for all clients of CSTV[0]", masked[3]);
		assertEquals("tv_advertise_watchable false                                     notify  clients watching via UI will not need to type password", masked[4]);
		assertEquals("name                   value                            default  flags   help text", masked[0]);
	}

	@Test
	void masksRconApisOwnPasswordWhateverPrintedIt() {
		assertEquals("you typed ******** twice: ********", SecretMask.mask("you typed " + RCON + " twice: " + RCON, RCON));
		assertEquals("remote console password.", SecretMask.mask("remote console password.", RCON));
		assertEquals("", SecretMask.mask("", RCON));
		assertNull(SecretMask.mask(null, RCON));
		assertEquals("no password set", SecretMask.mask("no password set", ""));
	}
}
