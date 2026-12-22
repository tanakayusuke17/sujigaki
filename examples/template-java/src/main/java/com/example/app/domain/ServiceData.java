package com.example.app.domain;

import java.time.Instant;

// アプリ側の型（呼び出し元が書くもの。suji は生成しない）
public record ServiceData(String id, String name, Instant updatedAt) {}
