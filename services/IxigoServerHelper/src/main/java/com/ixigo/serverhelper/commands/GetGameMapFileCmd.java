package com.ixigo.serverhelper.commands;

import org.springframework.core.io.Resource;

import com.ixigo.library.mediators.web.interfaces.WebCommandRequest;

public class GetGameMapFileCmd implements WebCommandRequest<Resource> {
	private final String map;
	private final String workshopId;
	private final String fileName;

	public GetGameMapFileCmd(String map, String workshopId, String fileName) {
		this.map = map;
		this.workshopId = workshopId;
		this.fileName = fileName;
	}

	public String getMap() {
		return map;
	}

	public String getWorkshopId() {
		return workshopId;
	}

	public String getFileName() {
		return fileName;
	}
}
