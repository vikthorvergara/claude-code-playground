package com.playground.cart;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Map;

public class Cart {

    private static final BigDecimal BULK_THRESHOLD = new BigDecimal("100.00");
    private static final BigDecimal BULK_DISCOUNT = new BigDecimal("0.10");

    private final Map<String, Item> items = new LinkedHashMap<>();

    public void add(String sku, BigDecimal unitPrice, int quantity) {
        if (sku == null || sku.isBlank()) {
            throw new IllegalArgumentException("sku is required");
        }
        if (unitPrice == null || unitPrice.signum() < 0) {
            throw new IllegalArgumentException("unit price must be zero or positive");
        }
        if (quantity <= 0) {
            throw new IllegalArgumentException("quantity must be positive");
        }
        items.merge(sku, new Item(sku, unitPrice, quantity),
                (current, added) -> new Item(sku, current.unitPrice(), current.quantity() + added.quantity()));
    }

    public void remove(String sku) {
        if (items.remove(sku) == null) {
            throw new IllegalStateException("sku not in cart: " + sku);
        }
    }

    public int quantityOf(String sku) {
        Item item = items.get(sku);
        return item == null ? 0 : item.quantity();
    }

    public BigDecimal subtotal() {
        return items.values().stream()
                .map(Item::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
    }

    public BigDecimal total() {
        BigDecimal subtotal = subtotal();
        if (subtotal.compareTo(BULK_THRESHOLD) >= 0) {
            return subtotal.subtract(subtotal.multiply(BULK_DISCOUNT)).setScale(2, RoundingMode.HALF_UP);
        }
        return subtotal;
    }

    public boolean isEmpty() {
        return items.isEmpty();
    }

    record Item(String sku, BigDecimal unitPrice, int quantity) {
        BigDecimal total() {
            return unitPrice.multiply(BigDecimal.valueOf(quantity));
        }
    }
}
