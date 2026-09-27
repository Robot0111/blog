package com.leolxthy.blog.entity;



public class TableColumn {
    private String label;
    private String width;
    private boolean display = true;

    public TableColumn(String label, String width) {
        this.label = label;
        this.width = width;
    }

    public TableColumn(boolean display, String width, String label) {
        this.display = display;
        this.width = width;
        this.label = label;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public String getWidth() {
        return width;
    }

    public void setWidth(String width) {
        this.width = width;
    }

    public boolean isDisplay() {
        return display;
    }

    public void setDisplay(boolean display) {
        this.display = display;
    }
}
