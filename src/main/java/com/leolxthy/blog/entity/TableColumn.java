package com.leolxthy.blog.entity;

public record TableColumn(
        String label,
        String width,
        boolean display
) {
    public TableColumn(String label, String width) {
        this(label, width, true);
    }

    public TableColumn(boolean display, String width, String label) {
        this(label, width, display);
    }
}

