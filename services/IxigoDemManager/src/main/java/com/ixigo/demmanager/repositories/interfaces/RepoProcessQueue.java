package com.ixigo.demmanager.repositories.interfaces;

import com.ixigo.demmanager.enums.DemProcessStatus;
import com.ixigo.demmanager.models.database.Dem_process_queueDto;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface RepoProcessQueue {
	/**
	 * It returns a list of DEM files that are not processed yet
	 * 
	 * @return
	 */
	public Flux<Dem_process_queueDto> getNotProcessedDemFiles();

	/**
	 * It saves the DTO into the DB
	 * 
	 * @param entity
	 * @return
	 */
	public Mono<Boolean> insertOrUpdate(Dem_process_queueDto dto);

	/**
	 * It returns the entity associated to the ID
	 * 
	 * @param absoluteFileName
	 * @return
	 */
	public Mono<Dem_process_queueDto> findById(String absoluteFileName);
	
	/**
	 * Writes how the parse of a demo ended, unless the demo was queued again meanwhile (another file took its place):
	 * then it still waits, and the next pass parses it
	 * 
	 * @param asItWasQueued the queue's row as it was when the parse began
	 * @param status
	 * @return whether it was written
	 */
	public Mono<Boolean> setProcessed(Dem_process_queueDto asItWasQueued, DemProcessStatus status);

	/**
	 * It removes the file from the queue
	 * 
	 * @param absoluteFileName
	 * @return
	 */
	public Mono<Boolean> removeFromQueueById(String absoluteFileName);
}
