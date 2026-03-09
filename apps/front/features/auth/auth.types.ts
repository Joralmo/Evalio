export interface AuthenticatedOrganization {
  id: string;
  name: string;
  slug: string;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  organizationId: string;
  organization: AuthenticatedOrganization;
  createdAt: string;
  updatedAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: SessionUser;
}

export interface SessionData {
  token: string;
  user: SessionUser;
}
