package com.marco.ixigo.discovery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

class SecurityConfigurationTest {
	private static final String FALSE_ENTRY = "{\"instance\":{\"instanceId\":\"x\",\"hostName\":\"elsewhere\",\"app\":\"IXIGO-RCON-API\",\"ipAddr\":\"203.0.113.1\",\"status\":\"UP\",\"port\":{\"$\":80,\"@enabled\":\"true\"},\"dataCenterInfo\":{\"@class\":\"com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo\",\"name\":\"MyOwn\"}}}";

	private static int register(TestRestTemplate http) {
		var headers = new HttpHeaders();
		headers.setContentType(MediaType.APPLICATION_JSON);
		return http.exchange("/eureka/apps/IXIGO-RCON-API", HttpMethod.POST, new HttpEntity<>(FALSE_ENTRY, headers), String.class).getStatusCodeValue();
	}

	@Nested
	@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = { "ixigo.eureka.user=services", "ixigo.eureka.passw=the-tests-password" })
	class WithAPassword {
		@Autowired
		private TestRestTemplate http;

		@Test
		void aStrangerNeitherReadsNorWrites() {
			assertEquals(401, http.getForEntity("/eureka/apps", String.class).getStatusCodeValue());
			assertEquals(401, http.getForEntity("/", String.class).getStatusCodeValue());
			assertEquals(401, http.withBasicAuth("services", "another").getForEntity("/eureka/apps", String.class).getStatusCodeValue());
			assertEquals(401, http.exchange("/eureka/apps/IXIGO-UI/x", HttpMethod.DELETE, null, String.class).getStatusCodeValue());
			assertNotEquals(204, register(http));
		}

		@Test
		void ourServicesDo() {
			var ours = http.withBasicAuth("services", "the-tests-password");
			assertEquals(200, ours.getForEntity("/eureka/apps", String.class).getStatusCodeValue());
			assertEquals(204, register(ours));
		}

		@Test
		void dockerMayAskHowItIs() {
			assertEquals(200, http.getForEntity("/actuator/health", String.class).getStatusCodeValue());
		}
	}

	@Nested
	@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
	class WithoutOne {
		@Autowired
		private TestRestTemplate http;

		@Test
		void itIsAsItWas() {
			assertEquals(200, http.getForEntity("/eureka/apps", String.class).getStatusCodeValue());
			assertEquals(204, register(http));
		}
	}
}
