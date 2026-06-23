const { PrismaClient, UserRole } = require("@prisma/client");
const bcrypt = require("bcrypt");

const prisma = new PrismaClient();

const TEMP_USER = {
  email: process.env.EVALIO_SEED_EMAIL?.trim().toLowerCase(),
  password: process.env.EVALIO_SEED_PASSWORD,
  fullName: process.env.EVALIO_SEED_FULL_NAME?.trim() || "Evalio Owner",
  organizationName:
    process.env.EVALIO_SEED_ORGANIZATION_NAME?.trim() || "Evalio Local",
  organizationSlug:
    process.env.EVALIO_SEED_ORGANIZATION_SLUG?.trim() || "evalio-local",
};

async function main() {
  if (!TEMP_USER.email || !TEMP_USER.password) {
    throw new Error(
      "Set EVALIO_SEED_EMAIL and EVALIO_SEED_PASSWORD before running this seed.",
    );
  }

  const passwordHash = await bcrypt.hash(TEMP_USER.password, 12);

  const organization = await prisma.organization.upsert({
    where: {
      slug: TEMP_USER.organizationSlug,
    },
    update: {
      name: TEMP_USER.organizationName,
    },
    create: {
      name: TEMP_USER.organizationName,
      slug: TEMP_USER.organizationSlug,
    },
  });

  const existingUser = await prisma.user.findUnique({
    where: {
      email: TEMP_USER.email,
    },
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

  const user = existingUser
    ? await prisma.user.update({
        where: {
          email: TEMP_USER.email,
        },
        data: {
          fullName: TEMP_USER.fullName,
          passwordHash,
          role: UserRole.OWNER,
          isActive: true,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      })
    : await prisma.user.create({
        data: {
          email: TEMP_USER.email,
          fullName: TEMP_USER.fullName,
          passwordHash,
          role: UserRole.OWNER,
          isActive: true,
          organizationId: organization.id,
        },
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

  const action = existingUser ? "updated" : "created";

  console.log("");
  console.log(`[evalio] Temporary user ${action} successfully.`);
  console.log(`[evalio] Email: ${user.email}`);
  console.log(
    `[evalio] Organization: ${user.organization.name} (${user.organization.slug})`,
  );
  console.log("");
}

main()
  .catch((error) => {
    console.error("[evalio] Failed to seed temporary user.");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
