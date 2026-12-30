package com.ixigo.demmanager.repositories.implementations;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.r2dbc.core.DatabaseClient;

import com.ixigo.demmanager.enums.DemProcessStatus;
import com.ixigo.demmanager.models.database.Dem_process_queueDao;
import com.ixigo.demmanager.models.database.Dem_process_queueDto;
import com.ixigo.demmanager.repositories.interfaces.RepoProcessQueue;
import com.ixigo.library.utils.DateUtils;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * Postgres implementation for @RepoProcessQueue
 * 
 * @author Marco
 *
 */
public class RepoProcessQueuePostgres implements RepoProcessQueue {
	private static final Logger _LOGGER = LoggerFactory.getLogger(RepoProcessQueuePostgres.class);

	@Autowired
	private DatabaseClient client;

	@Override
	public Flux<Dem_process_queueDto> getNotProcessedDemFiles() {
		_LOGGER.trace("Inside RepoProcessQueuePostgres.getNotProcessedDemFiles");
		
		Dem_process_queueDao dao = new Dem_process_queueDao();
		dao.addSqlWhereAndClauses(Dem_process_queueDto.Fields.process_status);
		dao.addSqlParams(DemProcessStatus.NOT_PROCESSED);

		return dao.prepareSqlSelect(client).map(dao::mappingFunction).all();
	}

	@Override
	public Mono<Boolean> insertOrUpdate(Dem_process_queueDto entity) {
		_LOGGER.trace("Inside RepoProcessQueuePostgres.insertOrUpdate");
		
		Dem_process_queueDao dao = new Dem_process_queueDao();
		dao.setDto(entity);

		// @formatter:off
		return findById(entity.getFile_name())
			.switchIfEmpty(Mono.just(new Dem_process_queueDto()))
			.flatMap(dto -> {
				// Update
				if (!"".equals(dto.getFile_name())) {
					return dao.prepareSqlUpdate(client).then().thenReturn(true);
				}
				return dao.prepareSqlInsert(client).then().thenReturn(true);
			});
		// @formatter:on
	}

	@Override
	public Mono<Dem_process_queueDto> findById(String absoluteFileName) {
		_LOGGER.trace("Inside RepoProcessQueuePostgres.findById");
		
		Dem_process_queueDao dao = new Dem_process_queueDao();
		dao.addSqlWhereAndClauses(Dem_process_queueDto.Fields.file_name);
		dao.addSqlParams(absoluteFileName);

		return dao.prepareSqlSelect(client).map(dao::mappingFunction).one();
	}

	@Override
	public Mono<Boolean> setProcessed(Dem_process_queueDto asItWasQueued, DemProcessStatus status) {
		_LOGGER.trace("Inside RepoProcessQueuePostgres.setProcessed");

		// @formatter:off
		return client.sql("UPDATE dem_process_queue SET process_status = :status, processed_on = :now WHERE file_name = :file AND queued_on = :queued")
			.bind("status", status.toString())
			.bind("now", DateUtils.getCurrentUtcDateTime())
			.bind("file", asItWasQueued.getFile_name())
			.bind("queued", asItWasQueued.getQueued_on())
			.fetch().rowsUpdated()
			.map(rows -> rows > 0);
		// @formatter:on
	}

	@Override
	public Mono<Boolean> removeFromQueueById(String absoluteFileName) {
		_LOGGER.trace("Inside RepoProcessQueuePostgres.removeFromQueueById");
		
		Dem_process_queueDao dao = new Dem_process_queueDao();
		dao.setFile_name(absoluteFileName);

		// @formatter:off
		return findById(absoluteFileName)
			.switchIfEmpty(Mono.just(new Dem_process_queueDto()))
			.flatMap(dto -> {
				// Delete
				if (!"".equals(dto.getFile_name())) {
					return dao.prepareSqlDeleteByKey(client).then().thenReturn(true);
				}
				return Mono.just(false);
			});
		// @formatter:on
	}

}
