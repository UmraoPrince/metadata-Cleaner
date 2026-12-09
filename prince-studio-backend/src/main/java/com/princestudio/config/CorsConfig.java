package com.princestudio.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.*;

@Configuration
public class CorsConfig {

    @Bean
    public WebMvcConfigurer corsConfigurer() {

        return new WebMvcConfigurer() {

            @Override
            public void addCorsMappings(
                CorsRegistry registry
            ) {

                registry.addMapping("/api/**")
                    .allowedOrigins(
                        "http://127.0.0.1:5500",
                        "http://localhost:5500",
                        "http://127.0.0.1:3000",
                        "http://localhost:3000",
                        "http://127.0.0.1:8080",
                        "http://localhost:8080",
                        "null"
                    )
                    .allowedMethods(
                        "GET",
                        "POST",
                        "OPTIONS"
                    )
                    .allowedHeaders("*");
            }
        };
    }
}
