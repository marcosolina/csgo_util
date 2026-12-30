package com.ixigo.ui.controllers;

import javax.servlet.http.HttpServletRequest;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;


@Controller
public class MainController {
	@Value("classpath:static/static/**")
	private Resource[] resources;

	@GetMapping(
	value = { 
		"/",
		"/demfiles",
		"/demfiles/**",
		"/teams",
		"/teams/**",
		"/stats", 
		"/stats/**",
		"/discordbot",
		"/discordbot/**",
		"/joinus",
		"/joinus/**",
		"/cs2server",
		"/cs2server/**",
		"/replay",
		"/replay/**",
	})
	public String ui(HttpServletRequest request, Model model) {
		model.addAttribute("js", getJsName());
		model.addAttribute("css", getCssName());

		model.addAttribute("srvContextPath", request.getContextPath() + Forward.REQUEST_MAPPING);
		model.addAttribute("uiContextPath", request.getContextPath());
		return "ui";
	}

	private String getJsName() {
		for (final Resource res : resources) {
			String fileName = res.getFilename();
			if (fileName.startsWith("main.") && fileName.endsWith(".js")) {
				return fileName;
			}
		}

		return "";
	}

	private String getCssName() {
		for (final Resource res : resources) {
			String fileName = res.getFilename();
			if (fileName.startsWith("main.") && fileName.endsWith(".css")) {
				return fileName;
			}
		}

		return "";
	}
}
