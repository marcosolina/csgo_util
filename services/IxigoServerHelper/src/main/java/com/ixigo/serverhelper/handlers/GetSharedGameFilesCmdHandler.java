package com.ixigo.serverhelper.handlers;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;
import com.ixigo.serverhelper.commands.GetSharedGameFilesCmd;
import com.ixigo.serverhelper.services.interfaces.GameFilesService;

import reactor.core.publisher.Mono;

@Component
public class GetSharedGameFilesCmdHandler implements WebCommandHandler<GetSharedGameFilesCmd, Resource> {
	@Autowired
	private GameFilesService service;

	@Override
	public Mono<ResponseEntity<Resource>> handle(GetSharedGameFilesCmd cmd) {
		return service.getSharedFiles(cmd.getNames())
				.map(files -> ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).body(files));
	}

}
