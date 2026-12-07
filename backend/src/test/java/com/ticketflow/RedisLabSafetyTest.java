package com.ticketflow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.ticketflow.redislab.RedisLabCommand;
import org.junit.jupiter.api.Test;

class RedisLabSafetyTest {

    @Test
    void allowsSafeAllowlistedCommands() {
        assertThat(RedisLabCommand.parseAllowed("set")).isEqualTo(RedisLabCommand.SET);
        assertThat(RedisLabCommand.parseAllowed("GET")).isEqualTo(RedisLabCommand.GET);
        assertThat(RedisLabCommand.parseAllowed("hset")).isEqualTo(RedisLabCommand.HSET);
        assertThat(RedisLabCommand.parseAllowed("SCAN")).isEqualTo(RedisLabCommand.SCAN);
    }

    @Test
    void blocksDangerousRedisCommands() {
        for (String cmd : new String[]{"FLUSHALL", "FLUSHDB", "SHUTDOWN", "DEBUG", "MODULE", "EVAL", "CONFIG", "KEYS"}) {
            assertThatThrownBy(() -> RedisLabCommand.parseAllowed(cmd))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("Blocked Redis command");
        }
    }
}
