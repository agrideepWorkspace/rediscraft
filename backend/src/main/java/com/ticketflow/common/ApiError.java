package com.ticketflow.common;

import java.time.Instant;
import java.util.Map;

public record ApiError(
    String code,
    String message,
    int status,
    Instant timestamp,
    String requestId,
    Map<String, String> fieldErrors
) {}
