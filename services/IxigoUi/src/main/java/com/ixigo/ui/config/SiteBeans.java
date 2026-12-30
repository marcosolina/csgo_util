package com.ixigo.ui.config;

import java.net.MalformedURLException;
import java.net.URL;
import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;

import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.rest.interfaces.IxigoWebClientUtils;
import com.ixigo.library.security.SecurityMode;
import com.ixigo.library.security.ServiceSignature;
import com.ixigo.ui.security.Group;
import com.ixigo.ui.security.SiteAddresses;
import com.ixigo.ui.security.SiteCalls;
import com.ixigo.ui.security.SiteGate;
import com.ixigo.ui.security.SiteSession;
import com.ixigo.ui.security.SteamSignIn;

/** What the internet may do with the site, and who is who */
@Configuration
public class SiteBeans {
	private static final String WHO_IS_WHO = "/ixigo-discord-bot/discordbot/users/mapping";

	@Bean
	public SiteAddresses siteAddresses(@Value("${ixigo.site.addresses}") String addresses) {
		return new SiteAddresses(addresses);
	}

	@Bean
	public SteamSignIn steamSignIn() {
		return new SteamSignIn();
	}

	/** None (null, which Spring gives as an empty Optional) without a key: then nobody can sign in, or, when others are refused, nothing starts */
	@Bean
	public SiteSession siteSession(ServiceSignature signature, SecurityMode mode, @Value("${server.servlet.context-path}") String path) {
		if (!signature.hasKeys()) {
			if (mode == SecurityMode.REFUSE) {
				throw new IllegalStateException("No key to sign the sessions with: set IXIGO_SECURITY_KEYS, or IXIGO_SECURITY_MODE=off on your own PC");
			}
			return null;
		}
		return new SiteSession(signature.keyFor("ui-session"), Clock.systemUTC(), path);
	}

	@Bean
	public Group group(IxigoWebClientUtils webClient, IxigoEndPoints endPoints, @Value("${ixigo.site.always-in-group:}") String always) {
		Set<String> ids = Stream.of(always.split(",")).map(String::trim).filter(id -> !id.isEmpty()).collect(Collectors.toSet());
		return new Group(() -> askTheBot(webClient, endPoints), ids, Clock.systemUTC());
	}

	/** Steam IDs with their names; null when the gateway has no bot to ask, to which it answers with nothing */
	private static Map<String, String> askTheBot(IxigoWebClientUtils webClient, IxigoEndPoints endPoints) {
		try {
			var url = new URL(endPoints.getEndPoints().get("gateway").get("base-url") + WHO_IS_WHO);
			var answer = webClient.performGetRequest(Map.class, url, Optional.empty(), Optional.empty()).block(Duration.ofSeconds(10));
			Object players = answer == null || answer.getBody() == null ? null : answer.getBody().get("players");
			if (!(players instanceof List)) {
				return null;
			}
			Map<String, String> group = new LinkedHashMap<>();
			for (Object player : (List<?>) players) {
				Object steam = player instanceof Map ? ((Map<?, ?>) player).get("steam_details") : null;
				Object id = steam instanceof Map ? ((Map<?, ?>) steam).get("steam_id") : null;
				if (id != null && !id.toString().isBlank()) {
					Object name = ((Map<?, ?>) steam).get("user_name");
					group.put(id.toString().trim(), name == null ? "" : name.toString());
				}
			}
			return group;
		} catch (MalformedURLException e) {
			throw new IllegalStateException(e);
		}
	}

	@Bean
	public SiteGate siteGate(Optional<SiteSession> session, Group group, SiteAddresses addresses, SecurityMode mode, IxigoMessageResource messages) {
		return new SiteGate(new SiteCalls(), session.orElse(null), group, addresses, mode, messages);
	}

	@Bean
	public FilterRegistrationBean<SiteGate> siteGateFilter(SiteGate gate) {
		var registration = new FilterRegistrationBean<>(gate);
		registration.addUrlPatterns("/*");
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
		return registration;
	}
}
