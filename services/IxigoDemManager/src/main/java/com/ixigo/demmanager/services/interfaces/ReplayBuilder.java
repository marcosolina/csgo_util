package com.ixigo.demmanager.services.interfaces;

import com.ixigo.demmanager.models.svc.SvcReplay;
import com.ixigo.library.errors.IxigoException;

import reactor.core.publisher.Mono;

/**
 * Builds the replays of CS2 DEM files for the 2D viewer, on demand, and keeps the recent ones in a small
 * temporary cache
 *
 * @author marco
 *
 */
public interface ReplayBuilder {
	/**
	 * The replay of a DEM file: ready when it is in the cache, otherwise building (the build starts in the
	 * background, or is already running). Errors: an invalid name (400), an unknown DEM file (404), a file
	 * that is not a CS2 demo (a CSGO one, or no demo at all) or whose build failed (422).
	 *
	 * @param demFileName The DEM file name, without folder
	 * @return The replay's state
	 * @throws IxigoException
	 */
	public Mono<SvcReplay> getReplay(String demFileName) throws IxigoException;

	/**
	 * Forgets what was built of a DEM file, or is being built, or failed: another file has taken its place
	 *
	 * @param demFileName The DEM file name, without folder
	 */
	public void forget(String demFileName);
}
