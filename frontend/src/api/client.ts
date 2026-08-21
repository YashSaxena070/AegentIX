// Resolve Backend API URL from environment variables
const rawEnvUrl = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_LOCAL_API_URL ||
  '/api'
).trim().replace(/\/+$/, '');

// Ensure `/api` prefix is appended properly if raw url is a root domain
export const API_URL = rawEnvUrl.endsWith('/api')
  ? rawEnvUrl
  : rawEnvUrl === '' || rawEnvUrl === '/'
  ? '/api'
  : `${rawEnvUrl}/api`;

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_URL}${cleanEndpoint}`;

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      let errorData: any = null;
      try {
        errorData = await response.json();
      } catch {
        errorData = await response.text();
      }
      const message = errorData?.detail || `API request failed with status ${response.status}`;
      throw new ApiError(message, response.status, errorData);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return await response.json();
  } catch (error: any) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(error.message || 'Network error occurred', 0, null);
  }
}
