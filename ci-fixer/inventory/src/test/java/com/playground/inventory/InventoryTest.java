package com.playground.inventory;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class InventoryTest {

    private final Inventory inventory = new Inventory();

    @Test
    void shouldAddRestockedQuantity() {
        inventory.restock("A", 5);
        inventory.restock("A", 3);
        assertEquals(8, inventory.available("A"));
    }

    @Test
    void shouldReduceAvailableWhenReserved() {
        inventory.restock("A", 5);
        inventory.reserve("A", 2);
        assertEquals(3, inventory.available("A"));
    }

    @Test
    void shouldAllowReservingAllStock() {
        inventory.restock("A", 5);
        inventory.reserve("A", 5);
        assertEquals(0, inventory.available("A"));
    }

    @Test
    void shouldRejectReservingMoreThanAvailable() {
        inventory.restock("A", 2);
        assertThrows(IllegalStateException.class, () -> inventory.reserve("A", 3));
    }

    @Test
    void shouldRestoreAvailableWhenReleased() {
        inventory.restock("A", 5);
        inventory.reserve("A", 4);
        inventory.release("A", 1);
        assertEquals(2, inventory.available("A"));
    }

    @Test
    void shouldRejectReleasingMoreThanReserved() {
        inventory.restock("A", 5);
        inventory.reserve("A", 1);
        assertThrows(IllegalStateException.class, () -> inventory.release("A", 2));
    }

    @Test
    void shouldRejectNonPositiveQuantity() {
        assertThrows(IllegalArgumentException.class, () -> inventory.restock("A", 0));
        assertThrows(IllegalArgumentException.class, () -> inventory.reserve("A", -1));
    }

    @Test
    void shouldReportZeroForUnknownSku() {
        assertEquals(0, inventory.available("missing"));
    }
}
