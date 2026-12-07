package com.ticketflow.config;

import io.lettuce.core.ClientOptions;
import io.lettuce.core.SocketOptions;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.RedisPassword;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceClientConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

@Configuration
public class RedisConfig {

    @Bean(name = "appRedisConnectionFactory")
    @Primary
    public LettuceConnectionFactory appRedisConnectionFactory(
        @Value("${ticketflow.redis.app.host}") String host,
        @Value("${ticketflow.redis.app.port}") int port,
        @Value("${ticketflow.redis.app.password:}") String password,
        @Value("${ticketflow.redis.app.timeout-ms:1500}") long timeoutMs
    ) {
        return buildFactory(host, port, password, timeoutMs);
    }

    @Bean(name = "labRedisConnectionFactory")
    public LettuceConnectionFactory labRedisConnectionFactory(
        @Value("${ticketflow.redis.lab.host}") String host,
        @Value("${ticketflow.redis.lab.port}") int port,
        @Value("${ticketflow.redis.lab.password:}") String password,
        @Value("${ticketflow.redis.lab.timeout-ms:1500}") long timeoutMs
    ) {
        return buildFactory(host, port, password, timeoutMs);
    }

    @Bean(name = "appRedisTemplate")
    @Primary
    public StringRedisTemplate appRedisTemplate(
        @Qualifier("appRedisConnectionFactory") RedisConnectionFactory factory
    ) {
        return new StringRedisTemplate(factory);
    }

    @Bean(name = "labRedisTemplate")
    public StringRedisTemplate labRedisTemplate(
        @Qualifier("labRedisConnectionFactory") RedisConnectionFactory factory
    ) {
        return new StringRedisTemplate(factory);
    }

    private LettuceConnectionFactory buildFactory(String host, int port, String password, long timeoutMs) {
        RedisStandaloneConfiguration config = new RedisStandaloneConfiguration(host, port);
        if (password != null && !password.isBlank()) {
            config.setPassword(RedisPassword.of(password));
        }
        ClientOptions clientOptions = ClientOptions.builder()
            .socketOptions(SocketOptions.builder().connectTimeout(Duration.ofMillis(timeoutMs)).build())
            .build();
        LettuceClientConfiguration clientConfig = LettuceClientConfiguration.builder()
            .commandTimeout(Duration.ofMillis(timeoutMs))
            .clientOptions(clientOptions)
            .build();
        return new LettuceConnectionFactory(config, clientConfig);
    }
}
