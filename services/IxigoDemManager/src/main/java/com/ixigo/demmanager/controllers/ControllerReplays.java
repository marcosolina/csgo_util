package com.ixigo.demmanager.controllers;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ixigo.demmanager.commands.replays.CmdGetReplay;
import com.ixigo.library.mediators.web.interfaces.WebMediator;
import com.ixigo.library.security.OpenToAll;

import io.swagger.annotations.ApiOperation;
import reactor.core.publisher.Mono;

/**
 * The replays of the CS2 DEM files, for the 2D viewer of the UI
 * 
 * @author marco
 *
 */
@RestController
@RequestMapping("/replays")
public class ControllerReplays {
	private static final Logger _LOGGER = LoggerFactory.getLogger(ControllerReplays.class);

	@Autowired
	private WebMediator mediator;

	@OpenToAll("The replays")
	@GetMapping("/{filename:.+}")
	@ApiOperation(value = "The replay of a CS2 DEM file as gzip JSON (200), or 202 while it is being built: ask again")
	public Mono<ResponseEntity<Resource>> getReplay(@PathVariable String filename) {
		_LOGGER.trace("Inside ControllerReplays.getReplay");
		return mediator.send(new CmdGetReplay(filename));
	}
}
