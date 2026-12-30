package com.marco.ixigo.discovery;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

/**
 * The gateway sends its calls where this list says, so only our own services may write in it, or read it: they give a
 * name and a password in the address they have of it (IXIGO_EUREKA_SERVER, http://name:password@host:port/...). Without a
 * password in the settings it asks for none, which is how a host's services get theirs before it is asked.
 */
@Configuration
public class SecurityConfiguration {

	@Bean
	public UserDetailsService ourServices(@Value("${ixigo.eureka.user:}") String user, @Value("${ixigo.eureka.passw:}") String password) {
		return password.isBlank() ? new InMemoryUserDetailsManager() : new InMemoryUserDetailsManager(User.withUsername(user).password("{noop}" + password).roles("SERVICE").build());
	}

	@Bean
	public SecurityFilterChain filterChain(HttpSecurity http, @Value("${ixigo.eureka.passw:}") String password) throws Exception {
		// Services register with POST, PUT and DELETE, and have no page of ours to take a token from
		http.csrf().disable();
		if (password.isBlank()) {
			http.authorizeRequests().anyRequest().permitAll();
		} else {
			// Health is Docker's to ask: it says UP or DOWN
			http.authorizeRequests().antMatchers("/actuator/health", "/actuator/health/**").permitAll().anyRequest().authenticated().and().httpBasic();
		}
		return http.build();
	}
}
