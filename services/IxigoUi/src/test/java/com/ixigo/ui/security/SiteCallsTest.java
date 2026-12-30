package com.ixigo.ui.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import com.ixigo.ui.security.SiteCalls.Access;

class SiteCallsTest {
	private static final String DEM = "/ixigo-dem-manager/demmanager";
	private static final String BOT = "/ixigo-discord-bot/discordbot";
	private static final String RCON = "/ixigo-rcon-api/rcon/cmd";
	private final SiteCalls calls = new SiteCalls();

	private Access access(HttpMethod method, String path) {
		return calls.of(method, path, null).getAccess();
	}

	@Test
	void anybodyLooksAtTheStatisticsAndTheReplays() {
		for (String path : new String[] { DEM + "/charts/view/MATCH_STATS", DEM + "/demdata/users", DEM + "/files", DEM + "/files/auto-20261221-1932-de_assembly-Counter-Strike_2.dem", DEM + "/replays/auto0-20201130-201522-1430842002-de_dust2-IXI-GO__Monday_Nights.dem", DEM + "/real-maps/de_nuke",
				DEM + "/real-maps/de_lake%403070563536", DEM + "/real-maps/de_lake@3070563536/pictures.bin", "/ixigo-players-manager/playersmanager/teams", "/ixigo-players-manager/playersmanager/teams/scorestype" }) {
			assertEquals(Access.OPEN, access(HttpMethod.GET, path), path);
		}
	}

	@Test
	void theBotAndTheEventsAreTheGroups() {
		assertEquals(Access.GROUP, access(HttpMethod.GET, BOT + "/config"));
		assertEquals(Access.GROUP, access(HttpMethod.GET, BOT + "/config/round_to_consider"));
		assertEquals(Access.GROUP, access(HttpMethod.PUT, BOT + "/config"));
		assertEquals(Access.GROUP, access(HttpMethod.GET, BOT + "/users/mapping"));
		assertEquals(Access.GROUP, access(HttpMethod.PUT, BOT + "/users/mapping"));
		assertEquals(Access.GROUP, access(HttpMethod.GET, BOT + "/users/discord"));
		assertEquals(Access.GROUP, access(HttpMethod.POST, BOT + "/users/moveToGeneralVoiceChannel"));
		assertEquals(Access.GROUP, access(HttpMethod.POST, BOT + "/users/makeTeamsWithUsersInVoiceChannelAndMove"));
		assertEquals(Access.GROUP, access(HttpMethod.POST, "/ixigo-event-dispatcher/eventsdispatcher/event"));
	}

	@Test
	void whatIsNotOnTheListIsNotThere() {
		for (String path : new String[] { DEM + "/parse/all", DEM + "/demdata/usersscores", DEM + "/v2/api-docs", DEM + "/actuator", DEM + "/swagger-ui.html", DEM, "/", "", "/ixigo-server-helper/ixigohelper/gamefiles/map", "/ixigo-server-helper/ixigohelper/config/csgo", "/ixigo-notification/notification/telegram", "/ixigo-event-dispatcher/eventsdispatcher/listener",
				BOT + "/events", "/ixigo-config-server/config/ixigo-ui/default", "/ixigo-ui/ixigoui/", "/IXIGO-DEM-MANAGER/demmanager/files", null }) {
			for (HttpMethod method : new HttpMethod[] { HttpMethod.GET, HttpMethod.POST, HttpMethod.PUT, HttpMethod.DELETE }) {
				assertNull(access(method, path), method + " " + path);
				assertEquals(Set.of(), calls.of(method, path, null).getMethods(), method + " " + path);
			}
		}
	}

	@Test
	void anotherMethodSaysWhichThereAre() {
		assertNull(access(HttpMethod.DELETE, DEM + "/files/a.dem"));
		assertEquals(Set.of(HttpMethod.GET), calls.of(HttpMethod.DELETE, DEM + "/files/a.dem", null).getMethods());
		assertEquals(Set.of(HttpMethod.GET), calls.of(HttpMethod.POST, DEM + "/files", null).getMethods());
		assertEquals(Set.of(HttpMethod.GET, HttpMethod.PUT), calls.of(HttpMethod.POST, BOT + "/config", null).getMethods());
		assertNull(access(null, DEM + "/files"));
	}

	/** An address that the gateway could read in another way than this list is not taken for either */
	@Test
	void whatCouldBeReadTwoWaysIsRefused() {
		for (String path : new String[] { DEM + "/files/../parse/all", DEM + "/files/..%2Fparse", DEM + "/files/%2e%2e/parse", DEM + "//files", DEM + "/files/", DEM + ";a=b/files", DEM + "/files;x", DEM + "/files/a%252edem", DEM + "/files/a%00.dem", DEM + "/files/a b", DEM + "/files/%zz", DEM + "/files?x=y", DEM + "/files#x", DEM + "\\files",
				DEM + "/charts/view/a/b", "/ixigo-dem-manager/demmanager/files%0a", "https://elsewhere.example" + DEM + "/files", "/x" + DEM + "/files", DEM + "/files/.hidden" }) {
			assertNull(access(HttpMethod.GET, path), path);
		}
	}

	@Test
	void theServersCommandsAreOpenButTheOneThatSetsTheTeams() {
		assertEquals(Access.OPEN, calls.of(HttpMethod.POST, RCON, Map.of("rcon_command", "status")).getAccess());
		assertEquals(Access.OPEN, calls.of(HttpMethod.POST, RCON, Map.of("rcon_command", "ixigo_players")).getAccess());
		for (String command : new String[] { "ixigo_move 1,2", "IXIGO_MOVE -", " ixigo_move", "status; ixigo_move -", "\"ixigo_move\" -" }) {
			assertEquals(Access.GROUP, calls.of(HttpMethod.POST, RCON, Map.of("rcon_command", command)).getAccess(), command);
		}
		assertEquals(Access.OPEN, calls.of(HttpMethod.POST, RCON, "ixigo_move").getAccess(), "no command in it: rcon-api refuses it");
	}
}
