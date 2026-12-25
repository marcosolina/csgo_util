package com.ixigo.serverhelper.services.implementations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.serverhelper.config.properties.MapsProperties;
import com.ixigo.serverhelper.models.svc.SvcGameFile;

/** Which files of the game are a map's, on a made-up install */
class GameFilesServiceImpTest {
	@TempDir
	Path install;
	private final MapsProperties props = new MapsProperties();
	private final GameFilesServiceImp service = new GameFilesServiceImp();

	@BeforeEach
	void setUp() throws IOException {
		for (String file : List.of("csgo/maps/de_nuke.vpk", "csgo/maps/de_debris.vpk", "csgo/gameinfo.gi", "csgo_community_addons/de_debris/de_debris_dir.vpk",
				"csgo_community_addons/de_debris/de_debris_000.vpk", "csgo_community_addons/de_gone/de_gone_dir.vpk", "items/123/123_dir.vpk", "items/123/123_000.vpk", "items/123/publish_data.txt")) {
			Path path = install.resolve(file);
			Files.createDirectories(path.getParent());
			Files.write(path, new byte[file.length()]);
		}
		props.setRootFolder(install.resolve("csgo/maps"));
		props.setWorkshopFolder(install.resolve("items"));
		ReflectionTestUtils.setField(service, "props", props);
		ReflectionTestUtils.setField(service, "msgSource", Mockito.mock(IxigoMessageResource.class));
	}

	@Test
	void aMapIsItsPackageAndTheOnesWithItsTextures() {
		assertEquals(List.of("de_nuke.vpk"), names("de_nuke", null));
		assertEquals(List.of("de_debris.vpk", "de_debris_000.vpk", "de_debris_dir.vpk"), names("de_debris", null));
		assertEquals(List.of("123_000.vpk", "123_dir.vpk"), names("de_any", "123"));
	}

	@Test
	void nothingElseIsGiven() {
		// Its textures are still there, the map is not
		assertEquals(HttpStatus.NOT_FOUND, refusal("de_gone", null));
		assertEquals(HttpStatus.NOT_FOUND, refusal("de_nuke", "456"));
		for (String name : List.of("../gameinfo", "de_nuke.vpk", "", "a/b")) {
			assertEquals(HttpStatus.BAD_REQUEST, refusal(name, null), name);
		}
		assertEquals(HttpStatus.BAD_REQUEST, refusal("de_nuke", "../123"));
		assertThrows(IxigoException.class, () -> service.getMapFile("de_nuke", null, "de_debris.vpk").block());
		assertThrows(IxigoException.class, () -> service.getMapFile("de_nuke", null, "../gameinfo.gi").block());
	}

	@Test
	void nobodyPlaysWhereTheSettingsNameNoServerAndASilentOneIsNotTakenForEmpty() {
		props.setGameServerHost("");
		assertEquals(Optional.of(0), service.getHumans().block());
		props.setGameServerHost("127.0.0.1");
		props.setGameServerPort(9);
		assertEquals(Optional.empty(), service.getHumans().block());
	}

	private List<String> names(String map, String item) {
		return service.getMapFiles(map, item).block().stream().map(SvcGameFile::getName).collect(Collectors.toList());
	}

	private HttpStatus refusal(String map, String item) {
		return assertThrows(IxigoException.class, () -> service.getMapFiles(map, item).block()).getStatus();
	}
}
