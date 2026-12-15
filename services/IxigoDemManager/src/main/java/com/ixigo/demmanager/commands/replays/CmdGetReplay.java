package com.ixigo.demmanager.commands.replays;

import org.springframework.core.io.Resource;

import com.ixigo.library.mediators.web.interfaces.WebCommandRequest;

/**
 * Command dispatched to get the replay of a DEM file for the 2D viewer
 * 
 * @author marco
 *
 */
public class CmdGetReplay implements WebCommandRequest<Resource> {
	private String demFileName;

	public CmdGetReplay(String demFileName) {
		super();
		this.demFileName = demFileName;
	}

	public String getDemFileName() {
		return demFileName;
	}

	public void setDemFileName(String demFileName) {
		this.demFileName = demFileName;
	}

}
