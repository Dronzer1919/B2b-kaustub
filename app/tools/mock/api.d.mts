export interface MockRequest {
  method: string;
  url: string;
  authorization?: string | null;
  body?: unknown;
}

export function createMockApi(): (request: MockRequest) => { status: number; body: unknown };
