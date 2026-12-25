package com.ixigo.serverhelper.services.interfaces;

import java.util.List;
import java.util.Optional;

import org.springframework.core.io.Resource;

import com.ixigo.library.errors.IxigoException;
import com.ixigo.serverhelper.models.svc.SvcGameFile;

import reactor.core.publisher.Mono;

/**
 * Hands out the game server's own files, so that dem-manager can make a map's 3D files wherever it runs (ADR-010)
 *
 * @author marco
 *
 */
public interface GameFilesService {

	/** The files of a map's package: the map's own, or those of the Workshop item it comes from (null for none) */
	Mono<List<SvcGameFile>> getMapFiles(String map, String workshopId) throws IxigoException;

	/** One of those files, by its name */
	Mono<Resource> getMapFile(String map, String workshopId, String fileName) throws IxigoException;

	/** Files of the game's shared package, one after another in one stream ({@link com.ixigo.serverhelper.gamefiles.PiecesStream}); those it does not have are left out */
	Mono<Resource> getSharedFiles(List<String> names) throws IxigoException;

	/** How many people are playing; empty when the game server does not answer, 0 when the settings name none */
	Mono<Optional<Integer>> getHumans();
}
