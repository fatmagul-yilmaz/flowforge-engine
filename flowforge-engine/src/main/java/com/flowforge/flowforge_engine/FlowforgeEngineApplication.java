package com.flowforge.flowforge_engine;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

@EnableJpaAuditing
@SpringBootApplication
public class FlowforgeEngineApplication {

	public static void main(String[] args) {
		SpringApplication.run(FlowforgeEngineApplication.class, args);
	}

}
