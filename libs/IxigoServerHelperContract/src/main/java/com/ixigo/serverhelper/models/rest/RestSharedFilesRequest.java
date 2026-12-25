package com.ixigo.serverhelper.models.rest;

import java.util.ArrayList;
import java.util.List;

/** Names of files in the game's shared package, such as "materials/brick/wall.vmat_c" */
public class RestSharedFilesRequest {
	private List<String> files = new ArrayList<>();

	public List<String> getFiles() {
		return files;
	}

	public void setFiles(List<String> files) {
		this.files = files;
	}
}
