interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

export default function handler(_req: unknown, res: ApiResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).json({ status: 'ok', service: 'proofline' });
}
