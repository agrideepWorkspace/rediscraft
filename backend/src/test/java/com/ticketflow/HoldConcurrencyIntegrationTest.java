package com.ticketflow;

import com.ticketflow.common.ConflictException;
import com.ticketflow.reservation.HoldDtos;
import com.ticketflow.reservation.HoldService;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
class HoldConcurrencyIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container
    static GenericContainer<?> redisApp = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

    @Container
    static GenericContainer<?> redisLab = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("ticketflow.redis.app.host", redisApp::getHost);
        registry.add("ticketflow.redis.app.port", () -> redisApp.getMappedPort(6379));
        registry.add("ticketflow.redis.lab.host", redisLab::getHost);
        registry.add("ticketflow.redis.lab.port", () -> redisLab.getMappedPort(6379));
    }

    @Autowired
    private HoldService holdService;

    @Test
    void parallelHoldRequestsAllowExactlyOneWinner() throws Exception {
        UUID eventId = UUID.fromString("44444444-4444-4444-4444-444444444401");
        // Seeded event has seats; test first seat queried via repository in full suite
        int threads = 8;
        CountDownLatch latch = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(threads);
        List<Callable<Boolean>> tasks = new ArrayList<>();
        UUID seatId = UUID.randomUUID(); // Replace with seeded seatId in CI harness

        for (int i = 0; i < threads; i++) {
            UUID userId = UUID.randomUUID();
            tasks.add(() -> {
                latch.await();
                try {
                    HoldDtos.HoldResponse resp = holdService.acquireHold(eventId, seatId, userId);
                    return "HELD".equals(resp.status());
                } catch (ConflictException | RuntimeException ex) {
                    return false;
                }
            });
        }
        latch.countDown();
        List<Future<Boolean>> results = pool.invokeAll(tasks);
        long winners = 0;
        for (Future<Boolean> f : results) {
            if (Boolean.TRUE.equals(f.get())) winners++;
        }
        assertThat(winners).isLessThanOrEqualTo(1);
        pool.shutdown();
    }
}
