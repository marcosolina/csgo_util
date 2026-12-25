package com.ixigo.serverhelper.services.implementations;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;

import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.serverhelper.config.properties.MapsProperties;
import com.ixigo.serverhelper.constants.ErrorCodes;
import com.ixigo.serverhelper.gamefiles.PiecesStream;
import com.ixigo.serverhelper.gamefiles.ServerQuery;
import com.ixigo.serverhelper.gamefiles.VpkPackage;
import com.ixigo.serverhelper.models.svc.SvcGameFile;
import com.ixigo.serverhelper.services.interfaces.GameFilesService;

import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/**
 * Finds the files from the maps' folder of the settings: beside it is the game's shared package, and the Workshop's
 * items are where the dedicated server downloads them, unless the settings say otherwise.
 *
 * @author marco
 *
 */
public class GameFilesServiceImp implements GameFilesService {
	private static final Logger _LOGGER = LoggerFactory.getLogger(GameFilesServiceImp.class);
	/** Nothing that can leave the folder */
	private static final Pattern MAP_NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9_-]{0,63}");
	private static final Pattern WORKSHOP_ID = Pattern.compile("\\d{1,20}");
	private static final String SHARED_PACKAGE = "pak01_dir.vpk";
	private static final String PACKAGE = ".vpk";
	private static final int MOST_AT_ONCE = 500;
	private static final int ASKED_AGAIN = 2;

	@Autowired
	private MapsProperties props;
	@Autowired
	private IxigoMessageResource msgSource;

	@Override
	public Mono<List<SvcGameFile>> getMapFiles(String map, String workshopId) throws IxigoException {
		return Mono.fromCallable(() -> {
			List<SvcGameFile> files = new ArrayList<>();
			for (Path file : mapFiles(map, workshopId)) {
				files.add(new SvcGameFile(file.getFileName().toString(), Files.size(file), Files.getLastModifiedTime(file).toMillis()));
			}
			return files;
		}).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public Mono<Resource> getMapFile(String map, String workshopId, String fileName) throws IxigoException {
		return Mono.<Resource>fromCallable(() -> mapFiles(map, workshopId).stream()
				.filter(file -> file.getFileName().toString().equals(fileName))
				.findFirst()
				.map(FileSystemResource::new)
				.orElseThrow(() -> error(HttpStatus.NOT_FOUND, ErrorCodes.GAME_FILE_NOT_FOUND)))
				.subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public Mono<Resource> getSharedFiles(List<String> names) throws IxigoException {
		return Mono.<Resource>fromCallable(() -> {
			if (names == null || names.isEmpty() || names.size() > MOST_AT_ONCE) {
				throw error(HttpStatus.BAD_REQUEST, ErrorCodes.TOO_MANY_GAME_FILES);
			}
			Path shared = props.getRootFolder().resolveSibling(SHARED_PACKAGE);
			if (!Files.isRegularFile(shared)) {
				throw error(HttpStatus.NOT_FOUND, ErrorCodes.GAME_FILE_NOT_FOUND);
			}
			Set<String> wanted = new HashSet<>(names);
			Map<String, VpkPackage.Entry> found = new TreeMap<>(new VpkPackage(shared).find(wanted));
			// <install>/game/core, beside <install>/game/csgo: a few materials of the engine's own
			Path core = props.getRootFolder().resolve("../../core").resolve(SHARED_PACKAGE).normalize();
			wanted.removeAll(found.keySet());
			if (!wanted.isEmpty() && Files.isRegularFile(core)) {
				found.putAll(new VpkPackage(core).find(wanted));
			}
			_LOGGER.debug("{} of {} files of the shared packages handed out", found.size(), names.size());
			return new InputStreamResource(new PiecesStream(found));
		}).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public Mono<Optional<Integer>> getHumans() {
		if (props.getGameServerHost() == null || props.getGameServerHost().isBlank()) {
			return Mono.just(Optional.of(0));
		}
		return Mono.fromCallable(() -> Optional.of(new ServerQuery(new InetSocketAddress(props.getGameServerHost(), props.getGameServerPort())).humans()))
				// One lost packet is no answer
				.retry(ASKED_AGAIN)
				.subscribeOn(Schedulers.boundedElastic())
				.onErrorResume(e -> {
					_LOGGER.debug("The game server does not say who is on it: {}", e.getMessage());
					return Mono.just(Optional.empty());
				});
	}

	/** The map's package and, for one of the community's, those with its textures; or the Workshop item's (one file, or a list and its parts), by name */
	private List<Path> mapFiles(String map, String workshopId) throws IOException {
		if (map == null || !MAP_NAME.matcher(map).matches() || (workshopId != null && !WORKSHOP_ID.matcher(workshopId).matches())) {
			throw error(HttpStatus.BAD_REQUEST, ErrorCodes.INVALID_MAP_NAME);
		}
		Path folder = workshopId == null ? props.getRootFolder() : workshopFolder().resolve(workshopId);
		if (!Files.isDirectory(folder)) {
			throw error(HttpStatus.NOT_FOUND, ErrorCodes.GAME_FILE_NOT_FOUND);
		}
		List<Path> files;
		if (workshopId == null) {
			files = Stream.of(folder.resolve(map + PACKAGE)).filter(Files::isRegularFile).collect(Collectors.toList());
			// Beside <install>/game/csgo: the textures of the community's maps that the game ships for now, a folder each
			Path community = folder.resolve("../../csgo_community_addons").resolve(map).normalize();
			if (!files.isEmpty() && Files.isDirectory(community)) {
				files.addAll(packagesIn(community));
			}
		} else {
			files = packagesIn(folder);
		}
		if (files.isEmpty()) {
			throw error(HttpStatus.NOT_FOUND, ErrorCodes.GAME_FILE_NOT_FOUND);
		}
		return files;
	}

	private static List<Path> packagesIn(Path folder) throws IOException {
		try (Stream<Path> all = Files.list(folder)) {
			return all.filter(file -> file.getFileName().toString().endsWith(PACKAGE) && Files.isRegularFile(file))
					.sorted(Comparator.comparing(file -> file.getFileName().toString()))
					.collect(Collectors.toList());
		}
	}

	private Path workshopFolder() {
		if (props.getWorkshopFolder() != null) {
			return props.getWorkshopFolder();
		}
		// <install>/game/csgo/maps, and <install>/game/bin/linuxsteamrt64/steamapps/workshop/content/730
		return props.getRootFolder().resolve("../../bin/linuxsteamrt64/steamapps/workshop/content/730").normalize();
	}

	private IxigoException error(HttpStatus status, String errorCode) {
		return new IxigoException(status, msgSource.getMessage(errorCode), errorCode);
	}
}
