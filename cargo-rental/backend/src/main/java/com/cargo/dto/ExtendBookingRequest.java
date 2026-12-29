package com.cargo.dto;

import com.fasterxml.jackson.databind.JsonNode;

/** Body of an extension request: { "extraDays": 3 }. Kept as JsonNode to strictly reject decimals and strings. */
public class ExtendBookingRequest {
  private JsonNode extraDays;

  public JsonNode getExtraDays() { return extraDays; }
  public void setExtraDays(JsonNode extraDays) { this.extraDays = extraDays; }
}
