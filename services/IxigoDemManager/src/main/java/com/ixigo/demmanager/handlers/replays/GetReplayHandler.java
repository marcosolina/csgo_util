package com.ixigo.demmanager.handlers.replays;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.demmanager.commands.replays.CmdGetReplay;
import com.ixigo.demmanager.models.svc.SvcReplay;
import com.ixigo.demmanager.services.interfaces.ReplayBuilder;
import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;

import reactor.core.publisher.Mono;

/**
 * Answers with the replay's gzip bytes when it is ready, or 202 while it is being built (the page asks
 * again)
 * 
 * @author marco
 *
 */
@Component
public class GetReplayHandler implements WebCommandHandler<CmdGetReplay, Resource> {
	/** The gzip bytes as they are: the browser decompresses them, no hop on the way parses them */
	private static final MediaType GZIP = MediaType.parseMediaType("application/gzip");

	@Autowired
	private ReplayBuilder service;

	@Override
	public Mono<ResponseEntity<Resource>> handle(CmdGetReplay request) {
		// @formatter:off
		return service.getReplay(request.getDemFileName())
			.map(replay -> {
				if (replay.getStatus() == SvcReplay.Status.BUILDING) {
					return ResponseEntity.status(HttpStatus.ACCEPTED).cacheControl(CacheControl.noStore()).<Resource>build();
				}
				// An explicit name, or Spring names it f.txt (its protection for URLs ending in an extension)
				ContentDisposition inline = ContentDisposition.inline().filename(replay.getFile().getFileName().toString()).build();
				return ResponseEntity.ok()
						.contentType(GZIP)
						.cacheControl(CacheControl.noStore())
						.header(HttpHeaders.CONTENT_DISPOSITION, inline.toString())
						.<Resource>body(new FileSystemResource(replay.getFile()));
			});
		// @formatter:on
	}

}
