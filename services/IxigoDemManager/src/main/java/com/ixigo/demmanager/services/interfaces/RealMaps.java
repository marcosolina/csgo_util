package com.ixigo.demmanager.services.interfaces;

import java.nio.file.Path;

import com.ixigo.demmanager.models.svc.SvcRealMap;
import com.ixigo.library.errors.IxigoException;

import reactor.core.publisher.Mono;

/**
 * The CS2 maps as the game draws them, for the 3D view of the replays: made once from the game server's own files,
 * then kept
 *
 * @author marco
 *
 */
public interface RealMaps {

	/**
	 * Where a map stands; one that was never asked for is put in the queue. The name is the map's, followed by "@" and
	 * the Workshop item's number when it comes from one. Errors: 400 for what is no such name, 404 when the game server
	 * does not have the map, 422 when it could not be made, 503 when there is no game server to ask or too many wait.
	 */
	Mono<SvcRealMap> getRealMap(String name) throws IxigoException;

	/** One of a ready map's files, of the version of that stamp; 404 when there is no such file */
	Mono<Path> getFile(String name, String fileName, String stamp) throws IxigoException;

	/** Has the map of a demo that has just arrived made, if it is not there */
	void prepareFor(Path demFile);
}
