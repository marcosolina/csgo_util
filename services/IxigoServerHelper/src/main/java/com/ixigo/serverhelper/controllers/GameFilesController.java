package com.ixigo.serverhelper.controllers;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ixigo.library.mediators.web.interfaces.WebMediator;
import com.ixigo.serverhelper.commands.GetGameMapFileCmd;
import com.ixigo.serverhelper.commands.GetGameMapFilesCmd;
import com.ixigo.serverhelper.commands.GetGamePlayersCmd;
import com.ixigo.serverhelper.commands.GetSharedGameFilesCmd;
import com.ixigo.serverhelper.models.rest.RestGameFiles;
import com.ixigo.serverhelper.models.rest.RestGamePlayers;
import com.ixigo.serverhelper.models.rest.RestSharedFilesRequest;

import reactor.core.publisher.Mono;

/**
 * The game's files for whoever makes the maps' 3D files (dem-manager's map builder)
 *
 * @author marco
 *
 */
@RestController
@RequestMapping("/gamefiles")
public class GameFilesController {
	private static final Logger LOGGER = LoggerFactory.getLogger(GameFilesController.class);
	@Autowired
	private WebMediator mediator;

	@GetMapping("/map")
	public Mono<ResponseEntity<RestGameFiles>> getMapFiles(@RequestParam("map") String map, @RequestParam(name = "workshop", required = false) String workshopId) {
		LOGGER.trace("Inside GameFilesController.getMapFiles");
		return mediator.send(new GetGameMapFilesCmd(map, workshopId));
	}

	@GetMapping("/map/package")
	public Mono<ResponseEntity<Resource>> getMapFile(@RequestParam("map") String map, @RequestParam(name = "workshop", required = false) String workshopId, @RequestParam("file") String fileName) {
		LOGGER.trace("Inside GameFilesController.getMapFile");
		return mediator.send(new GetGameMapFileCmd(map, workshopId, fileName));
	}

	@PostMapping("/shared")
	public Mono<ResponseEntity<Resource>> getSharedFiles(@RequestBody RestSharedFilesRequest request) {
		LOGGER.trace("Inside GameFilesController.getSharedFiles");
		return mediator.send(new GetSharedGameFilesCmd(request.getFiles()));
	}

	@GetMapping("/players")
	public Mono<ResponseEntity<RestGamePlayers>> getPlayers() {
		LOGGER.trace("Inside GameFilesController.getPlayers");
		return mediator.send(new GetGamePlayersCmd());
	}
}
