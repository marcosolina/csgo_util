package com.ixigo.library.config.spring;

import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.ClientRequest;
import org.springframework.web.reactive.function.client.ExchangeFilterFunction;
import org.springframework.web.reactive.function.client.WebClient;

import com.ixigo.library.mediators.web.implementations.WebMediatorImpl;
import com.ixigo.library.mediators.web.interfaces.WebMediator;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.messages.IxigoReloadableResourceBundleMessageSource;
import com.ixigo.library.rest.implementations.IxigoEventSenderImpl;
import com.ixigo.library.rest.implementations.IxigoWebClientUtilsImpl;
import com.ixigo.library.rest.interfaces.IxigoEventSender;
import com.ixigo.library.rest.interfaces.IxigoWebClientUtils;
import com.ixigo.library.security.OwnAddresses;
import com.ixigo.library.security.ServiceSignature;

import reactor.netty.http.client.HttpClient;

@Configuration
public class IxigoStandardServiceBeans {
	@Bean
	public WebMediator getMediator(ApplicationContext ctx) {
		return new WebMediatorImpl(ctx);
	}

	@Bean
	public IxigoMessageResource getMessageSource() {
		IxigoReloadableResourceBundleMessageSource ms = new IxigoReloadableResourceBundleMessageSource();
		ms.setBasenames("classpath:/messages/errorCodes");
		return ms;
	}
	
	@Bean
    public IxigoWebClientUtils getWeWebClientUtils(ServiceSignature signature, OwnAddresses ownAddresses) {
        // @formatter:off
        WebClient.Builder builder = WebClient.builder()
                .clientConnector(new ReactorClientHttpConnector(HttpClient.create().followRedirect(true)))
                .filter(signingCallsTo(ownAddresses, signature));
        // @formatter:on

        return new IxigoWebClientUtilsImpl(builder);
    }
	
	/** Signs the calls to our own services, and those alone */
	public static ExchangeFilterFunction signingCallsTo(OwnAddresses ownAddresses, ServiceSignature signature) {
		return (request, next) -> {
			if (!signature.hasKeys() || !ownAddresses.has(request.url())) {
				return next.exchange(request);
			}
			return next.exchange(ClientRequest.from(request).headers(h -> h.set(ServiceSignature.HEADER, signature.sign())).build());
		};
	}

	@Bean
	public IxigoEventSender getIxigoEventSender() {
		return new IxigoEventSenderImpl();
	}
}
