package com.playground.inventory;

import java.util.HashMap;
import java.util.Map;

public class Inventory {

    private final Map<String, Integer> stock = new HashMap<>();
    private final Map<String, Integer> reserved = new HashMap<>();

    public void restock(String sku, int quantity) {
        requirePositive(quantity);
        stock.merge(sku, quantity, Integer::sum);
    }

    public void reserve(String sku, int quantity) {
        requirePositive(quantity);
        if (available(sku) < quantity) {
            throw new IllegalStateException("not enough stock for " + sku);
        }
        reserved.merge(sku, quantity, Integer::sum);
    }

    public void release(String sku, int quantity) {
        requirePositive(quantity);
        int current = reserved.getOrDefault(sku, 0);
        if (current < quantity) {
            throw new IllegalStateException("cannot release more than reserved for " + sku);
        }
        reserved.put(sku, current - quantity);
    }

    public int available(String sku) {
        return stock.getOrDefault(sku, 0) - reserved.getOrDefault(sku, 0);
    }

    private static void requirePositive(int quantity) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("quantity must be positive");
        }
    }
}
