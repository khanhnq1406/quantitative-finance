/**
 * API Client for MPT Service
 * Handles communication with the NestJS backend
 */

import {
  DcaAllocationRequest,
  DcaAllocationResponse,
  VietnamDcaAllocationRequest,
  VietnamAllocationResponse,
} from "@/types/mpt";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const url = `${this.baseUrl}/api${endpoint}`;

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `API Error: ${response.status} ${response.statusText} - ${errorText}`
        );
      }

      return await response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error("Unknown error occurred");
    }
  }

  /**
   * Calculate DCA allocation for crypto assets
   */
  async getCryptoDcaAllocation(
    request: DcaAllocationRequest
  ): Promise<DcaAllocationResponse> {
    return this.request<DcaAllocationResponse>("/mpt/dca", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  /**
   * Calculate DCA allocation for Vietnam stocks
   */
  async getVietnamDcaAllocation(
    request: VietnamDcaAllocationRequest
  ): Promise<VietnamAllocationResponse> {
    return this.request<VietnamAllocationResponse>("/mpt/vietnam/dca", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<string> {
    return this.request<string>("/mpt");
  }
}

// Export singleton instance
export const apiClient = new ApiClient();

// Export class for custom instances
export { ApiClient };
