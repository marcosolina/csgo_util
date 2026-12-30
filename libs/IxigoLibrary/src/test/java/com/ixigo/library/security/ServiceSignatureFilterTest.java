package com.ixigo.library.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockServletContext;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.support.StaticWebApplicationContext;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.springframework.web.util.pattern.PathPatternParser;

class ServiceSignatureFilterTest {
	private static final ServiceSignature OURS = new ServiceSignature("home-key-for-the-tests-0123456789abcdef", Clock.systemUTC());
	private static final ServiceSignature THEIRS = new ServiceSignature("somebody-elses-key-0123456789abcdefghij", Clock.systemUTC());

	@RestController
	static class Files {
		@OpenToAll("anybody may look")
		@GetMapping("/files/{name:.+}")
		public String look(String name) {
			return "";
		}

		@DeleteMapping("/files/{name:.+}")
		public String remove(String name) {
			return "";
		}

		@PostMapping("/files")
		public String add() {
			return "";
		}

		@GetMapping("/forgotten")
		public String forgotten() {
			return "";
		}
	}

	private RequestMappingHandlerMapping mapping;

	@BeforeEach
	void routes() {
		mapping = mappingWith(false);
	}

	private static RequestMappingHandlerMapping mappingWith(boolean isParsed) {
		var context = new StaticWebApplicationContext();
		context.setServletContext(new MockServletContext());
		context.registerSingleton("files", Files.class);
		context.refresh();
		var mapping = new RequestMappingHandlerMapping();
		mapping.setApplicationContext(context);
		// The services match as springfox needs it; the other way is Spring's own since 2.6
		mapping.setPatternParser(isParsed ? new PathPatternParser() : null);
		mapping.afterPropertiesSet();
		return mapping;
	}

	/** The status, or 0 when the call went through */
	private int call(SecurityMode mode, String method, String path, String signature) throws Exception {
		var request = new MockHttpServletRequest(method, "/demmanager" + path);
		request.setContextPath("/demmanager");
		request.setServletPath(path);
		if (signature != null) {
			request.addHeader(ServiceSignature.HEADER, signature);
		}
		var response = new MockHttpServletResponse();
		var chain = new MockFilterChain();
		new ServiceSignatureFilter(OURS, mode, () -> List.of(mapping)).doFilter(request, response, chain);
		if (chain.getRequest() == null) {
			assertTrue(response.getContentAsString().contains(ServiceSignatureFilter.REFUSED));
			return response.getStatus();
		}
		return 0;
	}

	@Test
	void aStrangerReachesOnlyWhatIsOpen() throws Exception {
		for (boolean isParsed : new boolean[] { false, true }) {
			mapping = mappingWith(isParsed);
			assertEquals(0, call(SecurityMode.REFUSE, "GET", "/files/a.dem", null));
			assertEquals(0, call(SecurityMode.REFUSE, "HEAD", "/files/a.dem", null));
			for (String[] closed : new String[][] { { "DELETE", "/files/a.dem" }, { "POST", "/files" }, { "GET", "/forgotten" }, { "PUT", "/files/a.dem" }, { "GET", "/nowhere" }, { "GET", "/swagger-ui.html" }, { "GET", "/v2/api-docs" }, { "GET", "/" }, { "GET", "/actuator" }, { "GET", "/actuator/env" }, { "GET", "/actuator/healthy" }, { "OPTIONS", "/forgotten" } }) {
				assertEquals(401, call(SecurityMode.REFUSE, closed[0], closed[1], null), closed[0] + " " + closed[1]);
			}
		}
	}

	@Test
	void ourProgramsReachEverything() throws Exception {
		assertEquals(0, call(SecurityMode.REFUSE, "DELETE", "/files/a.dem", OURS.sign()));
		assertEquals(0, call(SecurityMode.REFUSE, "GET", "/forgotten", OURS.sign()));
	}

	@Test
	void anotherSignatureIsAsNone() throws Exception {
		assertEquals(401, call(SecurityMode.REFUSE, "POST", "/files", THEIRS.sign()));
		assertEquals(0, call(SecurityMode.REFUSE, "GET", "/files/a.dem", THEIRS.sign()));
	}

	@Test
	void dockerMayAskHowItIs() throws Exception {
		assertEquals(0, call(SecurityMode.REFUSE, "GET", "/actuator/health", null));
		assertEquals(0, call(SecurityMode.REFUSE, "GET", "/actuator/health/liveness", null));
	}

	@Test
	void watchingLetsEverythingThrough() throws Exception {
		assertEquals(0, call(SecurityMode.WATCH, "POST", "/files", null));
		assertEquals(0, call(SecurityMode.OFF, "POST", "/files", null));
	}

	@Test
	void withoutAKeyItDoesNotStart() {
		var none = new ServiceSignature("", Clock.systemUTC());
		assertThrows(IllegalStateException.class, () -> new ServiceSignatureFilter(none, SecurityMode.REFUSE, List::of));
		new ServiceSignatureFilter(none, SecurityMode.WATCH, List::of);
		assertThrows(IllegalArgumentException.class, () -> SecurityMode.of("a-key-in-the-wrong-place"));
	}
}
