import type { UserRole } from '@prisma/client';

export interface AuthenticatedOrganization {
  id: string;
  name: string;
  slug: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  organizationId: string;
  organization: AuthenticatedOrganization;
  createdAt: string;
  updatedAt: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  organizationId: string;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthenticatedUser;
}
