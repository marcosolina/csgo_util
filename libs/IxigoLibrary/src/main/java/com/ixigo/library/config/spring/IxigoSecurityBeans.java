package com.ixigo.library.config.spring;

import java.time.Clock;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import com.ixigo.library.security.OwnAddresses;
import com.ixigo.library.security.SecurityMode;
import com.ixigo.library.security.ServiceSignature;
import com.ixigo.library.security.ServiceSignatureFilter;

/**
 * How the services recognise each other. The settings come from the environment (IXIGO_SECURITY_KEYS and
 * IXIGO_SECURITY_MODE), never from csgo_props, which anybody can read. Without a mode a service refuses: one that lacks
 * its settings does not open its routes, it does not start.
 */
@Configuration
public class IxigoSecurityBeans {

	@Bean
	public ServiceSignature serviceSignature(@Value("${ixigo.security.keys:}") String keys) {
		return new ServiceSignature(keys, Clock.systemUTC());
	}

	@Bean
	public SecurityMode securityMode(@Value("${ixigo.security.mode:refuse}") String mode) {
		return SecurityMode.of(mode);
	}

	/** The hosts our calls are signed for: the gateway, which every service is called through */
	@Bean
	public OwnAddresses ownAddresses(@Value("${ixigo.end-points.gateway.base-url:}") String gateway) {
		return new OwnAddresses(gateway);
	}

	/** Not on the site's host (ixigo.security.is-the-site), which anybody calls: it has a list of its own of what it passes on */
	@Bean
	@ConditionalOnProperty(name = "ixigo.security.is-the-site", havingValue = "false", matchIfMissing = true)
	public FilterRegistrationBean<ServiceSignatureFilter> serviceSignatureFilter(ServiceSignature signature, SecurityMode mode, ObjectProvider<RequestMappingHandlerMapping> mappings) {
		var filter = new ServiceSignatureFilter(signature, mode, new java.util.function.Supplier<List<RequestMappingHandlerMapping>>() {
			private volatile List<RequestMappingHandlerMapping> all;

			@Override
			public List<RequestMappingHandlerMapping> get() {
				if (all == null) {
					all = mappings.orderedStream().collect(Collectors.toList());
				}
				return all;
			}
		});
		var registration = new FilterRegistrationBean<>(filter);
		registration.addUrlPatterns("/*");
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
		return registration;
	}
}
