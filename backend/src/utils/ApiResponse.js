export class ApiResponse {
  /**
   * Standardized JSON success envelope for all SmartMart REST endpoints.
   */
  constructor(statusCode, data = null, message = "Success") {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
  }
}
