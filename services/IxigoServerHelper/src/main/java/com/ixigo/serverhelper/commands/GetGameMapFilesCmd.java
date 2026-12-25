package com.ixigo.serverhelper.commands;

import com.ixigo.serverhelper.models.rest.RestGameFiles;

import com.ixigo.library.mediators.web.interfaces.WebCommandRequest;

public class GetGameMapFilesCmd implements WebCommandRequest<RestGameFiles> {
	private final String map;
	private final String workshopId;

	public GetGameMapFilesCmd(String map, String workshopId) {
		this.map = map;
		this.workshopId = workshopId;
	}

	public String getMap() {
		return map;
	}

	public String getWorkshopId() {
		return workshopId;
	}
}
