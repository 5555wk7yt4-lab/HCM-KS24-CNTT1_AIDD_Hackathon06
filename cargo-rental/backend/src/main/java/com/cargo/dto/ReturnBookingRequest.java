package com.cargo.dto;

import com.fasterxml.jackson.databind.JsonNode;

/** Body of a return request: { "kmDriven": 1029, "returnTime": "09:00" }. Kept as JsonNode for strict validation. */
public class ReturnBookingRequest {
  private JsonNode kmDriven;
  private JsonNode returnTime;

  public JsonNode getKmDriven() { return kmDriven; }
  public void setKmDriven(JsonNode kmDriven) { this.kmDriven = kmDriven; }

  public JsonNode getReturnTime() { return returnTime; }
  public void setReturnTime(JsonNode returnTime) { this.returnTime = returnTime; }
}
