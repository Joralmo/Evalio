import { Prisma } from '@prisma/client';

export const userAuthRecordArgs = Prisma.validator<Prisma.UserDefaultArgs>()({
  include: {
    organization: {
      select: {
        id: true,
        name: true,
        slug: true,
      },
    },
  },
});

export type UserAuthRecord = Prisma.UserGetPayload<typeof userAuthRecordArgs>;

export interface CreateOrganizationOwnerInput {
  email: string;
  fullName: string;
  passwordHash: string;
  organizationName: string;
  organizationSlug: string;
}
