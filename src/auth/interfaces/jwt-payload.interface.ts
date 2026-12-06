

export interface JwtPayload {
  id: string;
  token: 'accessToken' | 'refreshToken';
}